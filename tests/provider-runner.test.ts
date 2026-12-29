import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ProviderRunner,
  agyArgs,
  buildInvocation,
  claudeArgs,
  codexArgs,
  combinedPrompt,
  cursorArgs,
  opencodeArgs,
  parseProviderStreamLine,
} from '../server/runner.ts';
import type { TaskLogEntry } from '../shared/types.ts';

const tmpDirs: string[] = [];
afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

const baseInput = {
  prompt: 'Fix the bug',
  systemPrompt: 'SYS RULES',
  cwd: '/repo/app',
  brainDir: '/office/brain',
  model: '',
  timeoutMs: 10_000,
};

describe('provider argument builders', () => {
  it('keeps Claude on its stream-json stdin invocation with the allowlist', () => {
    const args = claudeArgs({ systemPrompt: 'SYS', brainDir: '/brain', model: 'opus' });
    expect(args).toContain('--allowedTools');
    expect(args[args.indexOf('--model') + 1]).toBe('opus');
    const invocation = buildInvocation('claude', baseInput);
    expect(invocation.command).toBe('claude');
    expect(invocation.stdin).toBe('Fix the bug');
    expect(invocation.args).not.toContain('Fix the bug');
  });

  it('builds Codex workspace-write exec args with prompt on stdin', () => {
    const args = codexArgs({ ...baseInput, model: 'gpt-5.3-codex', effort: 'high' });
    expect(args.slice(0, 3)).toEqual(['exec', '--json', '--skip-git-repo-check']);
    expect(args[args.indexOf('-C') + 1]).toBe('/repo/app');
    expect(args[args.indexOf('-s') + 1]).toBe('workspace-write');
    expect(args[args.indexOf('-c') + 1]).toBe('approval_policy="never"');
    expect(args[args.indexOf('-m') + 1]).toBe('gpt-5.3-codex');
    expect(args[args.indexOf('--effort') + 1]).toBe('high');
    expect(args.join(' ')).not.toMatch(/dangerously|danger-full-access/);
    const invocation = buildInvocation('codex', { ...baseInput, model: 'gpt-5.3-codex' });
    expect(invocation.stdin).toBe(combinedPrompt(baseInput));
    expect(invocation.args).not.toContain(invocation.stdin);
    expect(codexArgs({ ...baseInput, model: '', effort: 'max' })).toContain('xhigh');
  });

  it('builds OpenCode, Cursor and Agy invocations with combined prompts and no dangerous skips', () => {
    const opencode = opencodeArgs({ ...baseInput, model: 'groq/openai/gpt-oss-120b' });
    expect(opencode.slice(0, 3)).toEqual(['run', '--format', 'json']);
    expect(opencode).toContain('--auto');
    expect(opencode[opencode.indexOf('--model') + 1]).toBe('groq/openai/gpt-oss-120b');
    expect(opencode.at(-1)).toBe(combinedPrompt(baseInput));

    const cursor = cursorArgs({ ...baseInput, model: 'auto' });
    expect(cursor.slice(0, 2)).toEqual(['-p', '--output-format']);
    expect(cursor).toContain('--trust');
    expect(cursor).toContain('--force');
    expect(cursor[cursor.indexOf('--workspace') + 1]).toBe('/repo/app');
    expect(cursor[cursor.indexOf('--model') + 1]).toBe('auto');
    expect(cursor.at(-1)).toBe(combinedPrompt(baseInput));
    expect(cursor.join(' ')).not.toMatch(/dangerously|yolo/);

    const agy = agyArgs({ ...baseInput, model: 'gemini-helium-high', effort: 'medium' });
    expect(agy).toEqual(
      expect.arrayContaining(['--output-format', 'stream-json', '--mode', 'accept-edits', '--sandbox', '--model', 'gemini-helium-high', '--effort', 'medium']),
    );
    expect(agy.at(-1)).toBe(`--print=${combinedPrompt(baseInput)}`);
    expect(agy.join(' ')).not.toMatch(/dangerously|skip-permissions/);
  });

  it('omits model flags when no model is selected', () => {
    expect(codexArgs({ ...baseInput, model: '' })).not.toContain('-m');
    expect(opencodeArgs({ ...baseInput, model: '' })).not.toContain('--model');
    expect(cursorArgs({ ...baseInput, model: '' })).not.toContain('--model');
    expect(agyArgs({ ...baseInput, model: '', effort: undefined })).not.toContain('--model');
  });
});

describe('provider stream parsers', () => {
  it('parses Codex events', () => {
    const started = parseProviderStreamLine('codex', JSON.stringify({ type: 'thread.started', thread_id: 'th1' }))!;
    expect(started.sessionId).toBe('th1');
    const tool = parseProviderStreamLine(
      'codex',
      JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: 'npm test' } }),
    )!;
    expect(tool.logs).toEqual([{ kind: 'tool', text: 'Bash: npm test' }]);
    const msg = parseProviderStreamLine('codex', JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: ' Done. ' } }))!;
    expect(msg.logs).toEqual([{ kind: 'text', text: 'Done.' }]);
    const completed = parseProviderStreamLine('codex', JSON.stringify({ type: 'turn.completed' }))!;
    expect(completed.result).toEqual({ ok: true, output: '' });
    const failed = parseProviderStreamLine('codex', JSON.stringify({ type: 'turn.failed', error: { message: 'usage limit' } }))!;
    expect(failed.result).toMatchObject({ ok: false });
    expect(failed.logs[0]).toEqual({ kind: 'error', text: 'usage limit' });
  });

  it('parses OpenCode events including cost', () => {
    expect(parseProviderStreamLine('opencode', JSON.stringify({ sessionID: 'ses_1', type: 'text', part: { text: 'Hello' } }))).toEqual({
      logs: [{ kind: 'text', text: 'Hello' }],
      sessionId: 'ses_1',
    });
    const tool = parseProviderStreamLine(
      'opencode',
      JSON.stringify({ sessionID: 'ses_1', type: 'tool_use', part: { tool: 'bash', state: { input: { command: 'git status' } } } }),
    )!;
    expect(tool.logs).toEqual([{ kind: 'tool', text: 'Bash: git status' }]);
    const done = parseProviderStreamLine('opencode', JSON.stringify({ type: 'step_finish', part: { reason: 'stop', cost: 0.025 } }))!;
    expect(done.result).toEqual({ ok: true, output: '', costUsd: 0.025 });
    const error = parseProviderStreamLine('opencode', JSON.stringify({ type: 'error', error: { data: { message: 'provider failed' } } }))!;
    expect(error.result).toMatchObject({ ok: false });
    expect(error.logs[0]!.text).toBe('provider failed');
  });

  it('parses Cursor events', () => {
    expect(parseProviderStreamLine('cursor', JSON.stringify({ type: 'system', subtype: 'init', session_id: 'cur1' }))).toEqual({ logs: [], sessionId: 'cur1' });
    const tool = parseProviderStreamLine(
      'cursor',
      JSON.stringify({ type: 'tool_call', subtype: 'started', call_id: 'c1', tool_call: { readToolCall: { args: { path: 'src/a.ts' } } } }),
    )!;
    expect(tool.logs).toEqual([{ kind: 'tool', text: 'Read: src/a.ts' }]);
    const assistant = parseProviderStreamLine(
      'cursor',
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Working on it.' }] } }),
    )!;
    expect(assistant.logs).toEqual([{ kind: 'text', text: 'Working on it.' }]);
    const result = parseProviderStreamLine('cursor', JSON.stringify({ type: 'result', subtype: 'success', result: 'Finished.', is_error: false }))!;
    expect(result.result).toEqual({ ok: true, output: 'Finished.' });
    const error = parseProviderStreamLine('cursor', JSON.stringify({ type: 'result', subtype: 'error', result: 'ActionRequiredError', is_error: true }))!;
    expect(error.result?.ok).toBe(false);
    expect(error.logs[0]).toEqual({ kind: 'error', text: 'ActionRequiredError' });
  });

  it('parses Agy events', () => {
    expect(parseProviderStreamLine('agy', JSON.stringify({ event: 'init', conversation_id: 'conv1' }))).toEqual({ logs: [], sessionId: 'conv1' });
    const tool = parseProviderStreamLine(
      'agy',
      JSON.stringify({ event: 'step_update', conversation_id: 'conv1', step_update: { state: 'ACTIVE', step_type: 'tool', tool_name: 'run_command', tool_info: { parameters: { command: 'npm test' } } } }),
    )!;
    expect(tool.logs).toEqual([{ kind: 'tool', text: 'Bash: npm test' }]);
    const done = parseProviderStreamLine('agy', JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'All good.' } }))!;
    expect(done.result).toEqual({ ok: true, output: 'All good.' });
    const failed = parseProviderStreamLine('agy', JSON.stringify({ event: 'result', result: { status: 'ERROR', error: { message: 'quota' } } }))!;
    expect(failed.result?.ok).toBe(false);
    expect(failed.logs[0]).toEqual({ kind: 'error', text: 'quota' });
  });

  it('ignores malformed and non-JSON lines for every provider', () => {
    for (const p of ['claude', 'codex', 'opencode', 'cursor', 'agy'] as const) {
      expect(parseProviderStreamLine(p, 'plain text')).toBeNull();
      expect(parseProviderStreamLine(p, '{bad json')).toBeNull();
    }
  });
});

describe('ProviderRunner execution', () => {
  it('streams provider output, session ids and synthesized results from a CLI', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-provider-run-'));
    tmpDirs.push(dir);
    const script = path.join(dir, 'fake-codex');
    fs.writeFileSync(
      script,
      [
        '#!/bin/sh',
        'cat >/dev/null',
        `printf '%s\\n' '{"type":"thread.started","thread_id":"th1"}'`,
        `printf '%s\\n' '{"type":"item.started","item":{"type":"command_execution","command":"npm test"}}'`,
        `printf '%s\\n' '{"type":"item.completed","item":{"type":"agent_message","text":"All done."}}'`,
        `printf '%s\\n' '{"type":"turn.completed"}'`,
      ].join('\n') + '\n',
    );
    fs.chmodSync(script, 0o755);
    const logs: TaskLogEntry[] = [];
    const sessions: string[] = [];
    const runner = new ProviderRunner({ codex: script });
    const result = await runner.runAgent({
      ...baseInput,
      cwd: dir,
      provider: 'codex',
      model: 'gpt-5.3-codex',
      onLog: (entry) => logs.push(entry),
      onSession: (id) => sessions.push(id),
    });
    expect(result).toMatchObject({ ok: true, output: 'All done.', sessionId: 'th1' });
    expect(sessions).toEqual(['th1']);
    expect(logs.map((l) => `${l.kind}:${l.text}`)).toEqual(['tool:Bash: npm test', 'text:All done.', 'result:All done.']);
  });

  it('fails clearly when the provider CLI is missing', async () => {
    const runner = new ProviderRunner({ cursor: '/nonexistent/cursor-agent' });
    const result = await runner.runAgent({
      ...baseInput,
      provider: 'cursor',
      model: 'auto',
      onLog: () => {},
    });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not installed/i);
    expect(result.error).toContain('/nonexistent/cursor-agent');
  });
});
