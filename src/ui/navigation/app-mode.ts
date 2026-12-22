import { createContext, useContext } from 'react';
import type { AppMode } from '../../domain/model';

export const AppModeContext = createContext<AppMode>('kitchen');

/** Tryb, w którym jest teraz aplikacja: kuchnia albo siłownia (US-10.2). */
export const useAppMode = () => useContext(AppModeContext);
