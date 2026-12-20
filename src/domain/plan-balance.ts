import { ZERO_MACROS, type Macros } from './macros';
import type { MacroTargets } from './model';

/** Dni w tygodniu planu. */
export const PLAN_DAYS = 7;
/** Odchylenie od celu, powyżej którego bilans jest wyróżniony (10%). */
export const BALANCE_TOLERANCE = 0.1;

/** Węglowodany dopełniające kalorie: (kcal − 4·B − 9·T) / 4, zaokrąglone do grama. */
export function carbsTarget(kcal: number, protein: number, fat: number): number {
  return Math.max(0, Math.round((kcal - 4 * protein - 9 * fat) / 4));
}

/** Cele domyślne (docs/backlog.md US-6.3): 2500 kcal, 190 g B, 70 g T, 4 posiłki. */
export const DEFAULT_MACRO_TARGETS: MacroTargets = {
  kcal: 2500,
  protein: 190,
  fat: 70,
  carbs: carbsTarget(2500, 190, 70),
};
export const DEFAULT_MEALS_PER_DAY = 4;

export interface PlannedPortions {
  /** Makro jednej porcji przepisu. */
  readonly macros: Macros;
  readonly portions: number;
}

export interface WeekMacros {
  /** Suma makro wszystkich porcji planu. */
  readonly total: Macros;
  /** Średnio na dzień (suma / 7). */
  readonly daily: Macros;
  readonly portions: number;
}

/** Makro planu tygodnia: Σ(porcje × makro porcji), średnia dzienna = suma / 7. */
export function weekMacros(items: readonly PlannedPortions[]): WeekMacros {
  let total = ZERO_MACROS;
  let portions = 0;
  for (const item of items) {
    portions += item.portions;
    total = {
      kcal: total.kcal + item.macros.kcal * item.portions,
      protein: total.protein + item.macros.protein * item.portions,
      carbs: total.carbs + item.macros.carbs * item.portions,
      fat: total.fat + item.macros.fat * item.portions,
    };
  }
  const daily = {
    kcal: total.kcal / PLAN_DAYS,
    protein: total.protein / PLAN_DAYS,
    carbs: total.carbs / PLAN_DAYS,
    fat: total.fat / PLAN_DAYS,
  };
  return { total, daily, portions };
}

export const MACRO_KEYS = ['kcal', 'protein', 'carbs', 'fat'] as const;
export type MacroKey = (typeof MACRO_KEYS)[number];

export interface MacroBalance {
  readonly key: MacroKey;
  /** Średnio dziennie z planu. */
  readonly value: number;
  readonly target: number;
  /** value − target (ujemna = poniżej celu). */
  readonly diff: number;
  /** |diff| / target; 0, gdy cel jest zerowy i wartość też. */
  readonly deviation: number;
  /** Odchylenie mieści się w tolerancji 10%. */
  readonly onTarget: boolean;
}

export function macroBalance(daily: Macros, targets: MacroTargets): MacroBalance[] {
  return MACRO_KEYS.map((key) => {
    const value = daily[key];
    const target = targets[key];
    const diff = value - target;
    const deviation = target > 0 ? Math.abs(diff) / target : value === 0 ? 0 : Infinity;
    return { key, value, target, diff, deviation, onTarget: deviation <= BALANCE_TOLERANCE };
  });
}

/** Ile posiłków (porcji) brakuje do pełnego tygodnia: 7 × posiłki dziennie − porcje w planie. */
export function missingMeals(portions: number, mealsPerDay: number): number {
  return Math.max(0, PLAN_DAYS * mealsPerDay - portions);
}
