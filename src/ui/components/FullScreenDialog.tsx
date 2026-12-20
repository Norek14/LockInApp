import { X } from 'lucide-react';
import { useEffect, useId, type ReactNode } from 'react';

interface FullScreenDialogProps {
  readonly title: string;
  /** Zamknięcie: krzyżyk w nagłówku i klawisz Escape. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Pełnoekranowe okno na telefonie (wybór składnika, przepisu…), nad paskiem zakładek. */
export function FullScreenDialog({ title, onClose, children }: FullScreenDialogProps) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-30 flex flex-col bg-neutral-50 dark:bg-neutral-950"
    >
      <header className="flex items-center gap-1 border-b border-neutral-200 px-4 pt-[env(safe-area-inset-top)] dark:border-neutral-800">
        <h2 id={titleId} className="flex-1 py-3 text-xl font-bold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Zamknij"
          onClick={onClose}
          className="-mr-2 flex size-11 items-center justify-center text-neutral-600 dark:text-neutral-400"
        >
          <X aria-hidden="true" className="size-6" />
        </button>
      </header>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}
