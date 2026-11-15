import { useState, useEffect, useCallback } from 'react';
import { pwaManager } from '../utils/pwaManager';

export interface UsePwaUpdateReturn {
  isUpdateAvailable: boolean;
  waitingWorker: ServiceWorker | null;
  updateApp: () => boolean;
  checkForUpdate: () => Promise<boolean>;
  dismissUpdate: () => void;
}

export function usePwaUpdate(): UsePwaUpdateReturn {
  const [isUpdateAvailable, setIsUpdateAvailable] = useState<boolean>(() =>
    pwaManager.hasPendingUpdate()
  );
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    // Register SW and listen for updates
    pwaManager.register().catch(() => {});

    const unsubscribe = pwaManager.onUpdateAvailable((worker) => {
      setWaitingWorker(worker);
      setIsUpdateAvailable(true);
    });

    // Also listen to window custom event for broad compatibility
    const handleSwEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ worker?: ServiceWorker }>;
      if (customEvent.detail?.worker) {
        setWaitingWorker(customEvent.detail.worker);
      }
      setIsUpdateAvailable(true);
    };

    window.addEventListener('sw_update_available', handleSwEvent);

    return () => {
      unsubscribe();
      window.removeEventListener('sw_update_available', handleSwEvent);
    };
  }, []);

  const updateApp = useCallback(() => {
    return pwaManager.applyUpdate();
  }, []);

  const checkForUpdate = useCallback(async () => {
    return await pwaManager.checkForUpdate();
  }, []);

  const dismissUpdate = useCallback(() => {
    setIsUpdateAvailable(false);
  }, []);

  return {
    isUpdateAvailable,
    waitingWorker,
    updateApp,
    checkForUpdate,
    dismissUpdate,
  };
}
