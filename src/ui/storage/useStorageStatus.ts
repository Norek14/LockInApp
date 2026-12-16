import { useEffect, useState } from 'react';
import type { PersistenceState } from '../../application/ports';
import { ensurePersistentStorage } from '../../application/storage/ensure-persistent-storage';
import { useServices } from '../services/services-context';

/** `undefined` = jeszcze sprawdzam. */
export function useStorageStatus(): PersistenceState | undefined {
  const { storage } = useServices();
  const [state, setState] = useState<PersistenceState>();

  useEffect(() => {
    let active = true;
    void ensurePersistentStorage(storage).then((result) => {
      if (active) setState(result);
    });
    return () => {
      active = false;
    };
  }, [storage]);

  return state;
}
