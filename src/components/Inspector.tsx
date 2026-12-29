import { useEffect, useState } from 'react';
import type { Agent, AgentStatus, OfficeConfig, ProviderId, Task } from '../../shared/types.ts';
import { PROVIDER_LIST, PROVIDERS, modelLabel, resolveSeatProvider } from '../../shared/providers.ts';
import { post } from '../api.ts';
import { departmentColor, departmentLabel } from '../departments.ts';
import { agentDisplayName, initials, statusBadgeVariant, statusLabel } from '../format.ts';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';

interface Props {
  agent: Agent | null;
  config: OfficeConfig;
  status?: AgentStatus;
  task?: Task;
  onOpenTask: (id: string) => void;
  onClose: () => void;
}

export default function Inspector({ agent, config, status, task, onOpenTask, onClose }: Props) {
  const effective = agent ? resolveSeatProvider(agent, config) : null;
  const [provider, setProvider] = useState<ProviderId>(effective?.provider ?? 'claude');
  const [model, setModel] = useState(agent?.model ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!agent) return;
    const res = resolveSeatProvider(agent, config);
    setProvider(res.provider);
    setModel(agent.model ?? '');
    setError(null);
    setSaved(false);
    // Reset the form when the selected seat or its persisted provider/model changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent?.id, agent?.provider, agent?.model, config.provider]);

  if (!agent || !effective) return null;
  const brief = Array.isArray(agent.brief) ? agent.brief.join('\n') : (agent.brief ?? '');
  const st = status?.status ?? 'idle';
  const name = agentDisplayName(agent.name);
  const effectiveProvider = PROVIDERS[effective.provider];
  const editProvider = PROVIDERS[provider];

  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await post(`/api/agents/${encodeURIComponent(agent.id)}`, { provider, model: model.trim() });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="surface flex flex-col gap-4 p-4" aria-label={`${name} inspector`}>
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
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="inline-block size-2 rounded-full"
              style={{ background: effectiveProvider.color, boxShadow: `0 0 6px ${effectiveProvider.color}` }}
              aria-hidden
            />
            <span className="font-medium text-foreground/85">
              {effectiveProvider.label} · {effectiveProvider.character}
            </span>
            <span aria-hidden>·</span>
            <span className="font-mono">{modelLabel(effective.model)}</span>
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
        {status?.activity && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{status.activity}</span>}
      </div>

      {task && (
        <button
          type="button"
          onClick={() => onOpenTask(task.id)}
          className="group rounded-xl border border-border/80 bg-white/[0.025] px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.06] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <div className="mb-1 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Current / last task</div>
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
        <div className="mb-1 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">What this seat does</div>
        <p className="text-[0.8rem] leading-relaxed text-foreground/85">{agent.does}</p>
      </div>

      {brief && (
        <div>
          <div className="mb-1 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Standing brief</div>
          <p className="max-h-44 overflow-y-auto overscroll-contain rounded-lg border border-border/60 bg-black/20 p-2.5 text-xs leading-relaxed whitespace-pre-wrap text-foreground/80">
            {brief}
          </p>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Linked CLI</div>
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
                  {p.label}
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
              className="h-9 bg-input/30 font-mono text-base sm:h-8 sm:text-xs"
            />
            <datalist id={`inspector-models-${agent.id}`}>
              {editProvider.models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void save()} className="h-7 px-2.5 text-xs">
            {busy ? 'Saving…' : 'Save seat CLI'}
          </Button>
          {saved && <span className="text-xs text-success-foreground">Saved to local overrides.</span>}
        </div>
        {error && (
          <Alert variant="destructive" className="mt-2">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">Tools &amp; model</div>
        <div className="flex flex-wrap gap-1.5">
          {agent.tools.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
          <span className="chip" data-model="true">
            {effectiveProvider.shortLabel} · {modelLabel(effective.model)}
          </span>
        </div>
      </div>
    </aside>
  );
}
