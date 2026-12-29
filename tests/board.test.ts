import { describe, expect, it } from 'vitest';
import type { Agent, Task } from '../shared/types.ts';
import { boardData } from '../src/office/board.ts';

const agent = (id: string, department: Agent['department']): Agent => ({ id, department, lead: false, name: id, role: 'r', does: 'd', tools: [] });
const task = (status: Task['status']) => ({ status }) as Task;

describe('video wall data', () => {
  it('counts only real seats and task states', () => {
    const data = boardData(
      'HQ',
      [agent('a', 'engineering'), agent('b', 'engineering'), agent('c', 'quality')],
      { a: { id: 'a', status: 'working', updatedAt: 0 }, b: { id: 'b', status: 'idle', updatedAt: 0 } },
      [task('running'), task('queued'), task('waiting_approval'), task('failed'), task('done')],
    );
    expect(data).toMatchObject({ active: 1, running: 2, approvals: 1, failed: 1 });
    expect(data.pods[0]).toMatchObject({ label: 'Engineering', active: 1, total: 2 });
  });
});
