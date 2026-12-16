import { createHashRouter } from 'react-router';
import { ensurePersistentStorage } from '../application/storage/ensure-persistent-storage';
import { RouterProvider } from 'react-router/dom';
import { buildRoutes } from '../ui/navigation/routes';
import { defaultScreens } from '../ui/screens';
import { ServicesContext } from '../ui/services/services-context';
import { ToastProvider } from '../ui/toast/ToastProvider';
import { createServices } from './container';
import { PwaUpdater } from './PwaUpdater';

const services = createServices();
// Prośba o trwałe przechowywanie już przy starcie, nie dopiero po wejściu w „Więcej”.
void ensurePersistentStorage(services.storage);
const router = createHashRouter(buildRoutes(defaultScreens));

export function App() {
  return (
    <ServicesContext value={services}>
      <ToastProvider>
        <RouterProvider router={router} />
        <PwaUpdater />
      </ToastProvider>
    </ServicesContext>
  );
}
