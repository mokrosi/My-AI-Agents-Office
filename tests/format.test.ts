import { describe, expect, it } from 'vitest';
import {
  agentDisplayName,
  approvalActionLabel,
  approvalOutcomeNote,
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
  });
});
