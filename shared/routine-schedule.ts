import type { RoutineWhen } from './types.ts';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTime(s: unknown): s is string {
  return typeof s === 'string' && HHMM.test(s);
}

/** Accepts a real calendar date in YYYY-MM-DD form. */
export function isValidStartDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Plain-English schedule summary shared by the server diagnostics and the routines form. */
export function describeWhen(when: RoutineWhen): string {
  let text: string;
  switch (when.kind) {
    case 'daily':
      text = `Every day at ${when.at}`;
      break;
    case 'weekdays':
      text = `Every weekday at ${when.at}`;
      break;
    case 'weekly':
      text = `Every ${when.days.map((d) => DAY_NAMES[d] ?? d).join(', ')} at ${when.at}`;
      break;
    case 'hourly':
      text = `Every ${when.every}h from ${when.from} to ${when.to}${when.weekdaysOnly ? ' on weekdays' : ''}`;
      break;
    case 'minutes':
      text = `Every ${when.every} minute${when.every === 1 ? '' : 's'}`;
      break;
  }
  if ('start' in when && when.start) text += ` (starting ${when.start})`;
  return text;
}
