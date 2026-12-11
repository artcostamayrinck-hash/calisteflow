/** Validação pura de registros de bem-estar (Fase 5). Sem storage. */

import type { WellnessLog, WellnessPainArea } from '../types';

export const SLEEP_HOURS_RANGE = { min: 0, max: 24 } as const;
export const SCALE_1_5 = { min: 1, max: 5 } as const;
const PAIN_AREAS: WellnessPainArea[] = ['punho', 'ombro', 'cotovelo', 'joelho', 'lombar', 'tornozelo', 'quadril'];

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function inRange(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/** Ausência de todos os sinais não é um registro: não gravamos log vazio. */
export function validateWellnessLog(log: Partial<WellnessLog> | null | undefined): ValidationResult {
  const errors: string[] = [];
  if (!log || typeof log !== 'object') return { valid: false, errors: ['registro ausente'] };
  if (typeof log.id !== 'string' || log.id.length === 0) errors.push('sem id');
  if (typeof log.date !== 'string' || !Number.isFinite(new Date(log.date).getTime())) errors.push('data inválida');

  let hasSignal = false;
  if (log.sleepHours !== undefined) {
    hasSignal = true;
    if (!inRange(log.sleepHours, SLEEP_HOURS_RANGE.min, SLEEP_HOURS_RANGE.max)) errors.push('sono fora de 0–24 h');
  }
  for (const [key, label] of [
    ['sleepQuality', 'qualidade do sono'],
    ['fatigue', 'fadiga'],
    ['soreness', 'dor muscular'],
    ['recovery', 'recuperação'],
  ] as const) {
    const value = log[key];
    if (value !== undefined) {
      hasSignal = true;
      if (!inRange(value, SCALE_1_5.min, SCALE_1_5.max)) errors.push(`${label} fora de 1–5`);
    }
  }
  if (log.painAreas !== undefined) {
    hasSignal = true;
    if (!Array.isArray(log.painAreas) || log.painAreas.some(area => !PAIN_AREAS.includes(area))) {
      errors.push('área de dor inválida');
    }
  }
  if (!hasSignal) errors.push('nenhum sinal de bem-estar informado');

  return { valid: errors.length === 0, errors };
}