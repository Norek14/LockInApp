import { X } from 'lucide-react';

interface UpdateBannerProps {
  readonly onUpdate: () => void;
  readonly onDismiss: () => void;
}

export function UpdateBanner({ onUpdate, onDismiss }: UpdateBannerProps) {
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]"
    >
      <div className="flex w-full max-w-md items-center gap-2 rounded-xl bg-neutral-900 py-1 pl-4 text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900">
        <p className="flex-1 text-sm font-medium">Dostępna aktualizacja</p>
        <button
          type="button"
          onClick={onUpdate}
          className="min-h-11 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white active:bg-emerald-700"
        >
          Odśwież
        </button>
        <button
          type="button"
          aria-label="Później"
          onClick={onDismiss}
          className="flex size-11 shrink-0 items-center justify-center"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}
