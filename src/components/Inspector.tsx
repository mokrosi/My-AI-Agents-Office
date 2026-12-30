import { useEffect, useState } from 'react';
import type { Agent, AgentStatus, EffortId, OfficeConfig, ProviderId, ProviderStatus, Task } from '../../shared/types.ts';
import { EFFORT_LABELS, EFFORTS, PROVIDER_LIST, PROVIDERS, modelLabel, resolveSeatProvider } from '../../shared/providers.ts';
import { post } from '../api.ts';
import { departmentColor, departmentLabel } from '../departments.ts';
import { agentDisplayName, initials, statusBadgeVariant, statusLabel } from '../format.ts';
import { providerAvailable, providerOptionLabel } from '../providerStatus.ts';
import Icon from './Icon.tsx';
import { ProviderBadge } from './ProviderBadge.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';

interface Props {
  agent: Agent | null;
  config: OfficeConfig;
  providers?: ProviderStatus[];
  status?: AgentStatus;
  task?: Task;
  onOpenTask: (id: string) => void;
  onClose: () => void;
}

export default function Inspector({ agent, config, providers, status, task, onOpenTask, onClose }: Props) {
  const effective = agent ? resolveSeatProvider(agent, config) : null;
  const [provider, setProvider] = useState<ProviderId>(effective?.provider ?? 'claude');
  const [model, setModel] = useState(agent?.model ?? '');
  const [effort, setEffort] = useState<EffortId | ''>(agent?.effort ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!agent) return;
    const res = resolveSeatProvider(agent, config);
    setProvider(res.provider);
    setModel(agent.model ?? '');
    setEffort(agent.effort ?? '');
    setError(null);
    setSaved(false);
    // Reset the form when the selected seat or its persisted provider/model changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent?.id, agent?.provider, agent?.model, agent?.effort, config.provider]);

  if (!agent || !effective) return null;
  const brief = Array.isArray(agent.brief) ? agent.brief.join('\n') : (agent.brief ?? '');
  const st = status?.status ?? 'idle';
  const name = agentDisplayName(agent.name);
  const effectiveProvider = PROVIDERS[effective.provider];
  const editProvider = PROVIDERS[provider];
  // Saving an unchanged form would pin the seat to today's office default.
  const dirty =
    provider !== effective.provider ||
    model.trim() !== (agent.model ?? '') ||
    (editProvider.supportsEffort && effort !== (agent.effort ?? ''));

  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await post(`/api/agents/${encodeURIComponent(agent.id)}`, {
        provider,
        model: model.trim(),
        ...(editProvider.supportsEffort ? { effort } : {}),
      });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="surface flex flex-col gap-4 p-4"
      aria-label={`${name} inspector`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="avatar-badge"
          style={{ background: departmentColor(agent.department), boxShadow: `inset 0 -3px 0 ${effectiveProvider.color}` }}
          aria-hidden
        >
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
          <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="status-dot !h-2 !w-2" style={{ background: departmentColor(agent.department) }} />
            {departmentLabel(agent.department)} pod
          </div>
          <div className="mt-1">
            <ProviderBadge provider={effective.provider} model={effective.model} compact={false} showCharacter />
          </div>
        </div>
        <button
          type="button"
          className="inline-flex size-8 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={onClose}
          aria-label="Close inspector"
        >
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <Badge variant={statusBadgeVariant(st)} size="lg" radius="full">
          <span className="status-dot !h-1.5 !w-1.5" data-status={st} />
          {statusLabel(st)}
        </Badge>
        {status?.activity && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{status.activity}</span>}
      </div>

      {task && (
        <button
          type="button"
          onClick={() => onOpenTask(task.id)}
          className="group rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.06] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="section-label mb-1">Latest task</div>
          <div className="text-[0.82rem] leading-snug font-medium text-foreground">{task.title}</div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{statusLabel(task.status)}</span>
            <span className="inline-flex items-center gap-1 text-primary opacity-90 group-hover:opacity-100">
              Open task <Icon name="external" size={11} />
            </span>
          </div>
        </button>
      )}

      <div>
        <div className="section-label mb-1">What this seat does</div>
        <p className="text-[0.8rem] leading-relaxed text-foreground/85">{agent.does}</p>
      </div>

      {brief && (
        <div>
          <div className="section-label mb-1">Standing brief</div>
          <p
            tabIndex={0}
            role="region"
            aria-label="Standing brief"
            className="max-h-44 overflow-y-auto overscroll-contain rounded-xl border border-border/60 bg-background p-2.5 text-xs leading-relaxed whitespace-pre-wrap text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {brief}
          </p>
        </div>
      )}

      <div>
        <div className="section-label mb-1.5">Linked CLI</div>
        <div className="grid gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Provider</span>
            <select
              className="select-field"
              value={provider}
              onChange={(e) => {
                const next = e.target.value as ProviderId;
                setProvider(next);
                if (next === 'claude' && model && !['sonnet', 'opus', 'fable'].includes(model)) setModel('');
                if (next !== 'claude' && ['sonnet', 'opus', 'fable'].includes(model)) setModel('');
                setSaved(false);
              }}
              aria-label="Seat provider"
            >
              {PROVIDER_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {providerOptionLabel(p.label, providerAvailable(providers, p.id))}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Model override</span>
            <Input
              list={`inspector-models-${agent.id}`}
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setSaved(false);
              }}
              placeholder={`Default: ${modelLabel(editProvider.defaultModel)}`}
              aria-label="Seat model override"
              className="font-mono text-base md:text-xs"
            />
            <datalist id={`inspector-models-${agent.id}`}>
              {editProvider.models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
        </div>
        {providerAvailable(providers, provider) === false && (
          <p className="mt-2 text-xs leading-relaxed text-warning-foreground">
            {editProvider.label} is not installed on this machine (<code className="font-mono">{editProvider.command}</code> is missing from PATH). Tasks on this seat will fail until it is installed.
          </p>
        )}
        {editProvider.supportsEffort ? (
          <label className="mt-2 flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Reasoning effort</span>
            <select
              className="select-field"
              value={effort}
              onChange={(e) => {
                setEffort(e.target.value as EffortId | '');
                setSaved(false);
              }}
              aria-label="Seat reasoning effort"
            >
              <option value="">Provider default</option>
              {EFFORTS.map((e) => (
                <option key={e} value={e}>
                  {EFFORT_LABELS[e]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">Reasoning effort is not supported by {editProvider.label}.</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy || !dirty} onClick={() => void save()} className="h-8 px-2.5 text-xs">
            {busy ? 'Saving…' : 'Save seat CLI'}
          </Button>
          <span role="status" aria-live="polite" className="text-xs text-success-foreground">
            {saved ? 'Saved to local overrides.' : ''}
          </span>
        </div>
        {error && (
          <Alert variant="destructive" className="mt-2">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>

      <div>
        <div className="section-label mb-1.5">Tools</div>
        <div className="flex flex-wrap gap-1.5">
          {agent.tools.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
