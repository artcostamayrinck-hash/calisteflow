const CALISTEFLOW_STORAGE_PREFIXES = ['calistheflow_', 'calisteflow_'];

export function clearCalisteFlowLocalStorage(
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'>
): void {
  const keysToRemove: string[] = [];

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && CALISTEFLOW_STORAGE_PREFIXES.some(prefix => key.startsWith(prefix))) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach(key => storage.removeItem(key));
}
