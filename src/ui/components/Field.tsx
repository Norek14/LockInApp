import { useId, type ReactNode } from 'react';

export interface FieldControlProps {
  readonly id: string;
  readonly 'aria-invalid': boolean;
  readonly 'aria-describedby'?: string;
}

interface FieldProps {
  readonly label: string;
  readonly error: string | undefined;
  /** Podpowiedź pod polem (zastępuje ją komunikat błędu). */
  readonly hint?: string;
  /** Kontrolka dostaje id i atrybuty ARIA powiązane z etykietą i błędem. */
  readonly children: (props: FieldControlProps) => ReactNode;
}

/** Pole formularza: etykieta, kontrolka i błąd/podpowiedź powiązane przez ARIA. */
export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        ...(message !== undefined && { 'aria-describedby': messageId }),
      })}
      {message !== undefined && (
        <p
          id={messageId}
          className={
            error !== undefined
              ? 'text-sm text-red-600 dark:text-red-400'
              : 'text-xs text-neutral-500'
          }
        >
          {message}
        </p>
      )}
    </div>
  );
}
