import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { startServer } from '../server/index.ts';
import { ROOT } from '../server/config.ts';
import { PROVIDER_LIST } from '../shared/providers.ts';

const tmpDirs: string[] = [];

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

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('project API', () => {
  it('stores a trimmed default branch when adding a project and removes it again', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-projects-'));
    tmpDirs.push(root);
    const port = await freePort();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ name: 'Projects Test', port, projects: [] }));
    fs.copyFileSync(path.join(ROOT, 'office.agents.json'), path.join(root, 'office.agents.json'));
    fs.mkdirSync(path.join(root, 'brain'), { recursive: true });
    fs.writeFileSync(path.join(root, 'brain', 'note.md'), '# Note\n\nHello.\n');
    fs.writeFileSync(path.join(root, 'routines.json'), JSON.stringify({ routines: [] }));
    const repo = path.join(root, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    const bin = path.join(root, 'bin');
    fs.mkdirSync(bin);
    for (const provider of PROVIDER_LIST) {
      const script = path.join(bin, provider.command);
      fs.writeFileSync(script, '#!/bin/sh\necho 1.2.3\n');
      fs.chmodSync(script, 0o755);
    }
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`);

    const server = startServer(root);
    try {
      await once(server, 'listening');
      const base = `http://127.0.0.1:${port}`;
      const postJson = (url: string, body: unknown) =>
        fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

      const badBranch = await postJson('/api/projects', { name: 'App', path: repo, defaultBranch: 'my branch' });
      expect(badBranch.status).toBe(400);

      const created = await postJson('/api/projects', { name: 'My App', path: repo, defaultBranch: ' trunk ' });
      expect(created.status).toBe(201);
      expect(await created.json()).toMatchObject({ project: { id: 'my-app', name: 'My App', path: repo, defaultBranch: 'trunk' } });

      const local = JSON.parse(fs.readFileSync(path.join(root, 'office.config.local.json'), 'utf8')) as { projects: { id: string; defaultBranch?: string }[] };
      expect(local.projects).toEqual([expect.objectContaining({ id: 'my-app', defaultBranch: 'trunk' })]);
      const state = (await (await fetch(`${base}/api/state`)).json()) as { config: { projects: { id: string; defaultBranch?: string; resolvedPath?: string }[] } };
      expect(state.config.projects.find((p) => p.id === 'my-app')).toMatchObject({ defaultBranch: 'trunk' });

      const removed = await fetch(`${base}/api/projects/my-app`, { method: 'DELETE' });
      expect(removed.status).toBe(200);
      const stateAfter = (await (await fetch(`${base}/api/state`)).json()) as { config: { projects: unknown[] } };
      expect(stateAfter.config.projects).toEqual([]);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });
});
