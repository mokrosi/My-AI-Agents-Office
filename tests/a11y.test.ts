import { describe, expect, it } from 'vitest';
import { fieldErrorProps } from '../src/a11y.ts';

describe('fieldErrorProps', () => {
  it('ties the invalid field to its error and marks it invalid', () => {
    expect(fieldErrorProps('title', 'title', 'routine-form-error')).toEqual({
      'aria-invalid': true,
      'aria-describedby': 'routine-form-error',
    });
  });

  it('leaves other fields untouched unless a hint is present', () => {
    expect(fieldErrorProps('title', 'text', 'routine-form-error')).toEqual({});
    expect(fieldErrorProps('title', 'text', 'routine-form-error', 'hint-id')).toEqual({
      'aria-describedby': 'hint-id',
    });
  });

  it('keeps a hint alongside the error message', () => {
    expect(fieldErrorProps('start', 'start', 'routine-form-error', 'routine-schedule-preview')).toEqual({
      'aria-invalid': true,
      'aria-describedby': 'routine-form-error routine-schedule-preview',
    });
  });

  it('does not reference a missing error element', () => {
    expect(fieldErrorProps('title', 'title', null)).toEqual({ 'aria-invalid': true });
  });
});
