import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, loadConfig, normalizeConfig, resolveProjectPath, slug } from '../server/config.ts';

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'co-config-'));
}

describe('normalizeConfig', () => {
  it('returns defaults for an empty config', () => {
    const c = normalizeConfig({});
    expect(c.name).toBe(DEFAULT_CONFIG.name);
    expect(c.port).toBe(4520);
    expect(c.model).toBe('sonnet');
    expect(c.projects).toEqual([]);
    expect(c.teams).toEqual({ enabled: true, max: 4 });
  });

  it('clamps port, timeout and team size', () => {
    const c = normalizeConfig({ port: 99999, timeoutSeconds: 5, teams: { enabled: false, max: 99 }, model: 'bogus' as never });
    expect(c.port).toBe(65535);
    expect(c.timeoutSeconds).toBe(30);
    expect(c.teams).toEqual({ enabled: false, max: 6 });
    expect(c.model).toBe('sonnet');
  });

  it('normalises projects and drops entries without a path', () => {
    const c = normalizeConfig({ projects: [{ id: '', name: 'My App', path: '/tmp/my-app' }, { id: 'bad', name: 'No path', path: '  ' }] });
    expect(c.projects).toEqual([{ id: 'my-app', name: 'My App', path: '/tmp/my-app' }]);
  });

  it('normalizes provider and provider-specific models', () => {
    expect(normalizeConfig({ provider: 'codex', model: 'gpt-5.3-codex' })).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex' });
    expect(normalizeConfig({ provider: 'codex', model: 'sonnet' })).toMatchObject({ provider: 'codex', model: 'gpt-5.3-codex' });
    expect(normalizeConfig({ provider: 'opencode', model: 'sonnet' })).toMatchObject({ provider: 'opencode', model: '' });
    expect(normalizeConfig({ provider: 'bogus' as never, model: 'opus' })).toMatchObject({ provider: 'claude', model: 'opus' });
  });

  it('treats approval as enabled unless explicitly false', () => {
    expect(normalizeConfig({ approval: { push: false, pullRequest: true } }).approval).toEqual({ push: false, pullRequest: true });
    expect(normalizeConfig({}).approval).toEqual({ push: true, pullRequest: true });
  });
});

describe('loadConfig', () => {
  it('lets office.config.local.json override the shipped config and resolves the brain path', () => {
    const root = tmpDir();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ name: 'Base', port: 4520, model: 'sonnet' }));
    fs.writeFileSync(path.join(root, 'office.config.local.json'), JSON.stringify({ name: 'Local', model: 'opus', brain: 'notes' }));
    const c = loadConfig(root, {});
    expect(c.name).toBe('Local');
    expect(c.model).toBe('opus');
    expect(c.brainPath).toBe(path.resolve(root, 'notes'));
  });

  it('lets environment variables override both files', () => {
    const root = tmpDir();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ port: 4520 }));
    const c = loadConfig(root, { PORT: '5001', CO_NAME: 'Env Office', CO_MODEL: 'opus' });
    expect(c.port).toBe(5001);
    expect(c.name).toBe('Env Office');
    expect(c.model).toBe('opus');
  });

  it('applies provider and model environment overrides', () => {
    const root = tmpDir();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ port: 4520 }));
    const c = loadConfig(root, { CO_PROVIDER: 'codex', CO_MODEL: 'gpt-5.3-codex' });
    expect(c.provider).toBe('codex');
    expect(c.model).toBe('gpt-5.3-codex');
    const switched = loadConfig(root, { CO_PROVIDER: 'cursor' });
    expect(switched.provider).toBe('cursor');
    expect(switched.model).toBe('auto');
    const ignored = loadConfig(root, { CO_PROVIDER: 'bogus', CO_MODEL: 'sonnet' });
    expect(ignored.provider).toBe('claude');
    expect(ignored.model).toBe('sonnet');
  });

  it('resolves relative project paths against the office root', () => {
    const root = '/home/office';
    expect(resolveProjectPath({ root }, { id: 'a', name: 'A', path: '../repo' })).toBe('/home/repo');
    expect(resolveProjectPath({ root }, { id: 'a', name: 'A', path: '/abs/repo' })).toBe('/abs/repo');
  });
});

describe('slug', () => {
  it('creates url-safe ids', () => {
    expect(slug('My Cool App!')).toBe('my-cool-app');
    expect(slug('***')).toBe('project');
  });
});
