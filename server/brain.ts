import fs from 'node:fs';
import path from 'node:path';
import type { BrainLink, BrainNote, BrainSummary } from '../shared/types.ts';

const SKIP_DIRS = new Set(['node_modules', '.git', 'Agents Office']);

function walk(dir: string, base: string, out: string[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, base, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      out.push(path.relative(base, full));
    }
  }
}

function titleOf(content: string, relPath: string): string {
  const heading = content.match(/^#\s+(.+)$/m);
  if (heading?.[1]) return heading[1].trim();
  return path.basename(relPath, '.md').replace(/[-_]/g, ' ');
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|#]+)(?:\|([^\]]*)|#[^\]]*)?\]\]/g, (_match, target: string, label: string | undefined) => label?.trim() || target.trim())
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|\W)\*([^*]+)\*(?=\W|$)/g, '$1$2')
    .replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2');
}

function excerptOf(content: string, maxChars = 180): string {
  const body = content
    .replace(/^---[\s\S]*?---\s*/m, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('- [[') && !line.startsWith('```'))
    .map((line) => stripInlineMarkdown(line.replace(/^(?:[-*+]|\d+[.)]|>)\s+/, '')))
    .filter(Boolean)
    .slice(0, 4)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (body.length <= maxChars) return body;
  const cut = body.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  const shortened = (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:!?–—-]+$/, '');
  return `${shortened}…`;
}

/** Loads every markdown note under brain/ (recursively, skipping the brain's private "Agents Office" folder). */
export function loadBrain(brainPath: string): BrainSummary {
  const problems: string[] = [];
  const notes: BrainNote[] = [];
  if (!fs.existsSync(brainPath)) {
    return { notes, links: [], problems: [`Brain folder not found: ${brainPath}`] };
  }
  const files: string[] = [];
  walk(brainPath, brainPath, files);
  files.sort();
  const knownTitles = new Map<string, string>();
  const raw: { rel: string; content: string; title: string }[] = [];
  for (const rel of files) {
    let content = '';
    try {
      content = fs.readFileSync(path.join(brainPath, rel), 'utf8');
    } catch {
      problems.push(`Could not read brain note ${rel}.`);
      continue;
    }
    const title = titleOf(content, rel);
    const id = rel.replace(/\\/g, '/').replace(/\.md$/i, '');
    knownTitles.set(title.toLowerCase(), id);
    knownTitles.set(path.basename(rel, '.md').toLowerCase(), id);
    knownTitles.set(id.toLowerCase(), id);
    raw.push({ rel, content, title });
  }
  const links: BrainLink[] = [];
  for (const note of raw) {
    const id = note.rel.replace(/\\/g, '/').replace(/\.md$/i, '');
    const noteLinks: string[] = [];
    for (const m of note.content.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) {
      const name = (m[1] ?? '').trim();
      const target = knownTitles.get(name.toLowerCase());
      if (target) {
        if (target !== id && !noteLinks.includes(target)) noteLinks.push(target);
        if (target !== id) links.push({ source: id, target });
      } else {
        problems.push(`Brain note "${id}" links to unknown note "${name}".`);
      }
    }
    notes.push({ id, title: note.title, path: note.rel, excerpt: excerptOf(note.content), links: noteLinks });
  }
  return { notes, links, problems };
}

export function readBrainNote(brainPath: string, id: string): string | null {
  const clean = id.replace(/\\/g, '/').replace(/\.md$/i, '');
  if (!clean || clean.includes('..') || path.isAbsolute(clean)) return null;
  const full = path.resolve(brainPath, `${clean}.md`);
  if (!full.startsWith(path.resolve(brainPath) + path.sep)) return null;
  try {
    return fs.readFileSync(full, 'utf8');
  } catch {
    return null;
  }
}

/** Returns the handbook context given to every agent: index plus notes relevant to the task keywords. */
export function brainContext(brainPath: string, keywords: string[] = [], maxChars = 5000): string {
  const index = readBrainNote(brainPath, '00-Meta/index');
  if (!index) return '';
  const brain = loadBrain(brainPath);
  const wanted = new Set<string>(['00-Meta/index']);
  for (const kw of keywords) {
    const k = kw.toLowerCase();
    for (const n of brain.notes) {
      if (n.id === '00-Meta/index') continue;
      if (n.title.toLowerCase().includes(k) || n.id.toLowerCase().includes(k)) wanted.add(n.id);
    }
  }
  let out = index.trim();
  for (const id of wanted) {
    if (id === '00-Meta/index') continue;
    const text = readBrainNote(brainPath, id);
    if (text && out.length + text.length < maxChars) out += `\n\n---\n\n${text.trim()}`;
  }
  return out.slice(0, maxChars);
}
