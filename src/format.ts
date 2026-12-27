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
  approved: 'Approved & pushed',
  rejected: 'Rejected',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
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
