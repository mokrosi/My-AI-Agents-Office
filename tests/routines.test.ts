import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { describeWhen, isValidTime, loadRoutines, nextRun, validateRoutines } from '../server/routines.ts';
import { loadRoster } from '../server/roster.ts';
import { ROOT } from '../server/config.ts';
import type { Agent, Routine } from '../shared/types.ts';

const agents: Agent[] = [
  { id: 'lead', department: 'quality', lead: true, name: 'LEAD', role: 'Lead', does: 'Leads.', tools: [] },
  { id: 'dev', department: 'quality', lead: false, name: 'DEV', role: 'Dev', does: 'Tests.', tools: [] },
];

function routine(over: Partial<Routine> = {}): Routine {
  return { id: 'r1', dept: 'quality', agent: 'lead', title: 'Nightly run', text: 'Do the thing.', when: { kind: 'daily', at: '09:30' }, ...over };
}

describe('nextRun', () => {
  it('daily: fires later today or tomorrow', () => {
    const from = new Date(2026, 0, 5, 8, 0, 0); // Monday 08:00
    expect(nextRun({ kind: 'daily', at: '09:30' }, from)!.getTime()).toBe(new Date(2026, 0, 5, 9, 30).getTime());
    const late = new Date(2026, 0, 5, 10, 0, 0);
    expect(nextRun({ kind: 'daily', at: '09:30' }, late)!.getTime()).toBe(new Date(2026, 0, 6, 9, 30).getTime());
  });

  it('weekdays: skips the weekend', () => {
    const fridayEvening = new Date(2026, 0, 9, 18, 0, 0); // Friday
    expect(nextRun({ kind: 'weekdays', at: '09:00' }, fridayEvening)!.getDay()).toBe(1); // Monday
  });

  it('weekly: finds the next listed day', () => {
    const monday = new Date(2026, 0, 5, 12, 0, 0);
    const next = nextRun({ kind: 'weekly', days: [1, 4], at: '09:00' }, monday)!;
    expect(next.getDay()).toBe(4);
    expect(next.getDate()).toBe(8);
  });

  it('respects the start date', () => {
    const from = new Date(2026, 0, 5, 8, 0, 0);
    const next = nextRun({ kind: 'daily', at: '09:30', start: '2026-02-01' }, from)!;
    expect(next.getTime()).toBe(new Date(2026, 1, 1, 9, 30).getTime());
  });

  it('hourly: stays inside the window and honours weekdaysOnly', () => {
    const sat = new Date(2026, 0, 10, 10, 0, 0); // Saturday
    const next = nextRun({ kind: 'hourly', every: 2, from: '09:00', to: '17:00', weekdaysOnly: true }, sat)!;
    expect(next.getDay()).toBe(1);
    expect(next.getHours()).toBe(9);
    const mid = new Date(2026, 0, 5, 10, 30, 0); // Monday 10:30
    expect(nextRun({ kind: 'hourly', every: 2, from: '09:00', to: '17:00' }, mid)!.getHours()).toBe(11);
  });

  it('minutes: adds the interval', () => {
    const from = new Date(2026, 0, 5, 8, 0, 0);
    expect(nextRun({ kind: 'minutes', every: 15 }, from)!.getTime() - from.getTime()).toBe(15 * 60_000);
  });
});

describe('validateRoutines', () => {
  it('accepts valid routines', () => {
    expect(validateRoutines([routine()], agents)).toEqual([]);
  });

  it('flags unknown agents, wrong pods, bad schedules and team non-leads', () => {
    const problems = validateRoutines(
      [
        routine({ id: 'r1', agent: 'ghost' }),
        routine({ id: 'r2', dept: 'quality', agent: 'dev', team: true }),
        routine({ id: 'r3', when: { kind: 'weekly', days: [9], at: '25:00' } }),
        routine({ id: 'r4', when: { kind: 'daily', at: '09:00', start: '2026-02-30' } }),
        routine({ id: 'Bad Id', title: '' }),
      ],
      agents,
    );
    const joined = problems.join('\n');
    expect(joined).toContain('unknown agent "ghost"');
    expect(joined).toContain('team routines must be owned by the department lead');
    expect(joined).toContain('days');
    expect(joined).toContain('start must be a valid YYYY-MM-DD date');
    expect(joined).toContain('lower-case');
    expect(joined).toContain('title');
  });

  it('rejects duplicate ids and unknown departments', () => {
    const problems = validateRoutines([routine(), routine(), routine({ id: 'r3', dept: 'sales' as never })], agents);
    expect(problems.some((p) => p.includes('duplicate'))).toBe(true);
    expect(problems.some((p) => p.includes('unknown department'))).toBe(true);
  });
});

describe('shipped routines.json', () => {
  it('loads and validates cleanly', () => {
    const roster = loadRoster(ROOT, path.join(ROOT, 'brain'));
    const { routines } = loadRoutines(ROOT);
    expect(routines.length).toBeGreaterThan(0);
    expect(validateRoutines(routines, roster.agents)).toEqual([]);
  });
});

describe('helpers', () => {
  it('validates HH:MM and describes schedules', () => {
    expect(isValidTime('09:05')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(describeWhen({ kind: 'weekly', days: [1, 4], at: '09:00' })).toBe('Every Mon, Thu at 09:00');
    expect(describeWhen({ kind: 'daily', at: '09:00', start: '2026-02-01' })).toBe('Every day at 09:00 (starting 2026-02-01)');
    expect(describeWhen({ kind: 'minutes', every: 2 })).toBe('Every 2 minutes');
  });
});
