import { execFile, spawn } from 'node:child_process';
import type { EffortId, ProviderId, TaskLogEntry } from '../shared/types.ts';
import { PROVIDERS, isProviderId } from '../shared/providers.ts';

/** Tools the office grants to a Claude Code coding agent. Push, PR, merge and deploy are deliberately absent. */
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

/** Belt and braces on top of the allowlist: these also override allow rules in the user's own Claude settings. */
export const DISALLOWED_TOOLS = ['Bash(git push:*)', 'Bash(gh pr create:*)', 'Bash(gh pr merge:*)', 'Bash(npm publish:*)'];

/**
 * Git environment for agent processes that rewrites network push URLs to a dead one, so a CLI without
 * a tool allowlist cannot push by accident. Local-path remotes are left alone so test suites that push
 * to temporary repositories keep working. It raises the bar; it is not a sandbox.
 */
export function pushBlockEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const start = Number(base.GIT_CONFIG_COUNT) || 0;
  const prefixes = ['https://', 'http://', 'ssh://', 'git@', 'git://'];
  const env: NodeJS.ProcessEnv = { GIT_CONFIG_COUNT: String(start + prefixes.length) };
  prefixes.forEach((prefix, i) => {
    env[`GIT_CONFIG_KEY_${start + i}`] = 'url.blocked-until-owner-approves://.pushInsteadOf';
    env[`GIT_CONFIG_VALUE_${start + i}`] = prefix;
  });
  return env;
}

export interface AgentRunInput {
  prompt: string;
  systemPrompt: string;
  cwd: string;
  brainDir: string;
  model: string;
  provider?: ProviderId;
  effort?: EffortId;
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

export interface ProviderInvocation {
  command: string;
  args: string[];
  stdin?: string;
}

export function summarizeToolInput(name: string, input: unknown): string {
  if (!input || typeof input !== 'object') return name;
  const obj = input as Record<string, unknown>;
  const pick = (key: string): string | undefined => (typeof obj[key] === 'string' ? (obj[key] as string) : undefined);
  const file = pick('file_path') ?? pick('path') ?? pick('Path') ?? pick('pattern');
  if (name === 'Bash') return `${name}: ${(pick('command') ?? '').slice(0, 160)}`;
  if (file) return `${name}: ${file}`;
  if (name === 'Grep' && pick('pattern')) return `Grep: ${pick('pattern')}`;
  return name;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function parseJsonObject(trimmed: string): Record<string, unknown> | null {
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return asRecord(parsed) ?? null;
  } catch {
    return null;
  }
}

/** Parses one line of `claude -p --output-format stream-json --verbose` output. */
export function parseStreamLine(line: string): ParsedStreamLine | null {
  const trimmed = line.trim();
  const msg = parseJsonObject(trimmed);
  if (!msg) return null;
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

/** Parses one JSONL event from `codex exec --json`. */
export function parseCodexLine(msg: Record<string, unknown>): ParsedStreamLine {
  const logs: ParsedStreamLine['logs'] = [];
  const sessionId = str(msg.thread_id);
  const base = sessionId ? { sessionId } : {};
  if (msg.type === 'thread.started' || msg.type === 'turn.started') return { logs, ...base };
  if (msg.type === 'item.started' || msg.type === 'item.completed' || msg.type === 'item.updated') {
    const item = asRecord(msg.item);
    if (!item) return { logs, ...base };
    const itemType = str(item.type);
    if (itemType === 'agent_message' && item.text && typeof item.text === 'string') {
      if (msg.type === 'item.completed' && item.text.trim()) logs.push({ kind: 'text', text: item.text.trim() });
    } else if (itemType === 'command_execution' && msg.type === 'item.started') {
      const command = str(item.command) ?? '';
      if (command) logs.push({ kind: 'tool', text: summarizeToolInput('Bash', { command }) });
    } else if (itemType === 'file_change' && msg.type === 'item.completed') {
      const changes = Array.isArray(item.changes) ? item.changes : [];
      const paths = changes
        .map((c) => str(asRecord(c)?.path))
        .filter((p): p is string => Boolean(p));
      logs.push({ kind: 'tool', text: paths.length ? `Edit: ${paths.join(', ').slice(0, 160)}` : 'Edit' });
    } else if (itemType === 'mcp_tool_call' && msg.type === 'item.started') {
      const server = str(item.server);
      const tool = str(item.tool) ?? 'tool';
      logs.push({ kind: 'tool', text: `${server ? `${server}.` : ''}${tool}` });
    } else if (itemType === 'web_search' && msg.type === 'item.started') {
      logs.push({ kind: 'tool', text: `WebSearch: ${str(item.query) ?? ''}`.trim() });
    }
    return { logs, ...base };
  }
  if (msg.type === 'turn.completed') {
    return { logs, ...base, result: { ok: true, output: '' } };
  }
  if (msg.type === 'turn.failed') {
    const err = asRecord(msg.error);
    const text = str(err?.message) ?? str(msg.message) ?? 'Codex turn failed.';
    return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
  }
  if (msg.type === 'error') {
    const err = asRecord(msg.error);
    const text = str(msg.message) ?? str(err?.message) ?? 'Codex error.';
    return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
  }
  return { logs, ...base };
}

const OPENCODE_TOOL_NAMES: Record<string, string> = {
  bash: 'Bash',
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  patch: 'Edit',
  glob: 'Glob',
  grep: 'Grep',
  list: 'LS',
  todowrite: 'TodoWrite',
  webfetch: 'WebFetch',
  task: 'Task',
};

/** Parses one line of `opencode run --format json` output. */
export function parseOpenCodeLine(msg: Record<string, unknown>): ParsedStreamLine {
  const logs: ParsedStreamLine['logs'] = [];
  const sessionId = str(msg.sessionID) ?? str(msg.sessionId);
  const base = sessionId ? { sessionId } : {};
  if (msg.type === 'text') {
    const part = asRecord(msg.part);
    const text = str(part?.text);
    if (text?.trim()) logs.push({ kind: 'text', text: text.trim() });
    return { logs, ...base };
  }
  if (msg.type === 'tool_use') {
    const part = asRecord(msg.part);
    const rawTool = str(part?.tool) ?? 'tool';
    const state = asRecord(part?.state);
    const name = OPENCODE_TOOL_NAMES[rawTool.toLowerCase()] ?? rawTool;
    logs.push({ kind: 'tool', text: summarizeToolInput(name, state?.input) });
    return { logs, ...base };
  }
  if (msg.type === 'step_finish') {
    const part = asRecord(msg.part);
    const reason = str(part?.reason);
    if (reason === 'error') {
      const text = str(asRecord(msg.error)?.message) ?? 'OpenCode step failed.';
      return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
    }
    if (reason === 'stop' || reason === 'end_turn') {
      const cost = typeof part?.cost === 'number' ? part.cost : undefined;
      return { logs, ...base, result: { ok: true, output: '', ...(cost !== undefined ? { costUsd: cost } : {}) } };
    }
    return { logs, ...base };
  }
  if (msg.type === 'error') {
    const err = asRecord(msg.error);
    const data = asRecord(err?.data);
    const text = str(data?.message) ?? str(err?.message) ?? str(msg.message) ?? 'OpenCode error.';
    return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
  }
  return { logs, ...base };
}

const CURSOR_TOOL_NAMES: Record<string, string> = {
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  shell: 'Bash',
  bash: 'Bash',
  grep: 'Grep',
  glob: 'Glob',
  list: 'LS',
  delete: 'Delete',
  todo: 'TodoWrite',
  web: 'WebSearch',
  fetch: 'WebFetch',
  task: 'Task',
};

function cursorToolCall(toolCall: unknown): { name: string; args: unknown } | null {
  const obj = asRecord(toolCall);
  if (!obj) return null;
  for (const [key, value] of Object.entries(obj)) {
    if (!key.endsWith('ToolCall')) continue;
    const call = asRecord(value);
    if (!call) continue;
    const base = key.slice(0, -'ToolCall'.length);
    return { name: CURSOR_TOOL_NAMES[base.toLowerCase()] ?? base, args: call.args };
  }
  return null;
}

/** Parses one line of `cursor-agent -p --output-format stream-json` output. */
export function parseCursorLine(msg: Record<string, unknown>): ParsedStreamLine {
  const logs: ParsedStreamLine['logs'] = [];
  const sessionId = str(msg.session_id);
  const base = sessionId ? { sessionId } : {};
  if (msg.type === 'assistant') {
    const message = asRecord(msg.message);
    const content = Array.isArray(message?.content) ? message.content : [];
    for (const block of content) {
      const b = asRecord(block);
      if (!b) continue;
      if (b.type === 'text' && str(b.text)?.trim()) logs.push({ kind: 'text', text: str(b.text)!.trim() });
      else if (b.type === 'tool_use' && typeof b.name === 'string') logs.push({ kind: 'tool', text: summarizeToolInput(b.name, b.input) });
    }
    return { logs, ...base };
  }
  if (msg.type === 'tool_call' && msg.subtype === 'started') {
    const call = cursorToolCall(msg.tool_call);
    if (call) logs.push({ kind: 'tool', text: summarizeToolInput(call.name, call.args) });
    return { logs, ...base };
  }
  if (msg.type === 'result') {
    const output = str(msg.result) ?? '';
    const isError = msg.is_error === true || (typeof msg.subtype === 'string' && msg.subtype !== 'success');
    const costUsd = typeof msg.total_cost_usd === 'number' ? msg.total_cost_usd : undefined;
    const errText = isError ? output || str(msg.error) || `Cursor run failed (${str(msg.subtype) ?? 'error'}).` : output;
    return {
      logs: errText ? [{ kind: isError ? 'error' : 'result', text: errText }] : [],
      ...base,
      result: { ok: !isError, output, ...(costUsd !== undefined ? { costUsd } : {}) },
    };
  }
  if (msg.type === 'error') {
    const text = str(msg.message) ?? str(msg.error) ?? 'Cursor Agent error.';
    return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
  }
  return { logs, ...base };
}

const AGY_TOOL_NAMES: Record<string, string> = {
  read_file: 'Read',
  view_file: 'Read',
  write_to_file: 'Write',
  replace_file_content: 'Edit',
  multi_replace_file_content: 'Edit',
  run_command: 'Bash',
  grep_search: 'Grep',
  find_by_name: 'Glob',
  list_dir: 'LS',
  delete_file: 'Delete',
};

/** Parses one line of `agy --output-format stream-json` output. */
export function parseAgyLine(msg: Record<string, unknown>): ParsedStreamLine {
  const logs: ParsedStreamLine['logs'] = [];
  const event = str(msg.event);
  if (event === 'init') {
    const sessionId = str(msg.conversation_id);
    return { logs, ...(sessionId ? { sessionId } : {}) };
  }
  const base = msg.conversation_id && typeof msg.conversation_id === 'string' ? { sessionId: msg.conversation_id } : {};
  if (event === 'step_update') {
    const step = asRecord(msg.step_update);
    if (!step) return { logs, ...base };
    const stepType = str(step.step_type);
    const state = str(step.state);
    if (stepType === 'tool' && state === 'ACTIVE') {
      const rawName = str(step.tool_name) ?? 'tool';
      const name = AGY_TOOL_NAMES[rawName] ?? rawName;
      const info = asRecord(step.tool_info);
      logs.push({ kind: 'tool', text: summarizeToolInput(name, info?.parameters) });
    }
    return { logs, ...base };
  }
  if (event === 'result') {
    const result = asRecord(msg.result);
    const status = str(result?.status);
    const ok = status ? /^(success|completed|ok)$/i.test(status) : true;
    const output = str(result?.response) ?? '';
    if (!ok) {
      const err = asRecord(result?.error);
      const errText = str(err?.message) ?? str(result?.message) ?? output ?? `Agy run failed (${status ?? 'error'}).`;
      return { logs: [{ kind: 'error', text: errText }], ...base, result: { ok: false, output: str(result?.response) ?? '' } };
    }
    return {
      logs: output ? [{ kind: 'result', text: output }] : [],
      ...base,
      result: { ok: true, output },
    };
  }
  if (event === 'error') {
    const text = str(msg.message) ?? str(asRecord(msg.error)?.message) ?? 'Agy error.';
    return { logs: [{ kind: 'error', text }], ...base, result: { ok: false, output: '' } };
  }
  return { logs, ...base };
}

export function parseProviderStreamLine(provider: ProviderId, line: string): ParsedStreamLine | null {
  if (provider === 'claude') return parseStreamLine(line);
  const trimmed = line.trim();
  const msg = parseJsonObject(trimmed);
  if (!msg) return null;
  switch (provider) {
    case 'codex':
      return parseCodexLine(msg);
    case 'opencode':
      return parseOpenCodeLine(msg);
    case 'cursor':
      return parseCursorLine(msg);
    case 'agy':
      return parseAgyLine(msg);
  }
}

export function claudeArgs(input: Pick<AgentRunInput, 'systemPrompt' | 'brainDir' | 'model' | 'effort'>): string[] {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    ...(input.model.trim() ? ['--model', input.model.trim()] : []),
    ...(input.effort ? ['--effort', input.effort] : []),
    '--permission-mode',
    'acceptEdits',
    '--add-dir',
    input.brainDir,
    '--append-system-prompt',
    input.systemPrompt,
    '--allowedTools',
    ...ALLOWED_TOOLS,
    '--disallowedTools',
    ...DISALLOWED_TOOLS,
  ];
  return args;
}

/** Combines the office system prompt and task prompt for CLIs without a system-prompt flag. */
export function combinedPrompt(input: Pick<AgentRunInput, 'systemPrompt' | 'prompt'>): string {
  return `${input.systemPrompt}\n\n--- Current task ---\n\n${input.prompt}`;
}

function codexEffort(effort: EffortId): string {
  return effort === 'max' ? 'xhigh' : effort;
}

export function codexArgs(input: Pick<AgentRunInput, 'cwd' | 'model' | 'effort'>): string[] {
  const args = [
    'exec',
    '--json',
    '--skip-git-repo-check',
    '-C',
    input.cwd,
    '-s',
    'workspace-write',
    '-c',
    'approval_policy="never"',
  ];
  if (input.model.trim()) args.push('-m', input.model.trim());
  if (input.effort) args.push('--effort', codexEffort(input.effort));
  return args;
}

export function opencodeArgs(input: Pick<AgentRunInput, 'model' | 'prompt' | 'systemPrompt'>): string[] {
  const args = ['run', '--format', 'json', '--auto', '--title', 'Coding Agents Office task'];
  if (input.model.trim()) args.push('--model', input.model.trim());
  args.push(combinedPrompt(input));
  return args;
}

export function cursorArgs(input: Pick<AgentRunInput, 'cwd' | 'model' | 'prompt' | 'systemPrompt'>): string[] {
  const args = ['-p', '--output-format', 'stream-json', '--trust', '--workspace', input.cwd, '--force'];
  if (input.model.trim()) args.push('--model', input.model.trim());
  args.push(combinedPrompt(input));
  return args;
}

export function agyArgs(input: Pick<AgentRunInput, 'model' | 'effort' | 'prompt' | 'systemPrompt'>): string[] {
  const args = ['--output-format', 'stream-json', '--mode', 'accept-edits', '--sandbox'];
  if (input.model.trim()) args.push('--model', input.model.trim());
  if (input.effort) args.push('--effort', input.effort);
  args.push(`--print=${combinedPrompt(input)}`);
  return args;
}

export function buildInvocation(
  provider: ProviderId,
  input: Pick<AgentRunInput, 'cwd' | 'brainDir' | 'prompt' | 'systemPrompt' | 'model' | 'effort'>,
  command: string = PROVIDERS[provider].command,
): ProviderInvocation {
  switch (provider) {
    case 'claude':
      return { command, args: claudeArgs(input), stdin: input.prompt };
    case 'codex':
      return { command, args: codexArgs(input), stdin: combinedPrompt(input) };
    case 'opencode':
      return { command, args: opencodeArgs(input) };
    case 'cursor':
      return { command, args: cursorArgs(input) };
    case 'agy':
      return { command, args: agyArgs(input) };
  }
}

/** Runs an agent through the resolved local CLI provider. */
export class ProviderRunner implements Runner {
  private readonly binaries: Partial<Record<ProviderId, string>>;

  private readonly running = new Set<(signal: NodeJS.Signals) => void>();

  /** Stops every agent process tree; used on shutdown, since detached children outlive the server. */
  stopAll(): void {
    for (const kill of this.running) kill('SIGTERM');
    this.running.clear();
  }

  constructor(binaries: Partial<Record<ProviderId, string>> | string = {}) {
    this.binaries = typeof binaries === 'string' ? { claude: binaries } : binaries;
  }

  private binFor(provider: ProviderId): string {
    if (this.binaries[provider]) return this.binaries[provider]!;
    if (provider === 'claude' && process.env.CO_BIN) return process.env.CO_BIN;
    return PROVIDERS[provider].command;
  }

  runAgent(input: AgentRunInput): Promise<RunResult> {
    const provider: ProviderId = input.provider && isProviderId(input.provider) ? input.provider : 'claude';
    const def = PROVIDERS[provider];
    const command = this.binFor(provider);
    return new Promise((resolve) => {
      const invocation = buildInvocation(provider, input, command);
      let child;
      try {
        const env = { ...process.env, ...input.env };
        child = spawn(invocation.command, invocation.args, {
          cwd: input.cwd,
          env: { ...env, ...pushBlockEnv(env), CO_OFFICE_RUN: '1', CO_PROVIDER: provider },
          // Own process group, so a timeout also stops dev servers the agent left running.
          detached: true,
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
      let sawTerminalLog = false;
      const assistantChunks: string[] = [];
      const killGroup = (signal: NodeJS.Signals): void => {
        if (child.pid === undefined) return;
        try {
          process.kill(-child.pid, signal);
        } catch {
          child.kill(signal);
        }
      };
      this.running.add(killGroup);
      const timer = setTimeout(() => {
        timedOut = true;
        killGroup('SIGTERM');
        setTimeout(() => killGroup('SIGKILL'), 3000).unref();
      }, Math.max(10_000, input.timeoutMs));
      // Leftover grandchildren can hold stdout open and stall `close` forever.
      child.on('exit', () => {
        clearTimeout(timer);
        setTimeout(() => killGroup('SIGKILL'), 2000).unref();
      });

      const assistantText = (): string => assistantChunks.join('\n\n').trim();

      const handleLine = (line: string): void => {
        const parsed = parseProviderStreamLine(provider, line);
        if (!parsed) return;
        if (parsed.sessionId && parsed.sessionId !== sessionId) {
          sessionId = parsed.sessionId;
          input.onSession?.(sessionId);
        }
        for (const log of parsed.logs) {
          if (log.kind === 'text') assistantChunks.push(log.text);
          if (log.kind === 'result' || log.kind === 'error') sawTerminalLog = true;
          input.onLog({ t: Date.now(), kind: log.kind, text: log.text });
        }
        if (parsed.result) {
          final = {
            ok: parsed.result.ok,
            output: parsed.result.output,
            ...(parsed.result.costUsd !== undefined ? { costUsd: parsed.result.costUsd } : {}),
            ...(sessionId ? { sessionId } : {}),
          };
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
        const error = err.code === 'ENOENT' ? `${def.label} is not installed (${invocation.command} not found on PATH).` : err.message;
        resolve({ ok: false, output: '', error });
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        this.running.delete(killGroup);
        if (buffer.trim()) handleLine(buffer.trim());
        const text = assistantText();
        if (timedOut) {
          resolve({ ok: false, output: (final as RunResult | null)?.output ?? text, error: `Agent timed out after ${Math.round(input.timeoutMs / 1000)}s.` });
          return;
        }
        const done = final as RunResult | null;
        if (done) {
          const output = done.output || text;
          if (output !== done.output) {
            done.output = output;
            if (!sawTerminalLog && output) {
              sawTerminalLog = true;
              input.onLog({ t: Date.now(), kind: done.ok ? 'result' : 'error', text: output });
            }
          }
          if (code !== 0 && done.ok) {
            resolve({ ok: false, output, error: stderr.trim().slice(0, 400) || `${def.label} exited ${code}` });
          } else {
            resolve(done);
          }
          return;
        }
        if (code === 0 && text) {
          if (!sawTerminalLog) input.onLog({ t: Date.now(), kind: 'result', text });
          resolve({ ok: true, output: text, ...(sessionId ? { sessionId } : {}) });
          return;
        }
        resolve({
          ok: false,
          output: text,
          error: code === 0 ? 'Agent finished without a result.' : stderr.trim().slice(0, 500) || `${def.label} exited ${code}`,
          ...(sessionId ? { sessionId } : {}),
        });
      });
      child.stdin.on('error', () => {});
      if (invocation.stdin !== undefined) child.stdin.end(invocation.stdin);
      else child.stdin.end();
    });
  }

  async pushAndOpenPR(input: PushInput): Promise<PushResult> {
    const push = await exec('git', ['push', '-u', 'origin', input.branch], input.cwd);
    if (!push.ok) return { ok: false, error: (push.stderr || push.stdout || 'git push failed').trim().slice(0, 500) };
    if (!input.openPr) return { ok: true };
    const pr = await exec('gh', ['pr', 'create', '--fill', '--head', input.branch], input.cwd);
    const out = `${pr.stdout}\n${pr.stderr}`.trim();
    const url = out.match(/https:\/\/github\.com\/\S+\/pull\/\d+/);
    // A PR may already exist for this branch, in which case gh fails but prints its URL.
    if (!pr.ok && !url) return { ok: false, error: out.slice(0, 500) || 'gh pr create failed' };
    return { ok: true, ...(url ? { prUrl: url[0] } : {}) };
  }
}

/** Runs a command without blocking the server's event loop. */
function exec(command: string, args: string[], cwd: string): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, encoding: 'utf8', timeout: 60_000 }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout, stderr: stderr || (error?.message ?? '') });
    });
  });
}

/** Backwards-compatible Claude-only runner. */
export class ClaudeRunner extends ProviderRunner {
  constructor(private readonly claudeBin: string = process.env.CO_BIN || 'claude') {
    super({ claude: claudeBin });
  }
}
