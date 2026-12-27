import { useEffect, useState } from 'react';
import type { BrainSummary } from '../../shared/types.ts';
import { api } from '../api.ts';
import { Alert, AlertDescription, AlertTitle } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';

interface Props {
  brain: BrainSummary;
}

export default function BrainPanel({ brain }: Props) {
  const [selected, setSelected] = useState<string | null>(brain.notes[0]?.id ?? null);
  const [text, setText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) {
      setText('');
      return;
    }
    let cancelled = false;
    api<{ id: string; text: string }>(`/api/brain/note?id=${encodeURIComponent(selected)}`)
      .then((r) => {
        if (!cancelled) {
          setText(r.text);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const note = brain.notes.find((n) => n.id === selected);
  return (
    <div className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Engineering brain</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Shared notes read by every agent before it acts.</p>
        </div>
        <Badge variant="outline" radius="full" size="lg">
          {brain.notes.length} notes · {brain.links.length} links
        </Badge>
      </div>
      {brain.problems.length > 0 && (
        <Alert variant="warning">
          <AlertTitle>Brain link problems</AlertTitle>
          <AlertDescription className="mt-1 block">{brain.problems.join(' ')}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
        <div className="flex max-h-[70svh] flex-col gap-2 overflow-y-auto pr-1">
          {brain.notes.map((n) => (
            <button key={n.id} type="button" className="pick-card" data-selected={selected === n.id} onClick={() => setSelected(n.id)}>
              <strong className="block text-[0.82rem] font-medium text-foreground">{n.title}</strong>
              <div className="mt-0.5 font-mono text-[0.66rem] text-muted-foreground">{n.id}</div>
              <div className="mt-1.5 text-[0.74rem] leading-relaxed text-muted-foreground">{n.excerpt}</div>
              {n.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {n.links.map((l) => (
                    <span key={l} className="chip">
                      {l}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
          {brain.notes.length === 0 && <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No notes found in brain/.</div>}
        </div>
        <div className="min-h-[320px] min-w-0 rounded-xl border border-border/70 bg-black/25 p-4">
          {error && (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {note && <div className="mb-2 font-mono text-[0.66rem] text-muted-foreground">{note.path}</div>}
          {note ? <pre className="markdown">{text}</pre> : <div className="text-sm text-muted-foreground">Select a note to read it.</div>}
        </div>
      </div>
    </div>
  );
}
