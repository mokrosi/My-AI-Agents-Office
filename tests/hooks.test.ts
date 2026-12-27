import { describe, expect, it } from 'vitest';

// @ts-ignore - plain ESM installer script without type declarations
import { installInto, uninstallFrom, commandFor } from '../scripts/install-hooks.mjs';

const EVENTS = ['SessionStart', 'PreToolUse', 'Stop', 'SessionEnd'];

describe('Claude Code hook installer', () => {
  it('installs our hook for every event and is idempotent', () => {
    const cmd = commandFor('/office/hooks/coding-office-hook.mjs');
    expect(cmd).toContain('coding-office-hook.mjs');
    const first = installInto({}, cmd);
    expect(first.changed).toBe(true);
    for (const ev of EVENTS) {
      expect(Array.isArray(first.settings.hooks[ev])).toBe(true);
    }
    const second = installInto(first.settings, cmd);
    expect(second.changed).toBe(false);
    expect(second.settings.hooks.Stop[0].hooks).toHaveLength(1);
  });

  it('keeps existing user hooks and settings untouched', () => {
    const existing = {
      theme: 'dark',
      hooks: {
        Stop: [{ hooks: [{ type: 'command', command: 'echo done' }] }],
      },
    };
    const { settings } = installInto(existing, commandFor('/x/coding-office-hook.mjs'));
    expect(settings.theme).toBe('dark');
    expect(settings.hooks.Stop).toHaveLength(2);
    expect(settings.hooks.Stop[0].hooks[0].command).toBe('echo done');
    expect(existing.hooks.Stop).toHaveLength(1);
  });

  it('uninstalls only our hook and removes empty event lists', () => {
    const installed = installInto({ hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo done' }] }] } }, commandFor('/x/coding-office-hook.mjs')).settings;
    const removed = uninstallFrom(installed);
    expect(removed.changed).toBe(true);
    expect(removed.settings.hooks.Stop).toEqual([{ hooks: [{ type: 'command', command: 'echo done' }] }]);
    expect(removed.settings.hooks.SessionStart).toBeUndefined();
    expect(uninstallFrom(removed.settings).changed).toBe(false);
  });
});
