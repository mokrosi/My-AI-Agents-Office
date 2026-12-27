import fs from 'node:fs';
import path from 'node:path';
import type { Agent, DepartmentId, SkillSummary } from '../shared/types.ts';
import { DEPARTMENT_IDS } from './roster.ts';

export type { SkillSummary } from '../shared/types.ts';

export const SKILL_LIMITS = {
  bodyChars: 6000,
  sideFileChars: 4000,
  totalChars: 8000,
} as const;

const READABLE = new Set(['.md', '.txt', '.csv', '.json', '.yaml', '.yml', '.html']);

export interface ParsedSkill {
  name: string;
  description: string;
  agents: string[];
  departments: DepartmentId[];
  body: string;
  files: { name: string; size: number; readable: boolean }[];
  problems: string[];
}

function splitFrontmatter(text: string): { meta: Record<string, string | string[]>; body: string } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string | string[]> = {};
  for (const line of (m[1] ?? '').split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const rawValue = line.slice(idx + 1).trim();
    if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
      meta[key] = rawValue
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    } else {
      meta[key] = rawValue.replace(/^['"]|['"]$/g, '');
    }
  }
  return { meta, body: text.slice(m[0].length) };
}

function asList(v: string | string[] | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim()) return v.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

/** Parses and validates a skill folder's SKILL.md. */
export function parseSkillFolder(folderName: string, skillMd: string, files: { name: string; size: number }[]): ParsedSkill {
  const problems: string[] = [];
  const { meta, body } = splitFrontmatter(skillMd);
  const name = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : folderName;
  const description = typeof meta.description === 'string' ? meta.description.trim() : '';
  const agents = asList(meta.agents);
  const departments = asList(meta.departments) as DepartmentId[];
  if (!description) problems.push(`Skill "${name}" has no description.`);
  if (body.length > SKILL_LIMITS.bodyChars) {
    problems.push(`Skill "${name}" SKILL.md body is ${body.length} characters (limit ${SKILL_LIMITS.bodyChars}).`);
  }
  let sideTotal = 0;
  const outFiles = files.map((f) => {
    const readable = READABLE.has(path.extname(f.name).toLowerCase());
    if (readable) {
      sideTotal += f.size;
      if (f.size > SKILL_LIMITS.sideFileChars) {
        problems.push(`Skill "${name}" file "${f.name}" is ${f.size} characters (limit ${SKILL_LIMITS.sideFileChars}).`);
      }
    }
    return { ...f, readable };
  });
  if (sideTotal > SKILL_LIMITS.totalChars) {
    problems.push(`Skill "${name}" side files total ${sideTotal} characters (limit ${SKILL_LIMITS.totalChars}).`);
  }
  for (const dep of departments) {
    if (!DEPARTMENT_IDS.includes(dep)) problems.push(`Skill "${name}" is bound to unknown department "${dep}".`);
  }
  if (agents.length === 0 && departments.length === 0) {
    problems.push(`Skill "${name}" has no binding — add agents: [...] or departments: [...] in its front matter.`);
  }
  return { name, description, agents, departments, body, files: outFiles, problems };
}

export function readSkillDir(dir: string, source: 'shipped' | 'brain'): SkillSummary | null {
  const skillMd = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(skillMd)) return null;
  let text = '';
  try {
    text = fs.readFileSync(skillMd, 'utf8');
  } catch {
    return null;
  }
  const folderName = path.basename(dir);
  const files: { name: string; size: number }[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name === 'SKILL.md' || entry.name.startsWith('.')) continue;
    try {
      files.push({ name: entry.name, size: fs.statSync(path.join(dir, entry.name)).size });
    } catch {
      /* ignore unreadable file */
    }
  }
  const parsed = parseSkillFolder(folderName, text, files);
  return {
    name: parsed.name,
    description: parsed.description,
    agents: parsed.agents,
    departments: parsed.departments,
    source,
    path: dir,
    bodyLength: parsed.body.length,
    problems: parsed.problems,
  };
}

/** Loads shipped skills and brain skills (same name in the brain replaces the shipped one). */
export function loadSkills(brainPath: string, agents: Agent[], root: string): SkillSummary[] {
  const byName = new Map<string, SkillSummary>();
  const shippedDir = path.join(root, 'skills');
  if (fs.existsSync(shippedDir)) {
    for (const entry of fs.readdirSync(shippedDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skill = readSkillDir(path.join(shippedDir, entry.name), 'shipped');
      if (skill) byName.set(skill.name, skill);
    }
  }
  const brainDir = path.join(brainPath, 'Agents Office', 'skills');
  if (fs.existsSync(brainDir)) {
    for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skill = readSkillDir(path.join(brainDir, entry.name), 'brain');
      if (skill) byName.set(skill.name, skill);
    }
  }
  const validIds = new Set(agents.map((a) => a.id));
  const list: SkillSummary[] = [];
  for (const skill of byName.values()) {
    const problems = [...skill.problems];
    const knownAgents = skill.agents.filter((id) => validIds.has(id));
    const unknownAgents = skill.agents.filter((id) => !validIds.has(id));
    if (unknownAgents.length) problems.push(`Skill "${skill.name}" names unknown agent(s): ${unknownAgents.join(', ')}.`);
    const knownDepts = skill.departments.filter((d) => DEPARTMENT_IDS.includes(d));
    const valid = knownAgents.length > 0 || knownDepts.length > 0;
    list.push({ ...skill, agents: knownAgents, departments: knownDepts, problems: [...problems, ...(valid ? [] : [`Skill "${skill.name}" has no valid binding and will be skipped.`])] });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

/** A skill applies to an agent when it names the agent or the agent's department (and is otherwise valid). */
export function skillAppliesTo(skill: SkillSummary, agent: Agent): boolean {
  if (skill.agents.length === 0 && skill.departments.length === 0) return false;
  return skill.agents.includes(agent.id) || skill.departments.includes(agent.department);
}

export function readSkillBody(skill: SkillSummary): string {
  try {
    const text = fs.readFileSync(path.join(skill.path, 'SKILL.md'), 'utf8');
    return splitFrontmatter(text).body.trim();
  } catch {
    return '';
  }
}

export function skillsContext(skills: SkillSummary[], agent: Agent, maxChars = 4000): string {
  let out = '';
  for (const s of skills) {
    if (!skillAppliesTo(s, agent) || s.problems.some((p) => p.includes('skipped') || p.includes('unknown'))) continue;
    const body = readSkillBody(s);
    if (!body) continue;
    const chunk = `## Skill: ${s.name}\n${body}`;
    if (out.length + chunk.length > maxChars) break;
    out += (out ? '\n\n' : '') + chunk;
  }
  return out;
}
