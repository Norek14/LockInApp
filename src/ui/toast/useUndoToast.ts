import { useCallback } from 'react';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { UNDO_DURATION_MS } from './ToastProvider';
import { useToast } from './toast-context';

/**
 * Komunikat sukcesu z przyciskiem „Cofnij” przez 10 s (US-5.3). Po cofnięciu — potwierdzenie
 * albo błąd domenowy. Działa także po zamknięciu panelu, z którego przyszła operacja.
 */
export function useUndoToast() {
  const toast = useToast();
  return useCallback(
    (message: string, undo: () => Promise<Result<unknown, DomainError>>, undoneMessage: string) => {
      toast.show(message, 'success', {
        durationMs: UNDO_DURATION_MS,
        action: {
          label: 'Cofnij',
          onClick: () => {
            void undo().then((result) => {
              if (result.ok) toast.show(undoneMessage, 'info');
              else toast.showError(result.error);
            });
          },
        },
      });
    },
    [toast],
  );
}
