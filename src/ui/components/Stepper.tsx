import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (next: number) => void;
  /** Nazwa grupy dla czytnika ekranu, np. „Liczba porcji”. */
  readonly label: string;
  readonly decrementLabel: string;
  readonly incrementLabel: string;
  /** Tekst wartości, np. „4 porcje”. */
  readonly format?: (value: number) => string;
  readonly disabled?: boolean;
}

/** −/+ z wartością pośrodku; przyciski 44 px pod kciuk. */
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  decrementLabel,
  incrementLabel,
  format = String,
  disabled = false,
}: StepperProps) {
  const button =
    'flex size-11 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-emerald-700 disabled:text-neutral-300 dark:border-neutral-700 dark:text-emerald-400 dark:disabled:text-neutral-700';
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <button
        type="button"
        aria-label={decrementLabel}
        disabled={disabled || value <= min}
        onClick={() => {
          onChange(value - 1);
        }}
        className={button}
      >
        <Minus aria-hidden="true" className="size-5" />
      </button>
      <output aria-live="polite" className="min-w-20 text-center font-semibold tabular-nums">
        {format(value)}
      </output>
      <button
        type="button"
        aria-label={incrementLabel}
        disabled={disabled || value >= max}
        onClick={() => {
          onChange(value + 1);
        }}
        className={button}
      >
        <Plus aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
