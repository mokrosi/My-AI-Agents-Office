import type { Agent, Project, Task } from '../shared/types.ts';
import { agentBrief, departmentLabel } from './roster.ts';
import { brainContext } from './brain.ts';
import { skillsContext, type SkillSummary } from './skills.ts';

export interface PromptContext {
  brainPath: string;
  skills: SkillSummary[];
  ownerRules?: string;
}

const KEYWORDS = ['review', 'test', 'security', 'release', 'incident', 'architecture', 'coding', 'definition'];

function keywordsFor(task: Task, agent: Agent): string[] {
  const hay = `${task.title} ${task.text} ${agent.role}`.toLowerCase();
  const found = KEYWORDS.filter((k) => hay.includes(k));
  if (hay.includes('review') || hay.includes('pr ')) found.push('review');
  if (hay.includes('test') || hay.includes('coverage')) found.push('test');
  if (hay.includes('release') || hay.includes('version') || hay.includes('changelog')) found.push('release');
  if (hay.includes('bug') || hay.includes('incident') || hay.includes('crash')) found.push('incident');
  return [...new Set(found)];
}

/** System prompt appended to every Claude Code run: who the agent is, the handbook and its skills. */
export function buildSystemPrompt(agent: Agent, task: Task, project: Project, ctx: PromptContext): string {
  const brain = brainContext(ctx.brainPath, keywordsFor(task, agent));
  const skills = skillsContext(ctx.skills, agent);
  const lines = [
    `You are ${agent.name} — ${agent.role}, a seat in the ${departmentLabel(agent.department)} pod of the Coding Agents Office.`,
    '',
    `What you do: ${agent.does}`,
    `Project: ${project.name} (${project.path}).`,
    '',
    'Operating rules:',
    '- Work only inside the project repository given as the current working directory (plus reading the engineering brain notes).',
    '- Read the engineering handbook below and follow it.',
    '- Create or switch to a feature branch before making changes (feat/…, fix/…, chore/…, docs/…). Never commit directly to the default branch.',
    '- Run the tests and checks that exist in the project and report exactly what you ran and the result.',
    '- Never push, open a pull request, merge, tag or deploy. The office handles those after the owner approves.',
    '- Never print secrets. Never skip or delete failing tests to make the suite pass.',
    '- If the task is ambiguous, blocked, or the project has no tests/checks, say so clearly and do the best safe thing.',
    '- Finish with a concise summary: what changed, how it was verified, and anything left for the owner.',
  ];
  const brief = agentBrief(agent).trim();
  if (brief) lines.push('', `Standing brief from the owner for this seat:\n${brief}`);
  if (ctx.ownerRules?.trim()) lines.push('', `Corrections from the owner (follow them):\n${ctx.ownerRules.trim()}`);
  if (brain) lines.push('', '--- Engineering brain ---', brain);
  if (skills) lines.push('', '--- Your skills ---', skills);
  return lines.join('\n');
}

export function buildTaskPrompt(task: Task): string {
  return [
    `Task: ${task.title}`,
    '',
    task.text.trim(),
    '',
    'Do the work in the current repository now, following your operating rules.',
  ].join('\n');
}

export function buildTeamPlanPrompt(task: Task, lead: Agent, specialists: Agent[]): string {
  return [
    `You are ${lead.name}, lead of this pod. Before the team starts, split the task below into short, independent pieces — one per specialist — with any shared constraints they must respect.`,
    'Do not do the implementation work yourself in this step. Read the repository first if needed.',
    '',
    `Specialists available: ${specialists.map((a) => `${a.id} (${a.name} — ${a.role}: ${a.does})`).join('; ')}`,
    '',
    `Task: ${task.title}`,
    task.text.trim(),
    '',
    'Output: a numbered plan, each item naming the specialist id and exactly what they own.',
  ].join('\n');
}

export function buildSpecialistPrompt(task: Task, lead: Agent, piece: string): string {
  return [
    `Task from ${lead.name} (${lead.role}): ${task.title}`,
    '',
    'Overall request:',
    task.text.trim(),
    '',
    'Your piece of the work (from the lead\'s plan):',
    piece.trim(),
    '',
    'Do only your piece, in the current repository, on a branch if you change files. Finish with a short report of what you changed and how you verified it.',
  ].join('\n');
}

export function buildTeamSynthesisPrompt(task: Task, lead: Agent, plan: string, reports: { agent: Agent; output: string }[]): string {
  return [
    `You are ${lead.name}, lead of this pod. Your specialists have finished their pieces.`,
    'Review their work in the repository, make any small integration fixes on the branch if needed, run the checks, and write the final summary for the owner.',
    '',
    'Plan you gave:',
    plan.trim(),
    '',
    ...reports.flatMap((r) => [`Report from ${r.agent.name} (${r.agent.role}):`, r.output.trim() || '(no output)', '']),
    `Original task: ${task.title}`,
    task.text.trim(),
    '',
    'Final summary: what changed, how it was verified, and anything left for the owner.',
  ].join('\n');
}
