import { useEffect, useRef, useState } from 'react';
import type { Agent, OfficeConfig, Task } from '../../shared/types.ts';
import { post, timeAgo } from '../api.ts';
import { copyToClipboard } from '../copy.ts';
import { departmentColor } from '../departments.ts';
import { PROVIDERS, resolveSeatProvider } from '../../shared/providers.ts';
import {
  agentDisplayName,
  approvalActionLabel,
  approvalOutcomeNote,
  filterTaskList,
  filterTasks,
  TASK_STATUS_OPTIONS,
  statusBadgeVariant,
  statusLabel,
  taskSourceLabel,
  type TaskFilter,
} from '../format.ts';
import ConfirmDialog from './ConfirmDialog.tsx';
import Icon from './Icon.tsx';
import { ProviderBadge } from './ProviderBadge.tsx';
import { Alert, AlertDescription, AlertTitle } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';

interface Props {
  tasks: Task[];
  agents: Agent[];
  config: OfficeConfig;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  now: number;
}

type ConfirmAction = { kind: 'reject' | 'cancel'; task: Task };

const LOG_LIMIT = 200;

function agentName(agents: Agent[], id: string | undefined): string {
  if (!id) return '';
  return agentDisplayName(agents.find((a) => a.id === id)?.name ?? id);
}

export default function TaskBoard({ tasks, agents, config, selectedId, onSelect, now }: Props) {
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | (typeof TASK_STATUS_OPTIONS)[number]>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ taskId: string; message: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const activeCount = filterTasks(tasks, 'active').length;
  const approvalCount = filterTasks(tasks, 'approval').length;
  const filtering = query.trim() !== '' || statusFilter !== 'all';
  const visible = filterTaskList(tasks, { filter, status: statusFilter, query });
  const known = tasks.some((t) => t.id === selectedId);
  // An id we do not know yet is a task just created whose snapshot is still on its way.
  const selected = selectedId === null ? (visible[0] ?? null) : (visible.find((t) => t.id === selectedId) ?? null);
  const fallbackId = selectedId === null && !filtering ? (selected?.id ?? null) : null;

  // Pin whatever is shown, so a newly arrived task can never slide under the Approve button.
  useEffect(() => {
    if (fallbackId) onSelect(fallbackId);
  }, [fallbackId, onSelect]);

  // A selection made elsewhere (header, inspector) must be visible; a task merely changing state must not move the filter.
  useEffect(() => {
    if (!known) return;
    if (visible.some((t) => t.id === selectedId)) return;
    if (filter !== 'all') setFilter('all');
    if (statusFilter !== 'all') setStatusFilter('all');
    if (query) setQuery('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, known]);

  const showFilter = (next: TaskFilter): void => {
    setFilter(next);
    onSelect(null);
  };

  const clearFilters = (): void => {
    setFilter('all');
    setStatusFilter('all');
    setQuery('');
    onSelect(null);
  };

  const projectName = (id: string | null | undefined): string => {
    if (!id) return 'Default project';
    return config.projects.find((p) => p.id === id)?.name ?? id;
  };

  const providerModel = (task: Task): { providerId: keyof typeof PROVIDERS; label: string; model: string } => {
    const agent = agents.find((a) => a.id === task.agent);
    const resolved = resolveSeatProvider(agent, config);
    const providerId = task.provider ?? resolved.provider;
    const provider = PROVIDERS[providerId] ?? PROVIDERS.claude;
    return { providerId, label: provider.shortLabel, model: task.model ?? resolved.model };
  };

  const act = async (id: string, action: 'approve' | 'reject' | 'cancel'): Promise<void> => {
    setBusy(`${id}:${action}`);
    setError(null);
    try {
      await post(`/api/tasks/${encodeURIComponent(id)}/${action}`);
      // Keep this task on screen with its result instead of advancing to the next one.
      setFilter('all');
    } catch (e) {
      setError({ taskId: id, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copy = async (text: string, key: string): Promise<void> => {
    if (!selected) return;
    const ok = await copyToClipboard(text);
    if (!ok) {
      setError({ taskId: selected.id, message: 'Could not copy to the clipboard.' });
      return;
    }
    setCopied(key);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      setCopied(null);
      copyTimer.current = null;
    }, 2000);
  };

  const segBtn = (active: boolean): string =>
    `inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
      active ? 'bg-white/[0.1] text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
    }`;

  const logs = selected ? selected.logs.slice(-LOG_LIMIT) : [];
  const hiddenLogs = selected ? selected.logs.length - logs.length : 0;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)]">
      <div className="surface flex flex-col gap-2 p-3.5">
        <div className="flex flex-col gap-2 pb-1">
          <div className="flex items-center gap-2">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, text, branch…"
              aria-label="Search tasks"
              className="min-w-0 flex-1"
            />
            <div className="w-[8.75rem] flex-none">
              <select
                className="select-field"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | (typeof TASK_STATUS_OPTIONS)[number])}
                aria-label="Filter by status"
              >
                <option value="all">Any status</option>
                {TASK_STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5" role="group" aria-label="Task filter">
              <button type="button" className={segBtn(filter === 'all')} aria-pressed={filter === 'all'} onClick={() => showFilter('all')}>
                All <span className="tabular text-muted-foreground">{tasks.length}</span>
              </button>
              <button type="button" className={segBtn(filter === 'active')} aria-pressed={filter === 'active'} onClick={() => showFilter('active')}>
                Active <span className={`tabular ${activeCount > 0 ? 'text-info-foreground' : 'text-muted-foreground'}`}>{activeCount}</span>
              </button>
              <button type="button" className={segBtn(filter === 'approval')} aria-pressed={filter === 'approval'} onClick={() => showFilter('approval')}>
                Approvals <span className={`tabular ${approvalCount > 0 ? 'text-warning-foreground' : 'text-muted-foreground'}`}>{approvalCount}</span>
              </button>
            </div>
            {filtering && tasks.length > 0 && (
              <span role="status" aria-live="polite" className="tabular text-xs text-muted-foreground">
                {visible.length} of {tasks.length}
              </span>
            )}
          </div>
        </div>
        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            <span>
              {filtering
                ? 'No tasks match the current search and status filter.'
                : filter === 'approval'
                  ? 'Nothing is waiting for your approval.'
                  : filter === 'active'
                    ? 'No tasks are queued or running right now.'
                    : 'No tasks yet. Describe one above and assign it.'}
            </span>
            {tasks.length > 0 && (filtering || filter !== 'all') && (
              <Button size="sm" variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        )}
        <div className="flex max-h-[62svh] flex-col gap-1.5 overflow-y-auto overscroll-contain pr-0.5">
          {visible.map((t) => (
            <button key={t.id} type="button" className="pick-card !py-2.5" data-selected={selected?.id === t.id} aria-pressed={selected?.id === t.id} onClick={() => onSelect(t.id)}>
              <div className="flex items-start gap-2">
                <span className="status-dot mt-1.5 !h-2 !w-2" style={{ background: departmentColor(t.dept) }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8rem] leading-snug font-medium text-foreground">{t.title}</span>
                  <span className="tabular mt-1 block text-xs text-muted-foreground">
                    {agentName(agents, t.agent)} · {providerModel(t).label} · {taskSourceLabel(t.source)}
                    {t.projectId ? ` · ${projectName(t.projectId)}` : ''}
                    {t.team ? ' · team' : ''} · {timeAgo(t.createdAt, now)}
                    {t.costUsd !== undefined ? ` · $${t.costUsd.toFixed(3)}` : ''}
                  </span>
                </span>
                <Badge variant={statusBadgeVariant(t.status)} size="sm" radius="full" className="mt-0.5 shrink-0">
                  {statusLabel(t.status)}
                </Badge>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="surface flex min-h-[420px] min-w-0 flex-col gap-4 p-4 sm:p-5">
        {!selected ? (
          <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Select a task to see its run log and output.</div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[1.05rem] leading-snug font-semibold tracking-tight text-foreground">{selected.title}</h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Badge variant={statusBadgeVariant(selected.status)} size="sm" radius="full">
                    {statusLabel(selected.status)}
                  </Badge>
                  <span>{agentName(agents, selected.agent)}</span>
                  <span>·</span>
                  <ProviderBadge
                    provider={providerModel(selected).providerId}
                    model={providerModel(selected).model}
                    compact={false}
                  />
                  <span>·</span>
                  <span>{taskSourceLabel(selected.source)}</span>
                  <span>·</span>
                  <span>{projectName(selected.projectId)}</span>
                  <span>·</span>
                  <span>created {timeAgo(selected.createdAt, now)}</span>
                  {selected.startedAt ? <span>· started {timeAgo(selected.startedAt, now)}</span> : null}
                  {selected.status === 'scheduled' && selected.at ? <span>· starts {new Date(selected.at).toLocaleString()}</span> : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selected.status === 'waiting_approval' && (
                  <>
                    <Button disabled={busy !== null} onClick={() => void act(selected.id, 'approve')} className="gap-1.5">
                      <Icon name="check" size={14} />
                      {busy === `${selected.id}:approve`
                        ? 'Approving…'
                        : approvalActionLabel(Boolean(selected.branch), config.approval)}
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={busy !== null}
                      onClick={() => setConfirm({ kind: 'reject', task: selected })}
                    >
                      Reject
                    </Button>
                  </>
                )}
                {(selected.status === 'queued' || selected.status === 'scheduled') && (
                  <Button
                    variant="destructive"
                    disabled={busy !== null}
                    onClick={() => setConfirm({ kind: 'cancel', task: selected })}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            {error?.taskId === selected.id && (
              <Alert variant="destructive">
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
            )}

            {selected.status === 'waiting_approval' && selected.approval && (
              <Alert variant="warning">
                <AlertTitle>Your approval is needed</AlertTitle>
                <AlertDescription className="mt-1 block">
                  <p>{selected.approval.reason}</p>
                  <p className="text-foreground/80">{approvalOutcomeNote(Boolean(selected.branch), config.approval)}</p>
                  {selected.branch && (
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-foreground">Branch</span>
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground/90">{selected.branch}</code>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void copy(selected.branch!, `branch:${selected.id}`)}
                        className="h-7 gap-1.5 text-xs"
                        aria-label={`Copy branch name ${selected.branch}`}
                      >
                        <Icon name={copied === `branch:${selected.id}` ? 'check' : 'copy'} size={12} />
                        {copied === `branch:${selected.id}` ? 'Copied' : 'Copy branch'}
                      </Button>
                    </p>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {selected.error && (
              <Alert variant="destructive">
                <AlertTitle>Run error</AlertTitle>
                <AlertDescription className="mt-1 block">{selected.error}</AlertDescription>
              </Alert>
            )}
            {selected.prUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  className="inline-flex w-fit items-center gap-1.5 text-[0.8rem] font-medium text-primary underline-offset-4 hover:underline"
                  href={selected.prUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open pull request <Icon name="external" size={13} />
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copy(selected.prUrl!, `pr:${selected.id}`)}
                  className="h-7 gap-1.5 text-xs"
                  aria-label={`Copy pull request link ${selected.prUrl}`}
                >
                  <Icon name={copied === `pr:${selected.id}` ? 'check' : 'copy'} size={12} />
                  {copied === `pr:${selected.id}` ? 'Copied' : 'Copy PR link'}
                </Button>
              </div>
            )}

            <div className="grid gap-3 xl:grid-cols-2">
              <div className="rounded-xl border border-border bg-background p-3.5">
                <div className="section-label mb-1.5">Task</div>
                <div className="text-[0.8rem] leading-relaxed whitespace-pre-wrap text-foreground/85">{selected.text}</div>
              </div>
              {selected.output && (
                <div className="rounded-xl border border-success/20 bg-success/[0.04] p-3.5">
                  <div className="section-label mb-1.5 text-success-foreground">Result</div>
                  <div className="text-[0.8rem] leading-relaxed whitespace-pre-wrap text-foreground/85">{selected.output}</div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-background p-3.5">
              <div className="section-label mb-2">Run log</div>
              {selected.logs.length === 0 && <div className="py-3 text-xs text-muted-foreground">No log entries yet.</div>}
              {hiddenLogs > 0 && (
                <div className="mb-2 text-xs text-muted-foreground">
                  Showing the last {LOG_LIMIT} of {selected.logs.length} entries.
                </div>
              )}
              <div
                tabIndex={0}
                role="region"
                aria-label="Run log entries"
                className="max-h-[45svh] overflow-y-auto overscroll-contain pr-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {logs.map((l, i) => (
                  <div key={i} className={`log-line log-${l.kind}`}>
                    <span className="log-agent">{l.agentId ? agentName(agents, l.agentId) : 'Office'}</span>
                    <span className="log-kind">{l.kind}</span>
                    <span className="log-text">{l.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && busy === null) setConfirm(null);
        }}
        title={confirm ? `${confirm.kind === 'reject' ? 'Reject' : 'Cancel'} “${confirm.task.title}”?` : ''}
        description={
          confirm?.kind === 'reject'
            ? confirm.task.branch
              ? `The branch “${confirm.task.branch}” will not be pushed and the task will be marked rejected.`
              : 'The task will be marked rejected and its result will be discarded.'
            : 'This task will not run and its request will be removed from the queue.'
        }
        confirmLabel={confirm?.kind === 'reject' ? 'Reject task' : 'Cancel task'}
        cancelLabel="Keep task"
        destructive
        busy={busy !== null}
        onConfirm={() => {
          if (!confirm) return;
          const action = confirm;
          setConfirm(null);
          void act(action.task.id, action.kind);
        }}
      />
    </div>
  );
}
