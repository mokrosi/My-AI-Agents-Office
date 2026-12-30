import { describe, expect, it } from 'vitest';
import { buildWhen, defaultScheduleDraft, draftFromWhen, toggleDay } from '../src/routineDraft.ts';

describe('routine schedule draft', () => {
  it('builds every supported schedule kind', () => {
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'daily', at: '07:30' }).when).toEqual({ kind: 'daily', at: '07:30' });
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'weekdays', at: '10:00' }).when).toEqual({ kind: 'weekdays', at: '10:00' });
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'weekly', days: [5, 1], at: '09:00' }).when).toEqual({
      kind: 'weekly',
      days: [1, 5],
      at: '09:00',
    });
    expect(
      buildWhen({ ...defaultScheduleDraft(), kind: 'hourly', hourlyEvery: 3, from: '08:00', to: '16:00', weekdaysOnly: false }).when,
    ).toEqual({ kind: 'hourly', every: 3, from: '08:00', to: '16:00', weekdaysOnly: false });
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'minutes', minutesEvery: 15 }).when).toEqual({ kind: 'minutes', every: 15 });
  });

  it('rejects invalid schedules with plain-English errors', () => {
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'weekly', days: [] }).error).toBe('Choose at least one day of the week.');
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'daily', at: '' }).error).toBe('Choose a time for the routine.');
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'hourly', from: '17:00', to: '09:00' }).error).toBe(
      'The hourly window must start before it ends.',
    );
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'hourly', hourlyEvery: 0 }).error).toBe(
      'Hours between runs must be a whole number from 1 to 24.',
    );
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'minutes', minutesEvery: 0 }).error).toBe(
      'Minutes between runs must be a whole number of at least 1.',
    );
  });

  it('round-trips existing schedules and toggles days in order', () => {
    const when = { kind: 'hourly' as const, every: 4, from: '10:00', to: '18:00', weekdaysOnly: true };
    expect(buildWhen(draftFromWhen(when)).when).toEqual(when);
    expect(toggleDay([1], 5)).toEqual([1, 5]);
    expect(toggleDay([1, 5], 1)).toEqual([5]);
    expect(draftFromWhen({ kind: 'weekly', days: [5, 1], at: '16:00' }).days).toEqual([1, 5]);
  });

  it('supports an optional start date on time-based schedules', () => {
    const when = { kind: 'daily' as const, at: '09:30', start: '2026-02-01' };
    expect(draftFromWhen(when).start).toBe('2026-02-01');
    expect(buildWhen(draftFromWhen(when)).when).toEqual(when);
    expect(buildWhen({ ...defaultScheduleDraft(), start: '2026-02-30' }).error).toBe(
      'Choose a valid start date (YYYY-MM-DD) or leave it empty.',
    );
    expect(buildWhen({ ...defaultScheduleDraft(), kind: 'minutes', minutesEvery: 5, start: '2026-02-01' }).when).toEqual({
      kind: 'minutes',
      every: 5,
    });
  });
});
