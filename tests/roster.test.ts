import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEPARTMENT_IDS, DEPARTMENTS, deptAgents, leadOf, loadRoster, validateRoster } from '../server/roster.ts';
import { ROOT } from '../server/config.ts';
import type { Agent } from '../shared/types.ts';

function agent(over: Partial<Agent> = {}): Agent {
  return { id: 'a', department: 'engineering', lead: false, name: 'A', role: 'Dev', does: 'Codes.', tools: ['files'], ...over };
}

describe('shipped roster', () => {
  const roster = loadRoster(ROOT, path.join(ROOT, 'brain'));

  it('loads the five coding pods with 22 seats and no problems', () => {
    expect(DEPARTMENTS.map((d) => d.id)).toEqual(['engineering', 'quality', 'review', 'devops', 'maintenance']);
    expect(roster.agents).toHaveLength(22);
    expect(roster.problems).toEqual([]);
  });

  it('gives every department exactly one lead', () => {
    for (const dept of DEPARTMENT_IDS) {
      const leads = deptAgents(roster.agents, dept).filter((a) => a.lead);
      expect(leads, dept).toHaveLength(1);
      expect(leadOf(roster.agents, dept)?.id).toBe(leads[0]!.id);
    }
  });

  it('has unique ids and no leftover business departments', () => {
    const ids = roster.agents.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const bad of ['emails', 'sales', 'marketing', 'fin', 'delivery']) expect(DEPARTMENT_IDS).not.toContain(bad);
  });
});

describe('validateRoster', () => {
  it('accepts a valid roster', () => {
    const full: Agent[] = DEPARTMENT_IDS.map((dept) => agent({ id: `lead-${dept}`, department: dept, lead: true }));
    full.push(agent({ id: 'dev' }));
    expect(validateRoster(full)).toEqual([]);
  });

  it('flags a department without a lead or with two leads', () => {
    expect(validateRoster([agent({ id: 'dev' })]).some((p) => p.includes('exactly one lead'))).toBe(true);
    const twoLeads = [agent({ id: 'l1', lead: true }), agent({ id: 'l2', lead: true })];
    expect(validateRoster(twoLeads).some((p) => p.includes('found 2'))).toBe(true);
  });

  it('flags duplicates, bad ids, empty departments and oversized briefs', () => {
    const problems = validateRoster([
      agent({ id: 'Bad_Id' }),
      agent({ id: 'dup', lead: true, brief: 'x'.repeat(2001) }),
      agent({ id: 'dup', department: 'quality' }),
    ]);
    expect(problems.some((p) => p.includes('lower-case'))).toBe(true);
    expect(problems.some((p) => p.includes('Duplicate'))).toBe(true);
    expect(problems.some((p) => p.includes('2000'))).toBe(true);
    expect(problems.some((p) => p.includes('"devops" has no seats'))).toBe(true);
  });
});

describe('local overrides', () => {
  it('overlays editable fields from office.agents.local.json but ignores id, department and lead', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'co-roster-'));
    fs.copyFileSync(path.join(ROOT, 'office.agents.json'), path.join(root, 'office.agents.json'));
    fs.writeFileSync(
      path.join(root, 'office.agents.local.json'),
      JSON.stringify({ agents: [{ id: 'reviewer', department: 'devops', lead: true, name: 'RENAMED', brief: 'Be careful.' }] }),
    );
    const roster = loadRoster(root, path.join(root, 'brain'));
    const dev = roster.agents.find((a) => a.id === 'reviewer')!;
    expect(dev.name).toBe('RENAMED');
    expect(dev.brief).toBe('Be careful.');
    expect(dev.department).toBe('review');
    expect(dev.lead).toBe(false);
    expect(roster.customised).toBe(1);
    expect(roster.problems).toEqual([]);
  });
});
