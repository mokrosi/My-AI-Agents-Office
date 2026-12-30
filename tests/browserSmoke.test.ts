import { describe, expect, it } from 'vitest';
import path from 'node:path';

// @ts-ignore - plain ESM tooling script without type declarations
import {
  SMOKE_TABS,
  findChrome,
  hashMatchesTab,
  normalizeBaseUrl,
  parseArgs,
  parseViewports,
  usage,
} from '../scripts/browser-smoke.mjs';

describe('browser smoke script helpers', () => {
  it('parses and deduplicates viewports', () => {
    expect(parseViewports('1440x900, 390x844,1440x900')).toEqual([
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]);
    expect(() => parseViewports('')).toThrow(/WIDTHxHEIGHT/);
    expect(() => parseViewports('wide')).toThrow(/Invalid viewport/);
    expect(() => parseViewports('100x100')).toThrow(/out of range/);
  });

  it('normalizes HTTP URLs and rejects other schemes', () => {
    expect(normalizeBaseUrl('http://127.0.0.1:4520/#tasks/1')).toBe('http://127.0.0.1:4520');
    expect(normalizeBaseUrl('https://office.test/sub/?x=1#brain')).toBe('https://office.test/sub');
    expect(() => normalizeBaseUrl('ftp://office.test')).toThrow(/http\(s\)/);
    expect(() => normalizeBaseUrl('not a url')).toThrow(/Invalid office URL/);
  });

  it('accepts tab hashes with nested routes', () => {
    expect(hashMatchesTab('#tasks', 'tasks')).toBe(true);
    expect(hashMatchesTab('#tasks/t123', 'tasks')).toBe(true);
    expect(hashMatchesTab('#tasksomething', 'tasks')).toBe(false);
    expect(hashMatchesTab('#brain', 'tasks')).toBe(false);
  });

  it('parses CLI overrides and validates unknown options', () => {
    const args = parseArgs([
      '--url',
      'https://office.test/',
      '--out',
      'smoke-out',
      '--chrome',
      '/bin/true',
      '--viewports=1000x700',
      '--tabs',
      'tasks,office,tasks',
      '--timeout-ms',
      '5000',
      '--no-screenshots',
      '--chrome-arg=--lang=en-US',
    ]);
    expect(args.url).toBe('https://office.test');
    expect(args.out).toBe(path.resolve('smoke-out'));
    expect(args.chrome).toBe('/bin/true');
    expect(args.viewports).toEqual([{ width: 1000, height: 700 }]);
    expect(args.tabs.map((tab: { id: string }) => tab.id)).toEqual(['tasks', 'office']);
    expect(args.timeoutMs).toBe(5000);
    expect(args.screenshots).toBe(false);
    expect(args.chromeArgs).toEqual(['--lang=en-US']);
    expect(() => parseArgs(['--bogus'])).toThrow(/Unknown option/);
    expect(() => parseArgs(['--tabs', 'nope'])).toThrow(/Unknown tab/);
    expect(() => parseArgs(['--timeout-ms', '0'])).toThrow(/Invalid timeout/);
    expect(() => parseArgs(['--url'])).toThrow(/Missing value/);
  });

  it('lists the full office navigation and explains usage', () => {
    expect(SMOKE_TABS.map((tab: { id: string }) => tab.id)).toEqual([
      'office',
      'tasks',
      'team',
      'providers',
      'live',
      'routines',
      'skills',
      'brain',
      'projects',
    ]);
    expect(usage()).toContain('--url <url>');
    expect(usage()).toContain('--no-screenshots');
  });

  it('reports a missing explicit Chrome executable', () => {
    expect(() => findChrome('/definitely/missing/chrome')).toThrow(/not found or not executable/);
  });
});
