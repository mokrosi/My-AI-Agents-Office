import { describe, expect, it } from 'vitest';
import {
  agentDisplayName,
  approvalActionLabel,
  approvalOutcomeNote,
  filterTasks,
  initials,
  statusBadgeVariant,
  statusLabel,
  taskSourceLabel,
} from '../src/format.ts';

describe('task presentation helpers', () => {
  it('labels approved tasks without claiming a push', () => {
    expect(statusLabel('approved')).toBe('Approved');
    expect(statusLabel('waiting_approval')).toBe('Waiting for approval');
  });

  it('humanises task sources', () => {
    expect(taskSourceLabel('user')).toBe('You');
    expect(taskSourceLabel('routine')).toBe('Routine');
    expect(taskSourceLabel('schedule')).toBe('Scheduled');
    expect(taskSourceLabel('chat')).toBe('Chat');
  });

  it('derives truthful approval labels and outcome notes', () => {
    const both = { push: true, pullRequest: true };
    expect(approvalActionLabel(false, both)).toBe('Approve & finish');
    expect(approvalActionLabel(true, both)).toBe('Approve push & PR');
    expect(approvalActionLabel(true, { push: true, pullRequest: false })).toBe('Approve push');
    expect(approvalActionLabel(true, { push: false, pullRequest: true })).toBe('Approve (no push)');

    expect(approvalOutcomeNote(false, both)).toContain('no feature branch');
    expect(approvalOutcomeNote(true, { push: false, pullRequest: true })).toContain('Push is disabled');
    expect(approvalOutcomeNote(true, { push: true, pullRequest: false })).toContain('without opening a pull request');
    expect(approvalOutcomeNote(true, both)).toContain('opens a pull request');
  });

  it('keeps agent display names readable', () => {
    expect(agentDisplayName('TECH LEAD')).toBe('Tech Lead');
    expect(agentDisplayName('QA LEAD')).toBe('QA Lead');
    expect(initials('TECH LEAD')).toBe('TL');
  });

  it('filters tasks by all, active, and approval status', () => {
    const sample = [
      { id: '1', status: 'queued' },
      { id: '2', status: 'running' },
      { id: '3', status: 'scheduled' },
      { id: '4', status: 'waiting_approval' },
      { id: '5', status: 'done' },
      { id: '6', status: 'failed' },
    ];
    expect(filterTasks(sample, 'all').map((t) => t.id)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(filterTasks(sample, 'active').map((t) => t.id)).toEqual(['1', '2', '3']);
    expect(filterTasks(sample, 'approval').map((t) => t.id)).toEqual(['4']);
  });

  it('maps status badge variants consistently', () => {
    expect(statusBadgeVariant('running')).toBe('success-light');
    expect(statusBadgeVariant('waiting_approval')).toBe('warning-light');
    expect(statusBadgeVariant('failed')).toBe('destructive-light');
    expect(statusBadgeVariant('queued')).toBe('info-light');
    expect(statusBadgeVariant('idle')).toBe('outline');
  });
});
