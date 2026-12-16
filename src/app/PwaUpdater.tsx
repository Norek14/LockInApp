import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { UpdateBanner } from '../ui/pwa/UpdateBanner';
import { useToast } from '../ui/toast/toast-context';

/** Rejestruje service workera, pokazuje baner nowej wersji i informację o gotowości offline. */
export function PwaUpdater() {
  const toast = useToast();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // PWA na iOS rzadko jest przeładowywana — sprawdzaj nową wersję przy każdym powrocie do aplikacji.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void registration.update();
      });
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    toast.show('Aplikacja jest gotowa do pracy offline', 'success');
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady, toast]);

  if (!needRefresh) return null;
  return (
    <UpdateBanner
      onUpdate={() => void updateServiceWorker(true)}
      onDismiss={() => {
        setNeedRefresh(false);
      }}
    />
  );
}
