import type { LiveSession } from '../../shared/types.ts';
import { timeAgo } from '../api.ts';
import { PROVIDERS } from '../../shared/providers.ts';
import { statusBadgeVariant, statusLabel } from '../format.ts';
import { Alert, AlertDescription, AlertTitle } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';

interface Props {
  sessions: LiveSession[];
  hooksInstalled: boolean;
  now: number;
}

export default function LivePanel({ sessions, hooksInstalled, now }: Props) {
  return (
    <div className="surface flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Live sessions</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Claude Code terminals and office runs from every linked provider tracked in real time.</p>
        </div>
        <Badge variant={sessions.length > 0 ? 'info-light' : 'outline'} radius="full" size="lg">
          {sessions.length} session{sessions.length === 1 ? '' : 's'}
        </Badge>
      </div>
      {!hooksInstalled && (
        <Alert variant="warning">
          <AlertTitle>Terminal hooks are not installed</AlertTitle>
          <AlertDescription className="mt-1 block">
            Run <code className="rounded bg-black/30 px-1 py-0.5 text-xs">npm run hooks:install</code> and restart your Claude Code sessions to see them here. Office-launched runs appear either way.
          </AlertDescription>
        </Alert>
      )}
      {sessions.length === 0 && (
        <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          No live sessions right now.
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {sessions.map((s) => (
          <article key={s.sessionId} className="flex flex-col gap-2 rounded-xl border border-border/80 bg-white/[0.02] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[0.85rem] font-medium text-foreground">{s.project}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span>{s.source === 'office' ? 'office run' : 'terminal session'}</span>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block size-2 rounded-full"
                      style={{ background: PROVIDERS[s.provider ?? 'claude'].color }}
                      aria-hidden
                    />
                    {PROVIDERS[s.provider ?? 'claude'].shortLabel}
                  </span>
                  {s.model ? (
                    <>
                      <span aria-hidden>·</span>
                      <span className="font-mono">{s.model}</span>
                    </>
                  ) : null}
                  <span aria-hidden>·</span>
                  <span>{timeAgo(s.updatedAt, now)}</span>
                </div>
              </div>
              <Badge variant={statusBadgeVariant(s.status)} radius="full" size="sm" className="shrink-0">
                <span className="status-dot !h-1.5 !w-1.5" data-status={s.status === 'waiting' ? 'waiting' : s.status === 'working' ? 'working' : 'idle'} />
                {statusLabel(s.status)}
              </Badge>
            </div>
            {s.lastPrompt && <p className="border-l-2 border-primary/40 pl-2.5 text-[0.78rem] leading-relaxed text-foreground/85 italic">“{s.lastPrompt}”</p>}
            {s.currentTool && (
              <div className="text-xs text-info-foreground">
                Using <span className="font-mono">{s.currentTool}</span>…
              </div>
            )}
            {s.toolsUsed.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {s.toolsUsed
                  .slice(-8)
                  .reverse()
                  .map((t, i) => (
                    <span key={i} className="chip" data-fail={!t.ok}>
                      {t.name}
                    </span>
                  ))}
              </div>
            )}
            <div className="truncate font-mono text-xs text-muted-foreground/80" title={s.cwd}>
              {s.cwd}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
