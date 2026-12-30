import type { ReactNode } from 'react';
import { parseMarkdown, type Block, type Inline } from '../markdown.ts';

interface Props {
  text: string;
  /** Resolve a wiki-link target as written in the note to a known note id. */
  resolveWiki?: (target: string) => string | null;
  onWikiLink?: (id: string) => void;
}

const HEADING_CLASS: Record<number, string> = {
  1: 'text-[1.05rem] font-semibold tracking-tight text-foreground',
  2: 'mt-2 text-[0.92rem] font-semibold tracking-tight text-foreground',
  3: 'mt-1 text-[0.86rem] font-semibold text-foreground',
};

function inlineNodes(spans: Inline[], resolveWiki?: (target: string) => string | null, onWikiLink?: (id: string) => void): ReactNode[] {
  return spans.map((span, index) => {
    switch (span.kind) {
      case 'text':
        return span.text;
      case 'code':
        return (
          <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.78em] text-foreground/90">
            {span.text}
          </code>
        );
      case 'strong':
        return (
          <strong key={index} className="font-semibold text-foreground">
            {inlineNodes(span.children, resolveWiki, onWikiLink)}
          </strong>
        );
      case 'em':
        return (
          <em key={index} className="italic">
            {inlineNodes(span.children, resolveWiki, onWikiLink)}
          </em>
        );
      case 'link':
        return (
          <a
            key={index}
            href={span.href}
            target={span.href.startsWith('#') ? undefined : '_blank'}
            rel={span.href.startsWith('#') ? undefined : 'noreferrer'}
            className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:rounded focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {inlineNodes(span.children, resolveWiki, onWikiLink)}
          </a>
        );
      case 'wiki': {
        const id = resolveWiki?.(span.target) ?? null;
        if (id && onWikiLink) {
          return (
            <button
              key={index}
              type="button"
              onClick={() => onWikiLink(id)}
              className="inline rounded font-medium text-primary underline decoration-primary/40 underline-offset-2 transition-colors hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {span.label}
            </button>
          );
        }
        return (
          <span key={index} className="chip" title={id ? undefined : `No brain note matches "${span.target}"`}>
            {span.label}
          </span>
        );
      }
    }
  });
}

function blockNode(block: Block, key: number, resolveWiki?: (target: string) => string | null, onWikiLink?: (id: string) => void): ReactNode {
  switch (block.kind) {
    case 'heading': {
      const Tag = `h${Math.min(4, block.level)}` as 'h1' | 'h2' | 'h3' | 'h4';
      return (
        <Tag key={key} className={HEADING_CLASS[block.level] ?? HEADING_CLASS[3]}>
          {inlineNodes(block.children, resolveWiki, onWikiLink)}
        </Tag>
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="text-[0.82rem] leading-relaxed text-foreground/85">
          {inlineNodes(block.children, resolveWiki, onWikiLink)}
        </p>
      );
    case 'code':
      return (
        <pre key={key} className="overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground/90">
          <code>{block.text}</code>
        </pre>
      );
    case 'list':
      return block.ordered ? (
        <ol key={key} className="flex list-decimal flex-col gap-1.5 pl-5 text-[0.82rem] leading-relaxed text-foreground/85 marker:text-muted-foreground">
          {block.items.map((item, index) => (
            <li key={index}>{inlineNodes(item, resolveWiki, onWikiLink)}</li>
          ))}
        </ol>
      ) : (
        <ul key={key} className="flex list-disc flex-col gap-1.5 pl-5 text-[0.82rem] leading-relaxed text-foreground/85 marker:text-muted-foreground">
          {block.items.map((item, index) => (
            <li key={index}>{inlineNodes(item, resolveWiki, onWikiLink)}</li>
          ))}
        </ul>
      );
    case 'quote':
      return (
        <blockquote key={key} className="border-l-2 border-border pl-3 text-[0.82rem] leading-relaxed text-muted-foreground">
          {inlineNodes(block.children, resolveWiki, onWikiLink)}
        </blockquote>
      );
    case 'rule':
      return <hr key={key} className="border-border" />;
  }
}

export default function Markdown({ text, resolveWiki, onWikiLink }: Props) {
  const blocks = parseMarkdown(text);
  return (
    <div className="flex max-w-[78ch] flex-col gap-3">
      {blocks.map((block, index) => blockNode(block, index, resolveWiki, onWikiLink))}
    </div>
  );
}
