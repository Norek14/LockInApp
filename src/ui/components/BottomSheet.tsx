import { X } from 'lucide-react';
import { useEffect, useId, type ReactNode } from 'react';

interface BottomSheetProps {
  readonly title: string;
  readonly description?: string;
  /** Zamknięcie: krzyżyk, kliknięcie w tło i klawisz Escape. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Panel wysuwany od dołu (szybka akcja kciukiem), nad paskiem zakładek. */
export function BottomSheet({ title, description, onClose, children }: BottomSheetProps) {
  const titleId = useId();
  const descriptionId = useId();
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
    <div className="fixed inset-0 z-30 flex flex-col justify-end">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(description !== undefined && { 'aria-describedby': descriptionId })}
        className="relative mx-auto flex w-full max-w-xl flex-col gap-4 rounded-t-3xl bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-neutral-900"
      >
        <div className="flex items-start gap-1">
          <div className="flex flex-1 flex-col pt-2">
            <h2 id={titleId} className="text-xl font-bold">
              {title}
            </h2>
            {description !== undefined && (
              <p id={descriptionId} className="text-sm text-neutral-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Zamknij"
            onClick={onClose}
            className="-mr-2 flex size-11 items-center justify-center text-neutral-600 dark:text-neutral-400"
          >
            <X aria-hidden="true" className="size-6" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
