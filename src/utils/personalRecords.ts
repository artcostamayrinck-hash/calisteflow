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
import { isValidRecordEntry } from './healthStorage';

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

function isValidPr(value: unknown): value is PersonalRecord {
  if (!value || typeof value !== 'object') return false;
  const pr = value as Partial<PersonalRecord>;
  return (
    typeof pr.exerciseId === 'string' &&
    pr.exerciseId.length > 0 &&
    (pr.type === 'reps' || pr.type === 'isometric_seconds') &&
    typeof pr.value === 'number' &&
    Number.isFinite(pr.value) &&
    pr.value > 0
  );
}

/** PR invalido e tratado como ausente; nunca contamina o mapa local nem o IDB. */
function sanitizeLocalPrs(raw: Record<string, PersonalRecord>): Record<string, PersonalRecord> {
  const clean: Record<string, PersonalRecord> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [key, pr] of Object.entries(raw)) {
    if (!isValidPr(pr) || pr.exerciseId !== key) continue;
    const previousValue = typeof pr.previousValue === 'number' && Number.isFinite(pr.previousValue) && pr.previousValue > 0
      ? pr.previousValue
      : undefined;
    clean[key] = { ...pr, previousValue };
  }
  return clean;
}

function writeLocalPrs(prs: Record<string, PersonalRecord>): void {
  try {
    localStorage.setItem(PRS_KEY, JSON.stringify(sanitizeLocalPrs(prs)));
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
  if (!isValidPr(record)) return;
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
    const prs = sanitizeLocalPrs(getPersonalRecords());
    const existing = isValidPr(prs[exerciseId]) ? prs[exerciseId] : undefined;
    const safeValue = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
    const isNew = safeValue > 0 && (!existing || safeValue > existing.value);

    if (isNew) {
      const sameSession = existing?.sessionId === sessionId && existing.type === type;
      const previousValue = sameSession ? existing.previousValue : existing?.value;
      const record: PersonalRecord = {
        exerciseId,
        exerciseName,
        type,
        value: safeValue,
        previousValue: typeof previousValue === 'number' && Number.isFinite(previousValue) && previousValue > 0 ? previousValue : undefined,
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
        value: safeValue,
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
        value: typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0,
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
  // Base invalida (texto, NaN, Infinity, zero ou negativa) e tratada como ausente.
  const prior = entries
    .filter(e => isValidRecordEntry(e) && e.exerciseId === exerciseId && e.type === type && e.sessionId !== sessionId && e.id !== entryId)
    .sort((a, b) => b.value - a.value);
  const baselineFromIdb = prior[0];

  const localPrs = sanitizeLocalPrs(getPersonalRecords());
  const localExisting = isValidPr(localPrs[exerciseId]) ? localPrs[exerciseId] : undefined;
  let baseline: { value: number; exerciseName: string; achievedAt: string; sessionId?: string; previousValue?: number } | null = null;
  if (baselineFromIdb) {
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
      achievedAt: sameSessionLocal && localExisting ? localExisting.achievedAt : nowIso,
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
 * 1. Saneia registros invalidos (valor nao numerico, nao finito ou <= 0) da loja
 *    records e do mapa local; eles sao tratados como ausentes, nunca como base.
 * 2. PR que so existe em localStorage (dados da Onda 4) vira RecordEntry no IDB.
 * 3. O PR local passa a refletir o maior recorde do IDB, se estiver atrasado.
 * Nunca sobrescreve um valor maior por um menor e nunca apaga entradas validas.
 */
export async function reconcilePersonalRecords(): Promise<{ migrated: number; restored: number; sanitized: number }> {
  let entries: RecordEntry[] = [];
  try {
    entries = await idbStorage.getAll<RecordEntry>('records');
  } catch {
    return { migrated: 0, restored: 0, sanitized: 0 };
  }
  let sanitized = 0;
  for (const entry of entries) {
    if (isValidRecordEntry(entry)) continue;
    const id = entry && typeof (entry as { id?: unknown }).id === 'string' ? (entry as { id: string }).id : null;
    if (id && await idbStorage.delete('records', id)) sanitized += 1;
  }
  const valid = entries.filter(isValidRecordEntry);
  const rawPrs = getPersonalRecords();
  const prs = sanitizeLocalPrs(rawPrs);
  let prsChanged = Object.keys(prs).length !== Object.keys(rawPrs).length;
  let migrated = 0;
  let restored = 0;

  for (const pr of Object.values(prs)) {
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
  return { migrated, restored, sanitized };
}
