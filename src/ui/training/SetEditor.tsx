import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { MAX_REPS, MAX_WEIGHT } from '../../application/training/exercise-form';
import type { SetValues } from '../../application/training/workout';
import { kilogramsText, parseKilograms } from '../../domain/weight';

interface SetEditorProps {
  readonly initial: SetValues;
  /** Skok ciężaru w gramach. */
  readonly weightStep: number;
  readonly submitLabel: string;
  readonly onSubmit: (values: SetValues) => Promise<void>;
}

const parseReps = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : undefined);

/** Ciężar i powtórzenia z dużymi ±; wpisywanie z klawiatury jest opcjonalne. */
export function SetEditor({ initial, weightStep, submitLabel, onSubmit }: SetEditorProps) {
  const [weightText, setWeightText] = useState(kilogramsText(initial.weight));
  const [repsText, setRepsText] = useState(String(initial.reps));
  const [busy, setBusy] = useState(false);
  const weight = parseKilograms(weightText);
  const reps = parseReps(repsText);

  const submit = async () => {
    if (weight === undefined || reps === undefined) return;
    setBusy(true);
    await onSubmit({ weight, reps });
    setBusy(false);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3"
    >
      <NumberRow
        label="Ciężar (kg)"
        text={weightText}
        onText={setWeightText}
        inputMode="decimal"
        valid={weight !== undefined}
        onStep={(direction) => {
          const next = (weight ?? 0) + direction * weightStep;
          setWeightText(kilogramsText(Math.min(MAX_WEIGHT, Math.max(0, next))));
        }}
      />
      <NumberRow
        label="Powtórzenia"
        text={repsText}
        onText={setRepsText}
        inputMode="numeric"
        valid={reps !== undefined}
        onStep={(direction) => {
          setRepsText(String(Math.min(MAX_REPS, Math.max(1, (reps ?? 0) + direction))));
        }}
      />
      <button
        type="submit"
        disabled={busy || weight === undefined || reps === undefined}
        className="min-h-14 rounded-xl bg-emerald-600 text-lg font-semibold text-white active:bg-emerald-700 disabled:opacity-60"
      >
        {submitLabel}
      </button>
    </form>
  );
}

function NumberRow({
  label,
  text,
  onText,
  inputMode,
  valid,
  onStep,
}: {
  readonly label: string;
  readonly text: string;
  readonly onText: (text: string) => void;
  readonly inputMode: 'decimal' | 'numeric';
  readonly valid: boolean;
  readonly onStep: (direction: 1 | -1) => void;
}) {
  const id = useId();
  const button =
    'flex size-14 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-emerald-700 active:bg-neutral-200 dark:bg-neutral-800 dark:text-emerald-400';
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-center text-sm text-neutral-600 dark:text-neutral-400">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Mniej – ${label}`}
          onClick={() => {
            onStep(-1);
          }}
          className={button}
        >
          <Minus aria-hidden="true" className="size-6" />
        </button>
        <input
          id={id}
          value={text}
          onChange={(e) => {
            onText(e.target.value);
          }}
          onFocus={(e) => {
            e.target.select();
          }}
          inputMode={inputMode}
          aria-invalid={!valid}
          autoComplete="off"
          enterKeyHint="done"
          className="min-h-14 w-full min-w-0 rounded-xl border border-neutral-300 bg-white text-center text-2xl font-bold tabular-nums aria-invalid:border-red-500 dark:border-neutral-700 dark:bg-neutral-950"
        />
        <button
          type="button"
          aria-label={`Więcej – ${label}`}
          onClick={() => {
            onStep(1);
          }}
          className={button}
        >
          <Plus aria-hidden="true" className="size-6" />
        </button>
      </div>
    </div>
  );
}
