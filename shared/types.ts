// Shared types between the server and the React frontend.

export type DepartmentId = 'engineering' | 'quality' | 'review' | 'devops' | 'maintenance';
export type ProviderId = 'claude' | 'codex' | 'opencode' | 'cursor' | 'agy';
export type ClaudeModelId = 'sonnet' | 'opus' | 'fable';
/** Provider-specific model id (Claude aliases or any CLI model string); empty means CLI default. */
export type ModelId = string;
export type EffortId = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ProviderStatus {
  id: ProviderId;
  command: string;
  available: boolean;
  version?: string;
}

export interface Department {
  id: DepartmentId;
  label: string;
  color: string;
}

export interface Agent {
  id: string;
  department: DepartmentId;
  lead: boolean;
  name: string;
  role: string;
  does: string;
  tools: string[];
  brief?: string | string[];
  provider?: ProviderId;
  model?: ModelId;
  effort?: EffortId;
}

export interface RosterResult {
  agents: Agent[];
  problems: string[];
  customised: number;
  files: string[];
}

export interface Project {
  id: string;
  name: string;
  /** Path to the git repository, relative to the office root or absolute. */
  path: string;
  defaultBranch?: string;
}

export interface ApprovalConfig {
  push: boolean;
  pullRequest: boolean;
}

export interface OfficeConfig {
  name: string;
  brain: string;
  port: number;
  provider: ProviderId;
  model: ModelId;
  projects: Project[];
  approval: ApprovalConfig;
  teams: { enabled: boolean; max: number };
  routines: { enabled: boolean };
  timeoutSeconds: number;
}

export interface ResolvedConfig extends OfficeConfig {
  root: string;
  brainPath: string;
}

export type RoutineWhen =
  | { kind: 'daily'; at: string; start?: string }
  | { kind: 'weekdays'; at: string; start?: string }
  | { kind: 'weekly'; days: number[]; at: string; start?: string }
  | { kind: 'hourly'; every: number; from: string; to: string; weekdaysOnly?: boolean; start?: string }
  | { kind: 'minutes'; every: number };

export interface Routine {
  id: string;
  dept: DepartmentId;
  agent: string;
  title: string;
  text: string;
  when: RoutineWhen;
  needsOk?: boolean;
  paused?: boolean;
  provider?: ProviderId;
  model?: ModelId;
  team?: boolean;
  projectId?: string;
}

export interface RoutineRunState {
  lastRun?: number;
  nextRun?: number;
  lastTaskId?: string;
}

export type TaskStatus =
  | 'scheduled'
  | 'queued'
  | 'running'
  | 'waiting_approval'
  | 'approved'
  | 'rejected'
  | 'done'
  | 'failed'
  | 'cancelled';

export interface TaskLogEntry {
  t: number;
  kind: 'system' | 'text' | 'tool' | 'error' | 'result';
  text: string;
  agentId?: string;
}

export interface TaskApproval {
  reason: string;
  branch?: string;
  /** Commit the owner was asked to approve; pushing is refused if the branch has moved. */
  sha?: string;
  requestedAt: number;
}

export interface Task {
  id: string;
  title: string;
  text: string;
  dept: DepartmentId;
  agent: string;
  team?: boolean;
  projectId: string | null;
  status: TaskStatus;
  source: 'user' | 'routine' | 'chat' | 'schedule';
  routineId?: string;
  needsOk?: boolean;
  provider?: ProviderId;
  model?: ModelId;
  at?: number;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  output?: string;
  logs: TaskLogEntry[];
  branch?: string;
  error?: string;
  approval?: TaskApproval;
  decision?: { ok: boolean; at: number; by?: string };
  prUrl?: string;
  costUsd?: number;
  sessions: string[];
}

export type AgentRunStatus = 'idle' | 'working' | 'thinking' | 'waiting' | 'error';

export interface AgentStatus {
  id: string;
  status: AgentRunStatus;
  taskId?: string;
  activity?: string;
  updatedAt: number;
}

export type LiveSessionStatus = 'idle' | 'working' | 'waiting' | 'ended';

export interface LiveToolUse {
  name: string;
  ok: boolean;
  at: number;
}

export interface LiveSession {
  sessionId: string;
  project: string;
  cwd: string;
  status: LiveSessionStatus;
  provider?: ProviderId;
  currentTool?: string;
  lastPrompt?: string;
  model?: string;
  startedAt: number;
  updatedAt: number;
  toolsUsed: LiveToolUse[];
  source: 'terminal' | 'office';
}

export interface SkillSummary {
  name: string;
  description: string;
  agents: string[];
  departments: DepartmentId[];
  source: 'shipped' | 'brain';
  path: string;
  bodyLength: number;
  problems: string[];
}

export interface BrainNote {
  id: string;
  title: string;
  path: string;
  excerpt: string;
  links: string[];
}

export interface BrainLink {
  source: string;
  target: string;
}

export interface BrainSummary {
  notes: BrainNote[];
  links: BrainLink[];
  problems: string[];
}

export interface HookEventPayload {
  hook_event_name?: string;
  session_id?: string;
  cwd?: string;
  transcript_path?: string;
  tool_name?: string;
  tool_input?: unknown;
  prompt?: string;
  message?: string;
  model?: string;
  [key: string]: unknown;
}

export interface OfficeState {
  config: OfficeConfig;
  providers: ProviderStatus[];
  roster: { agents: Agent[]; problems: string[] };
  tasks: Task[];
  routines: Routine[];
  routineState: Record<string, RoutineRunState>;
  agentStatus: Record<string, AgentStatus>;
  liveSessions: LiveSession[];
  skills: SkillSummary[];
  brain: BrainSummary;
  hooksInstalled: boolean;
  now: number;
}

export interface WsMessage {
  type: 'state';
  state: OfficeState;
}
