import type { Agent, AgentStatus, Task } from '../../shared/types.ts';
import { DEPARTMENTS } from '../departments.ts';

/** What the video wall shows: real office numbers only. */
export interface BoardData {
  name: string;
  active: number;
  running: number;
  approvals: number;
  failed: number;
  pods: { label: string; color: string; active: number; total: number }[];
}

const isActive = (s: AgentStatus | undefined): boolean => s?.status === 'working' || s?.status === 'thinking' || s?.status === 'waiting';

export function boardData(name: string, agents: Agent[], statuses: Record<string, AgentStatus>, tasks: Task[]): BoardData {
  const count = (...wanted: Task['status'][]): number => tasks.filter((t) => wanted.includes(t.status)).length;
  return {
    name,
    active: agents.filter((a) => isActive(statuses[a.id])).length,
    running: count('running', 'queued'),
    approvals: count('waiting_approval'),
    failed: count('failed'),
    pods: DEPARTMENTS.map((d) => {
      const members = agents.filter((a) => a.department === d.id);
      return { label: d.label, color: d.color, active: members.filter((a) => isActive(statuses[a.id])).length, total: members.length };
    }),
  };
}
