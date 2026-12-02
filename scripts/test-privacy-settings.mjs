import assert from 'node:assert/strict';
import { clearCalisteFlowLocalStorage } from '../src/utils/localStorageKeys.ts';

const entries = new Map([
  ['calistheflow_user_profile_v1', '{}'],
  ['calisteflow_library_phase', 'advanced'],
  ['other_app_settings', 'keep'],
  ['_calistheflow_user_profile_v1', 'keep'],
]);

const storage = {
  get length() {
    return entries.size;
  },
  key(index) {
    return [...entries.keys()][index] ?? null;
  },
  removeItem(key) {
    entries.delete(key);
  },
};

clearCalisteFlowLocalStorage(storage);
assert.deepEqual([...entries.keys()], ['other_app_settings', '_calistheflow_user_profile_v1']);

console.log('Privacy settings tests passed.');
