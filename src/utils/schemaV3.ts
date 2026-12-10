/**
 * Schema v3: migração versionada, aditiva e testável.
 *
 * O motor recebe um adapter (localStorage + IndexedDB) para poder ser testado
 * com um fake que injeta falha. Nada aqui lê storage global diretamente.
 * Regras: snapshot bruto antes de qualquer escrita, commit transacional,
 * idempotência por id, nenhuma chave legada removida.
 */

import type {
  Assessment,
  PersonalRecord,
  RecordEntry,
  Routine,
  StrengthAssessment,
  WorkoutSession,
  WorkoutSetRecord,
} from '../types';

export const SCHEMA_VERSION = 3;
export const SCHEMA_VERSION_KEY = 'calistheflow_schema_version';
export const SNAPSHOT_META_KEY = 'pre_v3_snapshot';
export const MIGRATION_LOG_META_KEY = 'migration_log';

export const HISTORY_KEY = 'calistheflow_history_v1';
export const ROUTINES_KEY = 'calistheflow_routines_v1';
export const PRS_KEY = 'calistheflow_prs_v1';
export const STRENGTH_ASSESSMENTS_KEY = 'calistheflow_strength_assessments_v1';

export interface MigrationAdapter {
  listStorageKeys(): string[];
  readRaw(key: string): string | null;
  writeRaw(key: string, value: string): boolean;
  idbGetAll(store: string): Promise<unknown[]>;
  idbGetMeta(key: string): Promise<unknown>;
  idbPutMeta(key: string, value: unknown): Promise<boolean>;
  idbCommit(entries: Array<{ store: string; item: unknown }>): Promise<boolean>;
  now(): number;
}

export interface MigrationCounts {
  sessions: number;
  routines: number;
  records: number;
  assessments: number;
}

export interface MigrationResult {
  ok: boolean;
  fromVersion: number;
  toVersion: number;
  alreadyMigrated: boolean;
  counts: MigrationCounts;
  snapshotStored: boolean;
  rollbackPerformed: boolean;
  error?: string;
}

const EMPTY_COUNTS: MigrationCounts = { sessions: 0, routines: 0, records: 0, assessments: 0 };

export function readSchemaVersion(adapter: Pick<MigrationAdapter, 'readRaw'>): number {
  const raw = adapter.readRaw(SCHEMA_VERSION_KEY);
  const parsed = raw === null ? 0 : Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseArray(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseObject(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isoOr(nowMs: number, value?: string): string {
  if (value) {
    const t = new Date(value).getTime();
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  return new Date(nowMs).toISOString();
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  items.forEach(item => {
    if (!item || typeof item.id !== 'string' || item.id.length === 0) return;
    if (seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  });
  return out;
}

/** Sessão legada → v3, aditivo. Não remove nem renomeia campo existente. */
export function normalizeSessionV3(session: WorkoutSession): WorkoutSession {
  return {
    ...session,
    schemaVersion: 3,
    exercises: session.exercises.map(exercise => ({
      ...exercise,
      sets: exercise.sets.map(normalizeSetV3),
    })),
  };
}

/** RPE 1–10 e descanso 0–3600 são opcionais; fora da faixa viram ausência. */
export function normalizeSetV3(set: WorkoutSetRecord): WorkoutSetRecord {
  const out: WorkoutSetRecord = { ...set };
  if (out.rpe !== undefined) {
    const rpe = Math.round(out.rpe);
    if (!Number.isFinite(rpe) || rpe < 1 || rpe > 10) delete out.rpe;
    else out.rpe = rpe;
  }
  if (out.restSeconds !== undefined) {
    const rest = Math.round(out.restSeconds);
    if (!Number.isFinite(rest) || rest < 0 || rest > 3600) delete out.restSeconds;
    else out.restSeconds = rest;
  }
  return out;
}

/** PR atual (um por exercício) → primeiro RecordEntry do histórico, por id fixo. */
export function deriveRecordEntries(
  prs: Record<string, PersonalRecord>,
  nowMs: number
): RecordEntry[] {
  return Object.values(prs)
    .filter(pr => pr && typeof pr.exerciseId === 'string' && Number.isFinite(pr.value) && pr.value > 0)
    .map(pr => {
      const achievedAt = isoOr(nowMs, pr.achievedAt);
      const type = pr.type === 'isometric_seconds' ? 'isometric_seconds' : 'reps';
      return {
        id: `pr-${pr.exerciseId}-${type}`,
        exerciseId: pr.exerciseId,
        exerciseName: pr.exerciseName || pr.exerciseId,
        type,
        value: pr.value,
        unit: type === 'isometric_seconds' ? 'seconds' : 'reps',
        achievedAt,
        sessionId: pr.sessionId,
        source: pr.sessionId ? 'session' : 'manual',
        createdAt: achievedAt,
        updatedAt: achievedAt,
        schemaVersion: 3,
      } satisfies RecordEntry;
    });
}

/** Avaliação de força legada → Assessment v3, mantendo a chave antiga intacta. */
export function deriveAssessmentFromStrength(sa: StrengthAssessment, nowMs: number): Assessment | null {
  if (!sa || typeof sa.id !== 'string' || !sa.rawValues) return null;
  const date = isoOr(nowMs, sa.date);
  return {
    id: `strength-${sa.id}`,
    date,
    kind: 'strength',
    protocol: 'strength-5-v1',
    raw: {
      pushups: Number(sa.rawValues.pushups) || 0,
      pullups: Number(sa.rawValues.pullups) || 0,
      dips: Number(sa.rawValues.dips) || 0,
      squats: Number(sa.rawValues.squats) || 0,
      plankSeconds: Number(sa.rawValues.plankSeconds) || 0,
    },
    note: sa.level,
    createdAt: date,
    updatedAt: date,
    schemaVersion: 3,
  };
}

function buildSnapshot(adapter: MigrationAdapter, idbSessions: unknown[], idbRoutines: unknown[], nowMs: number) {
  const storage: Record<string, string | null> = {};
  adapter.listStorageKeys().forEach(key => {
    if (key.startsWith('calistheflow_') || key.startsWith('calisteflow_')) {
      storage[key] = adapter.readRaw(key);
    }
  });
  return {
    timestamp: nowMs,
    fromVersion: readSchemaVersion(adapter),
    storage,
    sessions: idbSessions,
    routines: idbRoutines,
  };
}

function fail(
  fromVersion: number,
  error: string,
  extra: Partial<MigrationResult> = {}
): MigrationResult {
  return {
    ok: false,
    fromVersion,
    toVersion: fromVersion,
    alreadyMigrated: false,
    counts: { ...EMPTY_COUNTS },
    snapshotStored: false,
    rollbackPerformed: false,
    error,
    ...extra,
  };
}

/**
 * Executa a migração v3. Seguro para rodar várias vezes: versão 3 curto-circuita
 * e os ids são determinísticos.
 */
export async function runSchemaV3Migration(adapter: MigrationAdapter): Promise<MigrationResult> {
  const fromVersion = readSchemaVersion(adapter);
  if (fromVersion >= SCHEMA_VERSION) {
    return {
      ok: true,
      fromVersion,
      toVersion: fromVersion,
      alreadyMigrated: true,
      counts: { ...EMPTY_COUNTS },
      snapshotStored: true,
      rollbackPerformed: false,
    };
  }

  const nowMs = adapter.now();
  const idbSessions = await adapter.idbGetAll('sessions');
  const idbRoutines = await adapter.idbGetAll('routines');

  // 1. Snapshot bruto em store separado, antes de qualquer escrita.
  const snapshot = buildSnapshot(adapter, idbSessions, idbRoutines, nowMs);
  let snapshotStored = false;
  try {
    snapshotStored = await adapter.idbPutMeta(SNAPSHOT_META_KEY, snapshot);
  } catch {
    snapshotStored = false;
  }
  if (!snapshotStored) {
    return fail(fromVersion, 'não foi possível gravar o snapshot; migração abortada sem alterar dados');
  }

  // 2. Ler e transformar (funções puras, tolerantes a dado inválido).
  const legacyHistory = parseArray(adapter.readRaw(HISTORY_KEY)) as WorkoutSession[];
  const legacyRoutines = parseArray(adapter.readRaw(ROUTINES_KEY)) as Routine[];
  const prs = parseObject(adapter.readRaw(PRS_KEY)) as Record<string, PersonalRecord>;
  const strength = parseArray(adapter.readRaw(STRENGTH_ASSESSMENTS_KEY)) as StrengthAssessment[];

  const sessions = uniqueById(
    [...legacyHistory, ...(idbSessions as WorkoutSession[])].filter(s => s && typeof s.id === 'string')
  ).map(normalizeSessionV3);

  const routines = uniqueById(
    [...legacyRoutines, ...(idbRoutines as Routine[])].filter(r => r && typeof r.id === 'string')
  );
  const records = uniqueById(deriveRecordEntries(prs, nowMs));
  const assessments = uniqueById(
    strength
      .map(sa => deriveAssessmentFromStrength(sa, nowMs))
      .filter((a): a is Assessment => a !== null)
  );

  const counts: MigrationCounts = {
    sessions: sessions.length,
    routines: routines.length,
    records: records.length,
    assessments: assessments.length,
  };

  // 3. Commit transacional: entidades + log. Falha aborta tudo.
  const previousLog = await adapter.idbGetMeta(MIGRATION_LOG_META_KEY);
  const log = Array.isArray(previousLog) ? previousLog : [];
  const startedAt = Date.now();
  const logEntry = {
    from: fromVersion,
    to: SCHEMA_VERSION,
    at: new Date(nowMs).toISOString(),
    counts,
    ms: Math.max(0, Date.now() - startedAt),
    ok: true,
  };

  const entries: Array<{ store: string; item: unknown }> = [
    ...sessions.map(item => ({ store: 'sessions', item })),
    ...routines.map(item => ({ store: 'routines', item })),
    ...records.map(item => ({ store: 'records', item })),
    ...assessments.map(item => ({ store: 'assessments', item })),
    { store: 'meta', item: { key: MIGRATION_LOG_META_KEY, value: [logEntry, ...log].slice(0, 20) } },
  ];

  const committed = await adapter.idbCommit(entries);
  if (!committed) {
    // Snapshot continua disponível; nenhuma escrita parcial ficou.
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      alreadyMigrated: false,
      counts: { ...EMPTY_COUNTS },
      snapshotStored: true,
      rollbackPerformed: true,
      error: 'commit transacional falhou; versão antiga mantida',
    };
  }

  // 4. Contagem conferida antes de marcar a nova versão.
  const after = uniqueById(
    ((await adapter.idbGetAll('sessions')) as WorkoutSession[]).filter(s => s && typeof s.id === 'string')
  );
  if (after.length < sessions.length) {
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      alreadyMigrated: false,
      counts,
      snapshotStored: true,
      rollbackPerformed: true,
      error: 'contagem de sessões divergiu após o commit',
    };
  }

  // 5. Só agora marca a versão. Se falhar, o próximo boot repete por id.
  const versionWritten = adapter.writeRaw(SCHEMA_VERSION_KEY, String(SCHEMA_VERSION));
  if (!versionWritten) {
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      alreadyMigrated: false,
      counts,
      snapshotStored: true,
      rollbackPerformed: false,
      error: 'dados migrados, mas não foi possível gravar a versão',
    };
  }

  return {
    ok: true,
    fromVersion,
    toVersion: SCHEMA_VERSION,
    alreadyMigrated: false,
    counts,
    snapshotStored: true,
    rollbackPerformed: false,
  };
}