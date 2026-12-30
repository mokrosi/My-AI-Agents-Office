#!/usr/bin/env node
// Headless browser smoke check for the built office UI, driven over the Chrome DevTools Protocol.
// It visits every tab at desktop and mobile viewports, fails on console/page errors or horizontal
// overflow, and writes screenshots without needing a Playwright dependency.
// Usage: npm run smoke
//        node scripts/browser-smoke.mjs --url http://127.0.0.1:4520 --out /tmp/office-smoke
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SMOKE_TABS = [
  { id: 'office', title: 'Office', nav: 'Office' },
  { id: 'tasks', title: 'Tasks', nav: 'Tasks' },
  { id: 'team', title: 'Team', nav: 'Team' },
  { id: 'providers', title: 'Providers', nav: 'Providers' },
  { id: 'live', title: 'Live sessions', nav: 'Live' },
  { id: 'routines', title: 'Routines', nav: 'Routines' },
  { id: 'skills', title: 'Skills', nav: 'Skills' },
  { id: 'brain', title: 'Brain', nav: 'Brain' },
  { id: 'projects', title: 'Projects', nav: 'Projects' },
];

export const DEFAULT_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

const DEFAULT_URL = 'http://127.0.0.1:4520';

/** A tab hash can also carry a child route, such as `#tasks/<id>`. */
export function hashMatchesTab(hash, tabId) {
  return hash === `#${tabId}` || hash.startsWith(`#${tabId}/`);
}

/** Parses a comma-separated `WIDTHxHEIGHT` list, rejecting implausible viewports. */
export function parseViewports(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Viewports must be given as WIDTHxHEIGHT, e.g. 1440x900,390x844');
  }
  const viewports = [];
  const seen = new Set();
  for (const raw of value.split(',')) {
    const token = raw.trim().toLowerCase();
    if (!token) continue;
    const match = /^(\d+)x(\d+)$/.exec(token);
    if (!match) throw new Error(`Invalid viewport "${raw.trim()}": expected WIDTHxHEIGHT, e.g. 1440x900`);
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 200 || width > 4096 || height < 200 || height > 4096) {
      throw new Error(`Viewport "${token}" is out of range (200-4096 pixels per side)`);
    }
    const key = `${width}x${height}`;
    if (seen.has(key)) continue;
    seen.add(key);
    viewports.push({ width, height });
  }
  if (viewports.length === 0) throw new Error('At least one WIDTHxHEIGHT viewport is required');
  return viewports;
}

/** Normalizes the office base URL and rejects non-HTTP(S) targets. */
export function normalizeBaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid office URL "${value}"`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Office URL must be http(s), got "${url.protocol}"`);
  }
  url.search = '';
  url.hash = '';
  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname}`;
}

function parseTabs(value) {
  const byId = new Map(SMOKE_TABS.map((tab) => [tab.id, tab]));
  const tabs = [];
  const seen = new Set();
  for (const raw of value.split(',')) {
    const id = raw.trim().toLowerCase();
    if (!id) continue;
    const tab = byId.get(id);
    if (!tab) {
      throw new Error(`Unknown tab "${id}". Valid tabs: ${[...byId.keys()].join(', ')}`);
    }
    if (seen.has(id)) continue;
    seen.add(id);
    tabs.push(tab);
  }
  if (tabs.length === 0) throw new Error('At least one tab is required');
  return tabs;
}

export function parseArgs(argv) {
  const options = {
    url: normalizeBaseUrl(DEFAULT_URL),
    out: null,
    chrome: process.env.CHROME_PATH || null,
    viewports: DEFAULT_VIEWPORTS,
    tabs: SMOKE_TABS,
    timeoutMs: 20_000,
    screenshots: true,
    chromeArgs: [],
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      return value;
    };
    if (arg === '--url') options.url = normalizeBaseUrl(next());
    else if (arg.startsWith('--url=')) options.url = normalizeBaseUrl(arg.slice('--url='.length));
    else if (arg === '--out') options.out = path.resolve(next());
    else if (arg.startsWith('--out=')) options.out = path.resolve(arg.slice('--out='.length));
    else if (arg === '--chrome') options.chrome = next();
    else if (arg.startsWith('--chrome=')) options.chrome = arg.slice('--chrome='.length);
    else if (arg === '--viewports') options.viewports = parseViewports(next());
    else if (arg.startsWith('--viewports=')) options.viewports = parseViewports(arg.slice('--viewports='.length));
    else if (arg === '--tabs') options.tabs = parseTabs(next());
    else if (arg.startsWith('--tabs=')) options.tabs = parseTabs(arg.slice('--tabs='.length));
    else if (arg === '--timeout-ms') options.timeoutMs = parseTimeout(next());
    else if (arg.startsWith('--timeout-ms=')) options.timeoutMs = parseTimeout(arg.slice('--timeout-ms='.length));
    else if (arg === '--chrome-arg') options.chromeArgs.push(next());
    else if (arg.startsWith('--chrome-arg=')) options.chromeArgs.push(arg.slice('--chrome-arg='.length));
    else if (arg === '--no-screenshots') options.screenshots = false;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown option "${arg}" (try --help)`);
  }
  return options;
}

function parseTimeout(value) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms < 100 || ms > 300_000) {
    throw new Error(`Invalid timeout "${value}": expected milliseconds between 100 and 300000`);
  }
  return Math.trunc(ms);
}

export function usage() {
  return [
    'Usage: npm run smoke [-- options]',
    '',
    'Options:',
    '  --url <url>              Office server URL (default http://127.0.0.1:4520)',
    '  --out <dir>              Directory for screenshots (default a new temp directory)',
    '  --chrome <path>          Chrome/Chromium executable (or set CHROME_PATH)',
    '  --viewports <list>       Comma-separated WIDTHxHEIGHT list (default 1440x900,390x844)',
    `  --tabs <list>            Comma-separated tab ids: ${SMOKE_TABS.map((t) => t.id).join(', ')}`,
    '  --timeout-ms <ms>        Per-step timeout (default 20000)',
    '  --chrome-arg <arg>       Extra Chrome argument (repeatable)',
    '  --no-screenshots         Skip PNG captures',
    '  -h, --help               Show this help',
  ].join('\n');
}

function isExecutable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Finds Chrome on PATH or in the usual macOS application folders. */
export function findChrome(custom) {
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'];
  const onPath = (name) => {
    const entries = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    for (const dir of entries) {
      const candidate = path.join(dir, name);
      if (isExecutable(candidate)) return candidate;
    }
    return null;
  };
  if (custom) {
    if (custom.includes(path.sep) || custom.startsWith('.')) {
      const resolved = path.resolve(custom);
      if (isExecutable(resolved)) return resolved;
      throw new Error(`Chrome executable not found or not executable: "${custom}"`);
    }
    const found = onPath(custom);
    if (found) return found;
    throw new Error(`Chrome executable "${custom}" was not found on PATH`);
  }
  for (const name of names) {
    const found = onPath(name);
    if (found) return found;
  }
  const macCandidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  ];
  for (const candidate of macCandidates) {
    if (isExecutable(candidate)) return candidate;
  }
  throw new Error(
    'No Chrome/Chromium executable found. Install one, set CHROME_PATH, or pass --chrome <path>.',
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function stopChrome(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const killer = setTimeout(() => child.kill('SIGKILL'), 1500);
  await Promise.race([exited, delay(2500)]);
  clearTimeout(killer);
}

async function removeProfile(dir) {
  // Chrome's child processes can still be closing files for a moment after the main process exits.
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      await delay(100);
    }
  }
}

function launchChrome(chromePath, extraArgs, timeoutMs) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-smoke-profile-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    ...extraArgs,
    'about:blank',
  ];
  const child = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  child.on('error', () => {});
  const ready = new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      finish(new Error(`Chrome did not open a DevTools endpoint within ${timeoutMs} ms.\n${stderr.slice(-1000)}`));
    }, timeoutMs);
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stderr.off('data', onData);
      child.off('error', onError);
      child.off('exit', onExit);
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      stderr += chunk.toString();
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
      if (match) {
        child.stderr.on('data', () => {});
        finish(null, match[1]);
      }
    };
    const onError = (error) => finish(new Error(`Could not launch Chrome at "${chromePath}": ${error.message}`));
    const onExit = (code, signal) =>
      finish(
        new Error(
          `Chrome exited before opening DevTools (code ${code}, signal ${signal}).\n${stderr.slice(-1000)}`,
        ),
      );
    child.stderr.on('data', onData);
    child.once('error', onError);
    child.once('exit', onExit);
  });
  return ready
    .then((wsUrl) => ({ child, userDataDir, wsUrl }))
    .catch((error) => {
      child.kill('SIGKILL');
      fs.rmSync(userDataDir, { recursive: true, force: true });
      throw error;
    });
}

async function findPageTarget(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const list = await response.json();
        const page = list.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch (error) {
      lastError = error;
    }
    await delay(50);
  }
  throw new Error(`Could not find a Chrome page target on port ${port}${lastError ? `: ${lastError.message}` : ''}`);
}

class CdpConnection {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ws = null;
  }

  async open(timeoutMs) {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out connecting to Chrome DevTools')), timeoutMs);
      const onOpen = () => {
        clearTimeout(timer);
        ws.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        clearTimeout(timer);
        ws.removeEventListener('open', onOpen);
        reject(new Error('Could not connect to Chrome DevTools'));
      };
      ws.addEventListener('open', onOpen, { once: true });
      ws.addEventListener('error', onError, { once: true });
    });
    ws.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString());
      } catch {
        return;
      }
      if (typeof message.id === 'number') {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message || 'CDP error'}`));
        else pending.resolve(message.result ?? {});
      } else if (typeof message.method === 'string') {
        for (const handler of this.listeners.get(message.method) ?? []) handler(message.params ?? {});
      }
    });
    ws.addEventListener('close', () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Chrome DevTools connection closed'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 15_000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP connection is not open (${method})`));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timed out after ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, handler) {
    const handlers = this.listeners.get(method) ?? [];
    handlers.push(handler);
    this.listeners.set(method, handlers);
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // Ignore close failures during cleanup.
    }
  }
}

async function evaluate(client, expression, timeoutMs) {
  const result = await client.send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true },
    timeoutMs,
  );
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'evaluation failed';
    throw new Error(`Page evaluation failed: ${detail}`);
  }
  return result.result?.value;
}

async function waitForValue(client, expression, predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastValue;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      lastValue = await evaluate(client, expression, timeoutMs);
      if (predicate(lastValue)) return lastValue;
    } catch (error) {
      lastError = error;
    }
    await delay(80);
  }
  const suffix = lastError ? ` (last evaluation error: ${lastError.message})` : ` (last value: ${JSON.stringify(lastValue)})`;
  throw new Error(`Timed out waiting for ${label}${suffix}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  const baseUrl = options.url;
  let stateResponse;
  try {
    stateResponse = await fetch(`${baseUrl}/api/state`, { signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    throw new Error(`Could not reach the office server at ${baseUrl}: ${error.message}. Start it with "npm start" first.`);
  }
  if (!stateResponse.ok) {
    throw new Error(`Office server at ${baseUrl} returned HTTP ${stateResponse.status} for /api/state`);
  }

  const chromePath = findChrome(options.chrome);
  const outDir = options.out ?? fs.mkdtempSync(path.join(os.tmpdir(), 'office-browser-smoke-'));
  if (options.screenshots) fs.mkdirSync(outDir, { recursive: true });

  const { child, userDataDir, wsUrl } = await launchChrome(chromePath, options.chromeArgs, options.timeoutMs);
  const failures = [];
  const screenshots = [];
  let client = null;
  try {
    const devtoolsPort = new URL(wsUrl).port;
    const pageWsUrl = await findPageTarget(devtoolsPort, options.timeoutMs);
    client = new CdpConnection(pageWsUrl);
    await client.open(options.timeoutMs);

    let current = 'startup';
    const recordError = (message) => {
      failures.push(`${current}: ${message}`);
    };
    client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      const description =
        exceptionDetails?.exception?.description || exceptionDetails?.text || 'Uncaught exception';
      recordError(description.split('\n')[0]);
    });
    client.on('Runtime.consoleAPICalled', ({ type, args }) => {
      if (type !== 'error' && type !== 'assert') return;
      const text = (args ?? [])
        .map((arg) => arg.value ?? arg.description ?? arg.unserializableValue ?? '')
        .filter(Boolean)
        .join(' ');
      recordError(`console.${type}: ${text || '(no message)'}`);
    });
    client.on('Log.entryAdded', ({ entry }) => {
      if (!entry || entry.level !== 'error') return;
      const location = entry.url ? ` (${entry.url})` : '';
      recordError(`browser error: ${entry.text}${location}`);
    });

    await client.send('Page.enable', {}, options.timeoutMs);
    await client.send('Runtime.enable', {}, options.timeoutMs);
    await client.send('Log.enable', {}, options.timeoutMs);
    await client.send(
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
      options.timeoutMs,
    );

    for (const viewport of options.viewports) {
      const { width, height } = viewport;
      const viewportLabel = `${width}x${height}`;
      await client.send(
        'Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: 1, mobile: width < 600 },
        options.timeoutMs,
      );
      current = `${viewportLabel} ${options.tabs[0].id}`;
      await client.send(
        'Page.navigate',
        { url: `${baseUrl}/#${options.tabs[0].id}` },
        options.timeoutMs,
      );
      await waitForValue(
        client,
        `(() => {
          const main = document.getElementById('office-main');
          const h1 = document.querySelector('.app-header h1')?.textContent?.trim() ?? '';
          const busy = Boolean(document.querySelector('[aria-busy="true"]'));
          const text = document.body?.innerText ?? '';
          const fatal = text.includes('Could not reach the office server') || text.includes('Restart the office server');
          return { ready: Boolean(main) && !busy && !fatal && h1 === ${JSON.stringify(options.tabs[0].title)} };
        })()`,
        (value) => Boolean(value?.ready),
        options.timeoutMs,
        `the ${options.tabs[0].title} tab at ${viewportLabel}`,
      );

      for (const tab of options.tabs) {
        current = `${viewportLabel} ${tab.id}`;
        if (tab.id !== options.tabs[0].id) {
          await evaluate(
            client,
            `(() => { if (window.location.hash !== ${JSON.stringify(`#${tab.id}`)}) window.location.hash = ${JSON.stringify(`#${tab.id}`)}; })()`,
            options.timeoutMs,
          );
        }
        await waitForValue(
          client,
          `(() => {
            const main = document.getElementById('office-main');
            const h1 = document.querySelector('.app-header h1')?.textContent?.trim() ?? '';
            const busy = Boolean(document.querySelector('[aria-busy="true"]'));
            return { ready: Boolean(main) && !busy && h1 === ${JSON.stringify(tab.title)}, h1, hash: window.location.hash };
          })()`,
          (value) => Boolean(value?.ready) && hashMatchesTab(value.hash ?? '', tab.id),
          options.timeoutMs,
          `the ${tab.title} tab at ${viewportLabel}`,
        );
        await evaluate(
          client,
          'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
          options.timeoutMs,
        );

        const result = await evaluate(
          client,
          `(() => {
            const main = document.getElementById('office-main');
            const doc = document.documentElement;
            const h1 = document.querySelector('.app-header h1')?.textContent?.trim() ?? '';
            const nav = document.querySelector('[data-sidebar="menu-button"][aria-current="page"]')?.textContent?.trim() ?? '';
            const text = document.body?.innerText ?? '';
            const fatal = text.includes('Could not reach the office server') || text.includes('Restart the office server');
            const overflowX = Math.max(doc.scrollWidth - doc.clientWidth, main ? main.scrollWidth - main.clientWidth : 0);
            const navLabels = document.querySelectorAll('[data-sidebar="menu-button"]').length;
            const menuTrigger = Boolean(document.querySelector('[data-slot="sidebar-trigger"]'));
            return {
              title: document.title,
              h1,
              nav,
              fatal,
              overflowX,
              navLabels,
              menuTrigger,
              desktop: window.innerWidth >= 768,
              hash: window.location.hash,
              width: window.innerWidth,
              height: window.innerHeight,
            };
          })()`,
          options.timeoutMs,
        );
        if (result.h1 !== tab.title) {
          failures.push(`${current}: heading is "${result.h1}", expected "${tab.title}"`);
        }
        if (!result.title.startsWith(`${tab.title} · `)) {
          failures.push(`${current}: document title is "${result.title}"`);
        }
        if (result.desktop) {
          if (!result.nav.includes(tab.nav)) {
            failures.push(`${current}: active sidebar item is "${result.nav}"`);
          }
          if (result.navLabels !== SMOKE_TABS.length) {
            failures.push(`${current}: sidebar exposes ${result.navLabels} tabs, expected ${SMOKE_TABS.length}`);
          }
        } else if (!result.menuTrigger) {
          failures.push(`${current}: mobile navigation trigger is missing`);
        }
        if (result.fatal) failures.push(`${current}: page reported a connection or server-version error`);
        if (!hashMatchesTab(result.hash, tab.id)) failures.push(`${current}: hash is "${result.hash}"`);
        if (result.overflowX > 1) {
          failures.push(`${current}: horizontal overflow of ${result.overflowX}px`);
        }

        if (options.screenshots) {
          const shot = await client.send(
            'Page.captureScreenshot',
            { format: 'png', fromSurface: true, captureBeyondViewport: false },
            options.timeoutMs,
          );
          const file = path.join(outDir, `${viewportLabel}-${tab.id}.png`);
          fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
          screenshots.push(file);
        }
      }
    }
  } finally {
    client?.close();
    await stopChrome(child);
    await removeProfile(userDataDir);
  }

  if (failures.length > 0) {
    console.error(`Browser smoke failed for ${baseUrl}:`);
    for (const failure of failures) console.error(`  - ${failure}`);
    if (screenshots.length > 0) console.error(`Screenshots: ${outDir}`);
    process.exitCode = 1;
    return;
  }
  const checked = options.tabs.length * options.viewports.length;
  console.log(
    `Browser smoke OK: ${options.tabs.length} tabs × ${options.viewports.map((v) => `${v.width}x${v.height}`).join(', ')} (${checked} views, no page errors or horizontal overflow).`,
  );
  if (options.screenshots) console.log(`Screenshots (${screenshots.length}): ${outDir}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error?.message ?? String(error));
    process.exitCode = 1;
  });
}
