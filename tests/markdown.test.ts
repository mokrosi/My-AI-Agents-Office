import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../src/markdown.ts';

describe('parseMarkdown', () => {
  it('parses headings, paragraphs, lists and fenced code', () => {
    const blocks = parseMarkdown(
      ['# Title', '', 'Intro line', 'wraps here.', '', '- one', '- two', '', '1. first', '2. second', '', '```ts', 'const a = "**not bold**";', '```'].join('\n'),
    );
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list', 'list', 'code']);
    expect(blocks[0]).toMatchObject({ kind: 'heading', level: 1 });
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: false });
    expect(blocks[3]).toMatchObject({ kind: 'list', ordered: true });
    expect(blocks[4]).toMatchObject({ kind: 'code', lang: 'ts', text: 'const a = "**not bold**";' });
  });

  it('joins wrapped list continuation lines into one item', () => {
    const [list] = parseMarkdown('- first line\n  continues here\n- second');
    expect(list).toMatchObject({ kind: 'list', ordered: false });
    if (list?.kind === 'list') {
      expect(list.items).toHaveLength(2);
      expect(list.items[0]).toEqual([{ kind: 'text', text: 'first line continues here' }]);
    }
  });

  it('renders unordered list markers (* and -) and horizontal rules', () => {
    const blocks = parseMarkdown('* alpha\n* beta\n\n---');
    expect(blocks.map((b) => b.kind)).toEqual(['list', 'rule']);
  });
});

describe('parseInline', () => {
  it('parses code, bold, italic and safe links', () => {
    expect(parseInline('Run `npm test` and **bold** *soft* [docs](https://example.com/a)')).toEqual([
      { kind: 'text', text: 'Run ' },
      { kind: 'code', text: 'npm test' },
      { kind: 'text', text: ' and ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'bold' }] },
      { kind: 'text', text: ' ' },
      { kind: 'em', children: [{ kind: 'text', text: 'soft' }] },
      { kind: 'text', text: ' ' },
      { kind: 'link', href: 'https://example.com/a', children: [{ kind: 'text', text: 'docs' }] },
    ]);
  });

  it('keeps nested code inside bold', () => {
    expect(parseInline('**Server** and `src/*.ts`')).toEqual([
      { kind: 'strong', children: [{ kind: 'text', text: 'Server' }] },
      { kind: 'text', text: ' and ' },
      { kind: 'code', text: 'src/*.ts' },
    ]);
  });

  it('parses wiki links with optional labels and keeps unknown syntax as text', () => {
    expect(parseInline('See [[coding-standards]] and [[00-Meta/index|the index]]')).toEqual([
      { kind: 'text', text: 'See ' },
      { kind: 'wiki', target: 'coding-standards', label: 'coding-standards' },
      { kind: 'text', text: ' and ' },
      { kind: 'wiki', target: '00-Meta/index', label: 'the index' },
    ]);
    expect(parseInline('[[note#section]]')).toEqual([{ kind: 'wiki', target: 'note', label: 'note' }]);
    expect(parseInline('**unclosed and [bracket')).toEqual([{ kind: 'text', text: '**unclosed and [bracket' }]);
  });

  it('never turns javascript links into anchors', () => {
    expect(parseInline('[click](javascript:alert(1))')).toEqual([{ kind: 'text', text: '[click](javascript:alert(1))' }]);
  });
});
