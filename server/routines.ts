import fs from 'node:fs';
import path from 'node:path';
import type { Agent, Routine, RoutineWhen } from '../shared/types.ts';
import { isProviderId, isValidModelForProvider } from '../shared/providers.ts';
import { DEPARTMENT_IDS } from './roster.ts';
import { readJson } from './config.ts';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTime(s: unknown): s is string {
  return typeof s === 'string' && HHMM.test(s);
}

function minutesOf(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Validates routines against the roster. Returns plain-English problems. */
export function validateRoutines(routines: Routine[], agents: Agent[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const r of routines) {
    const label = r?.id || '(no id)';
    if (!r || typeof r !== 'object') {
      problems.push('A routine entry is not an object.');
      continue;
    }
    if (!r.id || !/^[a-z][a-z0-9-]*$/.test(r.id)) problems.push(`Routine "${label}": id must be short, lower-case and use only letters, digits and dashes.`);
    if (ids.has(r.id)) problems.push(`Routine "${label}": duplicate id.`);
    ids.add(r.id);
    if (!DEPARTMENT_IDS.includes(r.dept)) problems.push(`Routine "${label}": unknown department "${r.dept}".`);
    const agent = agents.find((a) => a.id === r.agent);
    if (!agent) problems.push(`Routine "${label}": unknown agent "${r.agent}".`);
    else if (agent.department !== r.dept) problems.push(`Routine "${label}": agent "${r.agent}" is not in department "${r.dept}".`);
    if (r.team && agent && !agent.lead) problems.push(`Routine "${label}": team routines must be owned by the department lead.`);
    if (r.provider !== undefined && !isProviderId(r.provider)) problems.push(`Routine "${label}": unknown provider "${String(r.provider)}".`);
    if (r.model !== undefined) {
      const provider = (isProviderId(r.provider) ? r.provider : agent?.provider) ?? 'claude';
      if (!isValidModelForProvider(provider, r.model)) problems.push(`Routine "${label}": invalid model "${r.model}" for ${provider}.`);
    }
    if (!r.title || r.title.length > 90) problems.push(`Routine "${label}": title must be 1-90 characters.`);
    if (!r.text || !r.text.trim()) problems.push(`Routine "${label}": text is empty.`);
    problems.push(...validateWhen(r.when, label));
  }
  return problems;
}

export function validateWhen(when: RoutineWhen | undefined, label: string): string[] {
  const problems: string[] = [];
  if (!when || typeof when !== 'object') return [`Routine "${label}": missing "when" schedule.`];
  const start = 'start' in when && when.start !== undefined ? when.start : undefined;
  if (start !== undefined && !DATE.test(start)) problems.push(`Routine "${label}": start must be YYYY-MM-DD.`);
  switch (when.kind) {
    case 'daily':
    case 'weekdays':
      if (!isValidTime((when as { at?: unknown }).at)) problems.push(`Routine "${label}": "at" must be HH:MM (24-hour).`);
      break;
    case 'weekly': {
      if (!isValidTime(when.at)) problems.push(`Routine "${label}": "at" must be HH:MM (24-hour).`);
      if (!Array.isArray(when.days) || when.days.length === 0 || when.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
        problems.push(`Routine "${label}": "days" must list weekdays 0-6 (0 = Sunday).`);
      }
      break;
    }
    case 'hourly':
      if (!isValidTime(when.from) || !isValidTime(when.to) || minutesOf(when.from) >= minutesOf(when.to)) {
        problems.push(`Routine "${label}": hourly routines need from/to as HH:MM with from before to.`);
      }
      if (!Number.isInteger(when.every) || when.every < 1 || when.every > 24) problems.push(`Routine "${label}": hourly "every" must be 1-24.`);
      break;
    case 'minutes':
      if (!Number.isInteger(when.every) || when.every < 1) problems.push(`Routine "${label}": minutes "every" must be a positive integer.`);
      break;
    default:
      problems.push(`Routine "${label}": unknown schedule kind "${(when as { kind?: string }).kind}".`);
  }
  return problems;
}

function dateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Computes the next occurrence strictly after `from` for a routine schedule, in local time.
 * Returns null when the schedule can never fire (e.g. hourly window fully in the past with weekdaysOnly).
 */
export function nextRun(when: RoutineWhen, from: Date = new Date()): Date | null {
  const startMs = 'start' in when && when.start ? new Date(`${when.start}T00:00:00`).getTime() : null;
  const earliest = startMs !== null && Number.isFinite(startMs) ? Math.max(from.getTime(), startMs) : from.getTime();
  const after = new Date(earliest);

  if (when.kind === 'minutes') {
    const step = Math.max(1, when.every) * 60_000;
    return new Date(after.getTime() + step);
  }

  const at = when.kind === 'hourly' ? when.from : when.at;
  const [h, m] = at.split(':').map(Number);
  const target = (h ?? 0) * 60 + (m ?? 0);

  if (when.kind === 'hourly') {
    // Find the next slot at from + k*every hours where the time is still <= to and after `from`.
    const fromMin = minutesOf(when.from);
    const toMin = minutesOf(when.to);
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const day = new Date(after.getFullYear(), after.getMonth(), after.getDate() + dayOffset);
      if (when.weekdaysOnly && (day.getDay() === 0 || day.getDay() === 6)) continue;
      for (let slot = fromMin; slot <= toMin; slot += Math.max(1, when.every) * 60) {
        const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, slot, 0, 0);
        if (candidate.getTime() > earliest) return candidate;
      }
    }
    return null;
  }

  for (let dayOffset = 0; dayOffset < 400; dayOffset++) {
    const day = new Date(after.getFullYear(), after.getMonth(), after.getDate() + dayOffset);
    const dow = day.getDay();
    if (when.kind === 'weekdays' && (dow === 0 || dow === 6)) continue;
    if (when.kind === 'weekly' && !when.days.includes(dow)) continue;
    const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(target / 60), target % 60, 0, 0);
    if (candidate.getTime() > earliest) return candidate;
  }
  return null;
}

export function loadRoutines(root: string): { routines: Routine[]; path: string } {
  const file = path.join(root, 'routines.json');
  const data = readJson<{ routines?: Routine[] }>(file, { routines: [] });
  const list = Array.isArray(data.routines) ? data.routines : [];
  // A half-edited entry must not reach the scheduler, where a missing schedule would crash the server.
  const routines = list.filter((r) => {
    const problems = r && typeof r === 'object' && r.when ? validateWhen(r.when, String(r.id)) : ['missing schedule'];
    if (problems.length) {
      console.error(`Ignoring a routine in routines.json: ${problems.join(' ')}`);
      // The next save writes only the valid entries, so keep the original.
      try {
        fs.copyFileSync(file, `${file}.corrupt`);
      } catch {
        /* best effort */
      }
    }
    return problems.length === 0;
  });
  return { routines, path: file };
}

export function saveRoutines(root: string, routines: Routine[]): void {
  const file = path.join(root, 'routines.json');
  fs.writeFileSync(file, JSON.stringify({ routines }, null, 2) + '\n', 'utf8');
}

export function describeWhen(when: RoutineWhen): string {
  switch (when.kind) {
    case 'daily':
      return `Every day at ${when.at}`;
    case 'weekdays':
      return `Every weekday at ${when.at}`;
    case 'weekly': {
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return `Every ${when.days.map((d) => names[d] ?? d).join(', ')} at ${when.at}`;
    }
    case 'hourly':
      return `Every ${when.every}h from ${when.from} to ${when.to}${when.weekdaysOnly ? ' on weekdays' : ''}`;
    case 'minutes':
      return `Every ${when.every} minute${when.every === 1 ? '' : 's'}`;
  }
}

export function isWeekend(d: Date): boolean {
  return d.getDay() === 0 || d.getDay() === 6;
}

export { dateString };
