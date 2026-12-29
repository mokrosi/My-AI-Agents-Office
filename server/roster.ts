import path from 'node:path';
import type { Agent, Department, DepartmentId, EffortId, ModelId, RosterResult } from '../shared/types.ts';
import { CLAUDE_MODELS, isProviderId, isValidModelForProvider } from '../shared/providers.ts';
import { readJson, ROOT } from './config.ts';

export const DEPARTMENTS: Department[] = [
  { id: 'engineering', label: 'Engineering', color: '#4f8cff' },
  { id: 'quality', label: 'Quality', color: '#2fbf71' },
  { id: 'review', label: 'Review', color: '#f2a93b' },
  { id: 'devops', label: 'DevOps', color: '#b56bff' },
  { id: 'maintenance', label: 'Maintenance', color: '#ff6b7a' },
];

export const DEPARTMENT_IDS: DepartmentId[] = DEPARTMENTS.map((d) => d.id);
export const MODELS: ModelId[] = [...CLAUDE_MODELS];
export const EFFORTS: EffortId[] = ['low', 'medium', 'high', 'xhigh', 'max'];

const EDITABLE = ['name', 'role', 'does', 'tools', 'brief', 'provider', 'model', 'effort'] as const;

export function departmentLabel(id: DepartmentId): string {
  return DEPARTMENTS.find((d) => d.id === id)?.label ?? id;
}

type RosterFile = { agents?: Partial<Agent>[] };

/** Validates the shipped roster / an override file. Returns plain-English problems. */
export function validateRoster(agents: Agent[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const a of agents) {
    if (!a.id || !/^[a-z][a-z0-9-]*$/.test(a.id)) problems.push(`Agent id "${a.id}" must be lower-case letters, digits or dashes.`);
    if (seen.has(a.id)) problems.push(`Duplicate agent id "${a.id}".`);
    seen.add(a.id);
    if (!DEPARTMENT_IDS.includes(a.department)) problems.push(`Agent "${a.id}" has unknown department "${a.department}".`);
    if (!a.name || !a.name.trim()) problems.push(`Agent "${a.id}" needs a name.`);
    if (!a.role || !a.role.trim()) problems.push(`Agent "${a.id}" needs a role.`);
    if (!a.does || !a.does.trim()) problems.push(`Agent "${a.id}" needs a "does" description.`);
    if (!Array.isArray(a.tools)) problems.push(`Agent "${a.id}" must have a tools array.`);
    if (a.provider && !isProviderId(a.provider)) problems.push(`Agent "${a.id}" has unknown provider "${a.provider}".`);
    const provider = isProviderId(a.provider) ? a.provider : 'claude';
    if (a.model !== undefined && (!a.model.trim() || !isValidModelForProvider(provider, a.model))) {
      problems.push(`Agent "${a.id}" has unknown model "${a.model}" for ${provider}.`);
    }
    if (a.effort && !EFFORTS.includes(a.effort)) problems.push(`Agent "${a.id}" has unknown effort "${a.effort}".`);
    const brief = Array.isArray(a.brief) ? a.brief.join('\n') : (a.brief ?? '');
    if (brief.length > 2000) problems.push(`Agent "${a.id}" brief is ${brief.length} characters (limit 2000); use a skill for longer instructions.`);
  }
  for (const dept of DEPARTMENT_IDS) {
    const inDept = agents.filter((a) => a.department === dept);
    const leads = inDept.filter((a) => a.lead);
    if (inDept.length === 0) problems.push(`Department "${dept}" has no seats.`);
    if (leads.length !== 1) problems.push(`Department "${dept}" must have exactly one lead (found ${leads.length}).`);
  }
  return problems;
}

function applyOverride(base: Agent, patch: Partial<Agent>): Agent {
  const out: Agent = { ...base };
  for (const key of EDITABLE) {
    if (!(key in patch) || patch[key] === undefined) continue;
    // id, department and lead are fixed and intentionally ignored here.
    (out as unknown as Record<string, unknown>)[key] = patch[key];
  }
  // An empty override clears the inherited model; a provider switch drops one it cannot run.
  const provider = isProviderId(out.provider) ? out.provider : 'claude';
  if (out.model !== undefined && (!out.model.trim() || (patch.provider && patch.model === undefined && !isValidModelForProvider(provider, out.model)))) {
    delete out.model;
  }
  return out;
}

/**
 * Loads the shipped roster, then overlays <brain>/Agents Office/agents.json and
 * office.agents.local.json (later wins). Only editable fields are applied from overlays.
 */
export function loadRoster(root: string = ROOT, brainPath: string = path.join(root, 'brain')): RosterResult {
  const shipped = readJson<RosterFile>(path.join(root, 'office.agents.json'), { agents: [] });
  const agents: Agent[] = (shipped.agents ?? [])
    .filter((a): a is Agent => !!a && !!a.id && !!a.department && typeof a.lead === 'boolean')
    .map((a) => ({
      id: a.id,
      department: a.department,
      lead: a.lead,
      name: a.name ?? a.id,
      role: a.role ?? '',
      does: a.does ?? '',
      tools: Array.isArray(a.tools) ? a.tools : [],
      ...(a.brief !== undefined ? { brief: a.brief } : {}),
      ...(a.provider ? { provider: a.provider } : {}),
      ...(a.model ? { model: a.model } : {}),
      ...(a.effort ? { effort: a.effort } : {}),
    }));
  const files: string[] = [];
  let customised = 0;
  if (agents.length === 0) {
    return { agents, problems: ['office.agents.json is missing or empty — no agents could be loaded.'], customised: 0, files };
  }
  const byId = new Map(agents.map((a) => [a.id, a]));
  const overlays = [path.join(brainPath, 'Agents Office', 'agents.json'), path.join(root, 'office.agents.local.json')];
  for (const file of overlays) {
    const data = readJson<RosterFile | null>(file, null);
    if (!data || !Array.isArray(data.agents)) continue;
    files.push(path.relative(root, file));
    for (const patch of data.agents) {
      if (!patch || typeof patch.id !== 'string') continue;
      const current = byId.get(patch.id);
      if (!current) continue;
      const next = applyOverride(current, patch);
      byId.set(patch.id, next);
      customised++;
    }
  }
  const finalAgents = agents.map((a) => byId.get(a.id) ?? a);
  return { agents: finalAgents, problems: validateRoster(finalAgents), customised, files };
}

export function findAgent(agents: Agent[], id: string): Agent | undefined {
  return agents.find((a) => a.id === id);
}

export function agentBrief(agent: Agent): string {
  return Array.isArray(agent.brief) ? agent.brief.join('\n') : (agent.brief ?? '');
}

export function leadOf(agents: Agent[], dept: DepartmentId): Agent | undefined {
  return agents.find((a) => a.department === dept && a.lead);
}

export function deptAgents(agents: Agent[], dept: DepartmentId): Agent[] {
  return agents.filter((a) => a.department === dept);
}
