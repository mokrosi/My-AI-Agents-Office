import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadBrain } from '../server/brain.ts';

const tmpDirs: string[] = [];

function makeBrain(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-brain-'));
  tmpDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('loadBrain excerpts and links', () => {
  it('strips markdown syntax, list markers and wiki-link brackets from excerpts', () => {
    const dir = makeBrain({
      'note.md': [
        '# Note',
        '',
        '- **Server** (`server/*.ts`) — Node HTTP with [docs](https://example.com) and [[other|the other note]]',
        '- *Italic* and `code`',
        '',
        'Trailing paragraph.',
      ].join('\n'),
      'other.md': '# Other\n\nBody.',
    });
    const { notes } = loadBrain(dir);
    const note = notes.find((n) => n.id === 'note');
    expect(note?.excerpt).toBe('Server (server/*.ts) — Node HTTP with docs and the other note Italic and code Trailing paragraph.');
  });

  it('truncates a long excerpt on a word boundary with an ellipsis', () => {
    const words = Array.from({ length: 60 }, (_, i) => `word${i}`);
    const dir = makeBrain({ 'long.md': `# Long\n\n${words.join(' ')}` });
    const excerpt = loadBrain(dir).notes[0]?.excerpt ?? '';
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(181);
    const body = excerpt.slice(0, -1);
    expect(body).toBe(words.slice(0, body.split(' ').length).join(' '));
  });

  it('keeps note bodies and reports broken wiki links', () => {
    const dir = makeBrain({ 'a.md': '# A\n\nSee [[missing]].' });
    const brain = loadBrain(dir);
    expect(brain.problems).toEqual(['Brain note "a" links to unknown note "missing".']);
    expect(brain.notes[0]?.links).toEqual([]);
  });
});
