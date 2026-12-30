import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Agent, AgentStatus, OfficeState, WsMessage } from '../shared/types.ts';
import { PROVIDER_LIST, PROVIDERS, modelLabel } from '../shared/providers.ts';
import { api } from './api.ts';
import OfficeScene from './components/OfficeScene.tsx';
import Composer from './components/Composer.tsx';
import Inspector from './components/Inspector.tsx';
import TaskBoard from './components/TaskBoard.tsx';
import TeamPanel from './components/TeamPanel.tsx';
import ProvidersPanel from './components/ProvidersPanel.tsx';
import LivePanel from './components/LivePanel.tsx';
import RoutinesPanel from './components/RoutinesPanel.tsx';
import SkillsPanel from './components/SkillsPanel.tsx';
import BrainPanel from './components/BrainPanel.tsx';
import ProjectsPanel from './components/ProjectsPanel.tsx';
import Icon, { type IconName } from './components/Icon.tsx';
import { ProviderMark } from './components/ProviderBadge.tsx';
import { Badge } from './components/reui/badge.tsx';
import { Alert, AlertDescription, AlertTitle } from './components/reui/alert.tsx';
import { Skeleton } from './components/ui/skeleton.tsx';
import { Button } from './components/ui/button.tsx';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from './components/ui/sidebar.tsx';
import { TooltipProvider } from './components/ui/tooltip.tsx';
import { DEPARTMENTS, departmentColor, departmentLabel } from './departments.ts';
import { agentDisplayName, statusLabel } from './format.ts';
import { parseOfficeHash, taskHash } from './hashRoute.ts';
import { useNow } from './useNow.ts';

type Tab = 'office' | 'tasks' | 'team' | 'providers' | 'live' | 'routines' | 'skills' | 'brain' | 'projects';

const TABS: { id: Tab; label: string; icon: IconName; title: string; description: string }[] = [
  {
    id: 'office',
    label: 'Office',
    icon: 'office',
    title: 'Office',
    description: 'See what every seat is doing and what is waiting on you.',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: 'tasks',
    title: 'Tasks',
    description: 'Assign work, read run logs, approve or reject.',
  },
  {
    id: 'team',
    label: 'Team',
    icon: 'team',
    title: 'Team',
    description: 'Who does what, pod by pod.',
  },
  {
    id: 'providers',
    label: 'Providers',
    icon: 'providers',
    title: 'Providers',
    description: 'The local CLIs your seats run on. Logins stay in each CLI.',
  },
  {
    id: 'live',
    label: 'Live',
    icon: 'live',
    title: 'Live sessions',
    description: 'Terminal sessions and office runs, as they happen.',
  },
  {
    id: 'routines',
    label: 'Routines',
    icon: 'routines',
    title: 'Routines',
    description: 'Recurring work, saved to routines.json.',
  },
  {
    id: 'skills',
    label: 'Skills',
    icon: 'skills',
    title: 'Skills',
    description: 'Playbooks bound to seats and pods. Brain skills override shipped ones.',
  },
  {
    id: 'brain',
    label: 'Brain',
    icon: 'brain',
    title: 'Brain',
    description: 'Shared notes every agent reads before it acts.',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'projects',
    title: 'Projects',
    description: 'Git repositories the agents may work on.',
  },
];

const LEGEND: { status: string; label: string }[] = [
  { status: 'idle', label: 'Idle' },
  { status: 'thinking', label: 'Thinking' },
  { status: 'working', label: 'Working' },
  { status: 'waiting', label: 'Waiting' },
  { status: 'error', label: 'Error' },
];

const TAB_IDS = TABS.map((t) => t.id);

function routeFromHash(): { tab: Tab; taskId: string | null } {
  const route = parseOfficeHash(window.location.hash, TAB_IDS);
  return { tab: route.tab ?? 'office', taskId: route.taskId };
}

function SidebarBrand({ name }: { name: string }) {
  const { state, isMobile } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  return (
    <div className="flex items-center gap-2.5 px-1 py-1.5">
      <span className="brand-mark" aria-hidden>
        <Icon name="office" size={16} />
      </span>
      {!collapsed && (
        <div className="min-w-0 flex-1">
          <div className="truncate text-[0.86rem] font-semibold tracking-tight text-sidebar-accent-foreground">{name}</div>
          <div className="truncate text-xs text-muted-foreground">Coding team</div>
        </div>
      )}
    </div>
  );
}

function SidebarStatus({ state, connected }: { state: OfficeState | null; connected: boolean }) {
  const { state: sidebarState, isMobile, toggleSidebar } = useSidebar();
  const collapsed = sidebarState === 'collapsed' && !isMobile;
  const connection = connected ? 'Connected' : 'Reconnecting';
  const toggle =
    'inline-flex h-8 items-center gap-2 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none';
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        <span className="status-dot" data-status={connected ? 'working' : 'error'} role="img" aria-label={connection} title={connection} />
        <button type="button" onClick={toggleSidebar} className={`${toggle} size-8 justify-center`} aria-label="Expand sidebar" title="Expand sidebar (Ctrl/⌘ B)">
          <Icon name="chevronRight" size={14} />
        </button>
      </div>
    );
  }
  const row = 'flex items-center justify-between gap-2';
  return (
    <div className="flex flex-col gap-2">
      <dl className="flex flex-col gap-1.5 border-t border-sidebar-border px-2 pt-3 text-xs text-muted-foreground">
        <div className={row}>
          <dt>Server</dt>
          <dd className="inline-flex items-center gap-1.5 text-sidebar-foreground" aria-live="polite">
            <span className="status-dot" data-status={connected ? 'working' : 'error'} />
            {connection}
          </dd>
        </div>
        <div className={row}>
          <dt>Default CLI</dt>
          <dd className="inline-flex min-w-0 items-center gap-1.5 text-sidebar-foreground">
            {state?.config.provider ? <ProviderMark provider={state.config.provider} size="sm" /> : null}
            <span className="truncate">
              {state?.config.provider ? `${PROVIDERS[state.config.provider]?.shortLabel ?? state.config.provider} · ${modelLabel(state.config.model)}` : '–'}
            </span>
          </dd>
        </div>
        <div className={row} title="Claude Code terminal hooks (npm run hooks:install)">
          <dt>Terminal hooks</dt>
          <dd className={state && !state.hooksInstalled ? 'text-warning-foreground' : 'text-sidebar-foreground'}>
            {state ? (state.hooksInstalled ? 'On' : 'Off') : '–'}
          </dd>
        </div>
      </dl>
      <button type="button" onClick={toggleSidebar} className={`${toggle} px-2`} title="Collapse sidebar (Ctrl/⌘ B)">
        <span aria-hidden className="inline-block rotate-180">
          <Icon name="chevronRight" size={13} />
        </span>
        Collapse sidebar
      </button>
    </div>
  );
}

function FloorGuide({
  agents,
  statuses,
  onPick,
}: {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  onPick: (id: string) => void;
}) {
  return (
    <aside className="surface flex flex-col p-2" aria-label="Pods">
      <h2 className="px-2 pt-2 pb-1 text-sm font-semibold text-foreground">Pods</h2>
      <p className="px-2 pb-2 text-xs leading-relaxed text-muted-foreground">Pick a pod, or click any seat on the floor.</p>
      <ul className="flex flex-col">
        {DEPARTMENTS.map((dept) => {
          const members = agents.filter((a) => a.department === dept.id);
          const lead = members.find((a) => a.lead) ?? members[0];
          const active = members.filter((a) => {
            const s = statuses[a.id]?.status;
            return s === 'working' || s === 'thinking' || s === 'waiting';
          }).length;
          return (
            <li key={dept.id}>
              <button
                type="button"
                className="row-button flex items-center gap-2.5"
                onClick={() => lead && onPick(lead.id)}
              >
                <span className="status-dot !h-2 !w-2" style={{ background: departmentColor(dept.id) }} />
                <span className="min-w-0 flex-1 truncate text-[0.82rem] text-foreground">{departmentLabel(dept.id)}</span>
                <span className={`tabular text-xs ${active > 0 ? 'text-success-foreground' : 'text-muted-foreground'}`}>
                  {active > 0 ? `${active} of ${members.length} active` : `${members.length} seats`}
                </span>
                <span className="sr-only">, inspect pod lead</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 border-t border-border px-2 py-3">
        <h3 className="mb-2 text-xs font-medium text-muted-foreground">Characters by CLI</h3>
        <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {PROVIDER_LIST.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <ProviderMark provider={p.id} size="sm" />
              <span className="text-foreground">{p.character}</span>
              <span className="ml-auto">{p.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">A gold crown marks a pod lead. Floor rings show live status.</p>
      </div>
    </aside>
  );
}

function LoadingView() {
  return (
    <div className="surface flex flex-col gap-4 p-5" aria-busy="true" aria-label="Loading office state">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3 w-64" />
        </div>
      </div>
      <Skeleton className="h-[440px] w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function NavMenu({
  tab,
  pendingApprovals,
  activeSessions,
  onSelectTab,
}: {
  tab: Tab;
  pendingApprovals: number;
  activeSessions: number;
  onSelectTab: (next: Tab) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <SidebarMenu className="gap-0.5">
      {TABS.map((t) => {
        const count = t.id === 'tasks' ? pendingApprovals : t.id === 'live' ? activeSessions : 0;
        const tone = t.id === 'tasks' ? 'warning' : 'info';
        return (
          <SidebarMenuItem key={t.id}>
            <SidebarMenuButton
              isActive={tab === t.id}
              aria-current={tab === t.id ? 'page' : undefined}
              tooltip={t.label}
              onClick={() => {
                onSelectTab(t.id);
                if (isMobile) setOpenMobile(false);
              }}
              className="nav-item h-9 gap-2.5 rounded-lg px-2.5 text-[0.82rem]"
            >
              <Icon name={t.icon} size={16} />
              <span className="flex-1">{t.label}</span>
              {count > 0 && (
                <>
                  <span className="nav-count" data-tone={tone} aria-hidden="true">
                    {count}
                  </span>
                  <span className="sr-only">{count} {t.id === 'tasks' ? 'awaiting approval' : 'active sessions'}</span>
                </>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export default function App() {
  const [state, setState] = useState<OfficeState | null>(null);
  const [connected, setConnected] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => routeFromHash().tab);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('seat'));
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() => routeFromHash().taskId);
  const now = useNow();

  useEffect(() => {
    const onHash = (): void => {
      const route = routeFromHash();
      setTab(route.tab);
      setSelectedTaskId(route.taskId);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retry: number | undefined;

    api<OfficeState>('/api/state')
      .then((s) => {
        if (!closed) {
          setState(s);
          setLoadError(null);
        }
      })
      .catch((e: unknown) => {
        if (!closed) setLoadError(e instanceof Error ? e.message : String(e));
      });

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
      // Closing a socket that is still connecting logs a browser warning; close it once it opens.
      const socket = ws;
      if (socket?.readyState === WebSocket.CONNECTING) {
        socket.onopen = () => socket.close();
        socket.onmessage = socket.onclose = socket.onerror = null;
      } else socket?.close();
    };
  }, []);

  const selectTab = useCallback(
    (next: Tab) => {
      setTab(next);
      const nextHash = next === 'tasks' && selectedTaskId ? taskHash(selectedTaskId) : `#${next}`;
      if (window.location.hash !== nextHash) window.history.replaceState(null, '', nextHash);
      const main = document.getElementById('office-main');
      main?.scrollTo({ top: 0 });
      window.requestAnimationFrame(() => main?.focus({ preventScroll: true }));
    },
    [selectedTaskId],
  );

  const selectTask = useCallback(
    (id: string | null) => {
      setSelectedTaskId(id);
      if (tab !== 'tasks') return;
      const nextHash = id ? taskHash(id) : '#tasks';
      if (window.location.hash !== nextHash) window.history.replaceState(null, '', nextHash);
    },
    [tab],
  );

  const openTask = useCallback((id: string) => {
    setSelectedTaskId(id);
    setTab('tasks');
    history.replaceState(null, '', taskHash(id));
    const main = document.getElementById('office-main');
    main?.scrollTo({ top: 0 });
    window.requestAnimationFrame(() => main?.focus({ preventScroll: true }));
  }, []);

  const selectedAgent = useMemo(() => state?.roster.agents.find((a) => a.id === selectedAgentId) ?? null, [state, selectedAgentId]);
  const selectedAgentStatus = selectedAgentId ? state?.agentStatus[selectedAgentId] : undefined;
  // Fall back to the newest task for the seat: an idle status carries no taskId, e.g. while waiting for approval.
  const selectedAgentTask =
    state?.tasks.find((t) => t.id === selectedAgentStatus?.taskId) ?? state?.tasks.find((t) => t.agent === selectedAgentId);

  const pendingApprovals = state?.tasks.filter((t) => t.status === 'waiting_approval').length ?? 0;
  const runningTasks = state?.tasks.filter((t) => t.status === 'running' || t.status === 'queued').length ?? 0;
  const activeSeats = Object.values(state?.agentStatus ?? {}).filter(
    (s) => s.status === 'working' || s.status === 'thinking' || s.status === 'waiting',
  ).length;
  const activeSessions = state?.liveSessions.filter((s) => s.status !== 'ended').length ?? 0;
  const currentTab = TABS.find((t) => t.id === tab) ?? TABS[0]!;
  const agents = state?.roster.agents ?? [];
  const statuses = state?.agentStatus ?? {};

  useEffect(() => {
    const base = state?.config.name ?? 'Coding Agents Office';
    document.title = `${currentTab.title} · ${base}`;
  }, [currentTab.title, state?.config.name]);

  return (
    <TooltipProvider>
      <SidebarProvider
        defaultOpen
        className="h-svh overflow-hidden"
        style={{ '--sidebar-width': '15.5rem', '--sidebar-width-icon': '3.5rem' } as CSSProperties}
      >
        <a
          href="#office-main"
          className="skip-link"
          onClick={(e) => {
            // The hash drives the active tab, so move focus without changing it.
            e.preventDefault();
            document.getElementById('office-main')?.focus();
          }}
        >
          Skip to main content
        </a>
        <Sidebar collapsible="icon" className="app-sidebar">
          <nav aria-label="Office" className="contents">
          <SidebarHeader className="px-3 pt-3 pb-1">
            <SidebarBrand name={state?.config.name ?? 'Coding Agents Office'} />
          </SidebarHeader>
          <SidebarContent className="overscroll-contain">
            <SidebarGroup className="px-2.5 pt-3">
              <SidebarGroupContent>
                <NavMenu tab={tab} pendingApprovals={pendingApprovals} activeSessions={activeSessions} onSelectTab={selectTab} />
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="gap-2 px-3 pb-3">
            <SidebarStatus state={state} connected={connected} />
          </SidebarFooter>
          </nav>
        </Sidebar>

        <SidebarInset className="h-svh min-h-0 min-w-0 overflow-hidden">
          <header className="app-header z-20 flex shrink-0 items-center gap-3 px-4 py-2.5 sm:px-6">
            <SidebarTrigger className="-ml-1 text-muted-foreground" aria-label="Toggle navigation" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold tracking-tight text-foreground">{currentTab.title}</h1>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{currentTab.description}</p>
            </div>
            {state && !connected && (
              <Badge variant="destructive-light" radius="full" size="lg" role="status">
                <span className="status-dot !h-1.5 !w-1.5" data-status="error" />
                Reconnecting
              </Badge>
            )}
            {pendingApprovals > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="tabular h-8 border-warning/40 bg-warning/10 text-xs text-warning-foreground hover:bg-warning/20"
                onClick={() => {
                  const next = state?.tasks.find((t) => t.status === 'waiting_approval')?.id;
                  if (next) openTask(next);
                  else selectTab('tasks');
                }}
              >
                <Icon name="alert" size={13} />
                {pendingApprovals} to approve
              </Button>
            )}
          </header>

          <main id="office-main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 outline-none sm:px-6 sm:py-5">
            <div className="mx-auto flex w-full max-w-[1560px] flex-col gap-4">
              {loadError && !state && (
                <Alert variant="destructive">
                  <AlertTitle>Could not reach the office server</AlertTitle>
                  <AlertDescription className="mt-1 block">{loadError}. Make sure the server is running, then reload.</AlertDescription>
                </Alert>
              )}
              {state && state.roster.problems.length > 0 && (
                <Alert variant="warning">
                  <AlertTitle>Roster needs attention</AlertTitle>
                  <AlertDescription className="mt-1 block">{state.roster.problems.join(' ')}</AlertDescription>
                </Alert>
              )}

              {state && !state.providers && (
                <Alert variant="warning">
                  <AlertTitle>Restart the office server</AlertTitle>
                  <AlertDescription className="mt-1 block">
                    The running server is older than this page. Stop it with Ctrl+C, then run npm start.
                  </AlertDescription>
                </Alert>
              )}

              {!state ? (
                loadError ? null : <LoadingView />
              ) : (
                <div key={tab} className="view-enter flex flex-col gap-4">
                  {tab === 'office' && (
                    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                      <div className="flex min-w-0 flex-col gap-3">
                        <div className="office-stage">
                          <OfficeScene
                            agents={state.roster.agents}
                            config={state.config}
                            tasks={state.tasks}
                            statuses={state.agentStatus}
                            selectedId={selectedAgentId}
                            onSelect={setSelectedAgentId}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5" role="group" aria-label="Status legend">
                            {LEGEND.map((l) => (
                              <span key={l.status} className="inline-flex items-center gap-1.5">
                                <span className="legend-dot" data-status={l.status} />
                                {l.label}
                              </span>
                            ))}
                          </div>
                          <span className="tabular ml-auto">
                            {activeSeats} active {activeSeats === 1 ? 'seat' : 'seats'} · {runningTasks} {runningTasks === 1 ? 'task' : 'tasks'} in flight
                          </span>
                        </div>
                        <Composer
                          agents={state.roster.agents}
                          config={state.config}
                          providers={state.providers}
                          seatId={selectedAgent?.id ?? null}
                          onCreated={setSelectedTaskId}
                        />
                      </div>
                      <div className="self-start xl:sticky xl:top-0 xl:max-h-[calc(100svh-6rem)] xl:overflow-y-auto">
                        {selectedAgent ? (
                          <Inspector
                            key={selectedAgent.id}
                            agent={selectedAgent}
                            config={state.config}
                            providers={state.providers}
                            status={selectedAgentStatus}
                            task={selectedAgentTask}
                            onOpenTask={openTask}
                            onClose={() => setSelectedAgentId(null)}
                          />
                        ) : (
                          <FloorGuide agents={agents} statuses={statuses} onPick={setSelectedAgentId} />
                        )}
                      </div>
                    </div>
                  )}

                  {tab === 'tasks' && (
                    <>
                      <Composer agents={state.roster.agents} config={state.config} providers={state.providers} onCreated={selectTask} />
                      <TaskBoard
                        tasks={state.tasks}
                        agents={state.roster.agents}
                        config={state.config}
                        selectedId={selectedTaskId}
                        onSelect={selectTask}
                        now={now}
                      />
                    </>
                  )}

                  {tab === 'team' && (
                    <TeamPanel
                      agents={state.roster.agents}
                      statuses={state.agentStatus}
                      config={state.config}
                      selectedId={selectedAgentId}
                      onSelect={(id) => {
                        setSelectedAgentId(id);
                        selectTab('office');
                      }}
                    />
                  )}

                  {tab === 'providers' && state.providers && <ProvidersPanel providers={state.providers} config={state.config} />}

                  {tab === 'live' && <LivePanel sessions={state.liveSessions} hooksInstalled={state.hooksInstalled} now={now} />}

                  {tab === 'routines' && <RoutinesPanel state={state} />}

                  {tab === 'skills' && <SkillsPanel skills={state.skills} />}

                  {tab === 'brain' && <BrainPanel brain={state.brain} />}

                  {tab === 'projects' && <ProjectsPanel config={state.config} />}
                </div>
              )}
            </div>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
