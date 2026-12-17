/**
 * Persistência das entidades novas do schema v3.
 * Fonte primária: IndexedDB. Sem IDB (Safari privado/cota) a escrita devolve
 * falha explícita; nunca finge ter gravado.
 */

import type { Assessment, BodyMeasurement, Goal, RecordEntry, WellnessLog } from '../types';
import { idbStorage } from './indexedDb';
import { validateBodyMeasurement } from './bodyMeasurementValidation';
import { validateWellnessLog } from './wellnessValidation';
import { validateGoal } from './goalValidation';

export { BODY_LIMITS, validateBodyMeasurement } from './bodyMeasurementValidation';
export { validateWellnessLog } from './wellnessValidation';
export { validateGoal } from './goalValidation';
export type { ValidationResult } from './bodyMeasurementValidation';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

async function saveOne(store: string, item: { id: string }): Promise<SaveResult> {
  if (!item || typeof item.id !== 'string' || item.id.length === 0) {
    return { ok: false, error: 'registro sem id' };
  }
  const ok = await idbStorage.put(store, item);
  return ok ? { ok: true } : { ok: false, error: 'IndexedDB indisponível ou gravação falhou' };
}

export async function saveBodyMeasurement(measurement: BodyMeasurement): Promise<SaveResult> {
  const validation = validateBodyMeasurement(measurement);
  if (!validation.valid) return { ok: false, error: validation.errors.join('; ') };
  return saveOne('measurements', measurement);
}

export async function getBodyMeasurements(): Promise<BodyMeasurement[]> {
  const all = await idbStorage.getAll<BodyMeasurement>('measurements');
  return all.sort((a, b) => new Date(b.measuredAt || b.date).getTime() - new Date(a.measuredAt || a.date).getTime());
}

export async function deleteBodyMeasurement(id: string): Promise<boolean> {
  return idbStorage.delete('measurements', id);
}

export async function saveAssessment(assessment: Assessment): Promise<SaveResult> {
  if (!assessment.protocol) return { ok: false, error: 'avaliação sem protocolo' };
  return saveOne('assessments', assessment);
}

export async function getAssessments(): Promise<Assessment[]> {
  const all = await idbStorage.getAll<Assessment>('assessments');
  return all.sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
}

/** Registro de recorde valido: exercicio informado e valor numerico finito e positivo. */
export function isValidRecordEntry(value: unknown): value is RecordEntry {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<RecordEntry>;
  return (
    typeof record.exerciseId === 'string' &&
    record.exerciseId.length > 0 &&
    typeof record.value === 'number' &&
    Number.isFinite(record.value) &&
    record.value > 0
  );
}

export async function saveRecordEntry(record: RecordEntry): Promise<SaveResult> {
  if (!isValidRecordEntry(record)) {
    return { ok: false, error: 'recorde precisa de exercício e valor positivo' };
  }
  return saveOne('records', record);
}

export async function getRecordEntries(): Promise<RecordEntry[]> {
  const all = await idbStorage.getAll<RecordEntry>('records');
  const timeOf = (iso: unknown): number => {
    const t = new Date(iso as string).getTime();
    return Number.isFinite(t) ? t : 0;
  };
  return all.filter(isValidRecordEntry).sort((a, b) => timeOf(b.achievedAt) - timeOf(a.achievedAt));
}

/** Registro diário de bem-estar. Um log por data; id estável derivado da data. */
export async function saveWellnessLog(log: WellnessLog): Promise<SaveResult> {
  const validation = validateWellnessLog(log);
  if (!validation.valid) return { ok: false, error: validation.errors.join('; ') };
  return saveOne('wellness', log);
}

export async function getWellnessLogs(): Promise<WellnessLog[]> {
  const all = await idbStorage.getAll<WellnessLog>('wellness');
  return all.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export async function deleteWellnessLog(id: string): Promise<boolean> {
  return idbStorage.delete('wellness', id);
}

/** Objetivo declarado. Vários podem coexistir; nada é inferido na gravação. */
export async function saveGoal(goal: Goal): Promise<SaveResult> {
  const validation = validateGoal(goal);
  if (!validation.valid) return { ok: false, error: validation.errors.join('; ') };
  return saveOne('goals', goal);
}

export async function getGoals(): Promise<Goal[]> {
  const all = await idbStorage.getAll<Goal>('goals');
  return all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function deleteGoal(id: string): Promise<boolean> {
  return idbStorage.delete('goals', id);
}