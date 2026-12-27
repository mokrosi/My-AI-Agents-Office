import { useEffect, useState } from 'react';
import type { Agent, DepartmentId, OfficeConfig } from '../../shared/types.ts';
import { post } from '../api.ts';
import { DEPARTMENTS } from '../departments.ts';

interface Props {
  agents: Agent[];
  config: OfficeConfig;
  initialDept?: DepartmentId;
  initialAgent?: string | null;
  onCreated?: (taskId: string) => void;
  compact?: boolean;
}

export default function Composer({ agents, config, initialDept, initialAgent, onCreated, compact }: Props) {
  const [text, setText] = useState('');
  const [dept, setDept] = useState<DepartmentId>(initialDept ?? 'engineering');
  const [agentId, setAgentId] = useState<string | null>(initialAgent ?? null);
  const [projectId, setProjectId] = useState<string>(config.projects[0]?.id ?? '');
  const [team, setTeam] = useState(false);
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDept) setDept(initialDept);
    if (initialAgent !== undefined) setAgentId(initialAgent);
  }, [initialDept, initialAgent]);

  useEffect(() => {
    if (!config.projects.some((p) => p.id === projectId)) setProjectId(config.projects[0]?.id ?? '');
  }, [config.projects, projectId]);

  const members = agents.filter((a) => a.department === dept);
  const selectedAgent = agentId ? agents.find((a) => a.id === agentId && a.department === dept) : null;

  const submit = async (): Promise<void> => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        text: text.trim(),
        dept,
        team,
        ...(selectedAgent && !team ? { agent: selectedAgent.id } : {}),
        ...(projectId ? { projectId } : {}),
      };
      if (when) {
        const at = new Date(when).getTime();
        if (Number.isFinite(at)) body.at = at;
      }
      const res = await post<{ task: { id: string } }>('/api/tasks', body);
      setText('');
      setWhen('');
      onCreated?.(res.task.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`composer ${compact ? 'composer-compact' : ''}`}>
      <div className="composer-controls">
        <select
          value={dept}
          onChange={(e) => {
            setDept(e.target.value as DepartmentId);
            setAgentId(null);
          }}
          aria-label="Pod"
        >
          {DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <select value={selectedAgent?.id ?? ''} onChange={(e) => setAgentId(e.target.value || null)} aria-label="Seat" disabled={team}>
          <option value="">Lead (auto)</option>
          {members
            .filter((a) => !a.lead)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
          {config.projects.length === 0 && <option value="">No project configured</option>}
          {config.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="toggle" title={`Run the pod lead and up to ${config.teams.max - 1} specialists`}>
          <input type="checkbox" checked={team} onChange={(e) => setTeam(e.target.checked)} disabled={!config.teams.enabled} />
          <span>TEAM</span>
        </label>
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Schedule for later" title="Leave empty to run now" />
      </div>
      <div className="composer-row">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Describe the task for the team… (Ctrl+Enter to assign)"
          rows={compact ? 2 : 3}
        />
        <button className="primary" onClick={() => void submit()} disabled={busy || !text.trim()}>
          {busy ? 'Assigning…' : 'Assign task'}
        </button>
      </div>
      {error && <div className="error-line">{error}</div>}
    </div>
  );
}
