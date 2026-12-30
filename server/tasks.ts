import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type {
  Agent,
  AgentStatus,
  DepartmentId,
  Project,
  ProviderId,
  ResolvedConfig,
  Task,
  TaskLogEntry,
} from '../shared/types.ts';
import { defaultModelFor, isProviderId, isValidModelForProvider, normalizeModelForProvider } from '../shared/providers.ts';
import { DEPARTMENT_IDS, deptAgents, findAgent, leadOf } from './roster.ts';
import { projectIsGitRepo, resolveProjectPath } from './config.ts';
import type { Runner } from './runner.ts';
import type { SkillSummary } from './skills.ts';
import type { LiveTracker } from './live.ts';
import {
  buildSpecialistPrompt,
  buildSystemPrompt,
  buildTaskPrompt,
  buildTeamPlanPrompt,
  buildTeamSynthesisPrompt,
} from './prompt.ts';
import { readJson } from './config.ts';

export interface CreateTaskInput {
  text: string;
  dept: DepartmentId;
  agent?: string;
  projectId?: string | null;
  team?: boolean;
  at?: number;
  source?: Task['source'];
  routineId?: string;
  needsOk?: boolean;
  title?: string;
  provider?: ProviderId;
  model?: string;
}

/** Resolves the effective provider and model for one agent run (task override → seat → office → provider default). */
export function resolveProviderModel(
  agent: Agent | undefined,
  config: Pick<ResolvedConfig, 'provider' | 'model'>,
  override: { provider?: ProviderId; model?: string } = {},
): { provider: ProviderId; model: string } {
  const provider: ProviderId = override.provider ?? agent?.provider ?? config.provider ?? 'claude';
  let model: string;
  if (override.model !== undefined && override.model.trim() !== '') {
    model = override.model.trim();
  } else if (override.provider) {
    model = normalizeModelForProvider(override.provider, undefined);
  } else if (override.model !== undefined) {
    model = normalizeModelForProvider(provider, override.model);
  } else if (agent?.provider) {
    model = agent.model?.trim() ? agent.model.trim() : normalizeModelForProvider(provider, undefined);
  } else if (agent?.model?.trim()) {
    model = normalizeModelForProvider(provider, agent.model);
  } else {
    model = normalizeModelForProvider(provider, config.model);
  }
  if (provider === 'claude' && !model) model = 'sonnet';
  if (provider !== 'claude' && !model) model = defaultModelFor(provider);
  return { provider, model };
}

export interface TaskStoreOptions {
  config: ResolvedConfig;
  agents: Agent[];
  skills: SkillSummary[];
  brainPath: string;
  tasksFile: string;
  runner: Runner;
  live?: LiveTracker;
  now?: () => number;
  onChange?: () => void;
  onAgentStatus?: (status: AgentStatus) => void;
  ownerRules?: () => string;
  /** Coalescing window for log persistence; defaults to 250 ms. */
  persistDebounceMs?: number;
  /** Finished tasks kept in history; defaults to 100. Active and approval tasks are always kept. */
  maxFinishedTasks?: number;
}

function git(cwd: string, args: string[]): string | null {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 10_000 });
  if (res.status !== 0) return null;
  return (res.stdout ?? '').trim();
}

function titleFromText(text: string): string {
  const firstLine = text.trim().split('\n')[0]?.trim() ?? 'Task';
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

/** Branch names that are default branches for this repo: common names, configured, remote HEAD and init.defaultBranch. */
export function defaultBranchNames(cwd: string, project: Pick<Project, 'defaultBranch'>): Set<string> {
  const names = new Set(['main', 'master', 'HEAD']);
  if (project.defaultBranch) names.add(project.defaultBranch);
  const initDefault = git(cwd, ['config', '--get', 'init.defaultBranch']);
  if (initDefault) names.add(initDefault);
  const remotes = git(cwd, ['remote']);
  for (const line of remotes?.split('\n') ?? []) {
    const remote = line.trim();
    if (!remote) continue;
    const head = git(cwd, ['symbolic-ref', '--quiet', '--short', `refs/remotes/${remote}/HEAD`]);
    if (head?.startsWith(`${remote}/`)) names.add(head.slice(remote.length + 1));
  }
  return names;
}

export function isDefaultBranch(cwd: string, project: Pick<Project, 'defaultBranch'>, branch: string): boolean {
  return defaultBranchNames(cwd, project).has(branch);
}

let counter = 0;
function newTaskId(now: number): string {
  counter = (counter + 1) % 1000;
  return `t${now.toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Fire-and-forget sequential task queue: one Claude run at a time per desk. */
export class TaskStore {
  private tasks: Task[] = [];
  private pumping = false;
  private readonly approving = new Set<string>();
  private readonly now: () => number;
  /** Log lines arrive in bursts; persistence for them is coalesced while structural writes stay sync. */
  private logPersistTimer: NodeJS.Timeout | null = null;
  private readonly logPersistDelayMs: number;
  private readonly maxFinishedTasks: number;
  private static readonly FINISHED_STATUSES = new Set<Task["status"]>(["approved", "rejected", "done", "failed", "cancelled"]);

  constructor(private readonly opts: TaskStoreOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.logPersistDelayMs = opts.persistDebounceMs ?? 250;
    this.maxFinishedTasks = opts.maxFinishedTasks ?? 100;
  }

  load(): void {
    const data = readJson<{ tasks?: Task[] }>(this.opts.tasksFile, { tasks: [] });
    const loaded = Array.isArray(data.tasks) ? data.tasks : [];
    this.tasks = loaded.map((t) => {
      if (t.status === 'running') {
        return {
          ...t,
          status: 'failed' as const,
          finishedAt: this.now(),
          error: 'The office was restarted while this task was running.',
        };
      }
      return { ...t, logs: Array.isArray(t.logs) ? t.logs : [], sessions: Array.isArray(t.sessions) ? t.sessions : [] };
    });
    this.pruneFinished();
  }

  /** Persists what `load` recovered and restarts tasks that were queued before a restart. */
  resume(): void {
    this.persist();
    if (this.tasks.some((t) => t.status === 'queued')) void this.pump();
  }

  list(): Task[] {
    return [...this.tasks].sort((a, b) => b.createdAt - a.createdAt);
  }

  get(id: string): Task | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  private persist(): void {
    if (this.logPersistTimer) {
      clearTimeout(this.logPersistTimer);
      this.logPersistTimer = null;
    }
    try {
      fs.mkdirSync(path.dirname(this.opts.tasksFile), { recursive: true });
      const tmp = `${this.opts.tasksFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ tasks: this.tasks }, null, 2), 'utf8');
      fs.renameSync(tmp, this.opts.tasksFile);
    } catch {
      /* persistence is best effort */
    }
  }

  private pruneFinished(): void {
    const finished = this.tasks
      .filter((t) => TaskStore.FINISHED_STATUSES.has(t.status))
      .sort((a, b) => b.createdAt - a.createdAt || (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
    if (finished.length <= this.maxFinishedTasks) return;
    const remove = new Set(finished.slice(this.maxFinishedTasks).map((t) => t.id));
    this.tasks = this.tasks.filter((t) => !remove.has(t.id));
  }

  private changed(): void {
    this.pruneFinished();
    this.persist();
    this.opts.onChange?.();
  }

  private scheduleLogPersist(): void {
    if (this.logPersistTimer) return;
    this.logPersistTimer = setTimeout(() => {
      this.logPersistTimer = null;
      this.persist();
    }, this.logPersistDelayMs);
    this.logPersistTimer.unref?.();
  }

  /** Writes any coalesced log updates immediately, e.g. on shutdown. */
  flush(): void {
    this.persist();
  }

  private setAgentStatus(status: AgentStatus): void {
    this.opts.onAgentStatus?.(status);
  }

  private appendLog(task: Task, entry: TaskLogEntry): void {
    task.logs.push(entry);
    if (task.logs.length > 600) task.logs = task.logs.slice(-600);
    // Notify live clients immediately but coalesce the disk write for log bursts.
    this.opts.onChange?.();
    this.scheduleLogPersist();
  }

  private log(task: Task, kind: TaskLogEntry['kind'], text: string, agentId?: string): void {
    this.appendLog(task, { t: this.now(), kind, text, ...(agentId ? { agentId } : {}) });
  }

  resolveProject(task: Pick<Task, 'projectId'>): Project | null {
    const { config } = this.opts;
    if (task.projectId) return config.projects.find((p) => p.id === task.projectId) ?? null;
    return config.projects[0] ?? null;
  }

  create(input: CreateTaskInput): Task {
    const text = (input.text ?? '').trim();
    if (!text) throw new Error('Task text is empty.');
    if (!DEPARTMENT_IDS.includes(input.dept)) throw new Error(`Unknown department "${input.dept}".`);
    const deptMembers = deptAgents(this.opts.agents, input.dept);
    if (deptMembers.length === 0) throw new Error(`Department "${input.dept}" has no agents.`);
    let agentId = input.agent;
    if (agentId) {
      const a = findAgent(this.opts.agents, agentId);
      if (!a) throw new Error(`Unknown agent "${agentId}".`);
      if (a.department !== input.dept) throw new Error(`Agent "${agentId}" is not in the ${input.dept} pod.`);
    } else {
      agentId = leadOf(this.opts.agents, input.dept)?.id ?? deptMembers[0]!.id;
    }
    let team = input.team === true;
    if (team) {
      if (!this.opts.config.teams.enabled) throw new Error('Team tasks are disabled in office.config.json.');
      const lead = leadOf(this.opts.agents, input.dept);
      if (!lead) throw new Error(`Department "${input.dept}" has no lead.`);
      agentId = lead.id;
    }
    let projectId: string | null = null;
    if (input.projectId) {
      if (!this.opts.config.projects.some((p) => p.id === input.projectId)) throw new Error(`Unknown project "${input.projectId}".`);
      projectId = input.projectId;
    } else if (this.opts.config.projects[0]) {
      projectId = this.opts.config.projects[0].id;
    }
    if (input.provider !== undefined && !isProviderId(input.provider)) {
      throw new Error(`Unknown provider "${String(input.provider)}".`);
    }
    if (input.model !== undefined && (typeof input.model !== 'string' || !isValidModelForProvider(input.provider ?? findAgent(this.opts.agents, agentId!)?.provider ?? this.opts.config.provider, input.model))) {
      throw new Error(`Invalid model "${String(input.model)}" for provider "${input.provider ?? findAgent(this.opts.agents, agentId!)?.provider ?? this.opts.config.provider}".`);
    }
    const assignedAgent = findAgent(this.opts.agents, agentId!);
    const resolved = resolveProviderModel(assignedAgent, this.opts.config, {
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.model !== undefined ? { model: input.model } : {}),
    });
    const t = this.now();
    const at = typeof input.at === 'number' && input.at > t ? input.at : undefined;
    const task: Task = {
      id: newTaskId(t),
      title: (input.title ?? titleFromText(text)).slice(0, 90),
      text,
      dept: input.dept,
      agent: agentId!,
      ...(team ? { team: true } : {}),
      projectId,
      provider: resolved.provider,
      model: resolved.model,
      status: at ? 'scheduled' : 'queued',
      source: input.source ?? 'user',
      ...(input.routineId ? { routineId: input.routineId } : {}),
      ...(input.needsOk !== undefined ? { needsOk: input.needsOk } : {}),
      ...(at ? { at } : {}),
      createdAt: t,
      logs: [],
      sessions: [],
    };
    this.tasks.push(task);
    this.log(task, 'system', `Task assigned to ${task.agent} (${input.dept})${team ? ' as a team' : ''} via ${resolved.provider}${resolved.model ? ` · ${resolved.model}` : ''}${at ? `, scheduled for ${new Date(at).toLocaleString()}` : ''}.`);
    this.changed();
    if (!at) queueMicrotask(() => void this.pump());
    return task;
  }

  /** Fires scheduled tasks whose time has come and starts the queue. */
  tick(): Task[] {
    const t = this.now();
    const fired: Task[] = [];
    for (const task of this.tasks) {
      if (task.status === 'scheduled' && task.at !== undefined && task.at <= t) {
        task.status = 'queued';
        this.log(task, 'system', 'Scheduled time reached — queued.');
        fired.push(task);
      }
    }
    if (fired.length) void this.pump();
    return fired;
  }

  cancel(id: string): Task {
    const task = this.require(id);
    if (task.status !== 'queued' && task.status !== 'scheduled') {
      throw new Error(`Task is ${task.status}; only queued or scheduled tasks can be cancelled.`);
    }
    task.status = 'cancelled';
    task.finishedAt = this.now();
    this.log(task, 'system', 'Cancelled by the owner.');
    return task;
  }

  async approve(id: string): Promise<Task> {
    if (this.approving.has(id)) throw new Error('This task is already being approved.');
    this.approving.add(id);
    try {
      return await this.completeApproval(id);
    } finally {
      this.approving.delete(id);
    }
  }

  private async completeApproval(id: string): Promise<Task> {
    const task = this.require(id);
    if (task.status !== 'waiting_approval') throw new Error(`Task is ${task.status}; only tasks waiting for approval can be approved.`);
    const { config } = this.opts;
    task.decision = { ok: true, at: this.now(), by: 'owner' };
    const project = this.resolveProject(task);
    if (!task.branch || !project) {
      task.status = 'done';
      task.finishedAt = this.now();
      delete task.approval;
      this.log(task, 'system', 'Approved by the owner. Nothing to push (no feature branch).');
      this.changed();
      return task;
    }
    if (!config.approval.push) {
      task.status = 'approved';
      task.finishedAt = this.now();
      delete task.approval;
      this.log(task, 'system', 'Approved by the owner. Push is disabled in office.config.json, so nothing was pushed.');
      this.changed();
      return task;
    }
    const cwd = resolveProjectPath(config, project);
    if (isDefaultBranch(cwd, project, task.branch)) {
      task.status = 'failed';
      task.error = `Branch "${task.branch}" is a default branch for ${project.name}; the office will not push default branches.`;
      task.finishedAt = this.now();
      delete task.approval;
      delete task.decision;
      this.log(task, 'error', task.error);
      this.changed();
      return task;
    }
    const head = git(cwd, ['rev-parse', `refs/heads/${task.branch}`]);
    if (task.approval?.sha && head !== task.approval.sha) {
      // The owner approved what they reviewed, not whatever landed on the branch since.
      task.approval = { ...task.approval, ...(head ? { sha: head } : {}), requestedAt: this.now() };
      delete task.decision;
      this.log(task, 'error', `Branch "${task.branch}" changed after this approval was requested. Review it, then approve again.`);
      throw new Error(`Branch "${task.branch}" changed since you were asked. Review the new commits, then approve again.`);
    }
    const result = await this.opts.runner.pushAndOpenPR({
      cwd,
      branch: task.branch,
      openPr: config.approval.pullRequest,
    });
    if (!result.ok) {
      task.status = 'failed';
      task.error = result.error ?? 'Push failed.';
      task.finishedAt = this.now();
      delete task.approval;
      this.log(task, 'error', `Approval could not be completed: ${task.error}`);
      this.changed();
      return task;
    }
    task.status = 'approved';
    task.finishedAt = this.now();
    delete task.approval;
    if (result.prUrl) task.prUrl = result.prUrl;
    this.log(task, 'system', `Pushed branch "${task.branch}" to origin.${result.prUrl ? ` Pull request: ${result.prUrl}` : ''}`);
    this.changed();
    return task;
  }

  reject(id: string): Task {
    if (this.approving.has(id)) throw new Error('This task is being approved and can no longer be rejected.');
    const task = this.require(id);
    if (task.status !== 'waiting_approval') throw new Error(`Task is ${task.status}; only tasks waiting for approval can be rejected.`);
    task.status = 'rejected';
    task.decision = { ok: false, at: this.now(), by: 'owner' };
    task.finishedAt = this.now();
    delete task.approval;
    this.log(task, 'system', `Rejected by the owner. Branch${task.branch ? ` "${task.branch}"` : ''} was not pushed.`);
    this.changed();
    return task;
  }

  private require(id: string): Task {
    const task = this.get(id);
    if (!task) throw new Error(`Task "${id}" not found.`);
    return task;
  }

  /** Processes queued tasks one after another until none are left. */
  async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      for (;;) {
        const next = [...this.tasks].filter((t) => t.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)[0];
        if (!next) break;
        await this.runTask(next);
      }
    } finally {
      this.pumping = false;
    }
  }

  private async runTask(task: Task): Promise<void> {
    task.status = 'running';
    task.startedAt = this.now();
    this.changed();
    const { config } = this.opts;
    const project = this.resolveProject(task);
    if (!project) {
      this.fail(task, config.projects.length === 0 ? 'No project configured. Add a git repository under Projects first.' : `Unknown project "${task.projectId}".`);
      return;
    }
    const cwd = resolveProjectPath(config, project);
    if (!fs.existsSync(cwd)) {
      this.fail(task, `Project folder does not exist: ${cwd}`);
      return;
    }
    if (!projectIsGitRepo(project, config.root)) {
      this.fail(task, `Project folder is not a git repository: ${cwd}`);
      return;
    }
    const lead = leadOf(this.opts.agents, task.dept);
    const mainAgent = task.team ? lead : findAgent(this.opts.agents, task.agent);
    if (!mainAgent) {
      this.fail(task, `Agent "${task.agent}" is not in the roster.`);
      return;
    }
    this.log(task, 'system', `Working in ${project.name} (${project.path}) with ${mainAgent.name}…`, mainAgent.id);
    const headBefore = git(cwd, ['rev-parse', 'HEAD']);
    const tipsBefore = new Map(
      (git(cwd, ['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads']) ?? '')
        .split('\n')
        .map((line) => line.split(' ') as [string, string]),
    );
    let totalCost = 0;
    let finalOutput = '';
    try {
      if (task.team && lead) {
        const specialists = deptAgents(this.opts.agents, task.dept).filter((a) => !a.lead).slice(0, Math.max(1, config.teams.max - 1));
        const planPrompt = buildTeamPlanPrompt(task, lead, specialists);
        const plan = await this.runOne(task, lead, planPrompt, project, cwd);
        totalCost += plan.costUsd ?? 0;
        if (!plan.ok) {
          this.fail(task, plan.error ?? 'The lead could not plan the task.');
          return;
        }
        const pieces = splitPlanPieces(plan.output);
        const reports: { agent: Agent; output: string }[] = [];
        for (let i = 0; i < specialists.length; i++) {
          const specialist = specialists[i]!;
          const ownPieces = pieces.filter((p) => p.toLowerCase().includes(specialist.id.toLowerCase()) || p.toLowerCase().includes(specialist.name.toLowerCase()));
          const assigned = ownPieces.length
            ? ownPieces
            : pieces.filter((_, idx) => idx % specialists.length === i && !specialists.some((s) => s.id !== specialist.id && new RegExp(`\\b${s.id}\\b`, 'i').test(pieces[idx] ?? '')));
          if (pieces.length > 0 && assigned.length === 0) continue;
          const piece = assigned.join('\n') || task.text;
          const res = await this.runOne(task, specialist, buildSpecialistPrompt(task, lead, piece), project, cwd);
          totalCost += res.costUsd ?? 0;
          reports.push({ agent: specialist, output: res.output });
        }
        if (reports.length > 0 && !reports.some((r) => r.output.trim())) {
          this.fail(task, 'Every specialist run failed.');
          return;
        }
        if (reports.length === 0) {
          // No usable specialists: the lead's plan output already contains the work.
          finalOutput = plan.output;
        } else {
          const synth = await this.runOne(task, lead, buildTeamSynthesisPrompt(task, lead, plan.output, reports), project, cwd);
          totalCost += synth.costUsd ?? 0;
          if (!synth.ok && !synth.output) {
            this.fail(task, synth.error ?? 'The lead could not write the final summary.');
            return;
          }
          finalOutput = synth.output;
        }
      } else {
        const res = await this.runOne(task, mainAgent, buildTaskPrompt(task), project, cwd);
        totalCost += res.costUsd ?? 0;
        if (!res.ok && !res.output) {
          this.fail(task, res.error ?? 'The agent run failed.');
          return;
        }
        finalOutput = res.output;
        if (!res.ok && res.output) {
          finalOutput = `${res.output}\n\n[Run ended with an error: ${res.error ?? 'unknown error'}]`;
        }
      }
    } catch (e) {
      this.fail(task, e instanceof Error ? e.message : String(e));
      return;
    }
    task.costUsd = Number(totalCost.toFixed(4));
    task.output = finalOutput.trim();
    const branch = git(cwd, ['branch', '--show-current']);
    const dirty = (git(cwd, ['status', '--porcelain']) ?? '').length > 0;
    const onDefault = !branch || isDefaultBranch(cwd, project, branch);
    // Compare with where this branch was, not with whichever branch was checked out at the start.
    const tipBefore = branch && branch !== 'HEAD' ? tipsBefore.get(branch) : headBefore;
    const committedOnDefault = onDefault && Boolean(tipBefore) && git(cwd, ['rev-parse', 'HEAD']) !== tipBefore;
    const featureBranch = !onDefault ? branch! : undefined;
    task.finishedAt = this.now();
    if (featureBranch) {
      task.branch = featureBranch;
      task.status = 'waiting_approval';
      task.approval = {
        reason: `Branch "${featureBranch}" is ready. Approve to push it${config.approval.pullRequest ? ' and open a pull request' : ''}.`,
        branch: featureBranch,
        requestedAt: this.now(),
        ...(git(cwd, ['rev-parse', 'HEAD']) ? { sha: git(cwd, ['rev-parse', 'HEAD'])! } : {}),
      };
      this.log(task, 'system', `Waiting for the owner's approval to push branch "${featureBranch}".`);
    } else if (dirty) {
      task.status = 'waiting_approval';
      task.approval = {
        reason: `There are uncommitted changes on "${branch ?? 'detached HEAD'}". Ask the agent to move them to a feature branch before pushing.`,
        requestedAt: this.now(),
      };
      this.log(task, 'system', 'Waiting for the owner: uncommitted changes on the default branch.');
    } else if (committedOnDefault || task.needsOk === true) {
      task.status = 'waiting_approval';
      task.approval = {
        reason: committedOnDefault
          ? `New commits landed directly on "${branch ?? 'detached HEAD'}". Review them; the office will not push the default branch.`
          : 'This routine waits for your OK before it is marked finished.',
        requestedAt: this.now(),
      };
      this.log(task, 'system', `Waiting for the owner: ${task.approval.reason}`);
    } else {
      task.status = 'done';
      this.log(task, 'system', 'Task finished.');
    }
    this.changed();
  }

  private async runOne(task: Task, agent: Agent, prompt: string, project: Project, cwd: string): Promise<{ ok: boolean; output: string; costUsd?: number; error?: string }> {
    this.setAgentStatus({ id: agent.id, status: 'thinking', taskId: task.id, activity: task.title, updatedAt: this.now() });
    const systemPrompt = buildSystemPrompt(agent, task, project, {
      brainPath: this.opts.brainPath,
      skills: this.opts.skills,
      ownerRules: this.opts.ownerRules?.(),
    });
    const resolved = task.team
      ? resolveProviderModel(agent, this.opts.config)
      : resolveProviderModel(agent, this.opts.config, {
          ...(task.provider ? { provider: task.provider } : {}),
          ...(task.model !== undefined ? { model: task.model } : {}),
        });
    const { provider, model } = resolved;
    this.log(task, 'system', `— ${agent.name} (${agent.role}) starts via ${provider}${model ? ` · ${model}` : ''}`, agent.id);
    const result = await this.opts.runner.runAgent({
      prompt,
      systemPrompt,
      cwd,
      brainDir: this.opts.brainPath,
      model,
      provider,
      ...(agent.effort ? { effort: agent.effort } : {}),
      timeoutMs: this.opts.config.timeoutSeconds * 1000,
      onLog: (entry) => {
        const kind = entry.kind === 'tool' ? 'tool' : entry.kind;
        this.appendLog(task, { ...entry, kind, agentId: agent.id });
        this.setAgentStatus({ id: agent.id, status: 'working', taskId: task.id, activity: entry.kind === 'tool' ? entry.text : task.title, updatedAt: this.now() });
      },
      onSession: (sessionId) => {
        if (!task.sessions.includes(sessionId)) task.sessions.push(sessionId);
        this.opts.live?.trackOfficeSession(sessionId, project.name, cwd, model, provider);
        this.changed();
      },
    });
    for (const sessionId of task.sessions) this.opts.live?.finishOfficeSession(sessionId);
    this.setAgentStatus({ id: agent.id, status: result.ok ? 'idle' : 'error', ...(result.ok ? {} : { activity: result.error?.slice(0, 120) }), updatedAt: this.now() });
    if (!result.ok && result.error) this.log(task, 'error', `${agent.name}: ${result.error}`, agent.id);
    return result;
  }

  private fail(task: Task, error: string): void {
    task.status = 'failed';
    task.error = error;
    task.finishedAt = this.now();
    delete task.approval;
    this.log(task, 'error', error);
    this.changed();
  }
}

export function splitPlanPieces(plan: string): string[] {
  const pieces: string[] = [];
  for (const line of plan.split('\n')) {
    const m = line.match(/^\s*(?:\d+[.)]|[-*])\s+(.+)$/);
    if (m?.[1]) pieces.push(m[1].trim());
  }
  return pieces;
}
