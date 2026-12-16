import { createContext, use } from 'react';
import type { AppServices } from '../../application/services';

export const ServicesContext = createContext<AppServices | null>(null);

export function useServices(): AppServices {
  const services = use(ServicesContext);
  if (!services) throw new Error('useServices wymaga <ServicesContext> w drzewie komponentów');
  return services;
}
