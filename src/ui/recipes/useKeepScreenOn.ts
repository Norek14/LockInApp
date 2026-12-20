import { useEffect } from 'react';
import { useServices } from '../services/services-context';

/** Ekran nie wygasa, dopóki komponent jest zamontowany. Zwraca, czy przeglądarka to wspiera. */
export function useKeepScreenOn(): boolean {
  const { wakeLock } = useServices();
  useEffect(() => wakeLock.keepAwake(), [wakeLock]);
  return wakeLock.isSupported();
}
