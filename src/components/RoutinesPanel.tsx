import { useState } from 'react';
import type { Agent, DepartmentId, OfficeState, Routine, RoutineWhen } from '../../shared/types.ts';
import { post, timeAgo } from '../api.ts';
import { departmentLabel, DEPARTMENTS } from '../departments.ts';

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
    <div className="panel">
      <div className="panel-head">
        <h2>Routines</h2>
        <span className="muted">Recurring work the office runs on its own clock · stored in routines.json</span>
        <button onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : '+ New routine'}</button>
      </div>
      {error && <div className="error-line">{error}</div>}
      {showForm && (
        <div className="form-card">
          <input placeholder="Title (under 90 characters)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea placeholder="What the agent should do" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="form-row">
            <select
              value={dept}
              onChange={(e) => {
                setDept(e.target.value as DepartmentId);
                setAgentId('');
              }}
            >
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              <option value="">Lead (auto)</option>
              {agents
                .filter((a) => a.department === dept)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
            <select value={kind} onChange={(e) => setKind(e.target.value as RoutineWhen['kind'])}>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly (Monday)</option>
              <option value="hourly">Hourly (09–17)</option>
              <option value="minutes">Minutes (every 30)</option>
            </select>
            {(kind === 'daily' || kind === 'weekdays' || kind === 'weekly') && <input type="time" value={at} onChange={(e) => setAt(e.target.value)} />}
            <button className="primary" disabled={busy === 'add' || !title.trim() || !text.trim()} onClick={() => void add()}>
              Add routine
            </button>
          </div>
        </div>
      )}
      {routines.length === 0 && <div className="empty">No routines yet.</div>}
      <div className="routine-list">
        {routines.map((r) => {
          const st = routineState[r.id];
          const running = Object.values(agentStatus).some((a) => a.status === 'working' && a.activity?.includes(r.title));
          return (
            <div key={r.id} className={`routine-card ${r.paused ? 'paused' : ''}`}>
              <div className="routine-main">
                <div className="routine-title">
                  <strong>{r.title}</strong>
                  {r.paused && <span className="badge status-cancelled">paused</span>}
                  {st?.lastRun !== undefined && <span className="muted small">last run {timeAgo(st.lastRun, now)}</span>}
                  {st?.nextRun !== undefined && !r.paused && <span className="muted small">next {new Date(st.nextRun).toLocaleString()}</span>}
                </div>
                <div className="routine-meta">
                  {describe(r.when)} · {departmentLabel(r.dept)} / {agents.find((a) => a.id === r.agent)?.name ?? r.agent} · {r.needsOk === false ? 'reports without OK' : 'waits for approval'}
                  {r.team ? ' · team' : ''}
                  {running ? ' · running' : ''}
                </div>
                <p className="routine-text">{r.text}</p>
              </div>
              <div className="routine-actions">
                <button disabled={busy !== null || r.paused} onClick={() => void act(r.id, 'run')}>
                  Run now
                </button>
                <button disabled={busy !== null} onClick={() => void act(r.id, 'toggle')}>
                  {r.paused ? 'Resume' : 'Pause'}
                </button>
                <button className="danger" disabled={busy !== null} onClick={() => void remove(r)}>
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
