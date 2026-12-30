import type { RoutineWhen } from '../shared/types.ts';
import { isValidStartDate, isValidTime } from '../shared/routine-schedule.ts';

export interface ScheduleDraft {
  kind: RoutineWhen['kind'];
  at: string;
  days: number[];
  hourlyEvery: number;
  from: string;
  to: string;
  weekdaysOnly: boolean;
  minutesEvery: number;
  start: string;
}

export function defaultScheduleDraft(): ScheduleDraft {
  return {
    kind: 'weekly',
    at: '09:00',
    days: [1],
    hourlyEvery: 2,
    from: '09:00',
    to: '17:00',
    weekdaysOnly: true,
    minutesEvery: 30,
    start: '',
  };
}

export function draftFromWhen(when: RoutineWhen): ScheduleDraft {
  const draft = defaultScheduleDraft();
  const start = 'start' in when ? (when.start ?? '') : '';
  if (when.kind === 'hourly') {
    return {
      ...draft,
      kind: 'hourly',
      hourlyEvery: when.every,
      from: when.from,
      to: when.to,
      weekdaysOnly: when.weekdaysOnly === true,
      start,
    };
  }
  if (when.kind === 'minutes') {
    return { ...draft, kind: 'minutes', minutesEvery: when.every };
  }
  if (when.kind === 'weekly') {
    return { ...draft, kind: 'weekly', at: when.at, days: [...when.days].sort((a, b) => a - b), start };
  }
  return { ...draft, kind: when.kind, at: when.at, start };
}

export function toggleDay(days: number[], day: number): number[] {
  return days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
}

export function buildWhen(draft: ScheduleDraft): { when: RoutineWhen | null; error: string | null } {
  if (draft.kind !== 'minutes' && draft.start && !isValidStartDate(draft.start)) {
    return { when: null, error: 'Choose a valid start date (YYYY-MM-DD) or leave it empty.' };
  }
  const start = draft.kind !== 'minutes' && draft.start ? { start: draft.start } : {};
  switch (draft.kind) {
    case 'daily':
    case 'weekdays':
      if (!isValidTime(draft.at)) return { when: null, error: 'Choose a time for the routine.' };
      return { when: { kind: draft.kind, at: draft.at, ...start }, error: null };
    case 'weekly': {
      const days = [...new Set(draft.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
      if (days.length === 0) return { when: null, error: 'Choose at least one day of the week.' };
      if (!isValidTime(draft.at)) return { when: null, error: 'Choose a time for the routine.' };
      return { when: { kind: 'weekly', days, at: draft.at, ...start }, error: null };
    }
    case 'hourly':
      if (!isValidTime(draft.from) || !isValidTime(draft.to)) return { when: null, error: 'Choose start and end times for the hourly window.' };
      if (draft.from >= draft.to) return { when: null, error: 'The hourly window must start before it ends.' };
      if (!Number.isInteger(draft.hourlyEvery) || draft.hourlyEvery < 1 || draft.hourlyEvery > 24) {
        return { when: null, error: 'Hours between runs must be a whole number from 1 to 24.' };
      }
      return {
        when: { kind: 'hourly', every: draft.hourlyEvery, from: draft.from, to: draft.to, weekdaysOnly: draft.weekdaysOnly, ...start },
        error: null,
      };
    case 'minutes':
      if (!Number.isInteger(draft.minutesEvery) || draft.minutesEvery < 1) {
        return { when: null, error: 'Minutes between runs must be a whole number of at least 1.' };
      }
      return { when: { kind: 'minutes', every: draft.minutesEvery }, error: null };
  }
}
