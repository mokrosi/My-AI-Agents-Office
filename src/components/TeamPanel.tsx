import type { Agent, AgentStatus, OfficeConfig } from '../../shared/types.ts';
import { departmentColor, departmentLabel, DEPARTMENTS } from '../departments.ts';

interface Props {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  config: OfficeConfig;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function TeamPanel({ agents, statuses, config, selectedId, onSelect }: Props) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>The team</h2>
        <span className="muted">{agents.length} seats · {DEPARTMENTS.length} pods · office default model: {config.model}</span>
      </div>
      {DEPARTMENTS.map((dept) => {
        const members = agents.filter((a) => a.department === dept.id);
        return (
          <section key={dept.id} className="pod-section">
            <h3 style={{ color: dept.color }}>
              {departmentLabel(dept.id)} <span className="muted">· {members.length} seats</span>
            </h3>
            <div className="team-grid">
              {members.map((a) => {
                const st = statuses[a.id];
                const status = st?.status ?? 'idle';
                return (
                  <button key={a.id} className={`team-card ${selectedId === a.id ? 'selected' : ''}`} onClick={() => onSelect(a.id)}>
                    <div className="team-card-top">
                      <span className="avatar" style={{ background: departmentColor(a.department) }}>
                        {a.name.slice(0, 1)}
                      </span>
                      <div>
                        <div className="team-name">
                          {a.name} {a.lead && <span className="lead-tag">LEAD</span>}
                        </div>
                        <div className="muted small">{a.role}</div>
                      </div>
                      <span className={`status-pill status-${status}`}>{status}</span>
                    </div>
                    <p className="team-does">{a.does}</p>
                    {st?.activity && <div className="team-activity">{st.activity}</div>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
