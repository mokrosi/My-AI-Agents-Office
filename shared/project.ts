export const DEFAULT_BRANCH_ERROR = 'Default branch must be a single branch name like main or develop.';

export type DefaultBranchResult = { ok: true; value: string | undefined } | { ok: false; error: string };

/** Trims and validates an optional project default branch. Empty clears the setting. */
export function normalizeDefaultBranch(input: unknown): DefaultBranchResult {
  if (input === undefined || input === null || input === '') return { ok: true, value: undefined };
  if (typeof input !== 'string') return { ok: false, error: 'Default branch must be a branch name.' };
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > 160 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: DEFAULT_BRANCH_ERROR };
  }
  return { ok: true, value: trimmed };
}
