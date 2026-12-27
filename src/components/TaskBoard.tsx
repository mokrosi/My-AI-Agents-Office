import { useState } from 'react';
import type { Agent, Task, TaskStatus } from '../../shared/types.ts';
import { post, timeAgo } from '../api.ts';
import { departmentColor } from '../departments.ts';

interface Props {
  tasks: Task[];
  agents: Agent[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  now: number;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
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

function agentName(agents: Agent[], id: string | undefined): string {
  if (!id) return '';
  return agents.find((a) => a.id === id)?.name ?? id;
}

export default function TaskBoard({ tasks, agents, selectedId, onSelect, now }: Props) {
  const [filter, setFilter] = useState<'all' | 'approval'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const approvalCount = tasks.filter((t) => t.status === 'waiting_approval').length;
  const visible = filter === 'approval' ? tasks.filter((t) => t.status === 'waiting_approval') : tasks;
  const selected = tasks.find((t) => t.id === selectedId) ?? visible[0] ?? null;

  const act = async (id: string, action: 'approve' | 'reject' | 'cancel'): Promise<void> => {
    setBusy(`${id}:${action}`);
    setError(null);
    try {
      await post(`/api/tasks/${encodeURIComponent(id)}/${action}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="board">
      <div className="board-list">
        <div className="panel-head">
          <h2>Tasks</h2>
          <div className="seg">
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
              All ({tasks.length})
            </button>
            <button className={filter === 'approval' ? 'on' : ''} onClick={() => setFilter('approval')}>
              Approvals ({approvalCount})
            </button>
          </div>
        </div>
        {error && <div className="error-line">{error}</div>}
        {visible.length === 0 && <div className="empty">No tasks here yet. Assign one from the Office or Tasks tab.</div>}
        {visible.map((t) => (
          <button key={t.id} className={`task-item ${selected?.id === t.id ? 'selected' : ''}`} onClick={() => onSelect(t.id)}>
            <div className="task-item-top">
              <span className="dot" style={{ background: departmentColor(t.dept) }} />
              <span className="task-title">{t.title}</span>
              <span className={`badge status-${t.status}`}>{STATUS_LABEL[t.status]}</span>
            </div>
            <div className="task-item-meta">
              {agentName(agents, t.agent)} · {t.source}
              {t.team ? ' · team' : ''} · {timeAgo(t.createdAt, now)}
              {t.costUsd !== undefined ? ` · $${t.costUsd.toFixed(3)}` : ''}
            </div>
          </button>
        ))}
      </div>
      <div className="board-detail">
        {!selected ? (
          <div className="empty">Select a task to see its run log and output.</div>
        ) : (
          <>
            <div className="detail-head">
              <div>
                <h2>{selected.title}</h2>
                <div className="task-item-meta">
                  <span className={`badge status-${selected.status}`}>{STATUS_LABEL[selected.status]}</span> · {agentName(agents, selected.agent)} ·{' '}
                  {selected.projectId ?? 'default project'} · created {timeAgo(selected.createdAt, now)}
                  {selected.startedAt ? ` · started ${timeAgo(selected.startedAt, now)}` : ''}
                </div>
              </div>
              <div className="detail-actions">
                {selected.status === 'waiting_approval' && (
                  <>
                    <button className="primary" disabled={busy !== null} onClick={() => void act(selected.id, 'approve')}>
                      {busy === `${selected.id}:approve` ? 'Pushing…' : 'Approve push' + (selected.branch ? ` / PR` : '')}
                    </button>
                    <button className="danger" disabled={busy !== null} onClick={() => void act(selected.id, 'reject')}>
                      Reject
                    </button>
                  </>
                )}
                {(selected.status === 'queued' || selected.status === 'scheduled') && (
                  <button className="danger" disabled={busy !== null} onClick={() => void act(selected.id, 'cancel')}>
                    Cancel
                  </button>
                )}
              </div>
            </div>
            {selected.approval && <div className="approval-box">⚠ {selected.approval.reason}</div>}
            {selected.error && <div className="error-line">{selected.error}</div>}
            {selected.prUrl && (
              <a className="pr-link" href={selected.prUrl} target="_blank" rel="noreferrer">
                Open pull request ↗
              </a>
            )}
            <div className="prompt-box">
              <div className="label">Task</div>
              <div className="pre-wrap">{selected.text}</div>
            </div>
            {selected.output && (
              <div className="output-box">
                <div className="label">Result</div>
                <div className="pre-wrap">{selected.output}</div>
              </div>
            )}
            <div className="log-box">
              <div className="label">Run log</div>
              {selected.logs.length === 0 && <div className="empty">No log entries yet.</div>}
              {selected.logs.map((l, i) => (
                <div key={i} className={`log-line log-${l.kind}`}>
                  <span className="log-agent">{l.agentId ? agentName(agents, l.agentId) : 'office'}</span>
                  <span className="log-kind">{l.kind}</span>
                  <span className="log-text">{l.text}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
