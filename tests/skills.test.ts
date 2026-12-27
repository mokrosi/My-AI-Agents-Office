import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SKILL_LIMITS, loadSkills, parseSkillFolder, skillAppliesTo, skillsContext } from '../server/skills.ts';
import { loadRoster } from '../server/roster.ts';
import { ROOT } from '../server/config.ts';
import type { Agent } from '../shared/types.ts';

const agent: Agent = { id: 'reviewer', department: 'review', lead: false, name: 'REVIEWER', role: 'Code Reviewer', does: 'Reviews.', tools: [] };

describe('parseSkillFolder', () => {
  it('parses front matter into name, description and bindings', () => {
    const text = '---\nname: pr-review\ndescription: How we review\nagents: [reviewer, reviewlead]\ndepartments: [review]\n---\n# Reviewing\nDo it well.';
    const skill = parseSkillFolder('pr-review', text, [{ name: 'checklist.md', size: 100 }]);
    expect(skill.name).toBe('pr-review');
    expect(skill.description).toBe('How we review');
    expect(skill.agents).toEqual(['reviewer', 'reviewlead']);
    expect(skill.departments).toEqual(['review']);
    expect(skill.problems).toEqual([]);
    expect(skill.body.trim()).toBe('# Reviewing\nDo it well.');
  });

  it('flags missing description, missing binding and oversized files', () => {
    const big = `---\nname: big\n---\n${'x'.repeat(SKILL_LIMITS.bodyChars + 1)}`;
    const problems = parseSkillFolder('big', big, [{ name: 'huge.md', size: SKILL_LIMITS.sideFileChars + 1 }]).problems;
    expect(problems.some((p) => p.includes('no description'))).toBe(true);
    expect(problems.some((p) => p.includes('no binding'))).toBe(true);
    expect(problems.some((p) => p.includes('SKILL.md body'))).toBe(true);
    expect(problems.some((p) => p.includes('huge.md'))).toBe(true);
  });

  it('rejects unknown departments', () => {
    const text = '---\nname: x\ndescription: d\ndepartments: [sales]\n---\nBody';
    expect(parseSkillFolder('x', text, []).problems.some((p) => p.includes('unknown department'))).toBe(true);
  });
});

describe('loadSkills', () => {
  it('loads the shipped engineering skills with valid bindings', () => {
    const agents = loadRoster(ROOT, path.join(ROOT, 'brain')).agents;
    const skills = loadSkills(path.join(ROOT, 'brain'), agents, ROOT);
    const names = skills.map((s) => s.name);
    for (const expected of ['pr-review', 'bug-triage', 'write-tests', 'dependency-update', 'release-notes']) expect(names).toContain(expected);
    for (const s of skills) expect(s.problems, s.name).toEqual([]);
  });

  it('lets a brain skill of the same name replace the shipped skill', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-skill-'));
    const brain = path.join(root, 'brain');
    fs.mkdirSync(path.join(root, 'skills', 'pr-review'), { recursive: true });
    fs.writeFileSync(path.join(root, 'skills', 'pr-review', 'SKILL.md'), '---\nname: pr-review\ndescription: shipped\nagents: [reviewer]\n---\nShipped body');
    fs.mkdirSync(path.join(brain, 'Agents Office', 'skills', 'pr-review'), { recursive: true });
    fs.writeFileSync(path.join(brain, 'Agents Office', 'skills', 'pr-review', 'SKILL.md'), '---\nname: pr-review\ndescription: ours\nagents: [reviewer]\n---\nOur body');
    const skills = loadSkills(brain, [agent], root);
    expect(skills).toHaveLength(1);
    expect(skills[0]!.source).toBe('brain');
    expect(skills[0]!.description).toBe('ours');
  });

  it('drops unknown agent bindings and skips skills with no valid binding', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-skill-'));
    const brain = path.join(root, 'brain');
    fs.mkdirSync(path.join(root, 'skills', 'ghost'), { recursive: true });
    fs.writeFileSync(path.join(root, 'skills', 'ghost', 'SKILL.md'), '---\nname: ghost\ndescription: d\nagents: [nobody]\n---\nBody');
    const skills = loadSkills(brain, [agent], root);
    expect(skills[0]!.problems.join(' ')).toContain('unknown agent');
    expect(skills[0]!.problems.join(' ')).toContain('skipped');
    expect(skillsContext(skills, agent)).toBe('');
  });

  it('binds skills to agents or departments', () => {
    const deptSkill = { name: 's', description: '', agents: [], departments: ['review' as const], source: 'shipped' as const, path: '', bodyLength: 1, problems: [] };
    expect(skillAppliesTo(deptSkill, agent)).toBe(true);
    expect(skillAppliesTo({ ...deptSkill, departments: ['quality' as const] }, agent)).toBe(false);
  });
});
