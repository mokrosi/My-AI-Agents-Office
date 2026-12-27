import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DepartmentId, OfficeState, WsMessage } from '../shared/types.ts';
import { api } from './api.ts';
import OfficeScene from './components/OfficeScene.tsx';
import Composer from './components/Composer.tsx';
import Inspector from './components/Inspector.tsx';
import TaskBoard from './components/TaskBoard.tsx';
import TeamPanel from './components/TeamPanel.tsx';
import LivePanel from './components/LivePanel.tsx';
import RoutinesPanel from './components/RoutinesPanel.tsx';
import SkillsPanel from './components/SkillsPanel.tsx';
import BrainPanel from './components/BrainPanel.tsx';
import ProjectsPanel from './components/ProjectsPanel.tsx';

type Tab = 'office' | 'tasks' | 'team' | 'live' | 'routines' | 'skills' | 'brain' | 'projects';

const TABS: { id: Tab; label: string }[] = [
  { id: 'office', label: 'Office' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'team', label: 'Team' },
  { id: 'live', label: 'Live' },
  { id: 'routines', label: 'Routines' },
  { id: 'skills', label: 'Skills' },
  { id: 'brain', label: 'Brain' },
  { id: 'projects', label: 'Projects' },
];

const LEGEND: { status: string; label: string }[] = [
  { status: 'idle', label: 'Idle' },
  { status: 'thinking', label: 'Thinking' },
  { status: 'working', label: 'Working' },
  { status: 'waiting', label: 'Waiting' },
  { status: 'error', label: 'Error' },
];

export default function App() {
  const [state, setState] = useState<OfficeState | null>(null);
  const [connected, setConnected] = useState(false);
  const [tab, setTab] = useState<Tab>('office');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [composerKey, setComposerKey] = useState(0);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retry: number | undefined;

    api<OfficeState>('/api/state')
      .then((s) => {
        if (!closed) setState(s);
      })
      .catch(() => {});

    const connect = (): void => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws`);
      ws.onopen = () => setConnected(true);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as WsMessage;
          if (msg.type === 'state') setState(msg.state);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = window.setTimeout(connect, 1500);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      ws?.close();
    };
  }, []);

  const openTask = useCallback((id: string) => {
    setSelectedTaskId(id);
    setTab('tasks');
  }, []);

  const selectedAgent = useMemo(() => state?.roster.agents.find((a) => a.id === selectedAgentId) ?? null, [state, selectedAgentId]);
  const selectedAgentStatus = selectedAgentId ? state?.agentStatus[selectedAgentId] : undefined;
  const selectedAgentTask = selectedAgentStatus?.taskId ? state?.tasks.find((t) => t.id === selectedAgentStatus.taskId) : undefined;

  const pendingApprovals = state?.tasks.filter((t) => t.status === 'waiting_approval').length ?? 0;
  const runningTasks = state?.tasks.filter((t) => t.status === 'running' || t.status === 'queued').length ?? 0;
  const activeSessions = state?.liveSessions.filter((s) => s.status !== 'ended').length ?? 0;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            {'{ }'}
          </span>
          <div>
            <h1>{state?.config.name ?? 'Coding Agents Office'}</h1>
            <div className="muted tiny">Virtual office for a coding agent team · CI/CD · testing · review · maintenance</div>
          </div>
        </div>
        <div className="topbar-stats">
          {state && (
            <>
              <span className="stat">
                <strong>{state.roster.agents.length}</strong> seats
              </span>
              <span className="stat">
                <strong>{runningTasks}</strong> active
              </span>
              <button className={`stat stat-btn ${pendingApprovals > 0 ? 'attention' : ''}`} onClick={() => setTab('tasks')}>
                <strong>{pendingApprovals}</strong> awaiting approval
              </button>
              <span className="stat">
                model <strong>{state.config.model}</strong>
              </span>
              <span className={`pill ${state.hooksInstalled ? 'pill-ok' : 'pill-off'}`} title="Claude Code terminal hooks (npm run hooks:install)">
                hooks {state.hooksInstalled ? 'on' : 'off'}
              </span>
              <span className={`pill ${connected ? 'pill-ok' : 'pill-off'}`}>{connected ? 'live' : 'reconnecting…'}</span>
            </>
          )}
        </div>
      </header>

      {state && state.roster.problems.length > 0 && <div className="banner error-line">Roster problems: {state.roster.problems.join(' ')}</div>}

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'tab on' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'tasks' && pendingApprovals > 0 && <span className="tab-badge">{pendingApprovals}</span>}
            {t.id === 'live' && activeSessions > 0 && <span className="tab-badge live">{activeSessions}</span>}
          </button>
        ))}
      </nav>

      <main className="content">
        {!state ? (
          <div className="empty center">Connecting to the office…</div>
        ) : (
          <>
            {tab === 'office' && (
              <div className="office-view">
                <OfficeScene
                  agents={state.roster.agents}
                  statuses={state.agentStatus}
                  selectedId={selectedAgentId}
                  onSelect={setSelectedAgentId}
                />
                <div className="legend">
                  {LEGEND.map((l) => (
                    <span key={l.status} className="legend-item">
                      <span className={`legend-dot legend-${l.status}`} />
                      {l.label}
                    </span>
                  ))}
                  <span className="legend-hint">drag to rotate · scroll to zoom · click a seat</span>
                </div>
                {selectedAgent && (
                  <Inspector
                    agent={selectedAgent}
                    status={selectedAgentStatus}
                    task={selectedAgentTask}
                    onOpenTask={openTask}
                    onClose={() => setSelectedAgentId(null)}
                  />
                )}
                <div className="composer-dock">
                  <Composer
                    key={`${selectedAgent?.department ?? 'engineering'}-${selectedAgent?.id ?? ''}-${composerKey}`}
                    agents={state.roster.agents}
                    config={state.config}
                    initialDept={(selectedAgent?.department as DepartmentId | undefined) ?? 'engineering'}
                    initialAgent={selectedAgent && !selectedAgent.lead ? selectedAgent.id : null}
                    onCreated={(id) => {
                      setSelectedTaskId(id);
                      setComposerKey((k) => k + 1);
                    }}
                  />
                </div>
              </div>
            )}

            {tab === 'tasks' && (
              <div className="tasks-view">
                <Composer
                  compact
                  agents={state.roster.agents}
                  config={state.config}
                  onCreated={(id) => {
                    setSelectedTaskId(id);
                    setComposerKey((k) => k + 1);
                  }}
                />
                <TaskBoard tasks={state.tasks} agents={state.roster.agents} selectedId={selectedTaskId} onSelect={setSelectedTaskId} now={Date.now()} />
              </div>
            )}

            {tab === 'team' && (
              <TeamPanel
                agents={state.roster.agents}
                statuses={state.agentStatus}
                config={state.config}
                selectedId={selectedAgentId}
                onSelect={(id) => {
                  setSelectedAgentId(id);
                  setTab('office');
                }}
              />
            )}

            {tab === 'live' && <LivePanel sessions={state.liveSessions} hooksInstalled={state.hooksInstalled} now={Date.now()} />}

            {tab === 'routines' && <RoutinesPanel state={state} />}

            {tab === 'skills' && <SkillsPanel skills={state.skills} />}

            {tab === 'brain' && <BrainPanel brain={state.brain} />}

            {tab === 'projects' && <ProjectsPanel config={state.config} />}
          </>
        )}
      </main>
    </div>
  );
}
