import { createHashRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { buildRoutes } from '../ui/navigation/routes';
import { defaultScreens } from '../ui/screens';
import { ServicesContext } from '../ui/services/services-context';
import { ToastProvider } from '../ui/toast/ToastProvider';
import { createServices } from './container';
import { PwaUpdater } from './PwaUpdater';

const services = createServices();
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
