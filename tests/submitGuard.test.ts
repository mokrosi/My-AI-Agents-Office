import { describe, expect, it } from 'vitest';
import { createSubmitGuard } from '../src/submitGuard.ts';

describe('submit guard', () => {
  it('blocks a second submission until the first releases', () => {
    const guard = createSubmitGuard();
    expect(guard.tryAcquire()).toBe(true);
    expect(guard.tryAcquire()).toBe(false);
    guard.release();
    expect(guard.tryAcquire()).toBe(true);
  });
});
