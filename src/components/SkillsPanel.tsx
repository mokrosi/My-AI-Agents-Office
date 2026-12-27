import { useEffect, useState } from 'react';
import type { SkillSummary } from '../../shared/types.ts';
import { api } from '../api.ts';
import { departmentLabel } from '../departments.ts';
import { agentDisplayName } from '../format.ts';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';

interface Props {
  skills: SkillSummary[];
}

export default function SkillsPanel({ skills }: Props) {
  const [selected, setSelected] = useState<string | null>(skills[0]?.name ?? null);
  const [body, setBody] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) {
      setBody('');
      return;
    }
    let cancelled = false;
    api<{ name: string; body: string }>(`/api/skills/body?name=${encodeURIComponent(selected)}`)
      .then((r) => {
        if (!cancelled) {
          setBody(r.body);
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

  return (
    <div className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Skills</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">How-to playbooks bound to seats or pods · brain skills override shipped ones.</p>
        </div>
        <Badge variant="outline" radius="full" size="lg">
          {skills.length} playbook{skills.length === 1 ? '' : 's'}
        </Badge>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
        <div className="flex max-h-[70svh] flex-col gap-2 overflow-y-auto pr-1">
          {skills.map((s) => (
            <button key={s.name} type="button" className="pick-card" data-selected={selected === s.name} onClick={() => setSelected(s.name)}>
              <div className="flex items-center justify-between gap-2">
                <strong className="font-mono text-[0.78rem] font-medium text-foreground">{s.name}</strong>
                <Badge variant={s.source === 'brain' ? 'warning-light' : 'success-light'} size="sm" radius="full">
                  {s.source}
                </Badge>
              </div>
              <div className="mt-1 text-[0.74rem] leading-relaxed text-muted-foreground">{s.description || 'No description'}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {s.agents.map((a) => (
                  <span key={a} className="chip">
                    @{agentDisplayName(a)}
                  </span>
                ))}
                {s.departments.map((d) => (
                  <span key={d} className="chip">
                    {departmentLabel(d)}
                  </span>
                ))}
              </div>
              {s.problems.length > 0 && <div className="mt-2 text-[0.7rem] text-destructive-foreground">{s.problems.join(' ')}</div>}
            </button>
          ))}
          {skills.length === 0 && <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No skills found in skills/ or the brain.</div>}
        </div>
        <div className="min-h-[320px] min-w-0 rounded-xl border border-border/70 bg-black/25 p-4">
          {error && (
            <Alert variant="destructive" className="mb-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {selected ? <pre className="markdown">{body}</pre> : <div className="text-sm text-muted-foreground">Select a playbook to read it.</div>}
        </div>
      </div>
    </div>
  );
}
