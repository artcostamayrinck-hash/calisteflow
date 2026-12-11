/** Validação pura de objetivos (Fase 5). Sem storage. */

import type { Goal, GoalCriteria } from '../types';
import type { ValidationResult } from './wellnessValidation';

const KINDS = ['skill', 'strength', 'endurance', 'body', 'habit'] as const;
const STATUSES = ['active', 'completed', 'paused', 'abandoned'] as const;
const CRITERIA_TYPES = ['record', 'assessment', 'skill'] as const;
const COMPARATORS = ['gte', 'lte'] as const;

function finite(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateCriteria(criteria: GoalCriteria | undefined, errors: string[]): void {
  if (!criteria || typeof criteria !== 'object') {
    errors.push('critério ausente');
    return;
  }
  if (!CRITERIA_TYPES.includes(criteria.type)) errors.push('tipo de critério inválido');
  if (!COMPARATORS.includes(criteria.comparator)) errors.push('comparador inválido');
  if (!finite(criteria.target)) errors.push('meta do critério inválida');
  if (criteria.type === 'record' && (!criteria.exerciseId || criteria.exerciseId.length === 0)) {
    errors.push('critério de recorde sem exercício');
  }
  if (criteria.type === 'assessment' && (!criteria.metric || criteria.metric.length === 0)) {
    errors.push('critério de avaliação sem métrica');
  }
  if (criteria.type === 'skill' && (!criteria.skillId || criteria.skillId.length === 0)) {
    errors.push('critério de habilidade sem skill');
  }
}

export function validateGoal(goal: Partial<Goal> | null | undefined): ValidationResult {
  const errors: string[] = [];
  if (!goal || typeof goal !== 'object') return { valid: false, errors: ['objetivo ausente'] };
  if (typeof goal.id !== 'string' || goal.id.length === 0) errors.push('sem id');
  if (typeof goal.title !== 'string' || goal.title.trim().length === 0) errors.push('sem título');
  if (!KINDS.includes(goal.kind as (typeof KINDS)[number])) errors.push('tipo de objetivo inválido');
  if (!STATUSES.includes(goal.status as (typeof STATUSES)[number])) errors.push('status inválido');
  if (!finite(goal.target)) errors.push('meta inválida');
  if (goal.baseline !== undefined && !finite(goal.baseline)) errors.push('baseline inválido');
  validateCriteria(goal.criteria, errors);
  return { valid: errors.length === 0, errors };
}