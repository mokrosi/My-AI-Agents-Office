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

describe('static app serving', () => {
  it('caches hashed assets immutably, revalidates HTML, and answers HEAD without a body', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-static-'));
    tmpDirs.push(root);
    const port = await freePort();
    fs.writeFileSync(path.join(root, 'office.config.json'), JSON.stringify({ name: 'Static Test', port, projects: [] }));
    fs.copyFileSync(path.join(ROOT, 'office.agents.json'), path.join(root, 'office.agents.json'));
    fs.mkdirSync(path.join(root, 'brain'), { recursive: true });
    fs.writeFileSync(path.join(root, 'brain', 'note.md'), '# Note\n\nHello.\n');
    fs.writeFileSync(path.join(root, 'routines.json'), JSON.stringify({ routines: [] }));
    fs.mkdirSync(path.join(root, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(root, 'dist', 'index.html'), '<!doctype html><title>Office</title>');
    fs.writeFileSync(path.join(root, 'dist', 'site.webmanifest'), '{"name":"Office"}');
    fs.writeFileSync(path.join(root, 'dist', 'assets', 'index-abc123.js'), 'console.log("ok");');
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

      const asset = await fetch(`${base}/assets/index-abc123.js`);
      expect(asset.status).toBe(200);
      expect(asset.headers.get('content-type')).toContain('text/javascript');
      expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(asset.headers.get('content-length')).toBe(String(Buffer.byteLength('console.log("ok");')));

      const html = await fetch(`${base}/some/view`);
      expect(html.status).toBe(200);
      expect(html.headers.get('content-type')).toContain('text/html');
      expect(html.headers.get('cache-control')).toBe('no-cache');
      expect(await html.text()).toContain('Office');

      const manifest = await fetch(`${base}/site.webmanifest`);
      expect(manifest.headers.get('content-type')).toContain('application/manifest+json');
      expect(manifest.headers.get('cache-control')).toBe('no-cache');

      const headAsset = await fetch(`${base}/assets/index-abc123.js`, { method: 'HEAD' });
      expect(headAsset.status).toBe(200);
      expect(headAsset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(headAsset.headers.get('content-length')).toBe(String(Buffer.byteLength('console.log("ok");')));
      expect(await headAsset.text()).toBe('');

      const headHtml = await fetch(`${base}/`, { method: 'HEAD' });
      expect(headHtml.status).toBe(200);
      expect(headHtml.headers.get('content-type')).toContain('text/html');
      expect(await headHtml.text()).toBe('');

      const missingApi = await fetch(`${base}/api/nope`);
      expect(missingApi.status).toBe(404);
      expect(missingApi.headers.get('cache-control')).toBe('no-store');
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });
});
