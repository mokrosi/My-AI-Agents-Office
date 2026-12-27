import { useState } from 'react';
import type { OfficeConfig } from '../../shared/types.ts';
import { del, post } from '../api.ts';

interface Props {
  config: OfficeConfig;
}

export default function ProjectsPanel({ config }: Props) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await post('/api/projects', { name: name.trim(), path: path.trim() });
      setName('');
      setPath('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await del(`/api/projects/${encodeURIComponent(id)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Projects</h2>
        <span className="muted">Git repositories the agents may work on · saved to office.config.local.json</span>
      </div>
      {error && <div className="error-line">{error}</div>}
      <div className="form-card">
        <div className="form-row">
          <input placeholder="Name (e.g. my-app)" value={name} onChange={(e) => setName(e.target.value)} />
          <input placeholder="Path to git repo (absolute, or relative to the office)" value={path} onChange={(e) => setPath(e.target.value)} />
          <button className="primary" disabled={busy || !name.trim() || !path.trim()} onClick={() => void add()}>
            Add project
          </button>
        </div>
      </div>
      {config.projects.length === 0 && <div className="empty">No projects yet. Add the first git repository above.</div>}
      <div className="project-list">
        {config.projects.map((p) => (
          <div key={p.id} className="project-card">
            <div>
              <strong>{p.name}</strong> <span className="muted small mono">id: {p.id}</span>
              <div className="mono small">{p.path}</div>
            </div>
            <button className="danger" disabled={busy} onClick={() => void remove(p.id)}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="hint-box">
        Agents run with <code>cwd</code> set to the chosen project and Claude Code's tool allowlist (read/edit files, run tests, git commits on a branch). Push and pull
        requests happen only after you approve them.
      </div>
    </div>
  );
}
