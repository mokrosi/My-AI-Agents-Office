import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { Agent, AgentStatus, DepartmentId, OfficeState, WsMessage } from '../shared/types.ts';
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
import { useNow } from './useNow.ts';

type Tab = 'office' | 'tasks' | 'team' | 'providers' | 'live' | 'routines' | 'skills' | 'brain' | 'projects';

const TABS: { id: Tab; label: string; icon: IconName; title: string; description: string }[] = [
  {
    id: 'office',
    label: 'Office',
    icon: 'office',
    title: 'Office',
    description: 'Your coding team’s HQ — watch every seat work, think and wait for approval.',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: 'tasks',
    title: 'Tasks',
    description: 'Assign work, follow run logs and approve or reject completed work.',
  },
  {
    id: 'team',
    label: 'Team',
    icon: 'team',
    title: 'Team',
    description: '22 seats across five engineering pods — who does what.',
  },
  {
    id: 'providers',
    label: 'Providers',
    icon: 'providers',
    title: 'Providers',
    description: 'Linked coding-agent CLIs, their availability and the office default.',
  },
  {
    id: 'live',
    label: 'Live',
    icon: 'live',
    title: 'Live sessions',
    description: 'Claude Code terminals and office runs from all providers tracked in real time.',
  },
  {
    id: 'routines',
    label: 'Routines',
    icon: 'routines',
    title: 'Routines',
    description: 'Recurring work the office runs on its own clock.',
  },
  {
    id: 'skills',
    label: 'Skills',
    icon: 'skills',
    title: 'Skills',
    description: 'Playbooks bound to seats and pods, with brain overrides.',
  },
  {
    id: 'brain',
    label: 'Brain',
    icon: 'brain',
    title: 'Brain',
    description: 'Shared engineering notes every agent reads before it acts.',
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

function tabFromHash(): Tab {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return TABS.some((t) => t.id === raw) ? (raw as Tab) : 'office';
}

function SidebarBrand({ name }: { name: string }) {
  const { state, isMobile } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  return (
    <div className="flex items-center gap-2.5 px-1 py-1.5">
      <span className="brand-mark" aria-hidden>
        {'{ }'}
      </span>
      {!collapsed && (
        <div className="min-w-0 flex-1">
          <div className="truncate text-[0.86rem] font-semibold tracking-tight text-sidebar-accent-foreground">{name}</div>
          <div className="truncate text-xs text-muted-foreground">Coding team HQ · 5 pods</div>
        </div>
      )}
    </div>
  );
}

function SidebarStatus({ state, connected }: { state: OfficeState | null; connected: boolean }) {
  const { state: sidebarState, isMobile, toggleSidebar } = useSidebar();
  if (sidebarState === 'collapsed' && !isMobile) {
    return (
      <div className="flex justify-center">
        <button
          type="button"
          onClick={toggleSidebar}
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
          aria-label="Expand sidebar"
          title="Expand sidebar (Ctrl/⌘ B)"
        >
          <Icon name="chevronRight" size={14} />
        </button>
      </div>
    );
  }
  const row = 'flex items-center justify-between gap-2 text-xs';
  return (
    <div className="flex flex-col gap-2">
    <div className="rounded-xl border border-sidebar-border bg-white/[0.025] p-2.5">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">System</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-sidebar-foreground">
          <span className="status-dot" data-status={connected ? 'working' : 'error'} />
          {connected ? 'Live' : 'Reconnecting'}
        </span>
      </div>
      <div className="flex flex-col gap-1 text-muted-foreground">
        <div className={row}>
          <span>Provider</span>
          <span className="inline-flex items-center gap-1.5 text-sidebar-foreground">
            {state ? <ProviderMark provider={state.config.provider} size="sm" /> : null}
            {state ? (PROVIDERS[state.config.provider]?.shortLabel ?? state.config.provider) : '—'}
          </span>
        </div>
        <div className={row}>
          <span>Model</span>
          <span className="font-mono text-xs text-sidebar-foreground">{state ? modelLabel(state.config.model) : '—'}</span>
        </div>
        <div className={row}>
          <span>Terminal hooks</span>
          <span className={state?.hooksInstalled ? 'text-success-foreground' : 'text-warning-foreground'}>
            {state ? (state.hooksInstalled ? 'installed' : 'not installed') : '—'}
          </span>
        </div>
        <div className={row}>
          <span>Seats</span>
          <span className="tabular text-sidebar-foreground">{state ? `${state.roster.agents.length} / 22` : '—'}</span>
        </div>
      </div>
    </div>
    <button
      type="button"
      onClick={toggleSidebar}
      className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
      title="Collapse sidebar (Ctrl/⌘ B)"
    >
      <span aria-hidden className="inline-block rotate-180">
        <Icon name="chevronRight" size={13} />
      </span>
      Collapse rail
    </button>
    </div>
  );
}

function FloorGuide({
  agents,
  statuses,
  onPick,
  pendingApprovals,
  onOpenApprovals,
}: {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  onPick: (id: string) => void;
  pendingApprovals: number;
  onOpenApprovals: () => void;
}) {
  return (
    <aside className="surface flex flex-col gap-4 p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Floor guide</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Hover a character to see who it is. Click a character, desk or pod tag to inspect a seat; click empty floor to clear it.
        </p>
      </div>
      <ul className="flex flex-col gap-1.5">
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
                className="pick-card flex items-center gap-2.5 !py-2"
                onClick={() => lead && onPick(lead.id)}
                aria-label={`Inspect ${departmentLabel(dept.id)} pod lead`}
              >
                <span className="status-dot !h-2 !w-2" style={{ background: departmentColor(dept.id) }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8rem] font-medium text-foreground">{departmentLabel(dept.id)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {members.length} seats · {lead ? agentDisplayName(lead.name) : 'empty'}
                  </span>
                </span>
                {active > 0 ? (
                  <Badge variant="success-light" size="sm" radius="full">
                    {active} active
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">idle</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {pendingApprovals > 0 && (
        <Alert variant="warning">
          <AlertTitle>{pendingApprovals} awaiting your approval</AlertTitle>
          <AlertDescription className="mt-1 block">
            <span className="text-muted-foreground">Agent work is waiting for your review. Nothing is pushed or opened until you approve it.</span>
            <Button size="sm" variant="outline" className="mt-2 w-full" onClick={onOpenApprovals}>
              Review approvals
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="rounded-lg border border-dashed border-border/80 px-3 py-2.5">
        <div className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Provider characters</div>
        <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {PROVIDER_LIST.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <ProviderMark provider={p.id} size="sm" />
              <span className="font-medium text-foreground/85">{p.character}</span>
              <span>· {p.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Characters carry their CLI colour with a pod accent. Gold crowns mark pod leads; rings and monitor glow show live status.
        </p>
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
  const [tab, setTab] = useState<Tab>(() => tabFromHash());
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('seat'));
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    const onHash = (): void => setTab(tabFromHash());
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
      ws?.close();
    };
  }, []);

  const selectTab = useCallback((next: Tab) => {
    setTab(next);
    if (window.location.hash !== `#${next}`) window.history.replaceState(null, '', `#${next}`);
    const main = document.getElementById('office-main');
    main?.scrollTo({ top: 0 });
    window.requestAnimationFrame(() => main?.focus({ preventScroll: true }));
  }, []);

  const openTask = useCallback(
    (id: string) => {
      setSelectedTaskId(id);
      selectTab('tasks');
    },
    [selectTab],
  );

  const selectedAgent = useMemo(() => state?.roster.agents.find((a) => a.id === selectedAgentId) ?? null, [state, selectedAgentId]);
  const selectedAgentStatus = selectedAgentId ? state?.agentStatus[selectedAgentId] : undefined;
  const selectedAgentTask = selectedAgentStatus?.taskId ? state?.tasks.find((t) => t.id === selectedAgentStatus.taskId) : undefined;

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
        <a href="#office-main" className="skip-link">
          Skip to main content
        </a>
        <Sidebar collapsible="icon" className="app-sidebar">
          <SidebarHeader className="px-3 pt-3 pb-1">
            <SidebarBrand name={state?.config.name ?? 'Coding Agents Office'} />
          </SidebarHeader>
          <SidebarContent className="overscroll-contain">
            <SidebarGroup className="px-2.5 pt-2">
              <SidebarGroupLabel className="px-2 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Workspace
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <NavMenu tab={tab} pendingApprovals={pendingApprovals} activeSessions={activeSessions} onSelectTab={selectTab} />
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="gap-2 px-3 pb-3">
            <SidebarStatus state={state} connected={connected} />
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="h-svh min-h-0 min-w-0 overflow-hidden">
          <header className="app-header z-20 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
            <SidebarTrigger className="-ml-1 text-muted-foreground" aria-label="Toggle navigation" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">{currentTab.title}</h1>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{currentTab.description}</p>
            </div>
            {state && (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {pendingApprovals > 0 && (
                  <Button size="sm" variant="outline" className="h-7 border-warning/35 bg-warning/10 text-xs tabular text-warning-foreground hover:bg-warning/15" onClick={() => selectTab('tasks')}>
                    <Icon name="alert" size={13} />
                    {pendingApprovals} approval{pendingApprovals === 1 ? '' : 's'}
                  </Button>
                )}
                <Badge variant="outline" radius="full" size="lg" className="gap-1.5 font-mono text-xs text-muted-foreground">
                  <ProviderMark provider={state.config.provider} size="sm" />
                  {PROVIDERS[state.config.provider]?.shortLabel ?? state.config.provider} · {modelLabel(state.config.model)}
                </Badge>
                <Badge variant={state.hooksInstalled ? 'success-light' : 'warning-light'} radius="full" size="lg" title="Claude Code terminal hooks (npm run hooks:install)">
                  <span className="status-dot !h-1.5 !w-1.5" data-status={state.hooksInstalled ? 'working' : 'waiting'} />
                  hooks {state.hooksInstalled ? 'on' : 'off'}
                </Badge>
                <Badge variant={connected ? 'success-light' : 'destructive-light'} radius="full" size="lg" aria-live="polite">
                  <span className="status-dot !h-1.5 !w-1.5" data-status={connected ? 'working' : 'error'} />
                  {connected ? 'live' : 'reconnecting'}
                </Badge>
              </div>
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

              {!state ? (
                loadError ? null : <LoadingView />
              ) : (
                <div key={tab} className="view-enter flex flex-col gap-4">
                  {tab === 'office' && (
                    <>
                      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
                        <div className="flex min-w-0 flex-col gap-3">
                          <div className="office-stage">
                            <OfficeScene
                              agents={state.roster.agents}
                              statuses={state.agentStatus}
                              selectedId={selectedAgentId}
                              onSelect={setSelectedAgentId}
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-muted-foreground">
                            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5" aria-label="Status legend">
                              {LEGEND.map((l) => (
                                <span key={l.status} className="inline-flex items-center gap-1.5">
                                  <span className="legend-dot" data-status={l.status} />
                                  {l.label}
                                </span>
                              ))}
                            </div>
                            <span className="ml-auto inline-flex items-center gap-3">
                              <span className="tabular">{activeSeats} active seats</span>
                              <span className="hidden text-muted-foreground/60 sm:inline">·</span>
                              <span className="tabular">{runningTasks} tasks in flight</span>
                            </span>
                          </div>
                        </div>
                        <div className="self-start xl:sticky xl:top-0">
                          {selectedAgent ? (
                            <Inspector
                              agent={selectedAgent}
                              config={state.config}
                              status={selectedAgentStatus}
                              task={selectedAgentTask}
                              onOpenTask={openTask}
                              onClose={() => setSelectedAgentId(null)}
                            />
                          ) : (
                            <FloorGuide
                              agents={agents}
                              statuses={statuses}
                              onPick={setSelectedAgentId}
                              pendingApprovals={pendingApprovals}
                              onOpenApprovals={() => selectTab('tasks')}
                            />
                          )}
                        </div>
                      </div>
                      <Composer
                        agents={state.roster.agents}
                        config={state.config}
                        initialDept={(selectedAgent?.department as DepartmentId | undefined) ?? 'engineering'}
                        initialAgent={selectedAgent && !selectedAgent.lead ? selectedAgent.id : null}
                        onCreated={(id) => setSelectedTaskId(id)}
                      />
                    </>
                  )}

                  {tab === 'tasks' && (
                    <>
                      <Composer
                        compact
                        agents={state.roster.agents}
                        config={state.config}
                        onCreated={(id) => setSelectedTaskId(id)}
                      />
                      <TaskBoard
                        tasks={state.tasks}
                        agents={state.roster.agents}
                        config={state.config}
                        selectedId={selectedTaskId}
                        onSelect={setSelectedTaskId}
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

                  {tab === 'providers' && <ProvidersPanel providers={state.providers} config={state.config} />}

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
