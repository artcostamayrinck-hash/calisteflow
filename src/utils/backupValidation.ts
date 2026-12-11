/** Validação pura de bundles de backup. Sem storage, para ser testável isolada. */

import type { FullBackupBundle } from './storage';
import { validateBodyMeasurement } from './bodyMeasurementValidation.ts';
import { validateWellnessLog } from './wellnessValidation.ts';
import { validateGoal } from './goalValidation.ts';
import { SCHEMA_VERSION } from './schemaV3.ts';

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  summary?: {
    historyCount: number;
    routinesCount: number;
    prsCount: number;
    exportedAt?: string;
    version?: string;
  };
}

export function validateBackupBundle(data: unknown): BackupValidationResult {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Arquivo inválido: o formato não é um objeto JSON válido.' };
  }

  const obj = data as Partial<FullBackupBundle>;

  if (typeof obj.schemaVersion === 'number' && obj.schemaVersion > SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Backup de uma versão mais nova (schema ${obj.schemaVersion}). Atualize o app antes de importar.`,
    };
  }

  if (Array.isArray(obj.bodyMeasurements)) {
    for (let i = 0; i < obj.bodyMeasurements.length; i += 1) {
      const check = validateBodyMeasurement(obj.bodyMeasurements[i]);
      if (!check.valid) {
        return { valid: false, error: `Medida corporal ${i + 1} inválida: ${check.errors.join('; ')}` };
      }
    }
  }

  if (Array.isArray(obj.wellnessLogs)) {
    for (let i = 0; i < obj.wellnessLogs.length; i += 1) {
      const check = validateWellnessLog(obj.wellnessLogs[i]);
      if (!check.valid) {
        return { valid: false, error: `Registro de bem-estar ${i + 1} inválido: ${check.errors.join('; ')}` };
      }
    }
  }

  if (Array.isArray(obj.goals)) {
    for (let i = 0; i < obj.goals.length; i += 1) {
      const check = validateGoal(obj.goals[i]);
      if (!check.valid) {
        return { valid: false, error: `Objetivo ${i + 1} inválido: ${check.errors.join('; ')}` };
      }
    }
  }

  if (!obj.history && !obj.routines && !obj.weeklyPlan) {
    return {
      valid: false,
      error: 'Arquivo não reconhecido: não foram encontrados dados de treino, rotinas ou planejamento do CalisteFlow.',
    };
  }

  const history = Array.isArray(obj.history) ? obj.history : [];
  const routines = Array.isArray(obj.routines) ? obj.routines : [];
  const prsCount = obj.personalRecords && typeof obj.personalRecords === 'object'
    ? Object.keys(obj.personalRecords).length
    : 0;

  return {
    valid: true,
    summary: {
      historyCount: history.length,
      routinesCount: routines.length,
      prsCount,
      exportedAt: obj.exportedAt,
      version: obj.version || '1.0.0',
    },
  };
}