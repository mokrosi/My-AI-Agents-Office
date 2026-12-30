import type { ProviderId, ProviderStatus } from '../shared/types.ts';

/** Returns availability when the server reported it, otherwise undefined (older servers). */
export function providerAvailable(providers: ProviderStatus[] | undefined, id: ProviderId): boolean | undefined {
  return providers?.find((p) => p.id === id)?.available;
}

/** Option label that flags a CLI missing from PATH without hiding it. */
export function providerOptionLabel(label: string, available: boolean | undefined): string {
  return available === false ? `${label} — not installed` : label;
}
