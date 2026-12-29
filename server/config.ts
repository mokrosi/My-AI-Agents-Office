import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OfficeConfig, Project, ProviderId, ResolvedConfig } from '../shared/types.ts';
import { isProviderId, isValidModelForProvider, normalizeModelForProvider } from '../shared/providers.ts';

export type { ResolvedConfig } from '../shared/types.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readJson<T>(p: string, fallback: T): T {
  let text: string;
  try {
    text = fs.readFileSync(p, 'utf8');
  } catch {
    return fallback;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    // Callers go on to rewrite the file, so keep a copy of what could not be read.
    try {
      fs.copyFileSync(p, `${p}.corrupt`);
      console.error(`${p} is not valid JSON; a copy was saved as ${p}.corrupt.`);
    } catch {
      /* best effort */
    }
    return fallback;
  }
}

export function deepMerge<T extends Record<string, unknown>>(base: T, override: Partial<T>): T {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (v === undefined) continue;
    const prev = out[k];
    if (isPlainObject(prev) && isPlainObject(v)) out[k] = deepMerge(prev, v);
    else out[k] = v;
  }
  return out as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export const DEFAULT_CONFIG: OfficeConfig = {
  name: 'Coding Agents Office',
  brain: './brain',
  port: 4520,
  provider: 'claude',
  model: 'sonnet',
  projects: [],
  approval: { push: true, pullRequest: true },
  teams: { enabled: true, max: 4 },
  routines: { enabled: true },
  timeoutSeconds: 900,
};

export function normalizeConfig(raw: Partial<OfficeConfig>, base: OfficeConfig = DEFAULT_CONFIG): OfficeConfig {
  const merged = deepMerge(base as unknown as Record<string, unknown>, raw as Record<string, unknown>) as unknown as OfficeConfig;
  const provider: ProviderId = isProviderId(merged.provider) ? merged.provider : 'claude';
  const model = normalizeModelForProvider(provider, merged.model);
  const projects: Project[] = Array.isArray(merged.projects)
    ? merged.projects
        .filter((p): p is Project => !!p && typeof p.path === 'string' && p.path.trim().length > 0)
        .map((p) => ({
          id: slug(p.id || p.name || path.basename(p.path)),
          name: (p.name || path.basename(p.path)).trim(),
          path: p.path.trim(),
          ...(p.defaultBranch ? { defaultBranch: p.defaultBranch } : {}),
        }))
    : [];
  const teams = {
    enabled: merged.teams?.enabled !== false,
    max: clampInt(merged.teams?.max, 2, 6, 4),
  };
  const port = clampInt(merged.port, 1, 65535, 4520);
  const timeoutSeconds = clampInt(merged.timeoutSeconds, 30, 7200, 900);
  return {
    name: String(merged.name || DEFAULT_CONFIG.name),
    brain: String(merged.brain || './brain'),
    port,
    provider,
    model,
    projects,
    approval: { push: merged.approval?.push !== false, pullRequest: merged.approval?.pullRequest !== false },
    teams,
    routines: { enabled: merged.routines?.enabled !== false },
    timeoutSeconds,
  };
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'project';
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Loads office.config.json, overlays office.config.local.json and environment overrides.
 * Project paths are kept as written; use resolveProjectPath() to get the absolute path.
 */
export function loadConfig(root: string = ROOT, env: NodeJS.ProcessEnv = process.env): ResolvedConfig {
  const base = readJson<Partial<OfficeConfig>>(path.join(root, 'office.config.json'), {});
  const local = readJson<Partial<OfficeConfig>>(path.join(root, 'office.config.local.json'), {});
  const config = normalizeConfig(deepMerge(base, local));
  if (env.CO_PORT) config.port = clampInt(env.CO_PORT, 1, 65535, config.port);
  if (env.PORT && !env.CO_PORT) config.port = clampInt(env.PORT, 1, 65535, config.port);
  if (env.CO_NAME) config.name = env.CO_NAME;
  if (env.CO_BRAIN) config.brain = env.CO_BRAIN;
  if (isProviderId(env.CO_PROVIDER)) {
    config.provider = env.CO_PROVIDER;
    config.model = normalizeModelForProvider(config.provider, config.model);
  }
  if (env.CO_MODEL !== undefined && env.CO_MODEL.trim()) {
    if (isValidModelForProvider(config.provider, env.CO_MODEL)) config.model = env.CO_MODEL.trim();
  }
  return {
    ...config,
    root,
    brainPath: path.resolve(root, config.brain),
  };
}

export function resolveProjectPath(config: Pick<ResolvedConfig, 'root'>, project: Project): string {
  return path.isAbsolute(project.path) ? project.path : path.resolve(config.root, project.path);
}

export function projectIsGitRepo(project: Project, root: string): boolean {
  return fs.existsSync(path.join(resolveProjectPath({ root }, project), '.git'));
}
