import { spawn, spawnSync } from 'node:child_process';
import type { TaskLogEntry } from '../shared/types.ts';

/** Tools the office grants to a coding agent. Push, PR, merge and deploy are deliberately absent. */
export const ALLOWED_TOOLS = [
  'Read',
  'Write',
  'Edit',
  'MultiEdit',
  'Glob',
  'Grep',
  'LS',
  'TodoWrite',
  'Bash(git status:*)',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(git add:*)',
  'Bash(git commit:*)',
  'Bash(git checkout:*)',
  'Bash(git switch:*)',
  'Bash(git branch:*)',
  'Bash(git stash:*)',
  'Bash(git restore:*)',
  'Bash(npm test:*)',
  'Bash(npm run:*)',
  'Bash(npm install:*)',
  'Bash(npm ci:*)',
  'Bash(npm audit:*)',
  'Bash(npx:*)',
  'Bash(pnpm:*)',
  'Bash(yarn:*)',
  'Bash(bun:*)',
  'Bash(node:*)',
  'Bash(tsc:*)',
  'Bash(tsx:*)',
  'Bash(vitest:*)',
  'Bash(jest:*)',
  'Bash(pytest:*)',
  'Bash(python:*)',
  'Bash(python3:*)',
  'Bash(go:*)',
  'Bash(cargo:*)',
  'Bash(make:*)',
  'Bash(ls:*)',
  'Bash(cat:*)',
  'Bash(rg:*)',
  'Bash(find:*)',
  'Bash(echo:*)',
  'Bash(gh pr list:*)',
  'Bash(gh pr view:*)',
  'Bash(gh pr diff:*)',
  'Bash(gh pr checks:*)',
  'Bash(gh issue list:*)',
  'Bash(gh issue view:*)',
  'Bash(gh run list:*)',
  'Bash(gh run view:*)',
];

export interface AgentRunInput {
  prompt: string;
  systemPrompt: string;
  cwd: string;
  brainDir: string;
  model: string;
  timeoutMs: number;
  onLog: (entry: TaskLogEntry) => void;
  onSession?: (sessionId: string) => void;
  env?: NodeJS.ProcessEnv;
}

export interface RunResult {
  ok: boolean;
  output: string;
  costUsd?: number;
  sessionId?: string;
  error?: string;
}

export interface PushInput {
  cwd: string;
  branch: string;
  openPr: boolean;
}

export interface PushResult {
  ok: boolean;
  prUrl?: string;
  error?: string;
}

export interface Runner {
  runAgent(input: AgentRunInput): Promise<RunResult>;
  pushAndOpenPR(input: PushInput): Promise<PushResult>;
}

export interface ParsedStreamLine {
  logs: { kind: TaskLogEntry['kind']; text: string }[];
  sessionId?: string;
  result?: { ok: boolean; output: string; costUsd?: number };
}

export function summarizeToolInput(name: string, input: unknown): string {
  if (!input || typeof input !== 'object') return name;
  const obj = input as Record<string, unknown>;
  const pick = (key: string): string | undefined => (typeof obj[key] === 'string' ? (obj[key] as string) : undefined);
  const file = pick('file_path') ?? pick('path') ?? pick('pattern');
  if (name === 'Bash') return `${name}: ${(pick('command') ?? '').slice(0, 160)}`;
  if (file) return `${name}: ${file}`;
  if (name === 'Grep' && pick('pattern')) return `Grep: ${pick('pattern')}`;
  return name;
}

/** Parses one line of `claude -p --output-format stream-json --verbose` output. */
export function parseStreamLine(line: string): ParsedStreamLine | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return null;
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return null;
  }
  const logs: ParsedStreamLine['logs'] = [];
  const sessionId = typeof msg.session_id === 'string' ? msg.session_id : undefined;
  if (msg.type === 'assistant') {
    const message = msg.message as { content?: unknown } | undefined;
    const content = Array.isArray(message?.content) ? message.content : [];
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as Record<string, unknown>;
      if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        logs.push({ kind: 'text', text: b.text.trim() });
      } else if (b.type === 'tool_use' && typeof b.name === 'string') {
        logs.push({ kind: 'tool', text: summarizeToolInput(b.name, b.input) });
      }
    }
    return { logs, ...(sessionId ? { sessionId } : {}) };
  }
  if (msg.type === 'result') {
    const output = typeof msg.result === 'string' ? msg.result : '';
    const isError = msg.is_error === true || (typeof msg.subtype === 'string' && msg.subtype !== 'success');
    const costUsd = typeof msg.total_cost_usd === 'number' ? msg.total_cost_usd : undefined;
    return {
      logs: output ? [{ kind: isError ? 'error' : 'result', text: output }] : [],
      ...(sessionId ? { sessionId } : {}),
      result: { ok: !isError, output, ...(costUsd !== undefined ? { costUsd } : {}) },
    };
  }
  return { logs, ...(sessionId ? { sessionId } : {}) };
}

export function claudeArgs(input: Pick<AgentRunInput, 'systemPrompt' | 'brainDir' | 'model'>): string[] {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--model',
    input.model,
    '--permission-mode',
    'acceptEdits',
    '--add-dir',
    input.brainDir,
    '--append-system-prompt',
    input.systemPrompt,
    '--allowedTools',
    ...ALLOWED_TOOLS,
  ];
  return args;
}

/** Runs one agent with the local Claude Code CLI (`claude -p`, the owner's Claude login). */
export class ClaudeRunner implements Runner {
  constructor(private readonly bin: string = process.env.CO_BIN || 'claude') {}

  runAgent(input: AgentRunInput): Promise<RunResult> {
    return new Promise((resolve) => {
      const args = claudeArgs(input);
      let child;
      try {
        child = spawn(this.bin, args, {
          cwd: input.cwd,
          env: { ...process.env, ...input.env, CO_OFFICE_RUN: '1' },
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (e) {
        resolve({ ok: false, output: '', error: e instanceof Error ? e.message : String(e) });
        return;
      }
      let buffer = '';
      let stderr = '';
      let final: RunResult | null = null;
      let sessionId: string | undefined;
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 3000).unref();
      }, Math.max(10_000, input.timeoutMs));

      const handleLine = (line: string): void => {
        const parsed = parseStreamLine(line);
        if (!parsed) return;
        if (parsed.sessionId && parsed.sessionId !== sessionId) {
          sessionId = parsed.sessionId;
          input.onSession?.(sessionId);
        }
        for (const log of parsed.logs) input.onLog({ t: Date.now(), kind: log.kind, text: log.text });
        if (parsed.result) {
          final = { ok: parsed.result.ok, output: parsed.result.output, ...(parsed.result.costUsd !== undefined ? { costUsd: parsed.result.costUsd } : {}), ...(sessionId ? { sessionId } : {}) };
        }
      };

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        buffer += chunk;
        let idx: number;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          handleLine(line);
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });
      child.on('error', (err: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        const error = err.code === 'ENOENT' ? 'Claude Code is not installed (claude not found on PATH).' : err.message;
        resolve({ ok: false, output: '', error });
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (buffer.trim()) handleLine(buffer.trim());
        if (timedOut) {
          resolve({ ok: false, output: final?.output ?? '', error: `Agent timed out after ${Math.round(input.timeoutMs / 1000)}s.` });
          return;
        }
        const done = final as RunResult | null;
        if (done) {
          if (code !== 0 && done.ok) resolve({ ok: false, output: done.output, error: stderr.trim().slice(0, 400) || `claude exited ${code}` });
          else resolve(done);
          return;
        }
        resolve({
          ok: code === 0,
          output: '',
          error: code === 0 ? 'Agent finished without a result.' : stderr.trim().slice(0, 500) || `claude exited ${code}`,
          ...(sessionId ? { sessionId } : {}),
        });
      });
      child.stdin.on('error', () => {});
      child.stdin.end(input.prompt);
    });
  }

  async pushAndOpenPR(input: PushInput): Promise<PushResult> {
    const push = spawnSync('git', ['push', '-u', 'origin', input.branch], { cwd: input.cwd, encoding: 'utf8', timeout: 60_000 });
    if (push.status !== 0) {
      return { ok: false, error: (push.stderr || push.stdout || 'git push failed').trim().slice(0, 500) };
    }
    if (!input.openPr) return { ok: true };
    const pr = spawnSync('gh', ['pr', 'create', '--fill', '--head', input.branch], { cwd: input.cwd, encoding: 'utf8', timeout: 60_000 });
    const out = `${pr.stdout}\n${pr.stderr}`.trim();
    if (pr.status !== 0) {
      // A PR may already exist for this branch.
      const urlMatch = out.match(/https:\/\/github\.com\/\S+\/pull\/\d+/);
      if (urlMatch) return { ok: true, prUrl: urlMatch[0] };
      return { ok: false, error: out.slice(0, 500) || 'gh pr create failed' };
    }
    const url = out.match(/https:\/\/github\.com\/\S+\/pull\/\d+/);
    return { ok: true, ...(url ? { prUrl: url[0] } : {}) };
  }
}
