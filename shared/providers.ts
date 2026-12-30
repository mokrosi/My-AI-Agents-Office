import type { Agent, EffortId, OfficeConfig, ProviderId } from './types.ts';

/**
 * Catalogue of the local coding-agent CLIs the office can link to. Shared by the server (runner,
 * config, roster) and the browser UI (characters, badges, providers panel).
 */
export interface ProviderDefinition {
  id: ProviderId;
  label: string;
  /** Short label used in tight badges. */
  shortLabel: string;
  /** Executable name on PATH. */
  command: string;
  /** Procedural 3D character name. */
  character: string;
  /** Provider colour in CSS hex. */
  color: string;
  tagline: string;
  /** Model id passed when no explicit model is selected; empty means let the CLI choose. */
  defaultModel: string;
  /** Suggested model ids shown in UI pickers (not an allowlist). */
  models: string[];
  /** Whether the CLI accepts a reasoning-effort flag. */
  supportsEffort: boolean;
  /** How the owner signs in to the CLI outside the office. */
  loginHint: string;
}

export const CLAUDE_MODELS = ['sonnet', 'opus', 'fable'] as const;
export const EFFORTS: EffortId[] = ['low', 'medium', 'high', 'xhigh', 'max'];
export const EFFORT_LABELS: Record<EffortId, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
};

export const PROVIDERS: Record<ProviderId, ProviderDefinition> = {
  claude: {
    id: 'claude',
    label: 'Claude Code',
    shortLabel: 'Claude',
    command: 'claude',
    character: 'Clawd',
    color: '#d97757',
    tagline: 'Anthropic Claude Code CLI — the office default with a strict tool allowlist.',
    defaultModel: 'sonnet',
    models: ['sonnet', 'opus', 'fable'],
    supportsEffort: true,
    loginHint: 'Run `claude` once in a terminal and sign in with your Anthropic account.',
  },
  codex: {
    id: 'codex',
    label: 'Codex',
    shortLabel: 'Codex',
    command: 'codex',
    character: 'Forge',
    color: '#19a974',
    tagline: 'OpenAI Codex CLI — sandboxed workspace-write coding runs.',
    defaultModel: 'gpt-5.3-codex',
    models: ['gpt-5.3-codex', 'gpt-5.3-codex-high', 'gpt-5.3-codex-xhigh', 'gpt-5.2'],
    supportsEffort: true,
    loginHint: 'Run `codex` once in a terminal and sign in with your ChatGPT account.',
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode',
    shortLabel: 'OpenCode',
    command: 'opencode',
    character: 'Nomad',
    color: '#3b9eff',
    tagline: 'OpenCode CLI — provider-agnostic open-source coding agent.',
    defaultModel: '',
    models: ['groq/openai/gpt-oss-120b', 'huggingface/deepseek-ai/DeepSeek-V4.1-Flash'],
    supportsEffort: false,
    loginHint: 'Run `opencode auth login` (or configure opencode.json) to connect a model provider.',
  },
  cursor: {
    id: 'cursor',
    label: 'Cursor Agent',
    shortLabel: 'Cursor',
    command: 'cursor-agent',
    character: 'Pointer',
    color: '#8b6cf6',
    tagline: 'Cursor CLI — print-mode agent with workspace tools and stream-json output.',
    defaultModel: 'auto',
    models: ['auto', 'gpt-5.3-codex-high', 'claude-sonnet-5-thinking-high', 'grok-4.7-medium'],
    supportsEffort: false,
    loginHint: 'Run `cursor-agent login` or `cursor-agent status` to sign in to Cursor.',
  },
  agy: {
    id: 'agy',
    label: 'Agy (Antigravity)',
    shortLabel: 'Agy',
    command: 'agy',
    character: 'Orbit',
    color: '#e255a1',
    tagline: 'Antigravity CLI — Gemini coding agent with print and stream-json modes.',
    defaultModel: '',
    models: [
      'gemini-helium-high',
      'gemini-helium-xhigh',
      'gemini-4-hydrogen-high',
      'gemini-4-hydrogen-xhigh',
    ],
    supportsEffort: true,
    loginHint: 'Run `agy login` to sign in with your Google account.',
  },
};

export const PROVIDER_IDS: ProviderId[] = ['claude', 'codex', 'opencode', 'cursor', 'agy'];
export const PROVIDER_LIST: ProviderDefinition[] = PROVIDER_IDS.map((id) => PROVIDERS[id]);

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as string[]).includes(value);
}

export function providerLabel(id: ProviderId): string {
  return PROVIDERS[id].label;
}

/** Bare Claude aliases are only meaningful to the Claude CLI. */
export function isClaudeAlias(model: string): boolean {
  return (CLAUDE_MODELS as readonly string[]).includes(model);
}

/** Validates a model string for a provider. Empty means "use the CLI default" and is allowed. */
export function isValidModelForProvider(provider: ProviderId, model: unknown): model is string {
  if (typeof model !== 'string') return false;
  const trimmed = model.trim();
  if (!trimmed) return true;
  if (trimmed.length > 160 || /[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (provider === 'claude') return isClaudeAlias(trimmed);
  return !isClaudeAlias(trimmed);
}

export function cleanModelInput(model: unknown): string | undefined {
  if (typeof model !== 'string') return undefined;
  const trimmed = model.trim();
  return trimmed.slice(0, 160);
}

export function defaultModelFor(provider: ProviderId): string {
  return PROVIDERS[provider].defaultModel;
}

/** Effective provider/model for a seat on the client (seat override → office default → provider default). */
export function resolveSeatProvider(agent: Agent | undefined, config: Pick<OfficeConfig, 'provider' | 'model'>): { provider: ProviderId; model: string } {
  const provider: ProviderId = agent?.provider ?? config.provider ?? 'claude';
  let model: string;
  if (agent?.provider) model = agent.model?.trim() || normalizeModelForProvider(provider, undefined);
  else if (agent?.model?.trim()) model = normalizeModelForProvider(provider, agent.model);
  else model = normalizeModelForProvider(provider, config.model);
  if (provider === 'claude' && !model) model = 'sonnet';
  return { provider, model };
}

/** Short display text for an optional model (empty means the CLI picks its default). */
export function modelLabel(model: string | undefined): string {
  return model && model.trim() ? model.trim() : 'CLI default';
}

/** Normalizes a configured model string for a provider, falling back to its documented default. */
export function normalizeModelForProvider(provider: ProviderId, value: unknown): string {
  const model = typeof value === 'string' ? value.trim() : '';
  if (provider === 'claude') return (CLAUDE_MODELS as readonly string[]).includes(model) ? model : 'sonnet';
  if (model && isValidModelForProvider(provider, model)) return model;
  return defaultModelFor(provider);
}
