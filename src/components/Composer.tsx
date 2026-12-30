import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Agent, DepartmentId, OfficeConfig, ProviderId, ProviderStatus } from '../../shared/types.ts';
import { PROVIDER_LIST, PROVIDERS, defaultModelFor, modelLabel, resolveSeatProvider } from '../../shared/providers.ts';
import { post } from '../api.ts';
import { DEPARTMENTS } from '../departments.ts';
import { agentDisplayName } from '../format.ts';
import { providerAvailable, providerOptionLabel } from '../providerStatus.ts';
import { createSubmitGuard } from '../submitGuard.ts';
import { useDraft } from '../useDraft.ts';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';
import { Textarea } from './ui/textarea.tsx';

interface Props {
  agents: Agent[];
  config: OfficeConfig;
  /** Live CLI availability from the server state. */
  providers?: ProviderStatus[];
  /** Seat selected in the office scene; the composer follows it when it changes. */
  seatId?: string | null;
  onCreated?: (taskId: string) => void;
}

interface Draft {
  text: string;
  dept: DepartmentId;
  agentId: string | null;
  projectId: string;
  provider: '' | ProviderId;
  model: string;
  team: boolean;
  when: string;
  seatSeen: string | null;
}

const EMPTY: Draft = {
  text: '',
  dept: 'engineering',
  agentId: null,
  projectId: '',
  provider: '',
  model: '',
  team: false,
  when: '',
  seatSeen: null,
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

export default function Composer({ agents, config, providers, seatId, onCreated }: Props) {
  const [draft, setDraft] = useDraft<Draft>('composer', EMPTY);
  const [moreOpen, setMoreOpen] = useState(() => Boolean(draft.provider || draft.model || draft.when || draft.team));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [whenError, setWhenError] = useState<string | null>(null);
  const [assigned, setAssigned] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const whenRef = useRef<HTMLInputElement>(null);
  // Latest draft for the async submit, so typing during a request is not overwritten.
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Locks before React re-renders, so two quick Ctrl+Enter presses create only one task.
  const submitGuard = useRef(createSubmitGuard());
  const update = (patch: Partial<Draft>): void => setDraft({ ...draftRef.current, ...patch });

  useEffect(() => {
    // Composers that are not tied to the scene leave the seat memory alone.
    if (seatId === undefined || seatId === draft.seatSeen) return;
    const seat = agents.find((a) => a.id === seatId);
    // Deselecting a seat keeps whatever the owner has chosen.
    update(seat ? { seatSeen: seatId, dept: seat.department, agentId: seat.lead ? null : seat.id } : { seatSeen: seatId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatId]);

  const projectId = config.projects.some((p) => p.id === draft.projectId) ? draft.projectId : (config.projects[0]?.id ?? '');
  const members = agents.filter((a) => a.department === draft.dept);
  const lead = members.find((a) => a.lead) ?? members[0];
  const selectedAgent = draft.team ? undefined : members.find((a) => a.id === draft.agentId);
  const seatRun = resolveSeatProvider(selectedAgent ?? lead, config);
  // Team runs use each member's own CLI, so per-task overrides do not apply.
  const provider = draft.team ? '' : draft.provider;
  const model = draft.team ? '' : draft.model.trim();
  const runProvider = provider || seatRun.provider;
  const runModel = model || modelLabel(provider ? defaultModelFor(provider) : seatRun.model);
  const runProviderUnavailable = !draft.team && providerAvailable(providers, runProvider) === false;
  const optionCount = [provider, model, draft.when, draft.team].filter(Boolean).length;

  const submit = async (): Promise<void> => {
    if (busy) return;
    setAssigned(null);
    if (!draft.text.trim()) {
      setTextError('Describe the task before assigning.');
      textareaRef.current?.focus();
      return;
    }
    let at: number | undefined;
    const half = whenRef.current?.validity.badInput;
    if (half || draft.when) {
      at = half ? Number.NaN : new Date(draft.when).getTime();
      if (!Number.isFinite(at) || at <= Date.now()) {
        setWhenError(half ? 'Finish the date and time, or clear the field.' : 'Pick a time in the future, or clear the field.');
        setMoreOpen(true);
        requestAnimationFrame(() => whenRef.current?.focus());
        return;
      }
    }
    if (!submitGuard.current.tryAcquire()) return;
    setBusy(true);
    setError(null);
    setTextError(null);
    setWhenError(null);
    try {
      const res = await post<{ task: { id: string } }>('/api/tasks', {
        text: draft.text.trim(),
        dept: draft.dept,
        team: draft.team,
        ...(selectedAgent ? { agent: selectedAgent.id } : {}),
        ...(projectId ? { projectId } : {}),
        ...(provider ? { provider } : {}),
        ...(model ? { model } : {}),
        ...(at ? { at } : {}),
      });
      update({ text: '', when: '', provider: '', model: '' });
      setAssigned(at ? 'Task scheduled.' : 'Task assigned.');
      onCreated?.(res.task.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      submitGuard.current.release();
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
      className="surface flex flex-col gap-3 p-3 sm:p-4"
      aria-label="Assign a task"
    >
      <div className="flex flex-col gap-1.5">
        <Textarea
          ref={textareaRef}
          value={draft.text}
          onChange={(e) => {
            update({ text: e.target.value });
            setAssigned(null);
            if (textError && e.target.value.trim()) setTextError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Describe a task for the team"
          title="Ctrl/⌘ Enter to assign"
          rows={2}
          aria-label="Task description"
          aria-invalid={Boolean(textError)}
          aria-describedby={textError ? 'composer-text-error' : undefined}
          className="max-h-[40svh] min-h-[4.5rem] resize-y overscroll-contain text-base leading-relaxed md:text-[0.85rem]"
        />
        {textError && (
          <p id="composer-text-error" role="alert" className="text-xs text-destructive-foreground">
            {textError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Field label="Pod">
          <select className="select-field" value={draft.dept} onChange={(e) => update({ dept: e.target.value as DepartmentId, agentId: null })}>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Seat">
          <select className="select-field" value={selectedAgent?.id ?? ''} onChange={(e) => update({ agentId: e.target.value || null })} disabled={draft.team}>
            <option value="">Pod lead</option>
            {members
              .filter((a) => !a.lead)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {agentDisplayName(a.name)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Project">
          <select className="select-field" value={projectId} onChange={(e) => update({ projectId: e.target.value })}>
            {config.projects.length === 0 && <option value="">No project yet</option>}
            {config.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {moreOpen && (
        <div id="composer-options" className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          <Field label="CLI">
            <select
              className="select-field"
              value={provider}
              onChange={(e) => update({ provider: e.target.value as '' | ProviderId, model: '' })}
              disabled={draft.team}
            >
              <option value="">
                Seat default ({PROVIDERS[seatRun.provider].shortLabel}
                {providerOptionLabel('', providerAvailable(providers, seatRun.provider))})
              </option>
              {PROVIDER_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {providerOptionLabel(p.label, providerAvailable(providers, p.id))}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Model">
            <Input
              list="composer-models"
              value={model}
              onChange={(e) => update({ model: e.target.value })}
              placeholder={modelLabel(provider ? defaultModelFor(provider) : seatRun.model)}
              disabled={draft.team}
              className="font-mono text-base md:text-xs"
            />
            <datalist id="composer-models">
              {PROVIDERS[runProvider].models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>
          <Field label="Start later">
            <Input
              ref={whenRef}
              type="datetime-local"
              value={draft.when}
              onChange={(e) => {
                update({ when: e.target.value });
                setWhenError(null);
              }}
              aria-invalid={Boolean(whenError)}
              aria-describedby={whenError ? 'composer-when-error' : undefined}
              className="font-mono text-base md:text-xs"
            />
          </Field>
          <label className="toggle-field" title={`The pod lead plus up to ${config.teams.max - 1} specialists`}>
            <input
              type="checkbox"
              className="size-3.5 accent-primary"
              checked={draft.team}
              onChange={(e) => update({ team: e.target.checked })}
              disabled={!config.teams.enabled}
            />
            Team run
          </label>
        </div>
      )}
      {whenError && (
        <p id="composer-when-error" role="alert" className="text-xs text-destructive-foreground">
          {whenError}
        </p>
      )}

      {runProviderUnavailable && (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-2.5 py-2 text-xs leading-relaxed text-warning-foreground">
          {PROVIDERS[runProvider].label} is not installed on this machine (<code className="font-mono">{PROVIDERS[runProvider].command}</code> is missing from PATH). Install it or choose another CLI in Options before assigning.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" aria-expanded={moreOpen} aria-controls="composer-options" onClick={() => setMoreOpen(!moreOpen)}>
          <Icon name={moreOpen ? 'close' : 'plus'} size={13} />
          Options
          {!moreOpen && optionCount > 0 ? <span className="tabular text-primary">({optionCount} set)</span> : null}
        </Button>
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {draft.team ? (
            'Runs as a team, each seat on its own CLI.'
          ) : (
            <>
              Runs on <span className="text-foreground">{PROVIDERS[runProvider].label}</span> · <span className="font-mono text-foreground">{runModel}</span>
            </>
          )}
        </p>
        <span role="status" aria-live="polite" className="text-xs text-success-foreground">
          {assigned}
        </span>
        <Button type="submit" disabled={busy} className="h-9 gap-2 px-4 max-sm:w-full">
          <Icon name="send" size={14} />
          {busy ? 'Assigning…' : 'Assign task'}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
