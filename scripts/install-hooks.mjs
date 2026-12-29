#!/usr/bin/env node
// Installs (or removes) the Coding Agents Office hook into ~/.claude/settings.json.
// Usage: npm run hooks:install
//        npm run hooks:uninstall
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = 'coding-office-hook.mjs';
const HOOK_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', MARKER);
const EVENTS = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'Stop',
  'StopFailure',
  'Notification',
  'PermissionRequest',
  'PermissionDenied',
  'SubagentStart',
  'SubagentStop',
  'SessionEnd',
];

export function settingsPath() {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return path.join(dir, 'settings.json');
}

export function commandFor(script = HOOK_SCRIPT) {
  return `node "${script}"`;
}

function containsOurHook(hook) {
  return typeof hook?.command === 'string' && hook.command.includes(MARKER);
}

/** Installs the hook entries into settings object (mutates a copy) and returns {settings, changed}. */
export function installInto(settings, command) {
  const out = structuredClone(settings ?? {});
  if (!out.hooks || typeof out.hooks !== 'object') out.hooks = {};
  let changed = false;
  for (const event of EVENTS) {
    const entries = Array.isArray(out.hooks[event]) ? out.hooks[event] : [];
    const ours = entries.flatMap((entry) => (Array.isArray(entry?.hooks) ? entry.hooks.filter(containsOurHook) : []));
    if (ours.length > 0) {
      // The repository may have moved since the hook was installed.
      for (const hook of ours) {
        if (hook.command === command) continue;
        hook.command = command;
        changed = true;
      }
      continue;
    }
    entries.push({ hooks: [{ type: 'command', command }] });
    out.hooks[event] = entries;
    changed = true;
  }
  return { settings: out, changed };
}

export function uninstallFrom(settings) {
  const out = structuredClone(settings ?? {});
  let changed = false;
  if (out.hooks && typeof out.hooks === 'object') {
    for (const event of Object.keys(out.hooks)) {
      const entries = out.hooks[event];
      if (!Array.isArray(entries)) continue;
      const kept = [];
      for (const entry of entries) {
        const hooks = Array.isArray(entry?.hooks) ? entry.hooks : [];
        const remaining = hooks.filter((h) => !containsOurHook(h));
        if (remaining.length !== hooks.length) changed = true;
        if (remaining.length > 0) kept.push({ ...entry, hooks: remaining });
      }
      if (kept.length === 0) delete out.hooks[event];
      else out.hooks[event] = kept;
    }
  }
  return { settings: out, changed };
}

function main() {
  const uninstall = process.argv.includes('--uninstall');
  const file = settingsPath();
  let settings = {};
  if (fs.existsSync(file)) {
    try {
      settings = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      console.error(`Cannot read ${file}: it is not valid JSON. Fix it first — nothing was changed.`);
      process.exit(1);
    }
  }
  const result = uninstall ? uninstallFrom(settings) : installInto(settings, commandFor());
  if (!result.changed) {
    console.log(uninstall ? 'Coding Agents Office hooks are not installed.' : 'Coding Agents Office hooks are already installed.');
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.backup-coding-office`);
  fs.writeFileSync(file, JSON.stringify(result.settings, null, 2) + '\n', 'utf8');
  console.log(
    uninstall
      ? `Removed Coding Agents Office hooks from ${file}.`
      : `Installed Coding Agents Office hooks into ${file}. Restart Claude Code sessions to pick them up.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
