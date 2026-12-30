export interface FieldErrorProps {
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

/** Wires a form field to its error message when it is the invalid field, and optionally a hint. */
export function fieldErrorProps(
  field: string,
  invalidField: string | null,
  errorId: string | null | undefined,
  hintId?: string,
): FieldErrorProps {
  const invalid = invalidField === field;
  const ids = [invalid && errorId ? errorId : null, hintId ?? null].filter(Boolean).join(' ');
  return {
    ...(invalid ? { 'aria-invalid': true } : {}),
    ...(ids ? { 'aria-describedby': ids } : {}),
  };
}
