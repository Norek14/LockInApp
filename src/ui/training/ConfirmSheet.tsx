import { useState } from 'react';
import { BottomSheet } from '../components/BottomSheet';

/** Pytanie przed zakończeniem albo usunięciem treningu. */
export function ConfirmSheet({
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
}: {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <BottomSheet title={title} description={description} onClose={onClose}>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onConfirm();
          }}
          className="min-h-12 rounded-xl bg-neutral-800 font-semibold text-white disabled:opacity-60 dark:bg-neutral-200 dark:text-neutral-900"
        >
          {confirmLabel}
        </button>
        <button type="button" onClick={onClose} className="min-h-12 font-semibold">
          {cancelLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
