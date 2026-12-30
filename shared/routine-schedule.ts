import type { RoutineWhen } from './types.ts';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(s: unknown): s is string {
  return typeof s === 'string' && HHMM.test(s);
}

/** Plain-English schedule summary shared by the server diagnostics and the routines form. */
export function describeWhen(when: RoutineWhen): string {
  switch (when.kind) {
    case 'daily':
      return `Every day at ${when.at}`;
    case 'weekdays':
      return `Every weekday at ${when.at}`;
    case 'weekly':
      return `Every ${when.days.map((d) => DAY_NAMES[d] ?? d).join(', ')} at ${when.at}`;
    case 'hourly':
      return `Every ${when.every}h from ${when.from} to ${when.to}${when.weekdaysOnly ? ' on weekdays' : ''}`;
    case 'minutes':
      return `Every ${when.every} minute${when.every === 1 ? '' : 's'}`;
  }
}
