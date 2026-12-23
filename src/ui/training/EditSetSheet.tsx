import { deleteSet, updateSet } from '../../application/training/workout';
import type { Exercise, WorkoutSet } from '../../domain/model';
import type { DomainError } from '../../domain/shared/domain-error';
import type { Result } from '../../domain/shared/result';
import { BottomSheet } from '../components/BottomSheet';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { DEFAULT_WEIGHT_STEP, UNKNOWN_EXERCISE } from './labels';
import { SetEditor } from './SetEditor';

/** Poprawka albo usunięcie serii — w trwającym i zakończonym treningu. */
export function EditSetSheet({
  set,
  exercise,
  onClose,
}: {
  readonly set: WorkoutSet;
  readonly exercise: Exercise | undefined;
  readonly onClose: () => void;
}) {
  const services = useServices();
  const toast = useToast();
  const ref = { workoutId: set.workoutId, setId: set.id };
  const closeIfOk = (result: Result<unknown, DomainError>) => {
    if (result.ok) onClose();
    else toast.showError(result.error);
  };

  return (
    <BottomSheet
      title="Popraw serię"
      description={exercise?.name ?? UNKNOWN_EXERCISE}
      onClose={onClose}
    >
      <SetEditor
        initial={set}
        weightStep={exercise?.weightStep ?? DEFAULT_WEIGHT_STEP}
        submitLabel="Zapisz zmianę"
        onSubmit={async (values) => {
          closeIfOk(await updateSet(services, { ...ref, ...values }));
        }}
      />
      <button
        type="button"
        onClick={() => void deleteSet(services, ref).then(closeIfOk)}
        className="min-h-12 font-semibold text-red-600 dark:text-red-400"
      >
        Usuń serię
      </button>
    </BottomSheet>
  );
}
