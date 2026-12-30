export interface OfficeHashRoute<T extends string> {
  tab: T | null;
  taskId: string | null;
}

/** Parses `#tab` and deep-linkable `#tasks/<id>` hashes. */
export function parseOfficeHash<T extends string>(hash: string, tabs: readonly T[]): OfficeHashRoute<T> {
  const raw = hash.replace(/^#\/?/, '');
  const slash = raw.indexOf('/');
  const tabPart = slash === -1 ? raw : raw.slice(0, slash);
  if (!(tabs as readonly string[]).includes(tabPart)) return { tab: null, taskId: null };
  const tab = tabPart as T;
  let taskId: string | null = null;
  if (tab === 'tasks' && slash !== -1) {
    const rest = raw.slice(slash + 1);
    if (rest) {
      try {
        taskId = decodeURIComponent(rest);
      } catch {
        taskId = null;
      }
    }
  }
  return { tab, taskId };
}

export function taskHash(id: string): string {
  return `#tasks/${encodeURIComponent(id)}`;
}
