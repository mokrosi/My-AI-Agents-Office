import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TaskStore, isDefaultBranch, resolveProviderModel, splitPlanPieces, type CreateTaskInput } from '../server/tasks.ts';
import { LiveTracker } from '../server/live.ts';
import { normalizeConfig, type ResolvedConfig } from '../server/config.ts';
import { loadRoster } from '../server/roster.ts';
import { loadSkills } from '../server/skills.ts';
import { ROOT } from '../server/config.ts';
import type { Runner, AgentRunInput, RunResult, PushInput, PushResult } from '../server/runner.ts';
import type { AgentStatus } from '../shared/types.ts';

const roster = loadRoster(ROOT, path.join(ROOT, 'brain'));
const skills = loadSkills(path.join(ROOT, 'brain'), roster.agents, ROOT);
const tmpDirs: string[] = [];

function makeRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-repo-'));
  tmpDirs.push(dir);
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test']);
  fs.writeFileSync(path.join(dir, 'README.md'), '# App\n');
  git(dir, ['add', '.']);
  git(dir, ['commit', '-m', 'init']);
  return dir;
}

function git(cwd: string, args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

interface FakeRunner extends Runner {
  calls: AgentRunInput[];
  pushes: PushInput[];
  behavior?: (input: AgentRunInput) => Promise<RunResult>;
}

function makeRunner(repo: string): FakeRunner {
  const runner: FakeRunner = {
    calls: [],
    pushes: [],
    async runAgent(input: AgentRunInput): Promise<RunResult> {
      runner.calls.push(input);
      const result = runner.behavior ? await runner.behavior(input) : { ok: true, output: 'Done.', costUsd: 0.01, sessionId: 'sess-1' };
      if (result.sessionId) input.onSession?.(result.sessionId);
      if (result.output) input.onLog({ t: Date.now(), kind: result.ok ? 'result' : 'error', text: result.output });
      return result;
    },
    async pushAndOpenPR(input: PushInput): Promise<PushResult> {
      runner.pushes.push(input);
      return { ok: true, prUrl: 'https://github.com/example/app/pull/1' };
    },
  };
  return runner;
}

function makeStore(repo: string, runner: FakeRunner, opts: { live?: LiveTracker; config?: Partial<ResolvedConfig>; persistDebounceMs?: number; maxFinishedTasks?: number } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-store-'));
  tmpDirs.push(dir);
  const config: ResolvedConfig = {
    ...normalizeConfig({ name: 'Test Office', projects: [{ id: 'app', name: 'App', path: repo }] }),
    ...(opts.config ?? {}),
    root: dir,
    brainPath: path.join(ROOT, 'brain'),
  };
  const statuses: AgentStatus[] = [];
  const store = new TaskStore({
    config,
    agents: roster.agents,
    skills,
    brainPath: config.brainPath,
    tasksFile: path.join(dir, 'data', 'tasks.json'),
    runner,
    ...(opts.live ? { live: opts.live } : {}),
    onChange: () => {},
    onAgentStatus: (s) => statuses.push(s),
    ...(opts.persistDebounceMs !== undefined ? { persistDebounceMs: opts.persistDebounceMs } : {}),
    ...(opts.maxFinishedTasks !== undefined ? { maxFinishedTasks: opts.maxFinishedTasks } : {}),
  });
  return { store, config, dir, statuses };
}

async function settle(store: TaskStore): Promise<void> {
  await store.pump();
  await new Promise((r) => setTimeout(r, 30));
  await store.pump();
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

describe('splitPlanPieces', () => {
  it('extracts numbered and bulleted plan items', () => {
    expect(splitPlanPieces('Plan:\n1. reviewer: check tests\n2) security: audit inputs\n- docs: update readme')).toEqual([
      'reviewer: check tests',
      'security: audit inputs',
      'docs: update readme',
    ]);
  });
});

describe('resolveProviderModel', () => {
  const base = { id: 'a', department: 'engineering' as const, lead: false, name: 'A', role: 'Dev', does: 'Codes', tools: [] };
  const claudeConfig = { provider: 'claude' as const, model: 'sonnet' };
  it('applies task override, then seat override, then office default, then provider default', () => {
    expect(resolveProviderModel({ ...base, provider: 'claude' }, claudeConfig)).toEqual({ provider: 'claude', model: 'sonnet' });
    expect(resolveProviderModel({ ...base, provider: 'codex' }, claudeConfig)).toEqual({ provider: 'codex', model: 'gpt-5.3-codex' });
    expect(resolveProviderModel({ ...base, provider: 'codex', model: 'gpt-5.2' }, claudeConfig)).toEqual({ provider: 'codex', model: 'gpt-5.2' });
    expect(resolveProviderModel({ ...base, provider: 'codex' }, claudeConfig, { provider: 'cursor' })).toEqual({ provider: 'cursor', model: 'auto' });
    expect(resolveProviderModel({ ...base, provider: 'codex' }, claudeConfig, { provider: 'opencode', model: 'groq/openai/gpt-oss-120b' })).toEqual({
      provider: 'opencode',
      model: 'groq/openai/gpt-oss-120b',
    });
    expect(resolveProviderModel(base, { provider: 'codex', model: 'gpt-5.3-codex' })).toEqual({ provider: 'codex', model: 'gpt-5.3-codex' });
    expect(resolveProviderModel({ ...base, provider: 'claude' }, { provider: 'codex', model: 'gpt-5.3-codex' })).toEqual({ provider: 'claude', model: 'sonnet' });
  });
});

describe('TaskStore', () => {
  it('rejects invalid task input', () => {
    const repo = makeRepo();
    const { store } = makeStore(repo, makeRunner(repo));
    expect(() => store.create({ text: '   ', dept: 'engineering' })).toThrow(/empty/i);
    expect(() => store.create({ text: 'x', dept: 'sales' as never })).toThrow(/Unknown department/);
    expect(() => store.create({ text: 'x', dept: 'review', agent: 'backend' })).toThrow(/not in the review pod/);
    expect(() => store.create({ text: 'x', dept: 'engineering', projectId: 'nope' })).toThrow(/Unknown project/);
    expect(() => store.create({ text: 'x', dept: 'engineering', provider: 'nope' as never })).toThrow(/Unknown provider/);
    expect(() => store.create({ text: 'x', dept: 'engineering', agent: 'backend', model: 'sonnet' })).toThrow(/Invalid model/);
    expect(() => store.create({ text: 'x', dept: 'engineering', agent: 'techlead', provider: 'cursor', model: 'sonnet' })).toThrow(/Invalid model/);
  });

  it('runs with the seat provider and records provider-aware live sessions', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const live = new LiveTracker(() => 1000);
    const { store } = makeStore(repo, runner, { live });
    const seatTask = store.create({ text: 'Build the API', dept: 'engineering', agent: 'backend' });
    expect(seatTask.provider).toBe('codex');
    expect(seatTask.model).toBe('gpt-5.3-codex');
    await settle(store);
    expect(runner.calls[0]).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex' });
    const session = live.list().find((s) => s.sessionId === 'sess-1')!;
    expect(session).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex', source: 'office', status: 'ended' });

    const overrideTask = store.create({ text: 'Quick UI check', dept: 'engineering', agent: 'techlead', provider: 'cursor', model: 'auto' });
    expect(overrideTask.provider).toBe('cursor');
    expect(overrideTask.model).toBe('auto');
    await settle(store);
    expect(runner.calls[1]).toMatchObject({ provider: 'cursor', model: 'auto' });

    const defaultedTask = store.create({ text: 'Defaulted provider', dept: 'engineering', agent: 'techlead', provider: 'opencode' });
    expect(defaultedTask.provider).toBe('opencode');
    expect(defaultedTask.model).toBe('');
  });

  it('runs a task, detects the feature branch and waits for approval, then pushes and opens a PR', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    runner.behavior = async () => {
      git(repo, ['checkout', '-b', 'feat/add-test']);
      fs.writeFileSync(path.join(repo, 'test.txt'), 'hello\n');
      git(repo, ['add', '.']);
      git(repo, ['commit', '-m', 'feat: add test']);
      return { ok: true, output: 'Added the test.', costUsd: 0.02, sessionId: 'sess-1' };
    };
    const { store, statuses } = makeStore(repo, runner);
    const task = store.create({ text: 'Add a test file', dept: 'quality', agent: 'unittest' });
    await settle(store);
    const afterRun = store.get(task.id)!;
    expect(afterRun.status).toBe('waiting_approval');
    expect(afterRun.branch).toBe('feat/add-test');
    expect(afterRun.output).toBe('Added the test.');
    expect(afterRun.costUsd).toBe(0.02);
    expect(afterRun.sessions).toEqual(['sess-1']);
    expect(afterRun.logs.some((l) => l.kind === 'result')).toBe(true);
    expect(runner.calls[0]!.cwd).toBe(repo);
    expect(runner.calls[0]!.systemPrompt).toContain('UNIT TESTS');
    expect(statuses.some((s) => s.status === 'working' && s.taskId === task.id)).toBe(true);
    expect(statuses.at(-1)!.status).toBe('idle');

    const approved = await store.approve(task.id);
    expect(approved.status).toBe('approved');
    expect(approved.prUrl).toBe('https://github.com/example/app/pull/1');
    expect(runner.pushes).toEqual([{ cwd: repo, branch: 'feat/add-test', openPr: true }]);
    await expect(store.approve(task.id)).rejects.toThrow(/only tasks waiting for approval/);
  });

  it('detects the remote default branch when defaultBranch is unset and refuses to push it', async () => {
    const repo = makeRepo();
    git(repo, ['checkout', '-b', 'develop']);
    git(repo, ['branch', '-D', 'main']);
    git(repo, ['remote', 'add', 'origin', 'https://example.invalid/app.git']);
    git(repo, ['update-ref', 'refs/remotes/origin/develop', 'HEAD']);
    git(repo, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop']);
    expect(isDefaultBranch(repo, {}, 'develop')).toBe(true);
    expect(isDefaultBranch(repo, {}, 'feat/develop-fix')).toBe(false);
    expect(isDefaultBranch(repo, { defaultBranch: 'trunk' }, 'trunk')).toBe(true);

    const runner = makeRunner(repo);
    runner.behavior = async () => {
      fs.writeFileSync(path.join(repo, 'change.txt'), 'changed\n');
      git(repo, ['add', '.']);
      git(repo, ['commit', '-m', 'commit on develop']);
      return { ok: true, output: 'Committed on develop.' };
    };
    const { store, dir } = makeStore(repo, runner);
    const task = store.create({ text: 'Make a change', dept: 'engineering' });
    await settle(store);
    const afterRun = store.get(task.id)!;
    expect(afterRun.status).toBe('waiting_approval');
    expect(afterRun.branch).toBeUndefined();
    expect(afterRun.approval?.reason).toMatch(/directly on "develop"/);
    const approved = await store.approve(task.id);
    expect(approved.status).toBe('done');
    expect(runner.pushes).toHaveLength(0);

    // A persisted waiting task whose branch is a detected default branch must not push either.
    const tasksFile = path.join(dir, 'data', 'tasks.json');
    fs.writeFileSync(
      tasksFile,
      JSON.stringify({
        tasks: [
          {
            id: 'legacy-develop',
            title: 'Legacy',
            text: 'x',
            dept: 'engineering',
            agent: 'techlead',
            projectId: 'app',
            status: 'waiting_approval',
            source: 'user',
            createdAt: 1,
            branch: 'develop',
            approval: { reason: 'Branch "develop" is ready.', branch: 'develop', requestedAt: 1 },
            logs: [],
            sessions: [],
          },
        ],
      }),
    );
    store.load();
    const refused = await store.approve('legacy-develop');
    expect(refused.status).toBe('failed');
    expect(refused.error).toMatch(/default branch/i);
    expect(refused.approval).toBeUndefined();
    expect(refused.decision).toBeUndefined();
    expect(runner.pushes).toHaveLength(0);
  });

  it('finishes read-only tasks without waiting for approval and rejects dirty main', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const { store } = makeStore(repo, runner);
    const readOnly = store.create({ text: 'Explain the repo', dept: 'review', agent: 'reviewer' });
    await settle(store);
    expect(store.get(readOnly.id)!.status).toBe('done');

    runner.behavior = async () => {
      fs.writeFileSync(path.join(repo, 'dirty.txt'), 'oops\n');
      return { ok: true, output: 'Changed files' };
    };
    const dirty = store.create({ text: 'Change something', dept: 'engineering' });
    await settle(store);
    const t = store.get(dirty.id)!;
    expect(t.status).toBe('waiting_approval');
    expect(t.branch).toBeUndefined();
    expect(t.approval?.reason).toMatch(/uncommitted changes/);
    const done = await store.approve(dirty.id);
    expect(done.status).toBe('done');
    expect(runner.pushes).toHaveLength(0);
  });

  it('rejects and cancels tasks, and records failures', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const { store } = makeStore(repo, runner);
    runner.behavior = async () => {
      git(repo, ['checkout', '-b', 'fix/thing']);
      return { ok: true, output: 'Fixed' };
    };
    const task = store.create({ text: 'Fix it', dept: 'maintenance', agent: 'triage' });
    await settle(store);
    const rejected = store.reject(task.id);
    expect(rejected.status).toBe('rejected');
    expect(runner.pushes).toHaveLength(0);

    const queued = store.create({ text: 'Later', dept: 'devops', at: Date.now() + 60_000 });
    expect(queued.status).toBe('scheduled');
    expect(store.cancel(queued.id).status).toBe('cancelled');

    runner.behavior = async () => ({ ok: false, output: '', error: 'claude exploded' });
    const failing = store.create({ text: 'Break', dept: 'engineering' });
    await settle(store);
    const failed = store.get(failing.id)!;
    expect(failed.status).toBe('failed');
    expect(failed.error).toBe('claude exploded');
  });

  it('fails cleanly when no project is configured and persists tasks', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-store-'));
    tmpDirs.push(dir);
    const config: ResolvedConfig = { ...normalizeConfig({ projects: [] }), root: dir, brainPath: path.join(ROOT, 'brain') };
    const runner = makeRunner(dir);
    const store = new TaskStore({ config, agents: roster.agents, skills, brainPath: config.brainPath, tasksFile: path.join(dir, 'tasks.json'), runner });
    const task = store.create({ text: 'No project yet', dept: 'engineering' });
    await settle(store);
    expect(store.get(task.id)!.status).toBe('failed');
    expect(store.get(task.id)!.error).toMatch(/No project configured/);
    const reloaded = new TaskStore({ config, agents: roster.agents, skills, brainPath: config.brainPath, tasksFile: path.join(dir, 'tasks.json'), runner });
    reloaded.load();
    expect(reloaded.get(task.id)!.status).toBe('failed');
  });

  it('coalesces log persistence during a run and flushes pending logs on demand', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const { store, dir } = makeStore(repo, runner, { persistDebounceMs: 20 });
    const tasksFile = path.join(dir, 'data', 'tasks.json');
    runner.behavior = async (input) => {
      for (let i = 0; i < 20; i++) input.onLog({ t: Date.now(), kind: 'tool', text: `tool-${i}` });
      const midRun = fs.readFileSync(tasksFile, 'utf8');
      expect(midRun).not.toContain('tool-0');
      await new Promise((r) => setTimeout(r, 80));
      return { ok: true, output: '', sessionId: 'sess-burst' };
    };
    const task = store.create({ text: 'Burst logs', dept: 'engineering' });
    await settle(store);
    expect(JSON.parse(fs.readFileSync(tasksFile, 'utf8')).tasks[0].logs.filter((l: { text: string }) => l.text.startsWith('tool-'))).toHaveLength(20);
    expect(store.get(task.id)!.logs.filter((l) => l.text.startsWith('tool-'))).toHaveLength(20);

    const runner2 = makeRunner(repo);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    runner2.behavior = async (input) => {
      input.onLog({ t: Date.now(), kind: 'tool', text: 'coalesced-log' });
      await gate;
      return { ok: true, output: '' };
    };
    const second = makeStore(repo, runner2, { persistDebounceMs: 60_000 });
    const task2 = second.store.create({ text: 'Hold the gate', dept: 'engineering' });
    for (let i = 0; i < 100 && !second.store.get(task2.id)?.logs.some((l) => l.text === 'coalesced-log'); i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const pendingFile = path.join(second.dir, 'data', 'tasks.json');
    expect(fs.readFileSync(pendingFile, 'utf8')).not.toContain('coalesced-log');
    second.store.flush();
    expect(fs.readFileSync(pendingFile, 'utf8')).toContain('coalesced-log');
    release();
    await settle(second.store);
  });

  it('prunes the oldest finished tasks while keeping active and approval tasks', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const { store, dir } = makeStore(repo, runner, { maxFinishedTasks: 2 });
    const ids: string[] = [];
    for (const label of ['First', 'Second', 'Third']) {
      const task = store.create({ text: label, dept: 'engineering' });
      ids.push(task.id);
      await settle(store);
    }
    expect(store.list().map((t) => t.id).sort()).toEqual([ids[1]!, ids[2]!].sort());
    expect(store.get(ids[0]!)).toBeUndefined();
    const persisted = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'tasks.json'), 'utf8')) as { tasks: { id: string }[] };
    expect(persisted.tasks.map((t) => t.id).sort()).toEqual([ids[1]!, ids[2]!].sort());

    const config: ResolvedConfig = {
      ...normalizeConfig({ name: 'Prune Test', projects: [{ id: 'app', name: 'App', path: repo }] }),
      root: dir,
      brainPath: path.join(ROOT, 'brain'),
    };
    const tasksFile = path.join(dir, 'prune.json');
    const finished = Array.from({ length: 4 }, (_, i) => ({
      id: `done-${i}`,
      title: `Done ${i}`,
      text: 'x',
      dept: 'engineering',
      agent: 'techlead',
      projectId: 'app',
      status: 'done',
      source: 'user',
      createdAt: i + 1,
      finishedAt: i + 10,
      logs: [],
      sessions: [],
    }));
    fs.writeFileSync(
      tasksFile,
      JSON.stringify({
        tasks: [
          ...finished,
          { id: 'waiting', title: 'Wait', text: 'x', dept: 'engineering', agent: 'techlead', projectId: 'app', status: 'waiting_approval', source: 'user', createdAt: 1, logs: [], sessions: [] },
          { id: 'scheduled', title: 'Later', text: 'x', dept: 'engineering', agent: 'techlead', projectId: 'app', status: 'scheduled', source: 'user', createdAt: 1, at: Date.now() + 60_000, logs: [], sessions: [] },
        ],
      }),
    );
    const loaded = new TaskStore({ config, agents: roster.agents, skills, brainPath: config.brainPath, tasksFile, runner, maxFinishedTasks: 2 });
    loaded.load();
    loaded.resume();
    expect(loaded.list().map((t) => t.id).sort()).toEqual(['done-2', 'done-3', 'scheduled', 'waiting'].sort());
    const prunedFile = JSON.parse(fs.readFileSync(tasksFile, 'utf8')) as { tasks: { id: string }[] };
    expect(prunedFile.tasks.map((t) => t.id).sort()).toEqual(['done-2', 'done-3', 'scheduled', 'waiting'].sort());
  });

  it('runs a team task as lead plan, specialists and lead synthesis', async () => {
    const repo = makeRepo();
    const runner = makeRunner(repo);
    const outputs = ['Lead plan:\n1. reviewer: review the diff\n2. security: audit secrets', 'Review done.', 'Security done.', 'Final synthesis.'];
    runner.behavior = async () => {
      const out = outputs.shift() ?? 'Done';
      if (out === 'Review done.' || out === 'Security done.') {
        // specialists report without changing the repo
      }
      return { ok: true, output: out, costUsd: 0.01 };
    };
    const { store } = makeStore(repo, runner);
    const task = store.create({ text: 'Review the repo as a team', dept: 'review', team: true });
    await settle(store);
    const done = store.get(task.id)!;
    expect(runner.calls.map((c) => c.systemPrompt.match(/You are ([A-Z ]+) —/)![1])).toEqual(['REVIEW LEAD', 'REVIEWER', 'SECURITY', 'REVIEW LEAD']);
    expect(runner.calls[1]!.prompt).toContain('review the diff');
    expect(runner.calls[2]!.prompt).toContain('audit secrets');
    expect(done.output).toBe('Final synthesis.');
    expect(done.status).toBe('done');
  });
});
