export interface SubmitGuard {
  /** Returns true and locks when no submission is in flight; false when one already is. */
  tryAcquire(): boolean;
  release(): void;
}

/** Synchronous lock for event handlers: React state updates are too late to stop a second keydown. */
export function createSubmitGuard(): SubmitGuard {
  let locked = false;
  return {
    tryAcquire(): boolean {
      if (locked) return false;
      locked = true;
      return true;
    },
    release(): void {
      locked = false;
    },
  };
}
