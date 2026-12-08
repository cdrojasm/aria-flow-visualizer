/** Inline error under an input (e.g. fieldErrorFor(mutation.error, "name")); renders nothing without a message. */
export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" data-testid="field-error" className="text-[11px] text-red-600 mt-1">
      {message}
    </p>
  );
}
