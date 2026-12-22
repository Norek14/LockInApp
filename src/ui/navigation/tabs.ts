import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  Ellipsis,
  ListChecks,
  Refrigerator,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';
import type { AppMode } from '../../domain/model';

export type TabId =
  'plan' | 'pantry' | 'recipes' | 'shopping' | 'workout' | 'trainingPlan' | 'exercises' | 'more';

export interface TabDefinition {
  readonly id: TabId;
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

const GYM_PATH = '/silownia';
/** „Więcej” (kopie, archiwum, ustawienia) jest wspólne dla obu trybów. */
const MORE_TAB: TabDefinition = { id: 'more', path: '/wiecej', label: 'Więcej', icon: Ellipsis };

const kitchenTabs: readonly TabDefinition[] = [
  { id: 'plan', path: '/plan', label: 'Plan', icon: CalendarDays },
  { id: 'pantry', path: '/spizarnia', label: 'Spiżarnia', icon: Refrigerator },
  { id: 'recipes', path: '/przepisy', label: 'Przepisy', icon: BookOpen },
  { id: 'shopping', path: '/zakupy', label: 'Zakupy', icon: ShoppingCart },
];

const gymTabs: readonly TabDefinition[] = [
  { id: 'workout', path: `${GYM_PATH}/trening`, label: 'Trening', icon: Dumbbell },
  { id: 'trainingPlan', path: `${GYM_PATH}/plan`, label: 'Plan', icon: ClipboardList },
  { id: 'exercises', path: `${GYM_PATH}/cwiczenia`, label: 'Ćwiczenia', icon: ListChecks },
];

/** Zakładki dolnego paska w danym trybie (US-10.2). */
export const MODE_TABS: Readonly<Record<AppMode, readonly TabDefinition[]>> = {
  kitchen: [...kitchenTabs, MORE_TAB],
  gym: [...gymTabs, MORE_TAB],
};

export const allTabs: readonly TabDefinition[] = [...kitchenTabs, ...gymTabs, MORE_TAB];

/** Ekran startowy trybu. */
export const MODE_HOME: Readonly<Record<AppMode, string>> = {
  kitchen: '/plan',
  gym: `${GYM_PATH}/trening`,
};

const isUnder = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

/** Tryb, do którego należy ścieżka; `undefined` dla wspólnych ekranów i nieznanych ścieżek. */
export function modeOfPath(pathname: string): AppMode | undefined {
  if (isUnder(pathname, GYM_PATH)) return 'gym';
  return kitchenTabs.some((tab) => isUnder(pathname, tab.path)) ? 'kitchen' : undefined;
}
