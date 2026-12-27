import { useEffect, useState } from 'react';
import type { BrainSummary } from '../../shared/types.ts';
import { api } from '../api.ts';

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
    <div className="panel">
      <div className="panel-head">
        <h2>Engineering brain</h2>
        <span className="muted">
          {brain.notes.length} notes · {brain.links.length} links · read by every agent before it acts
        </span>
      </div>
      {brain.problems.length > 0 && <div className="error-line">{brain.problems.join(' ')}</div>}
      <div className="skills-layout">
        <div className="skills-list">
          {brain.notes.map((n) => (
            <button key={n.id} className={`skill-card ${selected === n.id ? 'selected' : ''}`} onClick={() => setSelected(n.id)}>
              <div className="skill-top">
                <strong>{n.title}</strong>
              </div>
              <div className="muted small mono">{n.id}</div>
              <div className="muted small">{n.excerpt}</div>
              {n.links.length > 0 && (
                <div className="skill-bind">
                  {n.links.map((l) => (
                    <span key={l} className="tool-chip">
                      {l}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
          {brain.notes.length === 0 && <div className="empty">No notes found in brain/.</div>}
        </div>
        <div className="skills-body">
          {error && <div className="error-line">{error}</div>}
          {note && <div className="muted small mono">{note.path}</div>}
          <pre className="markdown">{text}</pre>
        </div>
      </div>
    </div>
  );
}
