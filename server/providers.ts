import { spawnSync } from 'node:child_process';
import type { ProviderId, ProviderStatus } from '../shared/types.ts';
import { PROVIDER_IDS, PROVIDERS } from '../shared/providers.ts';

const PROBE_TIMEOUT_MS = 3000;

function firstVersionLine(output: string): string | undefined {
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    if (line) return line.slice(0, 120);
  }
  return undefined;
}

/** Probes one provider command with `--version`. Never reads or prints credentials. */
export function probeProvider(id: ProviderId, options: { env?: NodeJS.ProcessEnv; commands?: Partial<Record<ProviderId, string>> } = {}): ProviderStatus {
  const command = options.commands?.[id] ?? PROVIDERS[id].command;
  const res = spawnSync(command, ['--version'], {
    encoding: 'utf8',
    timeout: PROBE_TIMEOUT_MS,
    env: options.env ?? process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const err = res.error as NodeJS.ErrnoException | undefined;
  if (err) return { id, command, available: false };
  if (res.status !== 0) return { id, command, available: false };
  const output = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  const version = firstVersionLine(output);
  return { id, command, available: true, ...(version ? { version } : {}) };
}

export function probeProviders(options: { env?: NodeJS.ProcessEnv; commands?: Partial<Record<ProviderId, string>> } = {}): ProviderStatus[] {
  return PROVIDER_IDS.map((id) => probeProvider(id, options));
}
