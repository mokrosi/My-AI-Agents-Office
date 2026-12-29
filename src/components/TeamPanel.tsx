import type { Agent, AgentStatus, OfficeConfig } from '../../shared/types.ts';
import { departmentColor, departmentLabel, DEPARTMENTS } from '../departments.ts';
import { PROVIDERS, modelLabel, resolveSeatProvider } from '../../shared/providers.ts';
import { agentDisplayName, initials, statusBadgeVariant, statusLabel } from '../format.ts';
import Icon from './Icon.tsx';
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
    <div className="surface flex flex-col gap-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">The team</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Click a seat to jump to it in the office.</p>
        </div>
        <span className="text-xs text-muted-foreground">
          {agents.length} seats · {DEPARTMENTS.length} pods · default {PROVIDERS[config.provider]?.shortLabel ?? 'Claude'}{' '}
          <span className="font-mono text-foreground/85">{modelLabel(config.model)}</span>
        </span>
      </div>
      {DEPARTMENTS.map((dept) => {
        const members = agents.filter((a) => a.department === dept.id);
        return (
          <section key={dept.id} aria-label={`${departmentLabel(dept.id)} pod`}>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase" style={{ color: dept.color }}>
              <span className="status-dot !h-2 !w-2" style={{ background: dept.color, boxShadow: `0 0 8px ${dept.color}` }} />
              {departmentLabel(dept.id)}
              <span className="font-medium tracking-normal text-muted-foreground normal-case">· {members.length} seats</span>
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {members.map((a) => {
                const st = statuses[a.id];
                const status = st?.status ?? 'idle';
                const { provider: providerId, model } = resolveSeatProvider(a, config);
                const provider = PROVIDERS[providerId];
                return (
                  <button
                    key={a.id}
                    type="button"
                    className="pick-card"
                    data-selected={selectedId === a.id}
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
                        <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className="inline-block size-2 rounded-full"
                            style={{ background: provider.color, boxShadow: `0 0 6px ${provider.color}` }}
                            aria-hidden
                          />
                          <span className="font-medium text-foreground/85">{provider.label}</span>
                          <span aria-hidden>·</span>
                          <span className="font-mono">{modelLabel(model)}</span>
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
