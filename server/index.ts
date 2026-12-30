import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Agent, AgentStatus, DepartmentId, EffortId, OfficeState, Project, ProviderId, Routine, RoutineRunState, SkillSummary, WsMessage } from '../shared/types.ts';
import { isProviderId, isValidModelForProvider, normalizeModelForProvider } from '../shared/providers.ts';
import { normalizeDefaultBranch } from '../shared/project.ts';
import { loadConfig, readJson, resolveProjectPath, ROOT, slug, type ResolvedConfig } from './config.ts';
import { EFFORTS, loadRoster, validateRoster } from './roster.ts';
import { loadBrain, readBrainNote } from './brain.ts';
import { loadSkills, readSkillBody } from './skills.ts';
import { loadRoutines, nextRun, saveRoutines, validateRoutines } from './routines.ts';
import { TaskStore, type CreateTaskInput } from './tasks.ts';
import { ProviderRunner } from './runner.ts';
import { probeProviders } from './providers.ts';
import { LiveTracker } from './live.ts';
import { hooksInstalled } from './check.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const VITE_DEV_PORT = '5173';

/**
 * The server listens on localhost only, but any web page in the owner's browser can reach it.
 * Reject foreign Host headers (DNS rebinding) and foreign Origins (cross-site requests and
 * WebSockets). Local non-browser clients such as the hook script send no Origin.
 */
export function isTrustedRequest(req: Pick<http.IncomingMessage, 'headers' | 'socket'>): boolean {
  const { host, origin } = req.headers;
  try {
    if (!host || !LOCAL_HOSTS.has(new URL(`http://${host}`).hostname)) return false;
    if (origin === undefined) return true;
    const from = new URL(origin);
    const port = String(req.socket.localPort ?? '');
    return LOCAL_HOSTS.has(from.hostname) && (from.port === port || from.port === VITE_DEV_PORT);
  } catch {
    return false;
  }
}

function readOwnerRules(root: string): string {
  const dir = path.join(root, 'brain', 'Agents Office', 'feedback');
  try {
    if (!fs.existsSync(dir)) return '';
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim())
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 3000);
  } catch {
    return '';
  }
}

export interface OfficeRuntime {
  config: ResolvedConfig;
  agents: Agent[];
  roster: { agents: Agent[]; problems: string[] };
  providers: ReturnType<typeof probeProviders>;
  recheckProviders: () => ReturnType<typeof probeProviders>;
  skills: SkillSummary[];
  tasks: TaskStore;
  live: LiveTracker;
  snapshot: () => OfficeState;
  broadcast: () => void;
  addClient: (ws: WebSocket) => void;
  removeClient: (ws: WebSocket) => void;
  saveRoutines: (next: Routine[]) => void;
  close: () => void;
}

export function createOffice(root: string = ROOT): OfficeRuntime {
  const config = loadConfig(root);
  const roster = loadRoster(root, config.brainPath);
  const agents = roster.agents;
  const skills = loadSkills(config.brainPath, agents, root);
  const brain = loadBrain(config.brainPath);
  const live = new LiveTracker();
  const agentStatus: Record<string, AgentStatus> = {};
  let providers = probeProviders();
  const routineStateFile = path.join(root, 'data', 'routines.json');
  const routineState: Record<string, RoutineRunState> = readJson<{ state?: Record<string, RoutineRunState> }>(routineStateFile, { state: {} }).state ?? {};
  let routines: Routine[] = loadRoutines(root).routines;

  const clients = new Set<WebSocket>();
  let broadcastTimer: NodeJS.Timeout | null = null;
  let persistTimer: NodeJS.Timeout | null = null;

  const snapshot = (): OfficeState => {
    const { root: _root, brainPath: _brainPath, ...publicConfig } = config;
    return {
      config: publicConfig,
      providers,
      roster: { agents, problems: roster.problems },
      tasks: tasks.list(),
      routines,
      routineState,
      agentStatus,
      liveSessions: live.list(),
      skills,
      brain,
      hooksInstalled: hooksInstalled(),
      now: Date.now(),
    };
  };

  const broadcast = (): void => {
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      const data = JSON.stringify({ type: 'state', state: snapshot() } satisfies WsMessage);
      for (const ws of clients) {
        if (ws.readyState === ws.OPEN) ws.send(data);
      }
    }, 40);
  };

  const persistRoutineState = (): void => {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      try {
        fs.mkdirSync(path.dirname(routineStateFile), { recursive: true });
        fs.writeFileSync(routineStateFile, JSON.stringify({ state: routineState }, null, 2), 'utf8');
      } catch {
        /* best effort */
      }
    }, 200);
  };

  const runner = new ProviderRunner();
  const tasks = new TaskStore({
    config,
    agents,
    skills,
    brainPath: config.brainPath,
    tasksFile: path.join(root, 'data', 'tasks.json'),
    runner,
    live,
    onChange: broadcast,
    onAgentStatus: (status) => {
      agentStatus[status.id] = status;
      broadcast();
    },
    ownerRules: () => readOwnerRules(root),
  });
  tasks.load();

  const scheduleNext = (routine: Routine): void => {
    routineState[routine.id] = {
      ...routineState[routine.id],
      nextRun: nextRun(routine.when, new Date(Date.now() + 500))?.getTime(),
    };
    persistRoutineState();
  };

  const fireRoutine = (routine: Routine): void => {
    try {
      const task = tasks.create({
        text: routine.text,
        dept: routine.dept,
        agent: routine.agent,
        title: routine.title,
        source: 'routine',
        routineId: routine.id,
        ...(routine.team ? { team: true } : {}),
        ...(routine.needsOk !== undefined ? { needsOk: routine.needsOk } : {}),
        ...(routine.provider ? { provider: routine.provider } : {}),
        ...(routine.model !== undefined ? { model: routine.model } : {}),
        ...(routine.projectId ? { projectId: routine.projectId } : {}),
      });
      routineState[routine.id] = { lastRun: Date.now(), lastTaskId: task.id, nextRun: nextRun(routine.when, new Date(Date.now() + 500))?.getTime() };
    } catch (e) {
      console.error(`Routine "${routine.id}" could not create a task:`, e instanceof Error ? e.message : e);
      scheduleNext(routine);
    }
    persistRoutineState();
    broadcast();
  };

  const refreshRoutines = (): void => {
    const previous = new Map(routines.map((r) => [r.id, r]));
    // Throws on a half-saved file, keeping the routines already loaded.
    JSON.parse(fs.readFileSync(path.join(root, 'routines.json'), 'utf8'));
    routines = loadRoutines(root).routines;
    for (const id of Object.keys(routineState)) {
      if (!routines.some((r) => r.id === id)) delete routineState[id];
    }
    for (const r of routines) {
      // An edited or just-resumed routine must not fire at the time computed for its old self.
      const before = previous.get(r.id);
      const stale = before !== undefined && (before.paused !== r.paused || JSON.stringify(before.when) !== JSON.stringify(r.when));
      if (stale || !routineState[r.id]?.nextRun) scheduleNext(r);
    }
    persistRoutineState();
  };

  const schedulerTick = (): void => {
    const now = Date.now();
    tasks.tick();
    if (!config.routines.enabled) return;
    for (const routine of routines) {
      if (routine.paused) continue;
      const state = routineState[routine.id];
      if (!state || state.nextRun === undefined) {
        scheduleNext(routine);
        continue;
      }
      if (state.nextRun <= now) fireRoutine(routine);
    }
  };

  // Re-read routines.json every 20 seconds so edits land without a restart.
  const routinesFile = path.join(root, 'routines.json');
  let routinesMtime = fs.existsSync(routinesFile) ? fs.statSync(routinesFile).mtimeMs : 0;
  const reloadRoutinesIfChanged = (): void => {
    try {
      const mtime = fs.statSync(routinesFile).mtimeMs;
      if (mtime === routinesMtime) return;
      routinesMtime = mtime;
      refreshRoutines();
      broadcast();
    } catch {
      /* keep previous routines on a broken file */
    }
  };

  const interval = setInterval(() => {
    reloadRoutinesIfChanged();
    schedulerTick();
  }, 10_000);
  interval.unref();

  const runtime: OfficeRuntime = {
    config,
    agents,
    roster,
    get providers() {
      return providers;
    },
    recheckProviders: () => {
      providers = probeProviders();
      broadcast();
      return providers;
    },
    skills,
    tasks,
    live,
    snapshot,
    broadcast,
    addClient: (ws) => {
      clients.add(ws);
      ws.on('close', () => clients.delete(ws));
      ws.on('error', () => clients.delete(ws));
    },
    removeClient: (ws) => clients.delete(ws),
    saveRoutines: (next) => {
      saveRoutines(root, next);
      routinesMtime = fs.statSync(routinesFile).mtimeMs;
      refreshRoutines();
      broadcast();
    },
    close: () => {
      tasks.flush();
      runner.stopAll();
      clearInterval(interval);
      if (broadcastTimer) clearTimeout(broadcastTimer);
      if (persistTimer) clearTimeout(persistTimer);
      for (const ws of clients) ws.terminate();
    },
  };
  return runtime;
}

function readBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Request body too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}

function serveStatic(root: string, pathname: string, res: http.ServerResponse, headOnly: boolean): boolean {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(dist)) return false;
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let file = path.resolve(dist, rel);
  if (!file.startsWith(dist + path.sep) && file !== dist) return false;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  if (!fs.existsSync(file)) return false;
  const ext = path.extname(file).toLowerCase();
  const relFile = path.relative(dist, file).split(path.sep).join('/');
  const headers = {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    'content-length': String(fs.statSync(file).size),
    'cache-control': relFile.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  res.writeHead(200, headers);
  if (headOnly) res.end();
  else fs.createReadStream(file).pipe(res);
  return true;
}

export function startServer(root: string = ROOT): http.Server {
  const office = createOffice(root);
  const { config } = office;
  const localConfigFile = path.join(root, 'office.config.local.json');

  const saveLocalProjects = (projects: Project[]): void => {
    const existing = readJson<Record<string, unknown>>(localConfigFile, {});
    existing.projects = projects;
    fs.writeFileSync(localConfigFile, JSON.stringify(existing, null, 2) + '\n', 'utf8');
  };

  const server = http.createServer(async (req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      return sendJson(res, 400, { error: 'Bad request.' });
    }
    if (!isTrustedRequest(req)) return sendJson(res, 403, { error: 'Requests are only accepted from the office itself.' });
    const pathname = url.pathname;
    const method = req.method ?? 'GET';
    try {
      if (pathname === '/api/health') return sendJson(res, 200, { ok: true, name: config.name });
      if (pathname === '/api/state') return sendJson(res, 200, office.snapshot());
      if (pathname === '/api/hooks/status') return sendJson(res, 200, { installed: hooksInstalled() });
      if (pathname === '/api/hooks/event' && method === 'POST') {
        const body = (await readBody(req)) as Record<string, unknown>;
        const changed = office.live.apply(body);
        if (changed) office.broadcast();
        return sendJson(res, 200, { ok: true, changed });
      }
      if (pathname === '/api/brain/note' && method === 'GET') {
        const id = url.searchParams.get('id') ?? '';
        const text = readBrainNote(config.brainPath, id);
        if (text === null) return sendJson(res, 404, { error: 'Note not found.' });
        return sendJson(res, 200, { id, text });
      }
      if (pathname === '/api/skills/body' && method === 'GET') {
        const name = url.searchParams.get('name') ?? '';
        const skill = office.skills.find((s) => s.name === name);
        if (!skill) return sendJson(res, 404, { error: 'Skill not found.' });
        return sendJson(res, 200, { name, body: readSkillBody(skill) });
      }

      if (pathname === '/api/tasks' && method === 'POST') {
        const body = (await readBody(req)) as Partial<CreateTaskInput>;
        const task = office.tasks.create({
          text: String(body.text ?? ''),
          dept: body.dept as DepartmentId,
          ...(body.agent ? { agent: String(body.agent) } : {}),
          ...(body.projectId ? { projectId: String(body.projectId) } : {}),
          ...(body.team ? { team: true } : {}),
          ...(typeof body.at === 'number' ? { at: body.at } : {}),
          source: 'user',
          ...(body.title ? { title: String(body.title) } : {}),
          ...(body.provider ? { provider: body.provider } : {}),
          ...(body.model ? { model: body.model } : {}),
        });
        return sendJson(res, 201, { task });
      }
      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/(approve|reject|cancel)$/);
      if (taskMatch && method === 'POST') {
        const id = decodeURIComponent(taskMatch[1]!);
        const action = taskMatch[2]!;
        const task = action === 'approve' ? await office.tasks.approve(id) : action === 'reject' ? office.tasks.reject(id) : office.tasks.cancel(id);
        return sendJson(res, 200, { task });
      }

      if (pathname === '/api/chat' && method === 'POST') {
        const body = (await readBody(req)) as { text?: string; projectId?: string };
        const task = office.tasks.create({
          text: String(body.text ?? ''),
          dept: 'engineering',
          agent: 'techlead',
          source: 'chat',
          ...(body.projectId ? { projectId: body.projectId } : {}),
        });
        return sendJson(res, 201, { task });
      }

      if (pathname === '/api/routines' && method === 'POST') {
        const body = (await readBody(req)) as { routines?: Routine[] };
        const next = Array.isArray(body.routines) ? body.routines : [];
        const problems = validateRoutines(next, office.agents);
        for (const r of next) {
          if (r.projectId && !config.projects.some((p) => p.id === r.projectId)) {
            problems.push(`Routine "${r.id}" names unknown project "${r.projectId}".`);
          }
        }
        if (problems.length) return sendJson(res, 400, { error: problems.join(' ') });
        office.saveRoutines(next);
        return sendJson(res, 200, { ok: true });
      }
      const routineMatch = pathname.match(/^\/api\/routines\/([^/]+)\/(run|toggle)$/);
      if (routineMatch && method === 'POST') {
        const id = decodeURIComponent(routineMatch[1]!);
        const action = routineMatch[2]!;
        const { routines } = loadRoutines(root);
        const routine = routines.find((r) => r.id === id);
        if (!routine) return sendJson(res, 404, { error: 'Routine not found.' });
        if (action === 'toggle') {
          routine.paused = !routine.paused;
          office.saveRoutines(routines);
          return sendJson(res, 200, { ok: true });
        }
        const task = office.tasks.create({
          text: routine.text,
          dept: routine.dept,
          agent: routine.agent,
          title: routine.title,
          source: 'routine',
          routineId: routine.id,
          ...(routine.team ? { team: true } : {}),
          ...(routine.needsOk !== undefined ? { needsOk: routine.needsOk } : {}),
          ...(routine.provider ? { provider: routine.provider } : {}),
          ...(routine.model !== undefined ? { model: routine.model } : {}),
          ...(routine.projectId ? { projectId: routine.projectId } : {}),
        });
        return sendJson(res, 201, { task });
      }

      if (pathname === '/api/providers/recheck' && method === 'POST') {
        const providers = office.recheckProviders();
        return sendJson(res, 200, { providers });
      }
      if (pathname === '/api/providers/default' && method === 'POST') {
        const body = (await readBody(req)) as { provider?: unknown; model?: unknown };
        if (!isProviderId(body.provider)) return sendJson(res, 400, { error: 'Unknown provider.' });
        const provider: ProviderId = body.provider;
        let model = normalizeModelForProvider(provider, undefined);
        if (body.model !== undefined && body.model !== null) {
          if (!isValidModelForProvider(provider, body.model)) return sendJson(res, 400, { error: `Invalid model for ${provider}.` });
          model = provider === 'claude' ? normalizeModelForProvider(provider, body.model) : body.model.trim();
        }
        config.provider = provider;
        config.model = model;
        const existing = readJson<Record<string, unknown>>(localConfigFile, {});
        existing.provider = provider;
        existing.model = model;
        fs.writeFileSync(localConfigFile, JSON.stringify(existing, null, 2) + '\n', 'utf8');
        office.broadcast();
        return sendJson(res, 200, { provider, model });
      }
      const agentMatch = pathname.match(/^\/api\/agents\/([^/]+)$/);
      if (agentMatch && method === 'POST') {
        const id = decodeURIComponent(agentMatch[1]!);
        const agent = office.agents.find((a) => a.id === id);
        if (!agent) return sendJson(res, 404, { error: 'Agent not found.' });
        const body = (await readBody(req)) as Record<string, unknown>;
        const patch: Partial<Agent> = {};
        for (const key of ['name', 'role', 'does'] as const) {
          if (body[key] === undefined) continue;
          if (typeof body[key] !== 'string' || !(body[key] as string).trim()) return sendJson(res, 400, { error: `${key} must be a non-empty string.` });
          patch[key] = (body[key] as string).trim();
        }
        if (body.tools !== undefined) {
          if (!Array.isArray(body.tools) || body.tools.some((t) => typeof t !== 'string')) return sendJson(res, 400, { error: 'tools must be a list of strings.' });
          patch.tools = body.tools as string[];
        }
        if (body.brief !== undefined) {
          if (typeof body.brief !== 'string' && !(Array.isArray(body.brief) && body.brief.every((b) => typeof b === 'string'))) return sendJson(res, 400, { error: 'brief must be text.' });
          patch.brief = body.brief as string | string[];
        }
        let nextProvider: ProviderId = agent.provider ?? 'claude';
        if (body.provider !== undefined) {
          if (!isProviderId(body.provider)) return sendJson(res, 400, { error: 'Unknown provider.' });
          nextProvider = body.provider;
          patch.provider = nextProvider;
        }
        if (body.model !== undefined) {
          if (typeof body.model !== 'string') return sendJson(res, 400, { error: 'model must be a string.' });
          const trimmed = body.model.trim();
          if (trimmed && !isValidModelForProvider(nextProvider, trimmed)) return sendJson(res, 400, { error: `Invalid model for ${nextProvider}.` });
          patch.model = trimmed;
        } else if (patch.provider && agent.model && !isValidModelForProvider(nextProvider, agent.model)) {
          patch.model = '';
        }
        if (body.effort !== undefined) {
          if (body.effort !== '' && !EFFORTS.includes(body.effort as EffortId)) return sendJson(res, 400, { error: 'Invalid effort.' });
          patch.effort = (body.effort || undefined) as EffortId | undefined;
        }
        Object.assign(agent, patch);
        if (patch.model === '') delete agent.model;
        if (patch.effort === undefined && 'effort' in body) delete agent.effort;
        const agentsFile = path.join(root, 'office.agents.local.json');
        const existing = readJson<{ agents?: Partial<Agent>[] }>(agentsFile, { agents: [] });
        const list = Array.isArray(existing.agents) ? existing.agents : [];
        const idx = list.findIndex((a) => a?.id === id);
        const entry = { id, ...patch };
        const merged: Partial<Agent> = idx >= 0 ? { ...list[idx], ...entry } : entry;
        // `model: ""` stays on disk: the roster overlay reads it as "clear the inherited model".
        if (patch.effort === undefined && 'effort' in body) delete merged.effort;
        if (idx >= 0) list[idx] = merged;
        else list.push(merged);
        fs.writeFileSync(agentsFile, JSON.stringify({ ...existing, agents: list }, null, 2) + '\n', 'utf8');
        office.roster.problems.splice(0, office.roster.problems.length, ...validateRoster(office.agents));
        office.broadcast();
        return sendJson(res, 200, { agent });
      }
      if (pathname === '/api/projects' && method === 'POST') {
        const body = (await readBody(req)) as Partial<Project>;
        const name = String(body.name ?? '').trim();
        const projectPath = String(body.path ?? '').trim();
        if (!name) return sendJson(res, 400, { error: 'Project name is required.' });
        if (!projectPath) return sendJson(res, 400, { error: 'Project path is required.' });
        const branchResult = normalizeDefaultBranch(body.defaultBranch);
        if (!branchResult.ok) return sendJson(res, 400, { error: branchResult.error });
        const defaultBranch = branchResult.value;
        const abs = path.isAbsolute(projectPath) ? projectPath : path.resolve(root, projectPath);
        if (!fs.existsSync(abs)) return sendJson(res, 400, { error: `Folder does not exist: ${abs}` });
        if (!fs.existsSync(path.join(abs, '.git'))) return sendJson(res, 400, { error: `Folder is not a git repository: ${abs}` });
        const id = slug(String(body.id || name));
        if (config.projects.some((p) => p.id === id)) return sendJson(res, 400, { error: `A project with id "${id}" already exists.` });
        const project: Project = { id, name, path: projectPath, ...(defaultBranch ? { defaultBranch } : {}) };
        config.projects.push(project);
        saveLocalProjects(config.projects);
        office.broadcast();
        return sendJson(res, 201, { project, resolvedPath: resolveProjectPath(config, project) });
      }
      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (projectMatch && method === 'PATCH') {
        const id = decodeURIComponent(projectMatch[1]!);
        const project = config.projects.find((p) => p.id === id);
        if (!project) return sendJson(res, 404, { error: 'Project not found.' });
        const body = (await readBody(req)) as Partial<Project>;
        let name = project.name;
        if (body.name !== undefined) {
          if (typeof body.name !== 'string' || !body.name.trim()) return sendJson(res, 400, { error: 'Project name is required.' });
          name = body.name.trim();
        }
        let projectPath = project.path;
        if (body.path !== undefined) {
          if (typeof body.path !== 'string' || !body.path.trim()) return sendJson(res, 400, { error: 'Project path is required.' });
          projectPath = body.path.trim();
          const abs = path.isAbsolute(projectPath) ? projectPath : path.resolve(root, projectPath);
          if (!fs.existsSync(abs)) return sendJson(res, 400, { error: `Folder does not exist: ${abs}` });
          if (!fs.existsSync(path.join(abs, '.git'))) return sendJson(res, 400, { error: `Folder is not a git repository: ${abs}` });
        }
        let defaultBranch = project.defaultBranch;
        if ('defaultBranch' in body) {
          const branchResult = normalizeDefaultBranch(body.defaultBranch);
          if (!branchResult.ok) return sendJson(res, 400, { error: branchResult.error });
          defaultBranch = branchResult.value;
        }
        const updated: Project = {
          id: project.id,
          name,
          path: projectPath,
          ...(defaultBranch ? { defaultBranch } : {}),
        };
        Object.assign(project, updated);
        if (!defaultBranch) delete project.defaultBranch;
        saveLocalProjects(config.projects);
        office.broadcast();
        return sendJson(res, 200, { project: updated, resolvedPath: resolveProjectPath(config, project) });
      }
      if (projectMatch && method === 'DELETE') {
        const id = decodeURIComponent(projectMatch[1]!);
        const idx = config.projects.findIndex((p) => p.id === id);
        if (idx < 0) return sendJson(res, 404, { error: 'Project not found.' });
        config.projects.splice(idx, 1);
        saveLocalProjects(config.projects);
        office.broadcast();
        return sendJson(res, 200, { ok: true });
      }

      if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found.' });
      if ((method === 'GET' || method === 'HEAD') && serveStatic(root, pathname, res, method === 'HEAD')) return;
      const fallback = 'Coding Agents Office API is running. Build the UI with `npm run build` or run `npm run dev`.';
      res.writeHead(200, {
        'content-type': 'text/plain; charset=utf-8',
        'content-length': String(Buffer.byteLength(fallback)),
        'cache-control': 'no-store',
      });
      res.end(method === 'HEAD' ? undefined : fallback);
    } catch (e) {
      sendJson(res, 400, { error: e instanceof Error ? e.message : String(e) });
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (!isTrustedRequest(req) || req.url?.split('?')[0] !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  wss.on('connection', (ws) => {
    office.addClient(ws);
    ws.send(JSON.stringify({ type: 'state', state: office.snapshot() } satisfies WsMessage));
  });

  // Push periodic refreshes so live session timestamps and ended sessions age out.
  const refresh = setInterval(() => office.broadcast(), 5_000);
  refresh.unref();

  server.on('close', () => {
    clearInterval(refresh);
    wss.close();
    office.close();
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`Port ${config.port} is already in use, probably by an office that is still running.`);
    console.error(`Stop it (find it with: ss -ltnp | grep ${config.port}) and run npm start again.`);
    process.exit(1);
  });

  server.listen(config.port, '127.0.0.1', () => {
    // Only after the port is ours: a second copy must not touch the first one's queue.
    office.tasks.resume();
    console.log(`${config.name} listening on http://127.0.0.1:${config.port}`);
    console.log(`  roster: ${office.agents.length} seats · skills: ${office.skills.length} · projects: ${config.projects.length} · default ${config.provider}${config.model ? ` · ${config.model}` : ''}`);
    if (config.projects.length === 0) console.log('  no projects yet — add a git repository under the Projects tab.');
  });
  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const server = startServer(ROOT);
  // Agents run in their own process groups, so Ctrl+C no longer reaches them by itself.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.once(signal, () => {
      // `close()` emits asynchronously, too late before exit; emit now so agents are stopped.
      server.emit('close');
      process.exit(0);
    });
  }
}
