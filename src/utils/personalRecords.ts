/**
 * Fonte unica de gravacao de recordes pessoais (PRs).
 *
 * O PR atual vive em localStorage (`calistheflow_prs_v1`, lido pelo player) e
 * cada conquista tambem vira um RecordEntry na loja `records` do IndexedDB,
 * que e a fonte lida por Meu fisico > Recordes, Historico e Exercicios.
 * A leitura de dados antigos so em localStorage e reconciliada no boot.
 */

import type { PersonalRecord, RecordEntry, WorkoutSetRecord } from '../types';
import { PRS_KEY } from './schemaV3';
import { idbStorage } from './indexedDb';
import { getPersonalRecords } from './storage';

export type PRType = 'reps' | 'isometric_seconds';

export interface SessionPRResult {
  isNewPR: boolean;
  record: PersonalRecord;
}

export interface RecalcResult {
  record: PersonalRecord | null;
  fromSession: boolean;
  value: number;
}

function writeLocalPrs(prs: Record<string, PersonalRecord>): void {
  try {
    localStorage.setItem(PRS_KEY, JSON.stringify(prs));
  } catch (err) {
    console.warn('[PR] Falha ao gravar PR local:', err);
  }
}

function legacyEntryId(exerciseId: string, type: PRType): string {
  return `pr-${exerciseId}-${type}`;
}

function sessionEntryId(exerciseId: string, type: PRType, sessionId: string): string {
  return `pr-${exerciseId}-${type}-${sessionId}`;
}

function toRecordEntry(
  pr: PersonalRecord,
  id: string,
  opts: { sessionId?: string; createdAt?: string } = {}
): RecordEntry {
  const now = new Date().toISOString();
  const achievedAt = pr.achievedAt || now;
  const sessionId = opts.sessionId ?? pr.sessionId;
  return {
    id,
    exerciseId: pr.exerciseId,
    exerciseName: pr.exerciseName || pr.exerciseId,
    type: pr.type,
    value: pr.value,
    unit: pr.type === 'isometric_seconds' ? 'seconds' : 'reps',
    achievedAt,
    sessionId,
    source: sessionId ? 'session' : 'manual',
    createdAt: opts.createdAt || achievedAt,
    updatedAt: now,
    schemaVersion: 3,
  };
}

async function putSessionEntry(record: PersonalRecord, sessionId: string): Promise<void> {
  if (record.type !== 'reps' && record.type !== 'isometric_seconds') return;
  const id = sessionEntryId(record.exerciseId, record.type, sessionId);
  try {
    const existing = await idbStorage.get<RecordEntry>('records', id);
    const entry = toRecordEntry(record, id, { sessionId, createdAt: existing?.createdAt });
    await idbStorage.put('records', entry);
  } catch (err) {
    console.warn('[PR] Falha ao gravar recorde no IndexedDB:', err);
  }
}

/**
 * Registra o valor de uma serie recem-concluida (fluxo normal do player).
 * Atualiza o PR local de forma sincrona e persiste a conquista no IndexedDB.
 */
export function recordSessionPR(params: {
  exerciseId: string;
  exerciseName: string;
  value: number;
  type: PRType;
  sessionId: string;
}): SessionPRResult {
  const { exerciseId, exerciseName, value, type, sessionId } = params;
  const nowIso = new Date().toISOString();
  try {
    const prs = getPersonalRecords();
    const existing = prs[exerciseId];
    const isNew = value > 0 && (!existing || value > existing.value);

    if (isNew) {
      const sameSession = existing?.sessionId === sessionId && existing.type === type;
      const record: PersonalRecord = {
        exerciseId,
        exerciseName,
        type,
        value,
        previousValue: sameSession ? existing.previousValue : existing?.value,
        achievedAt: sameSession ? existing.achievedAt : nowIso,
        sessionId,
      };
      prs[exerciseId] = record;
      writeLocalPrs(prs);
      void putSessionEntry(record, sessionId);
      return { isNewPR: true, record };
    }

    return {
      isNewPR: false,
      record: existing || {
        exerciseId,
        exerciseName,
        type,
        value,
        achievedAt: nowIso,
      },
    };
  } catch (err) {
    console.warn('[PR] Falha ao registrar recorde:', err);
    return {
      isNewPR: false,
      record: {
        exerciseId,
        exerciseName,
        type,
        value,
        achievedAt: nowIso,
      },
    };
  }
}

/**
 * Recalcula o PR de um exercicio depois de corrigir uma serie (F3).
 * O PR nasce do conjunto corrigido (`sets`) comparado com a base anterior
 * (conquistas de outras sessoes). Se a correcao reduzir o unico PR da sessao
 * atual, a base anterior e restaurada; se nao houver base, o recorde e removido.
 */
export async function recalculateExercisePR(params: {
  exerciseId: string;
  exerciseName: string;
  type: PRType;
  sessionId: string;
  sets: WorkoutSetRecord[];
}): Promise<RecalcResult> {
  const { exerciseId, exerciseName, type, sessionId, sets } = params;
  let sessionBest = 0;
  for (const set of sets) {
    if (!set || !set.completed) continue;
    const value = type === 'isometric_seconds'
      ? (set.completedReps === undefined || set.completedReps === null ? set.completedSeconds : undefined)
      : set.completedReps;
    if (typeof value === 'number' && Number.isFinite(value) && value > sessionBest) sessionBest = value;
  }

  let entries: RecordEntry[] = [];
  try {
    entries = await idbStorage.getAll<RecordEntry>('records');
  } catch {
    entries = [];
  }
  const entryId = sessionEntryId(exerciseId, type, sessionId);
  const prior = entries
    .filter(e => e && e.exerciseId === exerciseId && e.type === type && e.sessionId !== sessionId && e.id !== entryId)
    .sort((a, b) => b.value - a.value);
  const baselineFromIdb = prior[0];

  const localPrs = getPersonalRecords();
  const localExisting = localPrs[exerciseId];
  let baseline: { value: number; exerciseName: string; achievedAt: string; sessionId?: string; previousValue?: number } | null = null;
  if (baselineFromIdb && baselineFromIdb.value > 0) {
    const distinctPrior = prior.find(e => e.value < baselineFromIdb.value);
    baseline = {
      value: baselineFromIdb.value,
      exerciseName: baselineFromIdb.exerciseName || exerciseName,
      achievedAt: baselineFromIdb.achievedAt,
      sessionId: baselineFromIdb.sessionId,
      previousValue: distinctPrior?.value,
    };
  }
  if (
    localExisting &&
    localExisting.type === type &&
    localExisting.sessionId !== sessionId &&
    Number.isFinite(localExisting.value) &&
    localExisting.value > 0 &&
    (!baseline || localExisting.value > baseline.value)
  ) {
    baseline = {
      value: localExisting.value,
      exerciseName: localExisting.exerciseName || exerciseName,
      achievedAt: localExisting.achievedAt,
      sessionId: localExisting.sessionId,
      previousValue: localExisting.previousValue,
    };
  }

  const sameSessionLocal = Boolean(
    localExisting && localExisting.sessionId === sessionId && localExisting.type === type
  );
  const nowIso = new Date().toISOString();

  if (sessionBest > 0 && (!baseline || sessionBest > baseline.value)) {
    const record: PersonalRecord = {
      exerciseId,
      exerciseName: localExisting && localExisting.exerciseName ? localExisting.exerciseName : exerciseName,
      type,
      value: sessionBest,
      previousValue: baseline?.value,
      achievedAt: sameSessionLocal ? localExisting.achievedAt : nowIso,
      sessionId,
    };
    writeLocalPrs({ ...localPrs, [exerciseId]: record });
    try {
      const existingEntry = await idbStorage.get<RecordEntry>('records', entryId);
      await idbStorage.put('records', toRecordEntry(record, entryId, { sessionId, createdAt: existingEntry?.createdAt }));
    } catch (err) {
      console.warn('[PR] Falha ao atualizar recorde no IndexedDB:', err);
    }
    return { record, fromSession: true, value: sessionBest };
  }

  // A sessao atual nao supera a base (ou nao tem mais valor): remove a entrada desta sessao.
  try {
    if (entries.some(e => e && e.id === entryId)) {
      await idbStorage.delete('records', entryId);
    }
  } catch (err) {
    console.warn('[PR] Falha ao remover recorde da sessao no IndexedDB:', err);
  }

  if (baseline) {
    const record: PersonalRecord = {
      exerciseId,
      exerciseName: baseline.exerciseName || exerciseName,
      type,
      value: baseline.value,
      previousValue: baseline.previousValue,
      achievedAt: baseline.achievedAt,
      sessionId: baseline.sessionId,
    };
    const shouldWrite =
      !localExisting ||
      localExisting.sessionId === sessionId ||
      localExisting.type !== type ||
      localExisting.value !== record.value;
    if (shouldWrite) writeLocalPrs({ ...localPrs, [exerciseId]: record });
    return { record, fromSession: false, value: baseline.value };
  }

  // Sem base anterior e sem series validas: o recorde desta sessao deixa de existir.
  if (localExisting && localExisting.sessionId === sessionId) {
    const next = { ...localPrs };
    delete next[exerciseId];
    writeLocalPrs(next);
  }
  return { record: null, fromSession: false, value: 0 };
}

/**
 * Reconciliacao de boot (idempotente):
 * 1. PR que so existe em localStorage (dados da Onda 4) vira RecordEntry no IDB.
 * 2. O PR local passa a refletir o maior recorde do IDB, se estiver atrasado.
 * Nunca sobrescreve um valor maior por um menor e nunca apaga entradas do IDB.
 */
export async function reconcilePersonalRecords(): Promise<{ migrated: number; restored: number }> {
  let entries: RecordEntry[] = [];
  try {
    entries = await idbStorage.getAll<RecordEntry>('records');
  } catch {
    return { migrated: 0, restored: 0 };
  }
  const valid = entries.filter(e => e && typeof e.exerciseId === 'string' && Number.isFinite(e.value));
  const prs = getPersonalRecords();
  let prsChanged = false;
  let migrated = 0;
  let restored = 0;

  for (const pr of Object.values(prs)) {
    if (!pr || typeof pr.exerciseId !== 'string' || !Number.isFinite(pr.value) || pr.value <= 0) continue;
    const type: PRType = pr.type === 'isometric_seconds' ? 'isometric_seconds' : 'reps';
    const same = valid.filter(e => e.exerciseId === pr.exerciseId && e.type === type);
    const maxExisting = same.reduce((best, e) => (!best || e.value > best.value ? e : best), null as RecordEntry | null);
    if (maxExisting && maxExisting.value >= pr.value) continue;

    const id = legacyEntryId(pr.exerciseId, type);
    const existing = same.find(e => e.id === id);
    const item = toRecordEntry({ ...pr, type }, id, { createdAt: existing?.createdAt });
    const ok = await idbStorage.put('records', item);
    if (!ok) continue;
    migrated += 1;
    const idx = valid.findIndex(e => e.id === id);
    if (idx >= 0) valid[idx] = item;
    else valid.push(item);
  }

  for (const pr of Object.values(prs)) {
    if (!pr || typeof pr.exerciseId !== 'string') continue;
    const best = valid
      .filter(e => e.exerciseId === pr.exerciseId && (e.type === 'reps' || e.type === 'isometric_seconds'))
      .reduce((winner, e) => {
        if (!winner || e.value > winner.value) return e;
        if (e.value === winner.value && new Date(e.achievedAt).getTime() > new Date(winner.achievedAt).getTime()) return e;
        return winner;
      }, null as RecordEntry | null);
    if (!best) continue;
    const local = prs[pr.exerciseId];
    if (local && (local.value >= best.value)) continue;
    prs[pr.exerciseId] = {
      exerciseId: best.exerciseId,
      exerciseName: best.exerciseName,
      type: best.type === 'isometric_seconds' ? 'isometric_seconds' : 'reps',
      value: best.value,
      previousValue: local?.value,
      achievedAt: best.achievedAt,
      sessionId: best.sessionId,
    };
    prsChanged = true;
    restored += 1;
  }

  // Exercicios que existem no IDB mas nao tem nenhum PR local (ex.: localStorage limpo).
  const exerciseIds = new Set(valid.map(e => e.exerciseId));
  for (const exerciseId of exerciseIds) {
    if (prs[exerciseId]) continue;
    const best = valid
      .filter(e => e.exerciseId === exerciseId && (e.type === 'reps' || e.type === 'isometric_seconds'))
      .reduce((winner, e) => (!winner || e.value > winner.value ? e : winner), null as RecordEntry | null);
    if (!best) continue;
    prs[exerciseId] = {
      exerciseId: best.exerciseId,
      exerciseName: best.exerciseName,
      type: best.type === 'isometric_seconds' ? 'isometric_seconds' : 'reps',
      value: best.value,
      achievedAt: best.achievedAt,
      sessionId: best.sessionId,
    };
    prsChanged = true;
    restored += 1;
  }

  if (prsChanged) writeLocalPrs(prs);
  return { migrated, restored };
}
