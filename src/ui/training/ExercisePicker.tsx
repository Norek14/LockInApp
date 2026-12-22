import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import {
  EMPTY_EXERCISE_FORM,
  type ExerciseFormValues,
} from '../../application/training/exercise-form';
import { saveExercise } from '../../application/training/save-exercise';
import type { Exercise, Id } from '../../domain/model';
import { filterExercises } from '../../domain/training';
import { FullScreenDialog } from '../components/FullScreenDialog';
import { SearchField } from '../components/SearchField';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ExerciseForm } from './ExerciseForm';
import { MUSCLE_LABELS } from './labels';

interface ExercisePickerProps {
  /** Aktywne ćwiczenia katalogu. */
  readonly exercises: readonly Exercise[];
  /** Ćwiczenia już w treningu — nie da się ich wybrać drugi raz. */
  readonly selected: ReadonlySet<Id>;
  readonly onPick: (exercise: Exercise) => void;
  readonly onClose: () => void;
}

/** Wybór ćwiczenia z katalogu albo dodanie nowego bez wychodzenia z planu i treningu. */
export function ExercisePicker({ exercises, selected, onPick, onClose }: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const services = useServices();
  const toast = useToast();
  const visible = filterExercises(exercises, { query });

  const create = async (values: ExerciseFormValues) => {
    const result = await saveExercise(services, { values });
    if (result.ok) onPick(result.value);
    else toast.showError(result.error);
  };

  if (creating) {
    return (
      <FullScreenDialog
        title="Nowe ćwiczenie"
        onClose={() => {
          setCreating(false);
        }}
      >
        <ExerciseForm
          defaultValues={{ ...EMPTY_EXERCISE_FORM, name: query.trim() }}
          withStartResult
          onSubmit={create}
        />
      </FullScreenDialog>
    );
  }
  return (
    <FullScreenDialog title="Wybierz ćwiczenie" onClose={onClose}>
      <SearchField value={query} onChange={setQuery} label="Szukaj ćwiczenia" />
      <button
        type="button"
        onClick={() => {
          setCreating(true);
        }}
        className="flex min-h-11 items-center gap-2 self-start font-semibold text-emerald-700 dark:text-emerald-400"
      >
        <Plus aria-hidden="true" className="size-5" />
        Dodaj nowe ćwiczenie
      </button>
      {visible.length === 0 ? (
        <p className="py-6 text-center text-neutral-600 dark:text-neutral-400">
          {exercises.length === 0
            ? 'Katalog jest pusty — dodaj pierwsze ćwiczenie.'
            : 'Brak ćwiczeń pasujących do wyszukiwania.'}
        </p>
      ) : (
        <ul
          aria-label="Ćwiczenia do wyboru"
          className="divide-y divide-neutral-100 overflow-hidden rounded-2xl bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900"
        >
          {visible.map((exercise) => {
            const added = selected.has(exercise.id);
            return (
              <li key={exercise.id}>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => {
                    onPick(exercise);
                  }}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-neutral-100 disabled:opacity-60 dark:active:bg-neutral-800"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{exercise.name}</span>
                    <span className="text-sm text-neutral-500">
                      {MUSCLE_LABELS[exercise.muscle]}
                    </span>
                  </span>
                  {added && (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
                      <Check aria-hidden="true" className="size-4" />W treningu
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </FullScreenDialog>
  );
}
