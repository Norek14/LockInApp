import { createContext, use } from 'react';
import type { DomainError } from '../../domain/shared/domain-error';

export type ToastKind = 'error' | 'success' | 'info';

export interface ToastAction {
  readonly label: string;
  readonly onClick: () => void;
}

export interface ToastOptions {
  /** Przycisk w powiadomieniu, np. „Cofnij” (US-5.3); kliknięcie zamyka powiadomienie. */
  readonly action?: ToastAction;
  readonly durationMs?: number;
}

export interface Toast {
  readonly id: number;
  readonly kind: ToastKind;
  readonly message: string;
  readonly action?: ToastAction;
}

export interface ToastApi {
  show(message: string, kind?: ToastKind, options?: ToastOptions): void;
  /** Błąd biznesowy z `Result` — pokazuje jego komunikat. */
  showError(error: DomainError): void;
  dismiss(id: number): void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = use(ToastContext);
  if (!api) throw new Error('useToast wymaga <ToastProvider> w drzewie komponentów');
  return api;
}
