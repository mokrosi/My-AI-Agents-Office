import { useState } from 'react';
import type { OfficeConfig, ProviderStatus } from '../../shared/types.ts';
import { PROVIDER_LIST, modelLabel } from '../../shared/providers.ts';
import { post } from '../api.ts';
import Icon from './Icon.tsx';
import { ProviderMark } from './ProviderBadge.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';

interface Props {
  providers: ProviderStatus[];
  config: OfficeConfig;
}

export default function ProvidersPanel({ providers, config }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<string | null>(null);
  const recheck = async (): Promise<void> => {
    if (checking || busy) return;
    setChecking(true);
    setError(null);
    setChecked(null);
    try {
      const res = await post<{ providers: ProviderStatus[] }>('/api/providers/recheck');
      const available = res.providers.filter((p) => p.available).length;
      setChecked(`${available} of ${res.providers.length} CLIs available.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };
  const chooseDefault = async (id: string): Promise<void> => {
    const def = PROVIDER_LIST.find((p) => p.id === id);
    if (!def || busy) return;
    setBusy(id);
    setError(null);
    setSaved(null);
    try {
      await post('/api/providers/default', { provider: id, model: def.defaultModel });
      setSaved(def.label);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Availability is checked from your PATH on server start or when you re-check.
        </p>
        <Button
          size="sm"
          variant="outline"
          disabled={checking || busy !== null}
          onClick={() => void recheck()}
          aria-busy={checking || undefined}
          className="h-8 gap-1.5 text-xs"
        >
          <Icon name="reset" size={13} />
          {checking ? 'Checking…' : 'Re-check CLIs'}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div role="status" aria-live="polite">
        {saved && !error && (
          <Alert variant="success">
            <AlertDescription>{saved} is now the office default provider.</AlertDescription>
          </Alert>
        )}
        {checked && !error && !saved && (
          <p className="text-xs text-muted-foreground">{checked}</p>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {PROVIDER_LIST.map((def) => {
          const status = providers.find((p) => p.id === def.id);
          const available = status?.available === true;
          const isDefault = config.provider === def.id;
          return (
            <article
              key={def.id}
              className={`flex flex-col gap-3 rounded-xl border bg-card p-4 ${isDefault ? 'border-primary/40 bg-primary/[0.04]' : 'border-border'}`}
              data-default={isDefault || undefined}
            >
              <div className="flex items-start gap-3">
                <ProviderMark provider={def.id} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-[0.9rem] font-semibold tracking-tight text-foreground">{def.label}</h2>
                    {isDefault && (
                      <Badge variant="info-light" size="sm" radius="full">
                        Office default
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/85">{def.character}</span>
                    <span aria-hidden>·</span>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.72rem] text-foreground/85">{def.command}</code>
                  </div>
                </div>
                <Badge variant={available ? 'success-light' : 'warning-light'} size="sm" radius="full" className="shrink-0">
                  <span className="status-dot !h-1.5 !w-1.5" data-status={available ? 'working' : 'waiting'} />
                  {available ? 'available' : 'not installed'}
                </Badge>
              </div>

              <p className="text-[0.8rem] leading-relaxed text-foreground/85">{def.tagline}</p>

              <dl className="grid gap-1 text-xs text-muted-foreground">
                {available && status?.version && (
                  <div className="flex items-start justify-between gap-2">
                    <dt>Version</dt>
                    <dd className="max-w-[70%] truncate text-right font-mono text-foreground/85" title={status.version}>
                      {status.version}
                    </dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-2">
                  <dt>Default model</dt>
                  <dd className="font-mono text-foreground/85">{modelLabel(def.defaultModel)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-1.5">
                {def.models.map((m) => (
                  <span key={m} className="chip">
                    {m}
                  </span>
                ))}
              </div>

              <p className="rounded-md border border-dashed border-border px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground/80">Login:</span> {def.loginHint}
              </p>

              <div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!available || busy !== null}
                  onClick={() => void chooseDefault(def.id)}
                  aria-busy={busy === def.id || undefined}
                  title={
                    available
                      ? isDefault
                        ? `Restore ${def.label}’s default model as the office default`
                        : `Use ${def.label} as the office default provider`
                      : `${def.command} is not installed`
                  }
                  className="h-8 text-xs"
                >
                  {busy === def.id ? 'Saving…' : isDefault ? 'Restore default model' : 'Set as office default'}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
