import { useEffect, useRef, type ReactNode } from 'react';

interface ChipProps {
  readonly label: string;
  readonly active: boolean;
  readonly onClick: () => void;
  readonly count?: number;
}

/** Przełącznik filtra na przewijanym pasku; aktywny chip sam przewija się na widok. */
export function Chip({ label, active, onClick, count }: ChipProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // Aktywny filtr (np. z adresu) ma być widoczny, nawet gdy chip jest daleko na pasku.
  useEffect(() => {
    const chip = ref.current;
    if (active && chip && 'scrollIntoView' in chip) {
      chip.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }, [active]);
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap ${
        active
          ? 'border-emerald-600 bg-emerald-600 text-white'
          : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
      }`}
    >
      {label}
      {count !== undefined && (
        <span className={active ? 'text-emerald-100' : 'text-neutral-400'}>{count}</span>
      )}
    </button>
  );
}

/** Poziomo przewijany pasek chipów (wychodzi pod marginesy ekranu). */
export function ChipBar({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
    >
      {children}
    </div>
  );
}
