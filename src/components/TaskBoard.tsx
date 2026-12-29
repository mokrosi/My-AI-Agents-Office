import { useState } from 'react';
import type { Agent, OfficeConfig, Task } from '../../shared/types.ts';
import { post, timeAgo } from '../api.ts';
import { departmentColor } from '../departments.ts';
import { PROVIDERS, resolveSeatProvider } from '../../shared/providers.ts';
import {
  agentDisplayName,
  approvalActionLabel,
  approvalOutcomeNote,
  filterTasks,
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
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const activeCount = filterTasks(tasks, 'active').length;
  const approvalCount = filterTasks(tasks, 'approval').length;
  const visible = filterTasks(tasks, filter);
  const selected = visible.find((t) => t.id === selectedId) ?? visible[0] ?? null;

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
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Tasks</h2>
          <div className="inline-flex rounded-lg border border-border/80 bg-black/25 p-0.5" role="group" aria-label="Task filter">
            <button type="button" className={segBtn(filter === 'all')} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              All <span className="tabular text-muted-foreground">{tasks.length}</span>
            </button>
            <button type="button" className={segBtn(filter === 'active')} aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>
              Active <span className={`tabular ${activeCount > 0 ? 'text-info-foreground' : 'text-muted-foreground'}`}>{activeCount}</span>
            </button>
            <button type="button" className={segBtn(filter === 'approval')} aria-pressed={filter === 'approval'} onClick={() => setFilter('approval')}>
              Approvals <span className={`tabular ${approvalCount > 0 ? 'text-warning-foreground' : 'text-muted-foreground'}`}>{approvalCount}</span>
            </button>
          </div>
        </div>
        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            <span>
              {filter === 'approval'
                ? 'Nothing is waiting for your approval.'
                : filter === 'active'
                  ? 'No tasks are queued or running right now.'
                  : 'No tasks here yet. Assign one from the composer above.'}
            </span>
            {filter !== 'all' && tasks.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => setFilter('all')}>
                Show all tasks
              </Button>
            )}
          </div>
        )}
        <div className="flex max-h-[62svh] flex-col gap-1.5 overflow-y-auto overscroll-contain pr-0.5">
          {visible.map((t) => (
            <button key={t.id} type="button" className="pick-card !py-2.5" data-selected={selected?.id === t.id} onClick={() => onSelect(t.id)}>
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

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {selected.status === 'waiting_approval' && selected.approval && (
              <Alert variant="warning">
                <AlertTitle>Your approval is needed</AlertTitle>
                <AlertDescription className="mt-1 block">
                  <p>{selected.approval.reason}</p>
                  <p className="text-foreground/80">{approvalOutcomeNote(Boolean(selected.branch), config.approval)}</p>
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
              <a
                className="inline-flex w-fit items-center gap-1.5 text-[0.8rem] font-medium text-primary underline-offset-4 hover:underline"
                href={selected.prUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open pull request <Icon name="external" size={13} />
              </a>
            )}

            <div className="grid gap-3 xl:grid-cols-2">
              <div className="rounded-xl border border-border/70 bg-black/20 p-3.5">
                <div className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Task</div>
                <div className="text-[0.8rem] leading-relaxed whitespace-pre-wrap text-foreground/85">{selected.text}</div>
              </div>
              {selected.output && (
                <div className="rounded-xl border border-success/20 bg-success/[0.04] p-3.5">
                  <div className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-success-foreground uppercase">Result</div>
                  <div className="text-[0.8rem] leading-relaxed whitespace-pre-wrap text-foreground/85">{selected.output}</div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/70 bg-black/20 p-3.5">
              <div className="mb-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Run log</div>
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
