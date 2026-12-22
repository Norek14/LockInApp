import { CircleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isDomainError } from '../../domain/shared/domain-error';
import { ToastContext, type Toast, type ToastApi } from './toast-context';

export const TOAST_DURATION_MS = 4000;
/** Czas na „Cofnij” po zaksięgowaniu operacji (US-5.3). */
export const UNDO_DURATION_MS = 10_000;
/** Krótkie potwierdzenie, które nie może zasłaniać ekranu (np. po „Ugotowałem” w planie). */
export const BRIEF_TOAST_MS = 1000;
const MAX_TOASTS = 3;
export const UNEXPECTED_ERROR_MESSAGE = 'Nieoczekiwany błąd. Spróbuj ponownie.';

const kindStyles: Record<Toast['kind'], string> = {
  error: 'bg-red-600 text-white',
  success: 'bg-emerald-600 text-white',
  info: 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-neutral-900',
};

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const show = useCallback<ToastApi['show']>(
    (message, kind = 'info', options = {}) => {
      const id = ++nextId.current;
      const toast: Toast = {
        id,
        kind,
        message,
        ...(options.action && { action: options.action }),
      };
      setToasts((current) => [...current, toast].slice(-MAX_TOASTS));
      timers.current.set(
        id,
        setTimeout(() => {
          dismiss(id);
        }, options.durationMs ?? TOAST_DURATION_MS),
      );
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      showError: (error) => {
        show(error.message, 'error');
      },
      dismiss,
    }),
    [show, dismiss],
  );

  // Błędy z handlerów i async (których Error Boundary nie łapie) nie mogą przejść bez śladu.
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      console.error(reason);
      show(isDomainError(reason) ? reason.message : UNEXPECTED_ERROR_MESSAGE, 'error');
    };
    const pending = timers.current;
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('unhandledrejection', onRejection);
      pending.forEach(clearTimeout);
    };
  }, [show]);

  return (
    <ToastContext value={api}>
      {children}
      {/* Nad paskiem zakładek (3,5 rem + ramka), nie u góry — tam toast zasłaniałby „Wróć” i „+”. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl py-1 pl-4 shadow-lg ${kindStyles[toast.kind]}`}
          >
            {toast.kind === 'error' && (
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
            )}
            <p className="flex-1 py-2 text-sm">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  dismiss(toast.id);
                  toast.action?.onClick();
                }}
                className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold uppercase underline-offset-2 active:underline"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Zamknij powiadomienie"
              onClick={() => {
                dismiss(toast.id);
              }}
              className="flex size-11 shrink-0 items-center justify-center"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
