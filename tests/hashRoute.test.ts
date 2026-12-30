import { describe, expect, it } from 'vitest';
import { parseOfficeHash, taskHash } from '../src/hashRoute.ts';

const tabs = ['office', 'tasks', 'team'] as const;

describe('office hash routes', () => {
  it('parses tabs and task deep links', () => {
    expect(parseOfficeHash('#office', tabs)).toEqual({ tab: 'office', taskId: null });
    expect(parseOfficeHash('#/tasks', tabs)).toEqual({ tab: 'tasks', taskId: null });
    expect(parseOfficeHash('#tasks/t123', tabs)).toEqual({ tab: 'tasks', taskId: 't123' });
    expect(parseOfficeHash('#team/ignored', tabs)).toEqual({ tab: 'team', taskId: null });
  });

  it('ignores unknown tabs and malformed task ids', () => {
    expect(parseOfficeHash('#bogus/t123', tabs)).toEqual({ tab: null, taskId: null });
    expect(parseOfficeHash('#tasks/%E0%A4%A', tabs)).toEqual({ tab: 'tasks', taskId: null });
    expect(parseOfficeHash('', tabs)).toEqual({ tab: null, taskId: null });
  });

  it('encodes task links', () => {
    expect(taskHash('t123')).toBe('#tasks/t123');
    expect(parseOfficeHash(taskHash('t/a'), tabs).taskId).toBe('t/a');
  });
});
