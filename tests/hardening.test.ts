import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isTrustedRequest } from '../server/index.ts';
import { loadRoster } from '../server/roster.ts';
import { loadRoutines } from '../server/routines.ts';
import { claudeArgs, pushBlockEnv } from '../server/runner.ts';
import { routineId } from '../src/format.ts';

const request = (headers: Record<string, string>) => ({ headers, socket: { localPort: 4520 } }) as never;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'office-hardening-'));

describe('request trust', () => {
  it('accepts the office itself, the Vite dev server and non-browser clients', () => {
    expect(isTrustedRequest(request({ host: '127.0.0.1:4520' }))).toBe(true);
    expect(isTrustedRequest(request({ host: 'localhost:4520', origin: 'http://localhost:4520' }))).toBe(true);
    expect(isTrustedRequest(request({ host: '127.0.0.1:4520', origin: 'http://localhost:5173' }))).toBe(true);
  });

  it('rejects other sites, other local ports and rebound hosts', () => {
    expect(isTrustedRequest(request({ host: '127.0.0.1:4520', origin: 'https://evil.example' }))).toBe(false);
    expect(isTrustedRequest(request({ host: '127.0.0.1:4520', origin: 'http://localhost:3000' }))).toBe(false);
    expect(isTrustedRequest(request({ host: '127.0.0.1:4520', origin: 'null' }))).toBe(false);
    expect(isTrustedRequest(request({ host: 'evil.example' }))).toBe(false);
    expect(isTrustedRequest(request({}))).toBe(false);
  });
});

describe('agent push blocking', () => {
  it('rewrites network push URLs inside the agent environment only', () => {
    const work = tmp();
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith('GIT_CONFIG_')) delete env[key];
    const git = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
      execFileSync('git', args, { cwd: work, env: { ...env, ...extra }, encoding: 'utf8' }).trim();
    git(['init', '-q']);
    for (const url of ['https://example.invalid/a.git', 'git@example.invalid:a.git']) {
      git(['remote', 'add', 'origin', url]);
      expect(git(['remote', 'get-url', '--push', 'origin'], pushBlockEnv(env))).toMatch(/^blocked-until-owner-approves:/);
      expect(git(['remote', 'get-url', '--push', 'origin'])).toBe(url);
      git(['remote', 'remove', 'origin']);
    }
  });

  it('denies push tools to Claude and passes the seat effort', () => {
    const args = claudeArgs({ systemPrompt: 's', brainDir: '/b', model: 'sonnet', effort: 'high' });
    expect(args).toContain('--disallowedTools');
    expect(args).toContain('Bash(git push:*)');
    expect(args[args.indexOf('--effort') + 1]).toBe('high');
  });
});

describe('local files', () => {
  it('ignores a routine without a schedule and keeps a copy of the file', () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'routines.json'), JSON.stringify({ routines: [null, { id: 'broken' }] }));
    expect(loadRoutines(root).routines).toEqual([]);
    expect(fs.existsSync(path.join(root, 'routines.json.corrupt'))).toBe(true);
  });

  it('lets a local override clear a shipped model', () => {
    const root = tmp();
    fs.copyFileSync('office.agents.json', path.join(root, 'office.agents.json'));
    fs.writeFileSync(path.join(root, 'office.agents.local.json'), JSON.stringify({ agents: [{ id: 'techlead', provider: 'codex', model: '' }] }));
    const { agents, problems } = loadRoster(root);
    expect(agents.find((a) => a.id === 'techlead')?.model).toBeUndefined();
    expect(problems).toEqual([]);
  });
});

describe('routineId', () => {
  it('stays server-valid and unique for any title', () => {
    for (const title of ['فحص الاختبارات', '2FA check', 'Audit!']) expect(routineId(title, [])).toMatch(/^[a-z][a-z0-9-]{0,31}$/);
    expect(routineId('Audit', ['audit'])).toBe('audit-2');
  });
});
