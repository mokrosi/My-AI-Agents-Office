import { useState } from 'react';
import type { Agent, DepartmentId, OfficeState, Routine, RoutineWhen } from '../../shared/types.ts';
import { post, timeAgo } from '../api.ts';
import { departmentLabel, DEPARTMENTS } from '../departments.ts';
import { agentDisplayName } from '../format.ts';
import ConfirmDialog from './ConfirmDialog.tsx';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';
import { Textarea } from './ui/textarea.tsx';

interface Props {
  state: OfficeState;
}

function describe(when: RoutineWhen): string {
  switch (when.kind) {
    case 'daily':
      return `Every day at ${when.at}`;
    case 'weekdays':
      return `Every weekday at ${when.at}`;
    case 'weekly':
      return `Every ${when.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d] ?? d).join(', ')} at ${when.at}`;
    case 'hourly':
      return `Every ${when.every}h from ${when.from} to ${when.to}${when.weekdaysOnly ? ' (weekdays)' : ''}`;
    case 'minutes':
      return `Every ${when.every} minute${when.every === 1 ? '' : 's'}`;
  }
}

export default function RoutinesPanel({ state }: Props) {
  const { routines, routineState, agentStatus, now } = state;
  const agents: Agent[] = state.roster.agents;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [dept, setDept] = useState<DepartmentId>('maintenance');
  const [agentId, setAgentId] = useState('');
  const [kind, setKind] = useState<RoutineWhen['kind']>('weekly');
  const [at, setAt] = useState('09:00');
  const [confirmDelete, setConfirmDelete] = useState<Routine | null>(null);

  const act = async (id: string, action: 'run' | 'toggle'): Promise<void> => {
    setBusy(`${id}:${action}`);
    setError(null);
    try {
      await post(`/api/routines/${encodeURIComponent(id)}/${action}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (r: Routine): Promise<void> => {
    setBusy(`${r.id}:remove`);
    setError(null);
    try {
      await post('/api/routines', { routines: routines.filter((x) => x.id !== r.id) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const add = async (): Promise<void> => {
    if (!title.trim() || !text.trim()) return;
    const id = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    if (!id || routines.some((r) => r.id === id)) {
      setError('A routine with a similar title already exists — change the title.');
      return;
    }
    const when: RoutineWhen =
      kind === 'weekly'
        ? { kind: 'weekly', days: [1], at }
        : kind === 'hourly'
          ? { kind: 'hourly', every: 2, from: '09:00', to: '17:00', weekdaysOnly: true }
          : kind === 'minutes'
            ? { kind: 'minutes', every: 30 }
            : { kind, at };
    const members = agents.filter((a) => a.department === dept);
    const agent = agentId || members.find((a) => a.lead)?.id || members[0]?.id || '';
    const next: Routine = {
      id,
      dept,
      agent,
      title: title.trim(),
      text: text.trim(),
      when,
      needsOk: true,
    };
    setBusy('add');
    setError(null);
    try {
      await post('/api/routines', { routines: [...routines, next] });
      setTitle('');
      setText('');
      setShowForm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Routines</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Recurring work the office runs on its own clock · stored in routines.json.</p>
        </div>
        <Button
          variant={showForm ? 'outline' : 'default'}
          size="sm"
          onClick={() => setShowForm((v) => !v)}
          aria-expanded={showForm}
          aria-controls="routine-form"
          className="gap-1.5"
        >
          <Icon name={showForm ? 'close' : 'plus'} size={13} />
          {showForm ? 'Close' : 'New routine'}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive" id="routine-form-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {showForm && (
        <div id="routine-form" className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-white/[0.02] p-3.5">
          <Input
            placeholder="Title (under 90 characters)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 bg-black/20"
            aria-label="Routine title"
            maxLength={90}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'routine-form-error' : undefined}
          />
          <Textarea placeholder="What the agent should do" rows={3} value={text} onChange={(e) => setText(e.target.value)} className="bg-black/20" aria-label="Routine instructions" />
          <div className="flex flex-wrap items-end gap-2.5">
            <select
              className="select-field w-[8.75rem]"
              value={dept}
              onChange={(e) => {
                setDept(e.target.value as DepartmentId);
                setAgentId('');
              }}
              aria-label="Pod"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select className="select-field w-[11.5rem]" value={agentId} onChange={(e) => setAgentId(e.target.value)} aria-label="Seat">
              <option value="">Lead (auto)</option>
              {agents
                .filter((a) => a.department === dept)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {agentDisplayName(a.name)}
                  </option>
                ))}
            </select>
            <select className="select-field w-[13rem]" value={kind} onChange={(e) => setKind(e.target.value as RoutineWhen['kind'])} aria-label="Schedule">
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly · Monday</option>
              <option value="hourly">Hourly · 09–17 weekdays</option>
              <option value="minutes">Every 30 minutes</option>
            </select>
            {(kind === 'daily' || kind === 'weekdays' || kind === 'weekly') && (
              <Input type="time" value={at} onChange={(e) => setAt(e.target.value)} className="h-9 w-[8rem] bg-input/30 font-mono text-base sm:h-8 sm:w-[7rem] sm:text-xs" aria-label="Time" />
            )}
            <Button size="sm" className="h-8 gap-1.5" disabled={busy === 'add' || !title.trim() || !text.trim()} onClick={() => void add()}>
              <Icon name="plus" size={13} />
              Add routine
            </Button>
          </div>
        </div>
      )}

      {routines.length === 0 && (
        <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No routines yet.</div>
      )}

      <div className="flex flex-col gap-2.5">
        {routines.map((r) => {
          const st = routineState[r.id];
          const running = Object.values(agentStatus).some((a) => a.status === 'working' && a.activity?.includes(r.title));
          return (
            <article
              key={r.id}
              className={`flex flex-col gap-3 rounded-xl border border-border/80 bg-white/[0.02] p-3.5 md:flex-row md:items-start md:justify-between ${r.paused ? 'opacity-70' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <strong className="text-[0.88rem] font-medium text-foreground">{r.title}</strong>
                  {r.paused && (
                    <Badge variant="warning-light" size="sm" radius="full">
                      Paused
                    </Badge>
                  )}
                  {running && (
                    <Badge variant="success-light" size="sm" radius="full">
                      <span className="status-dot !h-1.5 !w-1.5" data-status="working" />
                      Running
                    </Badge>
                  )}
                  {st?.lastRun !== undefined && <span className="text-xs text-muted-foreground">last run {timeAgo(st.lastRun, now)}</span>}
                  {st?.nextRun !== undefined && !r.paused && <span className="text-xs text-muted-foreground">next {new Date(st.nextRun).toLocaleString()}</span>}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {describe(r.when)} · {departmentLabel(r.dept)} / {agentDisplayName(agents.find((a) => a.id === r.agent)?.name ?? r.agent)} ·{' '}
                  {r.needsOk === false ? 'reports without OK' : 'waits for approval'}
                  {r.team ? ' · team' : ''}
                </div>
                <p className="mt-2 text-[0.8rem] leading-relaxed text-foreground/80">{r.text}</p>
              </div>
              <div className="flex flex-none flex-wrap items-center gap-1.5">
                <Button size="sm" variant="outline" disabled={busy !== null || r.paused} onClick={() => void act(r.id, 'run')} className="gap-1.5">
                  <Icon name="play" size={12} />
                  Run now
                </Button>
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act(r.id, 'toggle')} className="gap-1.5">
                  <Icon name={r.paused ? 'play' : 'pause'} size={12} />
                  {r.paused ? 'Resume' : 'Pause'}
                </Button>
                <Button size="sm" variant="destructive" disabled={busy !== null} onClick={() => setConfirmDelete(r)} className="gap-1.5">
                  <Icon name="trash" size={12} />
                  Delete
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => {
          if (!open && busy === null) setConfirmDelete(null);
        }}
        title={confirmDelete ? `Delete “${confirmDelete.title}”?` : ''}
        description="The routine will be removed from routines.json and will stop running. This cannot be undone."
        confirmLabel="Delete routine"
        cancelLabel="Keep routine"
        destructive
        busy={busy !== null}
        onConfirm={() => {
          if (!confirmDelete) return;
          const routine = confirmDelete;
          setConfirmDelete(null);
          void remove(routine);
        }}
      />
    </div>
  );
}
