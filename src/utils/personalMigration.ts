/**
 * Fase 7 (I1): migração única de limpeza para o modelo pessoal.
 *
 * Uma transação apaga o dado antigo; meta.dataModelVersion é gravado só no
 * fim. Falha aborta tudo. Rodar de novo com a versão gravada não toca em nada.
 */

import { idbStorage } from './indexedDb';
import { PERSONAL_DATA_MODEL, DATA_MODEL_LOCAL_KEY, setLocalDataModelVersion } from './dataModel';

const STORES = ['sessions', 'routines', 'records', 'measurements', 'assessments', 'goals', 'kv_store', 'backups'] as const;

const KEEP_LOCAL_KEYS = new Set([
  'calistheflow_app_settings_v1',
  'calisteflow_app_settings_v1',
  'calistheflow_avatar_settings_v1',
  'calistheflow_user_profile_v1',
  'calistheflow_onboarding_dismissed',
  'calistheflow_health_disclaimer_accepted_v1',
  'calistheflow_last_backup_export_v1',
  'calistheflow_safari_banner_dismissed_v1',
  DATA_MODEL_LOCAL_KEY,
]);

export interface LegacyCounts {
  sessions: number;
  records: number;
  measurements: number;
  assessments: number;
  goals: number;
  routines: number;
  programs: number;
  skills: number;
  gamification: number;
}

export interface LegacySnapshot {
  version: string | null;
  counts: LegacyCounts;
  stores: Record<string, unknown[]>;
  kvStore: Array<{ key: string; value: unknown }>;
  localStorage: Record<string, string>;
}

export interface MigrationAdapter {
  readVersion(): Promise<string | null>;
  readSnapshot(): Promise<LegacySnapshot>;
  /** Limpa o IDB e grava a versão numa transação; false = nada foi apagado. */
  commit(snapshot: LegacySnapshot): Promise<boolean>;
  verify(): Promise<boolean>;
  /** Restaura o snapshot no IDB e remove a versão; false = rollback incompleto. */
  rollback(snapshot: LegacySnapshot): Promise<boolean>;
  /** Só roda depois do verify: limpa o localStorage legado e grava a versão local. */
  finalize(snapshot: LegacySnapshot): Promise<void>;
  /** Fecha um reload que caiu entre o commit do IDB e o finalize. */
  cleanup?(): Promise<void>;
  /** R1: remove a versão para que um rollback falho nunca abra o app como migrado. */
  clearVersion?(): Promise<void>;
}

export type MigrationOutcome =
  | { status: 'already' }
  | { status: 'empty' }
  | { status: 'migrated'; backup: unknown }
  | { status: 'error'; error: string; backup: unknown | null; rollbackFailed?: boolean };

function legacyLocalKeys(): string[] {
  if (typeof localStorage === 'undefined') return [];
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key) continue;
    if (!/^calistheflow_|^calisteflow_/.test(key)) continue;
    if (KEEP_LOCAL_KEYS.has(key)) continue;
    keys.push(key);
  }
  return keys.sort();
}

/** JSON completo do dado que será apagado; baixado antes de qualquer escrita. */
export function buildMigrationBackup(snapshot: LegacySnapshot): unknown {
  return {
    app: 'CalisteFlow',
    kind: 'personal-migration-backup',
    exportedAt: new Date().toISOString(),
    dataModelVersionBefore: snapshot.version,
    counts: snapshot.counts,
    stores: snapshot.stores,
    kvStore: snapshot.kvStore,
    localStorage: snapshot.localStorage,
  };
}

function hasLegacyData(counts: LegacyCounts): boolean {
  return Object.values(counts).some(value => value > 0);
}

export async function readLegacySnapshot(adapter: Pick<MigrationAdapter, 'readVersion' | 'readSnapshot'>): Promise<LegacySnapshot> {
  return adapter.readSnapshot();
}

/**
 * Executa a migração com o adaptador informado. A ordem importa:
 * versão primeiro (idempotência), depois snapshot, depois commit atômico.
 */
export async function runPersonalMigration(adapter: MigrationAdapter): Promise<MigrationOutcome> {
  let version: string | null = null;
  try {
    version = await adapter.readVersion();
  } catch (error) {
    return { status: 'error', error: String(error), backup: null };
  }
  if (version === PERSONAL_DATA_MODEL) return { status: 'already' };

  let snapshot: LegacySnapshot;
  try {
    snapshot = await adapter.readSnapshot();
  } catch (error) {
    return { status: 'error', error: String(error), backup: null };
  }
  const backup = buildMigrationBackup(snapshot);
  const empty = !hasLegacyData(snapshot.counts);

  let committed = false;
  try {
    committed = await adapter.commit(snapshot);
  } catch (error) {
    return { status: 'error', error: String(error), backup };
  }
  if (!committed) {
    return { status: 'error', error: 'commit transacional falhou', backup };
  }

  let verified = false;
  try {
    verified = await adapter.verify();
  } catch {
    verified = false;
  }
  if (!verified) {
    let rolledBack = false;
    try {
      rolledBack = await adapter.rollback(snapshot);
    } catch {
      rolledBack = false;
    }
    return {
      status: 'error',
      error: rolledBack
        ? 'verificação pós-migração falhou; dados restaurados'
        : 'verificação pós-migração falhou e o rollback não concluiu',
      backup,
      rollbackFailed: !rolledBack,
    };
  }

  // Só agora o localStorage legado é limpo: o IDB já foi verificado.
  try {
    await adapter.finalize(snapshot);
  } catch {
    /* a próxima abertura remove o resto quando a versão já for personal-1 */
  }

  return empty ? { status: 'empty' } : { status: 'migrated', backup };
}

function readLocalSnapshot(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of legacyLocalKeys()) {
    const value = localStorage.getItem(key);
    if (value !== null) result[key] = value;
  }
  return result;
}

function cleanLegacyLocal(snapshot: Record<string, string>): void {
  for (const key of Object.keys(snapshot)) {
    try { localStorage.removeItem(key); } catch { /* segue com as próximas chaves */ }
  }
}

function countKvForPrograms(items: Array<{ key: string }>): number {
  return items.filter(item => /program|skill|gamif|plan/i.test(item.key)).length;
}

export function createBrowserMigrationAdapter(): MigrationAdapter {
  return {
    async readVersion() {
      try {
        const meta = await idbStorage.get<{ key: string; value: unknown }>('meta', 'dataModelVersion');
        const value = meta?.value;
        if (typeof value === 'string') return value;
      } catch { /* cai para localStorage */ }
      try { return localStorage.getItem(DATA_MODEL_LOCAL_KEY); } catch { return null; }
    },

    async readSnapshot() {
      const stores: Record<string, unknown[]> = {};
      for (const store of STORES) {
        stores[store] = await idbStorage.getAll<unknown>(store);
      }
      const kvStore = (stores.kv_store ?? []) as Array<{ key: string; value: unknown }>;
      const local = typeof localStorage === 'undefined' ? {} : readLocalSnapshot();
      let localRoutines = 0;
      let localHistory = 0;
      try {
        const routines = JSON.parse(local.calistheflow_routines_v1 ?? '[]');
        localRoutines = Array.isArray(routines) ? routines.length : 0;
      } catch { localRoutines = 0; }
      try {
        const history = JSON.parse(local.calistheflow_history_v1 ?? '[]');
        localHistory = Array.isArray(history) ? history.length : 0;
      } catch { localHistory = 0; }
      const counts: LegacyCounts = {
        sessions: Math.max(stores.sessions?.length ?? 0, localHistory),
        records: stores.records?.length ?? 0,
        measurements: stores.measurements?.length ?? 0,
        assessments: stores.assessments?.length ?? 0,
        goals: stores.goals?.length ?? 0,
        routines: Math.max(stores.routines?.length ?? 0, localRoutines),
        programs: countKvForPrograms(kvStore),
        skills: Object.keys(local).filter(key => /skill|gamif/i.test(key)).length,
        gamification: Object.keys(local).filter(key => /journey|favorite_program|gamif/i.test(key)).length,
      };
      return {
        version: await this.readVersion(),
        counts,
        stores,
        kvStore: kvStore.map(item => ({ key: item.key, value: item.value })),
        localStorage: local,
      };
    },

    async commit(snapshot) {
      // O localStorage NÃO é tocado aqui: só depois do verify.
      void snapshot;
      const db = await idbStorage.getDB();
      if (!db) {
        return false;
      }
      const names = ['meta', ...STORES].filter(name => db.objectStoreNames.contains(name));
      const ok = await new Promise<boolean>(resolve => {
        try {
          const tx = db.transaction(names, 'readwrite');
          for (const store of ['sessions', 'routines', 'records', 'measurements', 'assessments', 'goals', 'kv_store', 'backups']) {
            if (db.objectStoreNames.contains(store)) tx.objectStore(store).clear();
          }
          tx.objectStore('meta').put({ key: 'dataModelVersion', value: PERSONAL_DATA_MODEL });
          tx.objectStore('meta').put({ key: 'legacyCleanupPending', value: true });
          tx.objectStore('backups').put({ key: 'initial-empty', value: { createdAt: new Date().toISOString(), empty: true } });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
      return ok;
    },

    async rollback(snapshot) {
      const db = await idbStorage.getDB();
      if (!db) return false;
      const names = ['meta', ...STORES].filter(name => db.objectStoreNames.contains(name));
      return new Promise<boolean>(resolve => {
        try {
          const tx = db.transaction(names, 'readwrite');
          for (const store of STORES) {
            if (!db.objectStoreNames.contains(store)) continue;
            const objectStore = tx.objectStore(store);
            objectStore.clear();
            for (const row of snapshot.stores[store] ?? []) objectStore.put(row);
          }
          if (db.objectStoreNames.contains('meta')) {
            tx.objectStore('meta').delete('dataModelVersion');
            tx.objectStore('meta').delete('legacyCleanupPending');
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    },

    async finalize(snapshot) {
      cleanLegacyLocal(snapshot.localStorage);
      setLocalDataModelVersion(PERSONAL_DATA_MODEL);
      try {
        await idbStorage.put('meta', { key: 'legacyCleanupPending', value: false });
      } catch { /* o cleanup de abertura resolve */ }
    },

    async cleanup() {
      const meta = await idbStorage.get<{ key: string; value: unknown }>('meta', 'legacyCleanupPending');
      if (meta?.value !== true) return;
      cleanLegacyLocal(readLocalSnapshot());
      setLocalDataModelVersion(PERSONAL_DATA_MODEL);
      await idbStorage.put('meta', { key: 'legacyCleanupPending', value: false });
    },

    async clearVersion() {
      try { await idbStorage.put('meta', { key: 'dataModelVersion', value: null }); } catch { /* sem IDB */ }
      try { localStorage.removeItem(DATA_MODEL_LOCAL_KEY); } catch { /* sem localStorage */ }
    },

    async verify() {
      const meta = await idbStorage.get<{ key: string; value: unknown }>('meta', 'dataModelVersion');
      if (meta?.value !== PERSONAL_DATA_MODEL) return false;
      for (const store of ['sessions', 'routines', 'records', 'measurements', 'assessments', 'goals', 'kv_store']) {
        if ((await idbStorage.getAll<unknown>(store)).length > 0) return false;
      }
      return true;
    },
  };
}