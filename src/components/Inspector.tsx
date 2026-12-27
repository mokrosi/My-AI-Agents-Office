import type { Agent, AgentStatus, Task } from '../../shared/types.ts';
import { departmentColor, departmentLabel } from '../departments.ts';
import { agentDisplayName, initials, statusBadgeVariant, statusLabel } from '../format.ts';
import Icon from './Icon.tsx';
import { Badge } from './reui/badge.tsx';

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
  const name = agentDisplayName(agent.name);

  return (
    <aside className="surface flex flex-col gap-4 p-4" aria-label={`${name} inspector`}>
      <div className="flex items-start gap-3">
        <span className="avatar-badge" style={{ background: departmentColor(agent.department) }} aria-hidden>
          {initials(agent.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-[0.95rem] leading-tight font-semibold tracking-tight text-foreground">{name}</h2>
            {agent.lead && (
              <Badge variant="warning-light" size="sm" radius="full" className="gap-1">
                <Icon name="crown" size={11} />
                Lead
              </Badge>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">{agent.role}</div>
          <div className="mt-1 inline-flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
            <span className="status-dot !h-2 !w-2" style={{ background: departmentColor(agent.department) }} />
            {departmentLabel(agent.department)} pod
          </div>
        </div>
        <button
          type="button"
          className="inline-flex size-7 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={onClose}
          aria-label="Close inspector"
        >
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
        <Badge variant={statusBadgeVariant(st)} size="lg" radius="full">
          <span className="status-dot !h-1.5 !w-1.5" data-status={st} />
          {statusLabel(st)}
        </Badge>
        {status?.activity && <span className="min-w-0 flex-1 truncate text-[0.72rem] text-muted-foreground">{status.activity}</span>}
      </div>

      {task && (
        <button
          type="button"
          onClick={() => onOpenTask(task.id)}
          className="group rounded-xl border border-border/80 bg-white/[0.025] px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.06] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="mb-1 text-[0.62rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Current / last task</div>
          <div className="text-[0.82rem] leading-snug font-medium text-foreground">{task.title}</div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.7rem] text-muted-foreground">
            <span>{statusLabel(task.status)}</span>
            <span className="inline-flex items-center gap-1 text-primary opacity-90 group-hover:opacity-100">
              Open task <Icon name="external" size={11} />
            </span>
          </div>
        </button>
      )}

      <div>
        <div className="mb-1 text-[0.62rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">What this seat does</div>
        <p className="text-[0.8rem] leading-relaxed text-foreground/85">{agent.does}</p>
      </div>

      {brief && (
        <div>
          <div className="mb-1 text-[0.62rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Standing brief</div>
          <p className="max-h-44 overflow-y-auto rounded-lg border border-border/60 bg-black/20 p-2.5 text-[0.74rem] leading-relaxed whitespace-pre-wrap text-foreground/80">
            {brief}
          </p>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-[0.62rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Tools &amp; model</div>
        <div className="flex flex-wrap gap-1.5">
          {agent.tools.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
          <span className="chip" data-model="true">
            {agent.model ?? 'office default'}
          </span>
        </div>
      </div>
    </aside>
  );
}
