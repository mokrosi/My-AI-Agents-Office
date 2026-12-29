import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, ROOT } from './config.ts';
import { loadRoster, DEPARTMENTS, deptAgents } from './roster.ts';
import { loadBrain } from './brain.ts';
import { loadSkills } from './skills.ts';
import { loadRoutines, validateRoutines } from './routines.ts';
import { probeProviders } from './providers.ts';
import { PROVIDERS } from '../shared/providers.ts';

export function hooksInstalled(): boolean {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  try {
    const text = fs.readFileSync(path.join(dir, 'settings.json'), 'utf8');
    return text.includes('coding-office-hook.mjs');
  } catch {
    return false;
  }
}

function main(): void {
  const config = loadConfig(ROOT);
  const roster = loadRoster(ROOT, config.brainPath);
  const brain = loadBrain(config.brainPath);
  const skills = loadSkills(config.brainPath, roster.agents, ROOT);
  const { routines } = loadRoutines(ROOT);
  const routineProblems = validateRoutines(routines, roster.agents);
  const problems: string[] = [];

  console.log(`Office: ${config.name}  ·  brain: ${config.brain}  ·  port ${config.port}  ·  default ${config.provider}${config.model ? ` / ${config.model}` : ''}`);
  console.log(`Roster: ${roster.agents.length} seats in ${DEPARTMENTS.length} pods`);
  for (const dept of DEPARTMENTS) {
    console.log(`  ${dept.label.padEnd(12)} ${deptAgents(roster.agents, dept.id).map((a) => `${a.name}${a.lead ? '*' : ''}${a.provider ? ` [${PROVIDERS[a.provider].shortLabel}]` : ''}`).join(', ')}`);
  }
  console.log('Providers:');
  for (const p of probeProviders()) {
    console.log(`  ${PROVIDERS[p.id].label.padEnd(20)} ${p.command.padEnd(14)} ${p.available ? `available${p.version ? ` (${p.version})` : ''}` : 'NOT INSTALLED'}`);
  }
  problems.push(...roster.problems);
  console.log(`Brain: ${brain.notes.length} notes, ${brain.links.length} links`);
  problems.push(...brain.problems);
  console.log(`Skills: ${skills.length}`);
  for (const s of skills) {
    const bind = [...s.agents, ...s.departments].join(', ') || '—';
    console.log(`  ${s.name.padEnd(20)} [${s.source}] ${bind}${s.problems.length ? `  (${s.problems.length} problem${s.problems.length === 1 ? '' : 's'})` : ''}`);
    problems.push(...s.problems);
  }
  console.log(`Routines: ${routines.length}`);
  for (const r of routines) console.log(`  ${r.id.padEnd(20)} ${r.dept} / ${r.agent}${r.paused ? ' (paused)' : ''}`);
  problems.push(...routineProblems);
  for (const r of routines) {
    if (r.projectId && !config.projects.some((p) => p.id === r.projectId)) {
      problems.push(`Routine "${r.id}" names unknown project "${r.projectId}".`);
    }
  }
  console.log(`Projects: ${config.projects.length}`);
  for (const p of config.projects) {
    const abs = path.isAbsolute(p.path) ? p.path : path.resolve(ROOT, p.path);
    const exists = fs.existsSync(abs);
    const git = exists && fs.existsSync(path.join(abs, '.git'));
    console.log(`  ${p.id.padEnd(20)} ${p.path}${exists ? '' : '  (MISSING)'}${exists && !git ? '  (not a git repo)' : ''}`);
    if (!exists) problems.push(`Project "${p.id}" folder does not exist: ${p.path}`);
  }
  console.log(`Hooks: ${hooksInstalled() ? 'installed in Claude Code settings' : 'not installed (run: npm run hooks:install)'}`);

  if (problems.length) {
    console.error(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}:`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log('\nEverything checks out.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main();
}
