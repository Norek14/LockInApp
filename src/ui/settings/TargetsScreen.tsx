import { useLocation, useNavigate } from 'react-router';
import { saveTargets } from '../../application/settings/save-targets';
import {
  targetsToFormValues,
  type TargetsFormValues,
} from '../../application/settings/targets-form';
import { Screen } from '../components/Screen';
import { readBack } from '../navigation/back-state';
import { PLAN_PATH } from '../recipes/paths';
import { DEFAULT_PLAN_TARGETS, useSavedTargets, type PlanTargets } from '../plan/usePlanTargets';
import { useServices } from '../services/services-context';
import { useToast } from '../toast/toast-context';
import { MORE_PATH } from './paths';
import { TargetsForm } from './TargetsForm';

const toFormValues = ({ targets, mealsPerDay }: PlanTargets) =>
  targetsToFormValues({ macroTargets: targets, mealsPerDay });

/** Cele dzienne (`/wiecej/cele`) — US-6.3. Otwierane z „Więcej” albo z bilansu planu. */
export function TargetsScreen() {
  const back = readBack(useLocation().state, MORE_PATH, PLAN_PATH);
  const services = useServices();
  const toast = useToast();
  const navigate = useNavigate();
  const saved = useSavedTargets();

  const submit = async (values: TargetsFormValues) => {
    const result = await saveTargets(services, values);
    if (!result.ok) {
      toast.showError(result.error);
      return;
    }
    toast.show('Zapisano cele', 'success');
    void navigate(back);
  };

  return (
    <Screen title="Cele dzienne" backTo={back}>
      {saved === undefined ? (
        <p role="status" className="py-8 text-center text-neutral-500">
          Wczytuję cele…
        </p>
      ) : (
        <TargetsForm
          defaultValues={toFormValues(saved)}
          resetValues={toFormValues(DEFAULT_PLAN_TARGETS)}
          onSubmit={submit}
        />
      )}
    </Screen>
  );
}
