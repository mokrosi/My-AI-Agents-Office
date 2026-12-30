export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'em'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }
  | { kind: 'wiki'; target: string; label: string };

export type Block =
  | { kind: 'heading'; level: number; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'quote'; children: Inline[] }
  | { kind: 'rule' };

const WIKI_RE = /^\[\[([^\]|#]+)(?:\|([^\]]*)|#[^\]]*)?\]\]/;
const LINK_RE = /^\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/;

function findClosing(text: string, from: number, delim: string): number {
  let i = from;
  while (i < text.length) {
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i) {
        i = end + 1;
        continue;
      }
    }
    if (text.startsWith(delim, i)) return i;
    i++;
  }
  return -1;
}

function isSafeHref(href: string): boolean {
  return /^https?:\/\//i.test(href) || href.startsWith('#');
}

export function parseInline(text: string, depth = 0): Inline[] {
  if (depth > 4) return [{ kind: 'text', text }];
  const out: Inline[] = [];
  let buffer = '';
  const flush = (): void => {
    if (buffer) {
      out.push({ kind: 'text', text: buffer });
      buffer = '';
    }
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ kind: 'code', text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const wiki = text.slice(i).match(WIKI_RE);
      if (wiki) {
        flush();
        const target = (wiki[1] ?? '').trim();
        const label = (wiki[2] ?? '').trim() || target;
        out.push({ kind: 'wiki', target, label });
        i += wiki[0].length;
        continue;
      }
      const link = text.slice(i).match(LINK_RE);
      if (link) {
        const label = link[1] ?? '';
        const href = link[2] ?? '';
        if (isSafeHref(href)) {
          flush();
          out.push({ kind: 'link', href, children: parseInline(label, depth + 1) });
        } else {
          buffer += link[0];
        }
        i += link[0].length;
        continue;
      }
    }
    if (text.startsWith('**', i)) {
      const end = findClosing(text, i + 2, '**');
      if (end > i + 2) {
        flush();
        out.push({ kind: 'strong', children: parseInline(text.slice(i + 2, end), depth + 1) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '*') {
      const end = findClosing(text, i + 1, '*');
      if (end > i + 1 && text[i + 1] !== '*' && text[end - 1] !== '*') {
        flush();
        out.push({ kind: 'em', children: parseInline(text.slice(i + 1, end), depth + 1) });
        i = end + 1;
        continue;
      }
    }
    buffer += ch;
    i++;
  }
  flush();
  return out;
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const UNORDERED_RE = /^\s*[-*+]\s+(.*)$/;
const ORDERED_RE = /^\s*\d+[.)]\s+(.*)$/;
const RULE_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_RE = /^```(\S*)\s*$/;

export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = line.match(FENCE_RE);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) {
        body.push(lines[i] ?? '');
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ kind: 'code', lang: fence[1] ?? '', text: body.join('\n') });
      continue;
    }
    const heading = line.match(HEADING_RE);
    if (heading) {
      blocks.push({ kind: 'heading', level: (heading[1] ?? '#').length, children: parseInline((heading[2] ?? '').trim()) });
      i++;
      continue;
    }
    if (RULE_RE.test(line)) {
      blocks.push({ kind: 'rule' });
      i++;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] ?? '')) {
        quoted.push((lines[i] ?? '').replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push({ kind: 'quote', children: parseInline(quoted.join(' ')) });
      continue;
    }
    if (UNORDERED_RE.test(line) || ORDERED_RE.test(line)) {
      const ordered = ORDERED_RE.test(line);
      const pattern = ordered ? ORDERED_RE : UNORDERED_RE;
      const items: Inline[][] = [];
      while (i < lines.length) {
        const match = (lines[i] ?? '').match(pattern);
        if (!match) break;
        const itemLines = [match[1] ?? ''];
        i++;
        while (i < lines.length) {
          const next = lines[i] ?? '';
          if (!next.trim()) break;
          if (pattern.test(next) || HEADING_RE.test(next) || FENCE_RE.test(next) || RULE_RE.test(next) || /^\s*>\s?/.test(next)) break;
          itemLines.push(next.trim());
          i++;
        }
        items.push(parseInline(itemLines.join(' ')));
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    const para: string[] = [line.trim()];
    i++;
    while (i < lines.length) {
      const next = lines[i] ?? '';
      if (!next.trim()) break;
      if (HEADING_RE.test(next) || FENCE_RE.test(next) || UNORDERED_RE.test(next) || ORDERED_RE.test(next) || RULE_RE.test(next) || /^\s*>\s?/.test(next)) break;
      para.push(next.trim());
      i++;
    }
    blocks.push({ kind: 'paragraph', children: parseInline(para.join(' ')) });
  }
  return blocks;
}
