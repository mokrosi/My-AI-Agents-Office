import type { ProviderId } from '../../shared/types.ts';
import { PROVIDERS, modelLabel } from '../../shared/providers.ts';
import { cn } from '../lib/utils.ts';

type MarkSize = 'sm' | 'md' | 'lg';

const MARK_SIZE: Record<MarkSize, string> = {
  sm: 'size-2',
  md: 'size-2.5',
  lg: 'size-10 rounded-xl text-[0.7rem]',
};

/** Distinct geometric mark per provider character — keeps badges consistent without letter glyphs. */
function ProviderGlyph({ id, large }: { id: ProviderId; large?: boolean }) {
  const stroke = large ? 1.6 : 1.8;
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: stroke,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    focusable: false as const,
    className: large ? 'size-5' : 'size-full',
  };
  switch (id) {
    case 'claude':
      return (
        <svg {...common}>
          <path d="M7.5 16.5c0-4.2 2-7.5 4.5-7.5s4.5 3.3 4.5 7.5" />
          <circle cx="12" cy="8" r="2.4" />
          <path d="M9.2 19.2h5.6" />
        </svg>
      );
    case 'codex':
      return (
        <svg {...common}>
          <path d="M6 16.5h12l-1.4-4.2H7.4L6 16.5Z" />
          <path d="M8.2 12.3V8.8l3.8-3.3 3.8 3.3v3.5" />
          <path d="M9.5 16.5v2.2h5V16.5" />
        </svg>
      );
    case 'opencode':
      return (
        <svg {...common}>
          <path d="M6.5 14.5a5.5 5.5 0 0 1 11 0" />
          <path d="M8 14.5v3.2a4 4 0 0 0 8 0v-3.2" />
          <circle cx="12" cy="10.2" r="1.5" />
        </svg>
      );
    case 'cursor':
      return (
        <svg {...common}>
          <path d="M7 5.5l10 6.2-4.4 1.2-1.2 4.4L7 5.5Z" />
        </svg>
      );
    case 'agy':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="6.2" />
          <circle cx="12" cy="12" r="2.1" />
          <path d="M12 5.8V4.2" />
          <path d="M12 19.8v-1.6" />
          <path d="M5.8 12H4.2" />
          <path d="M19.8 12h-1.6" />
        </svg>
      );
  }
}

interface MarkProps {
  provider: ProviderId;
  size?: MarkSize;
  className?: string;
}

/** Colour swatch / glyph used next to provider labels across the office UI. */
export function ProviderMark({ provider, size = 'sm', className }: MarkProps) {
  const def = PROVIDERS[provider] ?? PROVIDERS.claude;
  const large = size === 'lg';
  return (
    <span
      className={cn(
        'provider-mark inline-flex flex-none items-center justify-center',
        MARK_SIZE[size],
        large ? 'border border-white/10' : 'rounded-full',
        className,
      )}
      style={
        large
          ? { background: `${def.color}22`, color: def.color, boxShadow: `inset 0 0 0 1px ${def.color}55` }
          : { background: def.color }
      }
      title={def.label}
      aria-hidden
    >
      {large ? <ProviderGlyph id={def.id} large /> : null}
    </span>
  );
}

interface BadgeProps {
  provider: ProviderId;
  model?: string;
  /** Prefer shortLabel in dense rows; full label in inspector/detail. */
  compact?: boolean;
  showCharacter?: boolean;
  className?: string;
}

/** Provider label with optional model — shared by Team, Live, Tasks, Inspector, Floor guide. */
export function ProviderBadge({ provider, model, compact = true, showCharacter = false, className }: BadgeProps) {
  const def = PROVIDERS[provider] ?? PROVIDERS.claude;
  const name = compact ? def.shortLabel : def.label;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground', className)}>
      <ProviderMark provider={def.id} size="sm" />
      <span className="font-medium text-foreground/85">
        {name}
        {showCharacter ? ` · ${def.character}` : ''}
      </span>
      {model !== undefined && (
        <>
          <span aria-hidden>·</span>
          <span className="truncate font-mono">{modelLabel(model)}</span>
        </>
      )}
    </span>
  );
}
