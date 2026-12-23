import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  EMPTY_EXERCISE_FORM,
  exerciseToFormValues,
  type ExerciseFormValues,
} from '../../application/training/exercise-form';
import { saveExercise } from '../../application/training/save-exercise';
import { Screen } from '../components/Screen';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { ArchiveExerciseSection } from './ArchiveExerciseSection';
import { ExerciseForm } from './ExerciseForm';
import { exercisePath, readBack } from './paths';

/** Dodawanie (`/silownia/cwiczenia/nowe`) i edycja (`/silownia/cwiczenia/:id/edycja`) — US-10.3. */
export function ExerciseFormScreen() {
  const { id } = useParams();
  const listBack = readBack(useLocation().state);
  // Edycja wraca do ćwiczenia, a ono dalej do listy.
  const back = id === undefined ? listBack : exercisePath(id);
  const backState = id === undefined ? undefined : { back: listBack };
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  // `null` = brak ćwiczenia; `undefined` = jeszcze wczytuję.
  const existing = useLiveQuery(
    async () => (id === undefined ? null : ((await services.exercises.getById(id)) ?? null)),
    [services.exercises, id],
  );

  const submit = async (values: ExerciseFormValues) => {
    const result = await saveExercise(services, { ...(id !== undefined && { id }), values });
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show(id === undefined ? 'Dodano ćwiczenie' : 'Zapisano zmiany', 'success');
    void navigate(back, { state: backState });
  };

  const title = id === undefined ? 'Nowe ćwiczenie' : 'Edycja ćwiczenia';
  if (id !== undefined && !existing) {
    return (
      <Screen title={title} backTo={listBack}>
        {existing === undefined ? (
          <p role="status" className="py-8 text-center text-neutral-500">
            Wczytuję ćwiczenie…
          </p>
        ) : (
          <>
            <p className="py-8 text-center">Nie znaleziono ćwiczenia.</p>
            <Link to={listBack} className="block text-center font-semibold text-emerald-700">
              Wróć do listy
            </Link>
          </>
        )}
      </Screen>
    );
  }
  return (
    <Screen title={title} backTo={back} backState={backState}>
      <ExerciseForm
        key={id ?? 'new'}
        defaultValues={existing ? exerciseToFormValues(existing) : EMPTY_EXERCISE_FORM}
        withStartResult={id === undefined}
        onSubmit={submit}
      />
      {existing && existing.archivedAt === undefined && (
        <ArchiveExerciseSection exercise={existing} back={listBack} />
      )}
    </Screen>
  );
}
