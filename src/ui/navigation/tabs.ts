import {
  BookOpen,
  CalendarDays,
  Ellipsis,
  Refrigerator,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';

export type TabId = 'plan' | 'pantry' | 'recipes' | 'shopping' | 'more';

export interface TabDefinition {
  readonly id: TabId;
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

export const tabs: readonly TabDefinition[] = [
  { id: 'plan', path: '/plan', label: 'Plan', icon: CalendarDays },
  { id: 'pantry', path: '/spizarnia', label: 'Spiżarnia', icon: Refrigerator },
  { id: 'recipes', path: '/przepisy', label: 'Przepisy', icon: BookOpen },
  { id: 'shopping', path: '/zakupy', label: 'Zakupy', icon: ShoppingCart },
  { id: 'more', path: '/wiecej', label: 'Więcej', icon: Ellipsis },
];

export const DEFAULT_PATH = '/plan';
