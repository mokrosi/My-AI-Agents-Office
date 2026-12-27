import { useEffect, useState } from 'react';
import type { SkillSummary } from '../../shared/types.ts';
import { api } from '../api.ts';
import { departmentLabel } from '../departments.ts';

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
    <div className="panel">
      <div className="panel-head">
        <h2>Skills</h2>
        <span className="muted">How-to playbooks bound to seats or pods · brain skills override shipped ones</span>
      </div>
      <div className="skills-layout">
        <div className="skills-list">
          {skills.map((s) => (
            <button key={s.name} className={`skill-card ${selected === s.name ? 'selected' : ''}`} onClick={() => setSelected(s.name)}>
              <div className="skill-top">
                <strong>{s.name}</strong>
                <span className={`badge ${s.source === 'brain' ? 'status-waiting_approval' : 'status-done'}`}>{s.source}</span>
              </div>
              <div className="muted small">{s.description || 'No description'}</div>
              <div className="skill-bind">
                {s.agents.map((a) => (
                  <span key={a} className="tool-chip">
                    @{a}
                  </span>
                ))}
                {s.departments.map((d) => (
                  <span key={d} className="tool-chip">
                    {departmentLabel(d)}
                  </span>
                ))}
              </div>
              {s.problems.length > 0 && <div className="error-line">{s.problems.join(' ')}</div>}
            </button>
          ))}
          {skills.length === 0 && <div className="empty">No skills found in skills/ or the brain.</div>}
        </div>
        <div className="skills-body">
          {error && <div className="error-line">{error}</div>}
          {selected && <pre className="markdown">{body}</pre>}
        </div>
      </div>
    </div>
  );
}
