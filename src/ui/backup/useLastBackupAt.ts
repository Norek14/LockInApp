import { useLiveQuery } from 'dexie-react-hooks';
import type { Timestamp } from '../../domain/model';
import { useServices } from '../services/services-context';

/** `undefined` = wczytuję, `null` = jeszcze nie było kopii. */
export function useLastBackupAt(): Timestamp | null | undefined {
  const { settings } = useServices();
  return useLiveQuery(async () => (await settings.get('lastBackupAt')) ?? null, [settings]);
}
