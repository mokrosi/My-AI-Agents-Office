import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import {
  PROVIDERS,
  PROVIDER_LIST,
  PROVIDER_IDS,
  defaultModelFor,
  isProviderId,
  isValidModelForProvider,
  modelLabel,
  normalizeModelForProvider,
  resolveSeatProvider,
} from '../shared/providers.ts';
import { normalizeConfig, ROOT } from '../server/config.ts';
import { probeProvider, probeProviders } from '../server/providers.ts';
import { startServer } from '../server/index.ts';
import type { Agent } from '../shared/types.ts';

const tmpDirs: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const d of tmpDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

describe('provider catalogue', () => {
  it('lists all five coding-agent CLIs with distinct identity metadata', () => {
    expect(PROVIDER_IDS).toEqual(['claude', 'codex', 'opencode', 'cursor', 'agy']);
    expect(PROVIDER_LIST).toHaveLength(5);
    expect(new Set(PROVIDER_LIST.map((p) => p.character)).size).toBe(5);
    expect(new Set(PROVIDER_LIST.map((p) => p.color)).size).toBe(5);
    expect(new Set(PROVIDER_LIST.map((p) => p.command)).size).toBe(5);
    for (const p of PROVIDER_LIST) {
      expect(p.label.trim()).toBeTruthy();
      expect(p.shortLabel.trim()).toBeTruthy();
      expect(p.loginHint.trim()).toBeTruthy();
      expect(p.models.length).toBeGreaterThan(0);
    }
    expect(PROVIDERS.claude.command).toBe('claude');
    expect(PROVIDERS.cursor.command).toBe('cursor-agent');
    expect(PROVIDER_LIST.filter((p) => p.supportsEffort).map((p) => p.id)).toEqual(['claude', 'codex', 'agy']);
  });

  it('validates and normalizes models per provider', () => {
    expect(isProviderId('codex')).toBe(true);
    expect(isProviderId('unknown')).toBe(false);
    expect(isValidModelForProvider('claude', 'sonnet')).toBe(true);
    expect(isValidModelForProvider('claude', 'gpt-5.3-codex')).toBe(false);
    expect(isValidModelForProvider('claude', 'sonnet\nevil')).toBe(false);
    expect(isValidModelForProvider('codex', 'gpt-5.3-codex')).toBe(true);
    expect(isValidModelForProvider('codex', 'sonnet')).toBe(false);
    expect(isValidModelForProvider('opencode', '')).toBe(true);
    expect(isValidModelForProvider('codex', 'x'.repeat(161))).toBe(false);
    expect(normalizeModelForProvider('claude', 'bogus')).toBe('sonnet');
    expect(normalizeModelForProvider('claude', 'opus')).toBe('opus');
    expect(normalizeModelForProvider('codex', 'sonnet')).toBe(defaultModelFor('codex'));
    expect(normalizeModelForProvider('opencode', undefined)).toBe('');
    expect(modelLabel('')).toBe('CLI default');
    expect(modelLabel('auto')).toBe('auto');
  });

  it('resolves seat provider/model from seat override, office default and provider default', () => {
    const config = { provider: 'claude' as const, model: 'sonnet' };
    const seat: Agent = { id: 'a', department: 'engineering', lead: false, name: 'A', role: 'Dev', does: 'Codes', tools: [] };
    expect(resolveSeatProvider(seat, config)).toEqual({ provider: 'claude', model: 'sonnet' });
    expect(resolveSeatProvider({ ...seat, provider: 'cursor' }, config)).toEqual({ provider: 'cursor', model: 'auto' });
    expect(resolveSeatProvider({ ...seat, provider: 'codex', model: 'gpt-5.2' }, config)).toEqual({ provider: 'codex', model: 'gpt-5.2' });
    expect(resolveSeatProvider(seat, { provider: 'codex', model: 'gpt-5.3-codex' })).toEqual({ provider: 'codex', model: 'gpt-5.3-codex' });
  });

  it('normalizes office config provider and environment overrides', () => {
    expect(normalizeConfig({ provider: 'codex', model: 'gpt-5.3-codex' })).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex' });
    expect(normalizeConfig({ provider: 'bogus' as never, model: 'bogus' as never })).toMatchObject({ provider: 'claude', model: 'sonnet' });
    expect(normalizeConfig({ provider: 'opencode', model: 'sonnet' })).toMatchObject({ provider: 'opencode', model: '' });
  });
});

describe('provider availability probing', () => {
  it('reports available and missing CLIs without throwing', () => {
    const available = probeProvider('claude', { commands: { claude: process.execPath } });
    expect(available.available).toBe(true);
    expect(available.version).toMatch(/^v\d+\./);
    const missing = probeProvider('codex', { commands: { codex: '/nonexistent/codex-cli' } });
    expect(missing).toEqual({ id: 'codex', command: '/nonexistent/codex-cli', available: false });
  });

  it('probes every provider when given command overrides', () => {
    const commands = Object.fromEntries(PROVIDER_IDS.map((id) => [id, '/nonexistent/cli'])) as Record<(typeof PROVIDER_IDS)[number], string>;
    const statuses = probeProviders({ commands });
    expect(statuses.map((s) => s.id)).toEqual(PROVIDER_IDS);
    expect(statuses.every((s) => !s.available)).toBe(true);
  });
});

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

describe('provider re-check API', () => {
  it('re-probes CLIs on demand and updates the state snapshot', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-recheck-'));
    tmpDirs.push(root);
    const port = await freePort();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ name: 'Recheck Test', port, projects: [] }));
    fs.copyFileSync(path.join(ROOT, 'office.agents.json'), path.join(root, 'office.agents.json'));
    fs.mkdirSync(path.join(root, 'brain'), { recursive: true });
    fs.writeFileSync(path.join(root, 'brain', 'note.md'), '# Note\n\nHello.\n');
    fs.writeFileSync(path.join(root, 'routines.json'), JSON.stringify({ routines: [] }));
    const bin = path.join(root, 'bin');
    fs.mkdirSync(bin);
    vi.stubEnv('PATH', bin);
    const server = startServer(root);
    try {
      await once(server, 'listening');
      const base = `http://127.0.0.1:${port}`;
      const stateOf = async () =>
        (await (await fetch(`${base}/api/state`)).json()) as { providers: { id: string; available: boolean; version?: string }[] };
      const initial = await stateOf();
      expect(initial.providers.every((p) => !p.available)).toBe(true);

      const script = path.join(bin, PROVIDERS.claude.command);
      fs.writeFileSync(script, '#!/bin/sh\necho claude-cli 2.0.0\n');
      fs.chmodSync(script, 0o755);
      const recheck = await fetch(`${base}/api/providers/recheck`, { method: 'POST' });
      expect(recheck.status).toBe(200);
      const result = (await recheck.json()) as { providers: { id: string; available: boolean; version?: string }[] };
      expect(result.providers.find((p) => p.id === 'claude')).toMatchObject({ available: true, version: 'claude-cli 2.0.0' });
      const after = await stateOf();
      expect(after.providers.find((p) => p.id === 'claude')).toMatchObject({ available: true, version: 'claude-cli 2.0.0' });

      fs.rmSync(script);
      const recheck2 = await fetch(`${base}/api/providers/recheck`, { method: 'POST' });
      const result2 = (await recheck2.json()) as { providers: { id: string; available: boolean }[] };
      expect(result2.providers.find((p) => p.id === 'claude')?.available).toBe(false);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });
});

describe('provider API persistence', () => {
  it('updates the office default provider and seat overrides through local override files', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-api-'));
    tmpDirs.push(root);
    const port = await freePort();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ name: 'API Test', port, projects: [] }));
    fs.copyFileSync(path.join(ROOT, 'office.agents.json'), path.join(root, 'office.agents.json'));
    fs.mkdirSync(path.join(root, 'brain'), { recursive: true });
    fs.writeFileSync(path.join(root, 'brain', 'note.md'), '# Note\n\nHello.\n');
    fs.writeFileSync(path.join(root, 'routines.json'), JSON.stringify({ routines: [] }));
    const bin = path.join(root, 'bin');
    fs.mkdirSync(bin);
    for (const id of PROVIDER_IDS) {
      const script = path.join(bin, PROVIDERS[id].command);
      fs.writeFileSync(script, `#!/bin/sh\necho ${id}-cli 1.2.3\n`);
      fs.chmodSync(script, 0o755);
    }
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`);
    const server = startServer(root);
    try {
      await once(server, 'listening');
      const base = `http://127.0.0.1:${port}`;
      const postJson = (url: string, body: unknown) =>
        fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

      const badProvider = await postJson('/api/providers/default', { provider: 'nope' });
      expect(badProvider.status).toBe(400);
      const badModel = await postJson('/api/providers/default', { provider: 'codex', model: 'sonnet' });
      expect(badModel.status).toBe(400);

      const okDefault = await postJson('/api/providers/default', { provider: 'codex', model: 'gpt-5.3-codex' });
      expect(okDefault.status).toBe(200);
      expect(JSON.parse(fs.readFileSync(path.join(root, 'office.config.local.json'), 'utf8'))).toMatchObject({
        provider: 'codex',
        model: 'gpt-5.3-codex',
      });
      const state1 = (await (await fetch(`${base}/api/state`)).json()) as { config: { provider: string; model: string }; providers: unknown[] };
      expect(state1.config).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex' });
      expect(state1.providers).toHaveLength(5);

      const badSeat = await postJson('/api/agents/backend', { provider: 'cursor', model: 'sonnet' });
      expect(badSeat.status).toBe(400);
      const okSeat = await postJson('/api/agents/backend', { provider: 'cursor', model: 'auto' });
      expect(okSeat.status).toBe(200);
      const localAgents = JSON.parse(fs.readFileSync(path.join(root, 'office.agents.local.json'), 'utf8')) as { agents: { id: string; provider?: string; model?: string }[] };
      expect(localAgents.agents).toContainEqual(expect.objectContaining({ id: 'backend', provider: 'cursor', model: 'auto' }));
      const state2 = (await (await fetch(`${base}/api/state`)).json()) as { roster: { agents: { id: string; provider?: string; model?: string }[] } };
      expect(state2.roster.agents.find((a) => a.id === 'backend')).toMatchObject({ provider: 'cursor', model: 'auto' });

      const badEffort = await postJson('/api/agents/backend', { effort: 'extreme' });
      expect(badEffort.status).toBe(400);
      const okEffort = await postJson('/api/agents/backend', { effort: 'high' });
      expect(okEffort.status).toBe(200);
      const state3 = (await (await fetch(`${base}/api/state`)).json()) as { roster: { agents: { id: string; effort?: string }[] } };
      expect(state3.roster.agents.find((a) => a.id === 'backend')?.effort).toBe('high');
      await postJson('/api/agents/backend', { effort: '' });
      const state4 = (await (await fetch(`${base}/api/state`)).json()) as { roster: { agents: { id: string; effort?: string }[] } };
      expect(state4.roster.agents.find((a) => a.id === 'backend')?.effort).toBeUndefined();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
