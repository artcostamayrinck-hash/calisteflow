/** Adapter real da migração v3: localStorage + IndexedDB do navegador. */

import { idbStorage } from './indexedDb';
import type { MigrationAdapter } from './schemaV3';

export function createBrowserMigrationAdapter(): MigrationAdapter {
  return {
    listStorageKeys: () => {
      if (typeof localStorage === 'undefined') return [];
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key) keys.push(key);
      }
      return keys;
    },
    readRaw: key => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
    writeRaw: (key, value) => {
      if (typeof localStorage === 'undefined') return false;
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    idbGetAll: store => idbStorage.getAll<unknown>(store),
    idbGetMeta: async key => {
      const item = await idbStorage.get<{ key: string; value: unknown }>('meta', key);
      return item ? item.value : null;
    },
    idbPutMeta: async (key, value) => idbStorage.put('meta', { key, value }),
    idbCommit: entries => idbStorage.commit(entries),
    now: () => Date.now(),
  };
}