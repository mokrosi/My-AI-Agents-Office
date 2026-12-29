import { useState } from 'react';
import type { OfficeConfig, ProviderStatus } from '../../shared/types.ts';
import { PROVIDER_LIST, PROVIDERS, modelLabel } from '../../shared/providers.ts';
import { post } from '../api.ts';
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
  const defaultLabel = PROVIDERS[config.provider]?.shortLabel ?? config.provider;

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
    <div className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Linked coding-agent CLIs</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Each seat runs on one of these local CLIs. Credentials stay in each CLI’s own login; the office never stores or prints them.
          </p>
        </div>
        <Badge variant="outline" radius="full" size="lg" className="gap-1.5 font-mono text-xs text-muted-foreground">
          <ProviderMark provider={config.provider} size="sm" />
          default {defaultLabel} · {modelLabel(config.model)}
        </Badge>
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
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {PROVIDER_LIST.map((def) => {
          const status = providers.find((p) => p.id === def.id);
          const available = status?.available === true;
          const isDefault = config.provider === def.id;
          return (
            <article
              key={def.id}
              className={`flex flex-col gap-3 rounded-xl border bg-white/[0.02] p-4 ${isDefault ? 'border-primary/40 bg-primary/[0.04]' : 'border-border/80'}`}
              data-default={isDefault || undefined}
            >
              <div className="flex items-start gap-3">
                <ProviderMark provider={def.id} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-[0.9rem] font-semibold tracking-tight text-foreground">{def.label}</h3>
                    {isDefault && (
                      <Badge variant="info-light" size="sm" radius="full">
                        Office default
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/85">{def.character}</span>
                    <span aria-hidden>·</span>
                    <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[0.72rem] text-foreground/85">{def.command}</code>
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

              <p className="rounded-md border border-dashed border-border/80 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground/80">Login:</span> {def.loginHint}
              </p>

              <div>
                <Button
                  size="sm"
                  variant={isDefault ? 'outline' : 'default'}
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
