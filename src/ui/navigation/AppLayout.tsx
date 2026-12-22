import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import type { AppMode } from '../../domain/model';
import { useServices } from '../services/services-context';
import { AppModeContext } from './app-mode';
import { TabBar } from './TabBar';
import { modeOfPath } from './tabs';

export function AppLayout() {
  const { settings } = useServices();
  const pathMode = modeOfPath(useLocation().pathname);
  // „Więcej” należy do obu trybów: zostaje ten, z którego przyszliśmy, a po przeładowaniu — zapisany.
  const [lastMode, setLastMode] = useState<AppMode | undefined>(pathMode);
  if (pathMode !== undefined && pathMode !== lastMode) setLastMode(pathMode);
  const saved = useLiveQuery(() => settings.get('appMode'), [settings]);
  const mode = pathMode ?? lastMode ?? saved ?? 'kitchen';

  useEffect(() => {
    if (pathMode !== undefined) void settings.set('appMode', pathMode);
  }, [settings, pathMode]);

  return (
    <AppModeContext value={mode}>
      <div className="flex h-dvh flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
        <main className="flex-1 overflow-y-auto overscroll-contain">
          <Outlet />
        </main>
        <TabBar />
      </div>
    </AppModeContext>
  );
}
