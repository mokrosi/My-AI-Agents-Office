import type { Agent, AgentStatus, OfficeConfig } from '../../shared/types.ts';
import { departmentColor, departmentLabel, DEPARTMENTS } from '../departments.ts';
import { resolveSeatProvider } from '../../shared/providers.ts';
import { agentDisplayName, initials, statusBadgeVariant, statusLabel } from '../format.ts';
import Icon from './Icon.tsx';
import { ProviderBadge } from './ProviderBadge.tsx';
import { Badge } from './reui/badge.tsx';

interface Props {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  config: OfficeConfig;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function TeamPanel({ agents, statuses, config, selectedId, onSelect }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {DEPARTMENTS.map((dept) => {
        const members = agents.filter((a) => a.department === dept.id);
        return (
          <section key={dept.id} aria-label={`${departmentLabel(dept.id)} pod`}>
            <h2 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
              <span className="status-dot !h-2 !w-2" style={{ background: dept.color }} />
              {departmentLabel(dept.id)}
              <span className="text-xs font-normal text-muted-foreground">{members.length} seats</span>
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {members.map((a) => {
                const st = statuses[a.id];
                const status = st?.status ?? 'idle';
                const { provider: providerId, model } = resolveSeatProvider(a, config);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className="pick-card"
                    data-selected={selectedId === a.id}
                    aria-pressed={selectedId === a.id}
                    onClick={() => onSelect(a.id)}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="avatar-badge !size-9 !text-xs" style={{ background: departmentColor(a.department) }} aria-hidden>
                        {initials(a.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[0.82rem] font-medium text-foreground">{agentDisplayName(a.name)}</span>
                          {a.lead && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-warning/25 bg-warning/10 px-1.5 py-px text-xs font-semibold text-warning-foreground">
                              <Icon name="crown" size={10} />
                              Lead
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{a.role}</div>
                        <div className="mt-1">
                          <ProviderBadge provider={providerId} model={model} compact={false} />
                        </div>
                      </div>
                      <Badge variant={statusBadgeVariant(status)} size="sm" radius="full" className="shrink-0">
                        <span className="status-dot !h-1.5 !w-1.5" data-status={status} />
                        {statusLabel(status)}
                      </Badge>
                    </div>
                    <p className="mt-2 text-[0.76rem] leading-relaxed text-foreground/80">{a.does}</p>
                    {st?.activity && <div className="mt-1.5 truncate text-xs text-muted-foreground">{st.activity}</div>}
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
