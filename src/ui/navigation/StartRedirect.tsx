import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate } from 'react-router';
import { useServices } from '../services/services-context';
import { MODE_HOME } from './tabs';

/** Start aplikacji i nieznane ścieżki: ekran startowy ostatnio używanego trybu (US-10.2). */
export function StartRedirect() {
  const { settings } = useServices();
  const mode = useLiveQuery(async () => (await settings.get('appMode')) ?? 'kitchen', [settings]);
  return mode === undefined ? null : <Navigate to={MODE_HOME[mode]} replace />;
}
