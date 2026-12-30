const SPECIAL: Record<string, string> = {
  DEVOPS: 'DevOps',
  QA: 'QA',
  'CI/CD': 'CI/CD',
  E2E: 'E2E',
  SRE: 'SRE',
};

/** Roster names are stored as identifiers (e.g. "TECH LEAD"); render them in natural case. */
export function agentDisplayName(name: string): string {
  return name
    .split(' ')
    .map((word) => {
      const special = SPECIAL[word];
      if (special) return special;
      return word
        .split('-')
        .map((part) => (part.length > 0 ? part[0]!.toUpperCase() + part.slice(1).toLowerCase() : ''))
        .join('-');
    })
    .join(' ');
}

const STATUS_LABELS: Record<string, string> = {
  idle: 'Idle',
  thinking: 'Thinking',
  working: 'Working',
  waiting: 'Waiting',
  error: 'Error',
  ended: 'Ended',
  scheduled: 'Scheduled',
  queued: 'Queued',
  running: 'Running',
  waiting_approval: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

const TASK_SOURCE_LABELS: Record<string, string> = {
  user: 'You',
  routine: 'Routine',
  chat: 'Chat',
  schedule: 'Scheduled',
};

export function taskSourceLabel(source: string): string {
  return TASK_SOURCE_LABELS[source] ?? source;
}

export function approvalActionLabel(hasBranch: boolean, approval: { push: boolean; pullRequest: boolean }): string {
  if (!hasBranch) return 'Approve & finish';
  if (!approval.push) return 'Approve (no push)';
  return approval.pullRequest ? 'Approve push & PR' : 'Approve push';
}

export function approvalOutcomeNote(hasBranch: boolean, approval: { push: boolean; pullRequest: boolean }): string {
  if (!hasBranch) return 'This task has no feature branch, so approving marks it done without pushing.';
  if (!approval.push) return 'Push is disabled in office.config.json, so approving keeps the branch local.';
  if (!approval.pullRequest) return 'Approving pushes the branch to origin without opening a pull request.';
  return 'Approving pushes the branch to origin and opens a pull request.';
}

export type StatusTone = 'idle' | 'info' | 'success' | 'warning' | 'error';

export function statusTone(status: string): StatusTone {
  switch (status) {
    case 'thinking':
    case 'queued':
    case 'scheduled':
      return 'info';
    case 'working':
    case 'running':
    case 'done':
    case 'approved':
      return 'success';
    case 'waiting':
    case 'waiting_approval':
      return 'warning';
    case 'error':
    case 'failed':
    case 'rejected':
      return 'error';
    default:
      return 'idle';
  }
}

export function statusBadgeVariant(status: string): 'outline' | 'info-light' | 'success-light' | 'warning-light' | 'destructive-light' {
  switch (statusTone(status)) {
    case 'info':
      return 'info-light';
    case 'success':
      return 'success-light';
    case 'warning':
      return 'warning-light';
    case 'error':
      return 'destructive-light';
    default:
      return 'outline';
  }
}

export function initials(name: string): string {
  const parts = agentDisplayName(name).split(' ');
  return parts.length > 1 ? `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase() : (parts[0]?.slice(0, 1) ?? '').toUpperCase();
}

export type TaskFilter = 'all' | 'active' | 'approval';

export const TASK_STATUS_OPTIONS = [
  'scheduled',
  'queued',
  'running',
  'waiting_approval',
  'approved',
  'rejected',
  'done',
  'failed',
  'cancelled',
] as const;

export interface TaskSearchFields {
  status: string;
  id?: string;
  title?: string;
  text?: string;
  output?: string;
  error?: string;
  branch?: string;
  agent?: string;
  projectId?: string | null;
}

export interface TaskFilterQuery {
  filter: TaskFilter;
  status: 'all' | (typeof TASK_STATUS_OPTIONS)[number];
  query: string;
}

/** Filters tasks for the task board so selection and counts stay aligned. */
export function filterTasks<T extends { status: string }>(tasks: readonly T[], filter: TaskFilter): T[] {
  if (filter === 'approval') return tasks.filter((t) => t.status === 'waiting_approval');
  if (filter === 'active') return tasks.filter((t) => t.status === 'running' || t.status === 'queued' || t.status === 'scheduled');
  return [...tasks];
}

/** Applies the quick filter, exact status filter and case-insensitive text search together. */
export function filterTaskList<T extends TaskSearchFields>(tasks: readonly T[], { filter, status, query }: TaskFilterQuery): T[] {
  const needle = query.trim().toLowerCase();
  return filterTasks(tasks, filter).filter((t) => {
    if (status !== 'all' && t.status !== status) return false;
    if (!needle) return true;
    const fields = [t.id, t.title, t.text, t.output, t.error, t.branch, t.agent, t.projectId];
    return fields.some((value) => typeof value === 'string' && value.toLowerCase().includes(needle));
  });
}

/** A server-valid routine id (`^[a-z]…`, max 32) that is unique even for non-Latin or digit-led titles. */
export function routineId(title: string, taken: string[]): string {
  let base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!/^[a-z]/.test(base)) base = base ? `routine-${base}` : 'routine';
  base = base.slice(0, 28).replace(/-+$/, '');
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}
