import type { HookEventPayload, LiveSession, LiveSessionStatus, LiveToolUse, ProviderId } from '../shared/types.ts';
import path from 'node:path';

const MAX_TOOLS = 40;
const ENDED_KEEP_MS = 10 * 60_000;

export interface SessionPatch {
  sessionId: string;
  project: string;
  cwd: string;
  status: LiveSessionStatus;
  currentTool?: string;
  lastPrompt?: string;
  model?: string;
  toolUse?: { name: string; ok: boolean };
  started?: boolean;
  source: 'terminal';
  provider?: ProviderId;
}

function basename(p: string): string {
  return path.basename(p.replace(/[/\\]+$/, '')) || p;
}

function cleanString(v: unknown, max: number): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
}

/** Pure mapping: one Claude Code hook payload → session patch, or null when it is not for us. */
export function mapHookEvent(payload: HookEventPayload): SessionPatch | null {
  const event = cleanString(payload.hook_event_name, 60);
  const sessionId = cleanString(payload.session_id, 120);
  if (!event || !sessionId) return null;
  const cwd = cleanString(payload.cwd, 500) ?? '';
  const base: SessionPatch = {
    sessionId,
    project: cwd ? basename(cwd) : 'unknown',
    cwd,
    status: 'idle',
    source: 'terminal',
    provider: 'claude',
  };
  const model = cleanString(payload.model, 80);
  if (model) base.model = model;

  switch (event) {
    case 'SessionStart':
      return { ...base, status: 'idle', started: true };
    case 'UserPromptSubmit': {
      const prompt = cleanString(payload.prompt, 500);
      return { ...base, status: 'working', ...(prompt ? { lastPrompt: prompt } : {}) };
    }
    case 'PreToolUse': {
      const tool = cleanString(payload.tool_name, 80);
      return { ...base, status: 'working', ...(tool ? { currentTool: tool } : {}) };
    }
    case 'PostToolUse': {
      const tool = cleanString(payload.tool_name, 80);
      return { ...base, status: 'working', ...(tool ? { toolUse: { name: tool, ok: true } } : {}) };
    }
    case 'PostToolUseFailure': {
      const tool = cleanString(payload.tool_name, 80);
      return { ...base, status: 'working', ...(tool ? { toolUse: { name: tool, ok: false } } : {}) };
    }
    case 'Stop':
    case 'StopFailure':
    case 'TeammateIdle':
      return { ...base, status: 'idle' };
    case 'PermissionRequest':
    case 'Notification':
      return { ...base, status: 'waiting' };
    case 'PermissionDenied':
    case 'SubagentStart':
    case 'SubagentStop':
    case 'PreCompact':
    case 'PostCompact':
    case 'TaskCreated':
    case 'TaskCompleted':
      return { ...base, status: 'working' };
    case 'SessionEnd':
      return { ...base, status: 'ended' };
    default:
      return null;
  }
}

/** In-memory registry of live Claude Code sessions fed by hooks (and by office runs). */
export class LiveTracker {
  private readonly sessions = new Map<string, LiveSession>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  apply(payload: HookEventPayload): boolean {
    const patch = mapHookEvent(payload);
    if (!patch) return false;
    const t = this.now();
    const existing = this.sessions.get(patch.sessionId);
    if (existing && existing.status === 'ended' && patch.status !== 'ended') {
      return false;
    }
    const session: LiveSession = existing ?? {
      sessionId: patch.sessionId,
      project: patch.project,
      cwd: patch.cwd,
      status: patch.status,
      startedAt: t,
      updatedAt: t,
      toolsUsed: [],
      source: 'terminal',
    };
    if (patch.project && patch.project !== 'unknown') session.project = patch.project;
    if (patch.cwd) session.cwd = patch.cwd;
    session.status = patch.status;
    if (patch.model) session.model = patch.model;
    if (patch.provider && !existing) session.provider = patch.provider;
    if (patch.lastPrompt !== undefined) {
      session.lastPrompt = patch.lastPrompt;
      session.currentTool = undefined;
    }
    if (patch.currentTool !== undefined) session.currentTool = patch.currentTool;
    if (patch.status === 'idle' || patch.status === 'ended') session.currentTool = undefined;
    if (patch.toolUse) {
      const use: LiveToolUse = { ...patch.toolUse, at: t };
      session.toolsUsed = [...session.toolsUsed, use].slice(-MAX_TOOLS);
      session.currentTool = undefined;
    }
    session.updatedAt = t;
    this.sessions.set(session.sessionId, session);
    this.prune();
    return true;
  }

  /** Registers office-launched runs so they show up alongside terminal sessions. */
  trackOfficeSession(sessionId: string, project: string, cwd: string, model?: string, provider?: ProviderId): void {
    const t = this.now();
    this.sessions.set(sessionId, {
      sessionId,
      project,
      cwd,
      status: 'working',
      ...(model ? { model } : {}),
      ...(provider ? { provider } : {}),
      startedAt: t,
      updatedAt: t,
      toolsUsed: [],
      source: 'office',
    });
    this.prune();
  }

  finishOfficeSession(sessionId: string): void {
    const s = this.sessions.get(sessionId);
    if (!s || s.source !== 'office') return;
    s.status = 'ended';
    s.updatedAt = this.now();
  }

  list(): LiveSession[] {
    this.prune();
    return [...this.sessions.values()]
      .filter((s) => !(s.status === 'ended' && s.source === 'terminal' && this.now() - s.updatedAt > ENDED_KEEP_MS))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  private prune(): void {
    if (this.sessions.size <= 60) return;
    const sorted = [...this.sessions.values()].sort((a, b) => a.updatedAt - b.updatedAt);
    for (const s of sorted.slice(0, this.sessions.size - 60)) this.sessions.delete(s.sessionId);
  }
}
