import type { Agent, AgentStatus, Task } from '../../shared/types.ts';
import { departmentColor, departmentLabel } from '../departments.ts';

interface Props {
  agent: Agent | null;
  status?: AgentStatus;
  task?: Task;
  onOpenTask: (id: string) => void;
  onClose: () => void;
}

export default function Inspector({ agent, status, task, onOpenTask, onClose }: Props) {
  if (!agent) return null;
  const brief = Array.isArray(agent.brief) ? agent.brief.join('\n') : (agent.brief ?? '');
  const st = status?.status ?? 'idle';
  return (
    <aside className="inspector">
      <button className="inspector-close" onClick={onClose} aria-label="Close inspector">
        ×
      </button>
      <div className="inspector-head">
        <span className="avatar" style={{ background: departmentColor(agent.department) }}>
          {agent.name.slice(0, 1)}
        </span>
        <div>
          <h3>
            {agent.name} {agent.lead && <span className="lead-tag">LEAD</span>}
          </h3>
          <div className="muted small">{agent.role}</div>
          <div className="small" style={{ color: departmentColor(agent.department) }}>
            {departmentLabel(agent.department)} pod
          </div>
        </div>
      </div>
      <div className="inspector-block">
        <span className={`status-pill status-${st}`}>{st}</span>
        {status?.activity && <span className="muted small"> {status.activity}</span>}
      </div>
      {task && (
        <button className="inspector-task" onClick={() => onOpenTask(task.id)}>
          <div className="label">Current / last task</div>
          <strong>{task.title}</strong>
          <span className="muted small">open task →</span>
        </button>
      )}
      <div className="inspector-block">
        <div className="label">What this seat does</div>
        <p>{agent.does}</p>
      </div>
      {brief && (
        <div className="inspector-block">
          <div className="label">Standing brief</div>
          <p className="pre-wrap small">{brief}</p>
        </div>
      )}
      <div className="inspector-block">
        <div className="label">Tools & model</div>
        <div className="skill-bind">
          {agent.tools.map((t) => (
            <span key={t} className="tool-chip">
              {t}
            </span>
          ))}
          <span className="tool-chip">{agent.model ?? 'office default'}</span>
        </div>
      </div>
    </aside>
  );
}
