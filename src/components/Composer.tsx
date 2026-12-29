import { useEffect, useState, type ReactNode } from 'react';
import type { Agent, DepartmentId, OfficeConfig, ProviderId } from '../../shared/types.ts';
import { PROVIDER_LIST, PROVIDERS, defaultModelFor, modelLabel, resolveSeatProvider } from '../../shared/providers.ts';
import { post } from '../api.ts';
import { DEPARTMENTS } from '../departments.ts';
import { agentDisplayName } from '../format.ts';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';
import { Textarea } from './ui/textarea.tsx';

interface Props {
  agents: Agent[];
  config: OfficeConfig;
  initialDept?: DepartmentId;
  initialAgent?: string | null;
  onCreated?: (taskId: string) => void;
  compact?: boolean;
}

function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{label}</span>
      {children}
    </label>
  );
}

export default function Composer({ agents, config, initialDept, initialAgent, onCreated, compact }: Props) {
  const [text, setText] = useState('');
  const [dept, setDept] = useState<DepartmentId>(initialDept ?? 'engineering');
  const [agentId, setAgentId] = useState<string | null>(initialAgent ?? null);
  const [projectId, setProjectId] = useState<string>(config.projects[0]?.id ?? '');
  const [providerOverride, setProviderOverride] = useState<'' | ProviderId>('');
  const [modelOverride, setModelOverride] = useState('');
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
  const targetAgent = selectedAgent ?? members.find((a) => a.lead) ?? members[0];
  const effective = resolveSeatProvider(targetAgent, config);
  const effectiveProvider = PROVIDERS[effective.provider];
  const modelSuggestions = providerOverride ? PROVIDERS[providerOverride].models : PROVIDERS[effective.provider].models;
  const modelPlaceholder = providerOverride
    ? `Default: ${modelLabel(defaultModelFor(providerOverride))}`
    : `Seat default: ${modelLabel(effective.model)}`;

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
        ...(providerOverride ? { provider: providerOverride } : {}),
        ...(modelOverride.trim() ? { model: modelOverride.trim() } : {}),
      };
      if (when) {
        const at = new Date(when).getTime();
        if (Number.isFinite(at)) body.at = at;
      }
      const res = await post<{ task: { id: string } }>('/api/tasks', body);
      setText('');
      setWhen('');
      setProviderOverride('');
      setModelOverride('');
      onCreated?.(res.task.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="surface flex flex-col gap-3 p-3.5 sm:p-4" aria-label="Assign a task">
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Pod" className="w-[8.75rem]">
          <select
            className="select-field"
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
        </Field>
        <Field label="Seat" className="w-[11.5rem]">
          <select className="select-field" value={selectedAgent?.id ?? ''} onChange={(e) => setAgentId(e.target.value || null)} aria-label="Seat" disabled={team}>
            <option value="">Lead (auto)</option>
            {members
              .filter((a) => !a.lead)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {agentDisplayName(a.name)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Provider" className="w-[10rem]">
          <select
            className="select-field"
            value={providerOverride}
            onChange={(e) => {
              setProviderOverride(e.target.value as '' | ProviderId);
              setModelOverride('');
            }}
            aria-label="Provider override"
            title="Override the seat/office provider for this task"
          >
            <option value="">Seat default ({effectiveProvider.shortLabel})</option>
            {PROVIDER_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Model" className="w-[12rem]">
          <Input
            list="composer-models"
            value={modelOverride}
            onChange={(e) => setModelOverride(e.target.value)}
            placeholder={modelPlaceholder}
            aria-label="Model override"
            title="Leave empty to use the selected provider's default model"
            className="h-9 bg-input/30 font-mono text-base sm:h-8 sm:text-xs"
          />
          <datalist id="composer-models">
            {modelSuggestions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <Field label="Project" className="w-[12rem]">
          <select className="select-field" value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
            {config.projects.length === 0 && <option value="">No project configured</option>}
            {config.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Schedule" className="w-[12.2rem]">
          <Input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            aria-label="Schedule for later"
            title="Leave empty to run now"
            className="h-9 bg-input/30 font-mono text-base sm:h-8 sm:text-xs"
          />
        </Field>
        <label
          className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-input bg-input/20 px-2.5 text-xs text-foreground/85 transition-colors hover:bg-input/40 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
          title={`Run the pod lead and up to ${config.teams.max - 1} specialists`}
        >
          <input
            type="checkbox"
            className="size-3.5 accent-[#e08a63]"
            checked={team}
            onChange={(e) => setTeam(e.target.checked)}
            disabled={!config.teams.enabled}
          />
          Team run
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        Runs on{' '}
        <span className="font-medium text-foreground/85">
          {providerOverride ? PROVIDERS[providerOverride].label : effectiveProvider.label}
        </span>
        {' · '}
        <span className="font-mono text-foreground/85">
          {modelOverride.trim()
            ? modelOverride.trim()
            : modelLabel(providerOverride ? defaultModelFor(providerOverride) : effective.model)}
        </span>
        {!providerOverride && !modelOverride.trim() ? ' (seat default)' : ''}
      </p>

      <div className="grid items-end gap-2.5 md:grid-cols-[minmax(0,1fr)_auto]">
        <Textarea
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
          aria-label="Task description"
          className="max-h-[40svh] min-h-[4.5rem] resize-y overscroll-contain bg-black/20 text-base leading-relaxed sm:text-[0.85rem]"
        />
        <Button
          onClick={() => void submit()}
          disabled={busy || !text.trim()}
          className="h-10 w-full gap-2 px-4 text-[0.82rem] md:w-auto md:min-w-[8.5rem]"
        >
          <Icon name="send" size={14} />
          {busy ? 'Assigning…' : 'Assign task'}
        </Button>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
