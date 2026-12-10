/** Validação pura das medidas corporais. Sem storage, para ser testável isolada. */

import type { BodyMeasurement } from '../types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export const BODY_LIMITS = {
  weightKg: { min: 20, max: 400, label: 'peso' },
  heightCm: { min: 80, max: 250, label: 'altura' },
  bodyFatPct: { min: 3, max: 70, label: 'gordura corporal' },
  circumferenceCm: { min: 10, max: 250, label: 'circunferência' },
} as const;

function checkRange(value: number | undefined, limits: { min: number; max: number }): boolean {
  if (value === undefined) return true;
  return Number.isFinite(value) && value >= limits.min && value <= limits.max;
}

export function validateBodyMeasurement(input: Partial<BodyMeasurement>): ValidationResult {
  const errors: string[] = [];

  if (!input.date) {
    errors.push('data é obrigatória');
  } else {
    const t = new Date(`${input.date}T00:00:00`).getTime();
    if (!Number.isFinite(t)) errors.push('data inválida');
    else if (t > Date.now() + 86400000) errors.push('data não pode ser futura');
    else if (new Date(t).getFullYear() < 2000) errors.push('data não pode ser antes de 2000');
  }

  const hasValue = [
    input.weightKg,
    input.heightCm,
    input.bodyFatPct,
    ...Object.values(input.circumferencesCm ?? {}),
  ].some(value => Number.isFinite(value));
  if (!hasValue) errors.push('informe ao menos uma medida');

  if (!checkRange(input.weightKg, BODY_LIMITS.weightKg)) {
    errors.push(`peso deve ficar entre ${BODY_LIMITS.weightKg.min} e ${BODY_LIMITS.weightKg.max} kg`);
  }
  if (!checkRange(input.heightCm, BODY_LIMITS.heightCm)) {
    errors.push(`altura deve ficar entre ${BODY_LIMITS.heightCm.min} e ${BODY_LIMITS.heightCm.max} cm`);
  }
  if (!checkRange(input.bodyFatPct, BODY_LIMITS.bodyFatPct)) {
    errors.push(`gordura corporal deve ficar entre ${BODY_LIMITS.bodyFatPct.min} e ${BODY_LIMITS.bodyFatPct.max}%`);
  }
  if (input.bodyFatPct !== undefined && !input.bodyFatMethod) {
    errors.push('gordura corporal exige o método medido informado');
  }
  Object.entries(input.circumferencesCm ?? {}).forEach(([key, value]) => {
    if (!checkRange(value, BODY_LIMITS.circumferenceCm)) {
      errors.push(`${key} deve ficar entre ${BODY_LIMITS.circumferenceCm.min} e ${BODY_LIMITS.circumferenceCm.max} cm`);
    }
  });

  return { valid: errors.length === 0, errors };
}