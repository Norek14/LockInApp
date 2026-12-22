import { NavLink } from 'react-router';
import { useAppMode } from './app-mode';
import { MODE_TABS } from './tabs';

export function TabBar() {
  const tabs = MODE_TABS[useAppMode()];
  return (
    <nav
      aria-label="Główna nawigacja"
      className="border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95"
    >
      <ul className="mx-auto flex max-w-xl px-[env(safe-area-inset-left)]">
        {tabs.map(({ id, path, label, icon: Icon }) => (
          <li key={id} className="flex-1">
            <NavLink
              to={path}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`
              }
            >
              <Icon aria-hidden="true" className="size-6" strokeWidth={1.75} />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
