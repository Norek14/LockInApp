import { useLiveQuery } from 'dexie-react-hooks';
import type { MacroTargets } from '../../domain/model';
import { DEFAULT_MACRO_TARGETS, DEFAULT_MEALS_PER_DAY } from '../../domain/plan-balance';
import { useServices } from '../services/services-context';

export interface PlanTargets {
  readonly targets: MacroTargets;
  readonly mealsPerDay: number;
}

const DEFAULTS: PlanTargets = {
  targets: DEFAULT_MACRO_TARGETS,
  mealsPerDay: DEFAULT_MEALS_PER_DAY,
};

/** Cele dzienne z ustawień (US-6.3); bez zapisanych — wartości domyślne z backlogu. */
export function usePlanTargets(): PlanTargets {
  const { settings } = useServices();
  return (
    useLiveQuery(
      async () => ({
        targets: (await settings.get('macroTargets')) ?? DEFAULT_MACRO_TARGETS,
        mealsPerDay: (await settings.get('mealsPerDay')) ?? DEFAULT_MEALS_PER_DAY,
      }),
      [settings],
    ) ?? DEFAULTS
  );
}
