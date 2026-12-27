import type { LiveSession } from '../../shared/types.ts';
import { timeAgo } from '../api.ts';

interface Props {
  sessions: LiveSession[];
  hooksInstalled: boolean;
  now: number;
}

export default function LivePanel({ sessions, hooksInstalled, now }: Props) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Live sessions</h2>
        <span className="muted">Claude Code terminals and office runs tracked in real time</span>
      </div>
      {!hooksInstalled && (
        <div className="approval-box">
          Terminal hooks are not installed yet. Run <code>npm run hooks:install</code> and restart your Claude Code sessions to see them here. Office-launched runs
          appear either way.
        </div>
      )}
      {sessions.length === 0 && <div className="empty">No live Claude Code sessions right now.</div>}
      <div className="live-grid">
        {sessions.map((s) => (
          <div key={s.sessionId} className={`live-card live-${s.status}`}>
            <div className="live-top">
              <strong>{s.project}</strong>
              <span className={`status-pill status-${s.status === 'ended' ? 'idle' : s.status === 'working' ? 'working' : s.status === 'waiting' ? 'waiting' : 'idle'}`}>
                {s.status}
              </span>
            </div>
            <div className="muted small">
              {s.source === 'office' ? 'office run' : 'terminal session'}
              {s.model ? ` · ${s.model}` : ''} · {timeAgo(s.updatedAt, now)}
            </div>
            {s.lastPrompt && <div className="live-prompt">“{s.lastPrompt}”</div>}
            {s.currentTool && <div className="live-tool">Using {s.currentTool}…</div>}
            {s.toolsUsed.length > 0 && (
              <div className="live-tools">
                {s.toolsUsed
                  .slice(-8)
                  .reverse()
                  .map((t, i) => (
                    <span key={i} className={`tool-chip ${t.ok ? '' : 'tool-fail'}`}>
                      {t.name}
                    </span>
                  ))}
              </div>
            )}
            <div className="muted tiny mono">{s.cwd}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
