import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { ALLOWED_TOOLS, claudeArgs, parseStreamLine, summarizeToolInput } from '../server/runner.ts';
import { buildSpecialistPrompt, buildSystemPrompt, buildTaskPrompt, buildTeamPlanPrompt, buildTeamSynthesisPrompt } from '../server/prompt.ts';
import { loadRoster } from '../server/roster.ts';
import { loadSkills } from '../server/skills.ts';
import { ROOT } from '../server/config.ts';
import type { Task } from '../shared/types.ts';

const roster = loadRoster(ROOT, path.join(ROOT, 'brain'));
const skills = loadSkills(path.join(ROOT, 'brain'), roster.agents, ROOT);
const reviewer = roster.agents.find((a) => a.id === 'reviewer')!;
const deps = roster.agents.find((a) => a.id === 'deps')!;
const task: Task = {
  id: 't1',
  title: 'Review the open PR',
  text: 'Review PR #12 against the checklist.',
  dept: 'review',
  agent: 'reviewer',
  projectId: 'app',
  status: 'queued',
  source: 'user',
  createdAt: 1,
  logs: [],
  sessions: [],
};
const project = { id: 'app', name: 'My App', path: '/tmp/app' };

describe('parseStreamLine', () => {
  it('returns null for non-JSON or non-json lines', () => {
    expect(parseStreamLine('plain text')).toBeNull();
    expect(parseStreamLine('{not json')).toBeNull();
  });

  it('extracts text and tool_use blocks from assistant messages', () => {
    const line = JSON.stringify({
      type: 'assistant',
      session_id: 's1',
      message: {
        content: [
          { type: 'text', text: ' Looking at the diff. ' },
          { type: 'tool_use', name: 'Bash', input: { command: 'git diff main...HEAD' } },
          { type: 'tool_use', name: 'Edit', input: { file_path: 'src/a.ts' } },
        ],
      },
    });
    const parsed = parseStreamLine(line)!;
    expect(parsed.sessionId).toBe('s1');
    expect(parsed.logs).toEqual([
      { kind: 'text', text: 'Looking at the diff.' },
      { kind: 'tool', text: 'Bash: git diff main...HEAD' },
      { kind: 'tool', text: 'Edit: src/a.ts' },
    ]);
  });

  it('reads the result line including cost and error flag', () => {
    const ok = parseStreamLine(JSON.stringify({ type: 'result', subtype: 'success', result: 'All done.', total_cost_usd: 0.1234, session_id: 's1' }))!;
    expect(ok.result).toEqual({ ok: true, output: 'All done.', costUsd: 0.1234 });
    expect(ok.logs).toEqual([{ kind: 'result', text: 'All done.' }]);
    const bad = parseStreamLine(JSON.stringify({ type: 'result', subtype: 'error_max_turns', is_error: true, result: 'Stopped.' }))!;
    expect(bad.result?.ok).toBe(false);
    expect(bad.logs[0]!.kind).toBe('error');
  });

  it('summarizes tool inputs', () => {
    expect(summarizeToolInput('Read', { file_path: '/a/b.ts' })).toBe('Read: /a/b.ts');
    expect(summarizeToolInput('Grep', { pattern: 'TODO', path: 'src' })).toBe('Grep: src');
    expect(summarizeToolInput('TodoWrite', {})).toBe('TodoWrite');
    expect(summarizeToolInput('Bash', { command: 'npm test' })).toBe('Bash: npm test');
  });
});

describe('claude invocation', () => {
  it('grants coding tools but never push, PR merge or deploy', () => {
    const joined = ALLOWED_TOOLS.join(' ');
    expect(joined).toContain('Bash(git commit:*)');
    expect(joined).toContain('Bash(npm test:*)');
    expect(joined).not.toMatch(/git push/);
    expect(joined).not.toMatch(/gh pr create/);
    expect(joined).not.toMatch(/gh pr merge/);
    expect(joined).not.toMatch(/npm publish/);
  });

  it('builds CLI args with stream-json, acceptEdits and the allowlist', () => {
    const args = claudeArgs({ systemPrompt: 'SYS', brainDir: '/office/brain', model: 'sonnet' });
    expect(args.slice(0, 2)).toEqual(['-p', '--output-format']);
    expect(args).toContain('stream-json');
    expect(args).toContain('--verbose');
    expect(args[args.indexOf('--model') + 1]).toBe('sonnet');
    expect(args[args.indexOf('--permission-mode') + 1]).toBe('acceptEdits');
    expect(args[args.indexOf('--add-dir') + 1]).toBe('/office/brain');
    expect(args[args.indexOf('--append-system-prompt') + 1]).toBe('SYS');
    expect(args).toContain('--allowedTools');
  });
});

describe('prompt building', () => {
  it('gives the agent its role, brief, handbook and matching skills only', () => {
    const prompt = buildSystemPrompt(reviewer, task, project, { brainPath: path.join(ROOT, 'brain'), skills });
    expect(prompt).toContain('REVIEWER');
    expect(prompt).toContain('Code Reviewer');
    expect(prompt).toContain('Classify findings as blocking or non-blocking.');
    expect(prompt).toContain('Engineering Handbook');
    expect(prompt).toContain('Review Checklist');
    expect(prompt).toContain('Skill: pr-review');
    expect(prompt).not.toContain('Skill: dependency-update');
    expect(prompt).toContain('Never push, open a pull request');
  });

  it('binds department skills and agent skills', () => {
    const qaPrompt = buildSystemPrompt(roster.agents.find((a) => a.id === 'e2e')!, task, project, { brainPath: path.join(ROOT, 'brain'), skills });
    expect(qaPrompt).toContain('Skill: write-tests');
    const depsPrompt = buildSystemPrompt(deps, task, project, { brainPath: path.join(ROOT, 'brain'), skills });
    expect(depsPrompt).toContain('Skill: dependency-update');
    expect(depsPrompt).not.toContain('Skill: pr-review');
  });

  it('adds owner rules when present', () => {
    const prompt = buildSystemPrompt(reviewer, task, project, { brainPath: path.join(ROOT, 'brain'), skills, ownerRules: 'Always answer in Spanish.' });
    expect(prompt).toContain('Always answer in Spanish.');
  });

  it('wraps task and team prompts', () => {
    expect(buildTaskPrompt(task)).toContain('Review PR #12');
    const lead = roster.agents.find((a) => a.id === 'reviewlead')!;
    expect(buildTeamPlanPrompt(task, lead, [reviewer])).toContain('reviewer');
    expect(buildSpecialistPrompt(task, lead, 'Check tests')).toContain('Check tests');
    expect(buildTeamSynthesisPrompt(task, lead, '1. reviewer: check', [{ agent: reviewer, output: 'Found one issue' }])).toContain('Found one issue');
  });
});
