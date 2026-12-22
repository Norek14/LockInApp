import { CookingPot, Dumbbell } from 'lucide-react';
import { Link } from 'react-router';
import { useAppMode } from './app-mode';
import { MODE_HOME } from './tabs';

/** Przełącznik Kuchnia / Siłownia w nagłówku głównych ekranów (US-10.2). */
export function ModeSwitch() {
  const toGym = useAppMode() === 'kitchen';
  const Icon = toGym ? Dumbbell : CookingPot;
  return (
    <Link
      to={MODE_HOME[toGym ? 'gym' : 'kitchen']}
      aria-label={toGym ? 'Przejdź do siłowni' : 'Przejdź do kuchni'}
      className="flex size-11 shrink-0 items-center justify-center text-neutral-500 dark:text-neutral-400"
    >
      <Icon aria-hidden="true" className="size-6" />
    </Link>
  );
}
