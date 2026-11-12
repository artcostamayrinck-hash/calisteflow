/**
 * CalisteFlow IndexedDB Storage Engine
 * Fornece persistência assíncrona de alta capacidade para sessões, rotinas, preferências e backups,
 * superando limites de quota e purgas de localStorage no Safari iOS.
 */

const DB_NAME = 'calisteflow_db_v2';
const DB_VERSION = 3;
export const CURRENT_STORAGE_SCHEMA_VERSION = 3;
export const SCHEMA_VERSION_KEY = 'calistheflow_idb_schema_version';
export const PRE_MIGRATION_SNAPSHOT_KEY = 'calistheflow_migration_pre_snapshot_v3';

export const TRACKED_KV_KEYS = [
  'calistheflow_routines_v1',
  'calistheflow_history_v1',
  'calistheflow_settings_v1',
  'calistheflow_weekly_plan_v1',
  'calistheflow_user_profile_v1',
  'calistheflow_onboarding_dismissed',
  'calistheflow_health_disclaimer_accepted_v1',
  'calistheflow_journey_progress_v1',
  'calistheflow_auto_backups_v1',
  'calistheflow_last_backup_export_date_v1',
  'calistheflow_safari_banner_dismissed_v1',
  'calistheflow_favorites_v1',
  'calistheflow_recents_v1',
  'calistheflow_prs_v1',
  'calistheflow_strength_assessments_v1',
  'calistheflow_skill_tree_progress_v1',
  'calistheflow_adaptive_progressions_v1',
  'calistheflow_adaptive_progression_decisions_v1',
  'calistheflow_skills_progress_v2',
  'calistheflow_programs_enrollments_v1',
  'calistheflow_training_goals_v1',
  'calistheflow_app_settings_v1',
  'calistheflow_avatar_settings_v1',
  'calistheflow_dashboard_modules_v1',
  'calistheflow_feature_flags_v1',
  'calisteflow_posture_history_v1',
  'calisteflow_posture_reminder_v1',
  'calisteflow_perceived_recovery_v1',
  'calisteflow_library_phase',
  'calistheflow_progress_photos_v1',
  'calistheflow_profiles_registry_v1',
] as const;

export interface KVRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: string;
}

export interface MigrationResult {
  success: boolean;
  schemaVersion: number;
  migratedSessions: number;
  migratedRoutines: number;
  migratedKVKeys: number;
  error?: string;
  rollbackPerformed?: boolean;
}

class CalisteFlowIDB {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<IDBDatabase | null> | null = null;

  public async getDB(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return null;
    }
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;

          if (!db.objectStoreNames.contains('sessions')) {
            const sessionsStore = db.createObjectStore('sessions', { keyPath: 'id' });
            sessionsStore.createIndex('date', 'date', { unique: false });
          }

          if (!db.objectStoreNames.contains('routines')) {
            db.createObjectStore('routines', { keyPath: 'id' });
          }

          if (!db.objectStoreNames.contains('backups')) {
            db.createObjectStore('backups', { keyPath: 'key' });
          }

          if (!db.objectStoreNames.contains('kv_store')) {
            db.createObjectStore('kv_store', { keyPath: 'key' });
          }

          if (!db.objectStoreNames.contains('photos')) {
            const photosStore = db.createObjectStore('photos', { keyPath: 'id' });
            photosStore.createIndex('profileId', 'profileId', { unique: false });
          }
        };

        request.onsuccess = (event) => {
          this.db = (event.target as IDBOpenDBRequest).result;
          resolve(this.db);
        };

        request.onerror = (err) => {
          console.warn('[IDB] Erro ao abrir IndexedDB, usando fallback localStorage:', err);
          resolve(null);
        };
      } catch (err) {
        console.warn('[IDB] IndexedDB indisponível:', err);
        resolve(null);
      }
    });

    return this.initPromise;
  }

  public async put<T>(storeName: string, item: T): Promise<boolean> {
    const res = await this.putWithStatus(storeName, item);
    return res === 'ok';
  }

  public async putWithStatus<T>(storeName: string, item: T): Promise<'ok' | 'quota_exceeded' | 'error'> {
    const db = await this.getDB();
    if (!db) return 'error';

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.put(item);

        tx.oncomplete = () => resolve('ok');
        tx.onerror = () => {
          const errName = tx.error?.name || '';
          resolve(errName === 'QuotaExceededError' ? 'quota_exceeded' : 'error');
        };
        tx.onabort = () => {
          const errName = tx.error?.name || '';
          resolve(errName === 'QuotaExceededError' ? 'quota_exceeded' : 'error');
        };
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        resolve(errName === 'QuotaExceededError' ? 'quota_exceeded' : 'error');
      }
    });
  }

  public async get<T>(storeName: string, key: IDBValidKey): Promise<T | null> {
    const db = await this.getDB();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);

        req.onsuccess = () => resolve(req.result ? (req.result as T) : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();

        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async delete(storeName: string, key: IDBValidKey): Promise<boolean> {
    const db = await this.getDB();
    if (!db) return false;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.delete(key);

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async clear(storeName: string): Promise<boolean> {
    const db = await this.getDB();
    if (!db) return false;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async putMany<T>(storeName: string, items: T[]): Promise<boolean> {
    if (!items || items.length === 0) return true;
    const db = await this.getDB();
    if (!db) return false;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const item of items) {
          store.put(item);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async setKV<T = unknown>(key: string, value: T): Promise<boolean> {
    return this.put<KVRecord<T>>('kv_store', {
      key,
      value,
      updatedAt: new Date().toISOString(),
    });
  }

  public async getKV<T = unknown>(key: string): Promise<T | null> {
    const rec = await this.get<KVRecord<T>>('kv_store', key);
    return rec ? rec.value : null;
  }

  public async getAllKV(): Promise<KVRecord[]> {
    return this.getAll<KVRecord>('kv_store');
  }

  /**
   * Restaura o localStorage a partir do snapshot gravado antes de uma migração.
   */
  public rollbackFromSnapshot(snapshotData: Record<string, string | null>): boolean {
    if (typeof window === 'undefined' || !snapshotData) return false;
    try {
      for (const [key, rawValue] of Object.entries(snapshotData)) {
        if (rawValue === null || rawValue === undefined) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, rawValue);
        }
      }
      return true;
    } catch (err) {
      console.error('[IDB] Falha ao executar rollback do snapshot:', err);
      return false;
    }
  }

  /**
   * Migração versionada do localStorage para IndexedDB (esquema v3),
   * com backup automático prévio e rollback garantido em caso de erro.
   */
  public async migrateFromLocalStorage(): Promise<MigrationResult> {
    if (typeof window === 'undefined') {
      return {
        success: false,
        schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
        migratedSessions: 0,
        migratedRoutines: 0,
        migratedKVKeys: 0,
        error: 'Sem janela',
      };
    }

    const currentVersion = Number(localStorage.getItem(SCHEMA_VERSION_KEY) || '0');
    if (currentVersion >= CURRENT_STORAGE_SCHEMA_VERSION) {
      return {
        success: true,
        schemaVersion: currentVersion,
        migratedSessions: 0,
        migratedRoutines: 0,
        migratedKVKeys: 0,
      };
    }

    // 1. Reconcilia chave legada de backup se existir
    try {
      const legacyBackupDate = localStorage.getItem('calistheflow_last_backup_date');
      const unifiedBackupDate = localStorage.getItem('calistheflow_last_backup_export_date_v1');
      if (legacyBackupDate && !unifiedBackupDate) {
        localStorage.setItem('calistheflow_last_backup_export_date_v1', legacyBackupDate);
      }
    } catch {
      // ignore storage errors
    }

    // 2. Snapshot completo de segurança antes da migração
    const rawSnapshot: Record<string, string | null> = {};
    for (const key of TRACKED_KV_KEYS) {
      try {
        rawSnapshot[key] = localStorage.getItem(key);
      } catch {
        rawSnapshot[key] = null;
      }
    }

    const preMigrationRecord = {
      key: `pre-migration-v${CURRENT_STORAGE_SCHEMA_VERSION}`,
      timestamp: new Date().toISOString(),
      fromSchemaVersion: currentVersion,
      toSchemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      snapshot: rawSnapshot,
    };

    try {
      localStorage.setItem(PRE_MIGRATION_SNAPSHOT_KEY, JSON.stringify(preMigrationRecord));
    } catch {
      // quota fallback: still saved into IDB backups store below
    }

    try {
      const db = await this.getDB();
      if (!db) {
        return {
          success: false,
          schemaVersion: currentVersion,
          migratedSessions: 0,
          migratedRoutines: 0,
          migratedKVKeys: 0,
          error: 'IDB indisponível',
        };
      }

      // Persiste snapshot pré-migração também no IndexedDB
      await this.put('backups', preMigrationRecord);

      let countSessions = 0;
      let countRoutines = 0;
      const kvItems: KVRecord[] = [];
      const nowIso = new Date().toISOString();

      // Migrar Histórico para store sessions
      const rawHistory = rawSnapshot['calistheflow_history_v1'];
      if (rawHistory) {
        const sessions = JSON.parse(rawHistory);
        if (Array.isArray(sessions)) {
          const validSessions = sessions.filter((s) => s && s.id);
          if (validSessions.length > 0) {
            const ok = await this.putMany('sessions', validSessions);
            if (!ok) throw new Error('Falha na escrita em lote de sessions no IndexedDB');
            countSessions = validSessions.length;
          }
        }
      }

      // Migrar Rotinas para store routines
      const rawRoutines = rawSnapshot['calistheflow_routines_v1'];
      if (rawRoutines) {
        const routines = JSON.parse(rawRoutines);
        if (Array.isArray(routines)) {
          const validRoutines = routines.filter((r) => r && r.id);
          if (validRoutines.length > 0) {
            const ok = await this.putMany('routines', validRoutines);
            if (!ok) throw new Error('Falha na escrita em lote de routines no IndexedDB');
            countRoutines = validRoutines.length;
          }
        }
      }

      // Espelhar todas as chaves do app no store kv_store
      for (const [key, raw] of Object.entries(rawSnapshot)) {
        if (raw === null) continue;
        kvItems.push({ key, value: raw, updatedAt: nowIso });
      }

      if (kvItems.length > 0) {
        const kvOk = await this.putMany('kv_store', kvItems);
        if (!kvOk) throw new Error('Falha ao espelhar chaves em kv_store no IndexedDB');
      }

      await this.setKV(SCHEMA_VERSION_KEY, String(CURRENT_STORAGE_SCHEMA_VERSION));
      localStorage.setItem('calistheflow_idb_migrated_v2', 'true');
      localStorage.setItem(SCHEMA_VERSION_KEY, String(CURRENT_STORAGE_SCHEMA_VERSION));

      console.log(
        `[IDB] Migração v${CURRENT_STORAGE_SCHEMA_VERSION} concluída: ${countSessions} sessões, ${countRoutines} rotinas, ${kvItems.length} registros KV.`
      );
      return {
        success: true,
        schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
        migratedSessions: countSessions,
        migratedRoutines: countRoutines,
        migratedKVKeys: kvItems.length,
      };
    } catch (err: unknown) {
      console.error('[IDB] Falha na migração. Executando rollback:', err);
      const rolledBack = this.rollbackFromSnapshot(rawSnapshot);
      const message = err instanceof Error ? err.message : String(err);

      return {
        success: false,
        schemaVersion: currentVersion,
        migratedSessions: 0,
        migratedRoutines: 0,
        migratedKVKeys: 0,
        error: message,
        rollbackPerformed: rolledBack,
      };
    }
  }
}

export const idbStorage = new CalisteFlowIDB();

/** Espelha uma chave JSON/string em segundo plano no kv_store do IndexedDB */
export function mirrorRawKeyToIDB(key: string, rawValue: string): void {
  if (typeof window === 'undefined') return;
  idbStorage.setKV(key, rawValue).catch(() => {});
}

export function removeMirroredKeyFromIDB(key: string): void {
  if (typeof window === 'undefined') return;
  idbStorage.delete('kv_store', key).catch(() => {});
}

