/**
 * Metas preset aprovadas na F5. Cada uma lê dados que já existem; o alvo é de
 * produto, não promessa. Presets sem ficha de exercício não devem ser exibidos.
 */

import type { Goal, GoalKind } from '../types';

export interface GoalPreset {
  id: string;
  title: string;
  kind: GoalKind;
  target: number;
  unit: string;
  /** Ficha de exercício exigida para o preset aparecer (null = skill). */
  exerciseId: string | null;
  criteria: Goal['criteria'];
  /** Texto de conclusão, sempre visível. */
  completion: string;
}

export const GOAL_PRESETS: GoalPreset[] = [
  {
    id: 'primeira-barra',
    title: 'Primeira barra fixa',
    kind: 'strength',
    target: 1,
    unit: 'rep',
    exerciseId: 'pullup',
    criteria: { type: 'record', exerciseId: 'pullup', recordType: 'reps', comparator: 'gte', target: 1, unit: 'rep' },
    completion: 'Conclui quando 1 rep de barra fixa estiver registrada.',
  },
  {
    id: 'dez-barras',
    title: '10 barras fixas',
    kind: 'strength',
    target: 10,
    unit: 'reps',
    exerciseId: 'pullup',
    criteria: { type: 'record', exerciseId: 'pullup', recordType: 'reps', comparator: 'gte', target: 10, unit: 'reps' },
    completion: 'Conclui quando 10 reps de barra fixa estiverem registradas.',
  },
  {
    id: 'vinte-flexoes',
    title: '20 flexões',
    kind: 'strength',
    target: 20,
    unit: 'reps',
    exerciseId: 'pushup',
    criteria: { type: 'record', exerciseId: 'pushup', recordType: 'reps', comparator: 'gte', target: 20, unit: 'reps' },
    completion: 'Conclui quando 20 reps de flexão estiverem registradas.',
  },
  {
    id: 'vinte-diamante',
    title: '20 flexões diamante',
    kind: 'strength',
    target: 20,
    unit: 'reps',
    exerciseId: 'diamondpushup',
    criteria: { type: 'record', exerciseId: 'diamondpushup', recordType: 'reps', comparator: 'gte', target: 20, unit: 'reps' },
    completion: 'Conclui quando 20 reps de flexão diamante estiverem registradas.',
  },
  {
    id: 'parada-mao',
    title: 'Parada de mão',
    kind: 'skill',
    target: 1,
    unit: 'nó dominado',
    exerciseId: null,
    criteria: { type: 'skill', skillId: 'sk_handstand', comparator: 'gte', target: 1, unit: 'nó dominado' },
    completion: 'Conclui quando o nó da parada de mão estiver dominado na árvore de habilidades.',
  },
  {
    id: 'lsit-20s',
    title: 'L-sit 20 s',
    kind: 'endurance',
    target: 20,
    unit: 's',
    exerciseId: 'lsit',
    criteria: { type: 'record', exerciseId: 'lsit', recordType: 'isometric_seconds', comparator: 'gte', target: 20, unit: 's' },
    completion: 'Conclui quando 20 s de L-sit estiverem registrados.',
  },
  {
    id: 'front-lever-10s',
    title: 'Front lever 10 s',
    kind: 'endurance',
    target: 10,
    unit: 's',
    exerciseId: 'frontlever',
    criteria: { type: 'record', exerciseId: 'frontlever', recordType: 'isometric_seconds', comparator: 'gte', target: 10, unit: 's' },
    completion: 'Conclui quando 10 s de front lever estiverem registrados.',
  },
];

/** Cria um Goal ativo a partir do preset. Baseline nunca é inventado. */
export function goalFromPreset(preset: GoalPreset, nowIso = new Date().toISOString(), id = `goal-${preset.id}-${Date.now()}`): Goal {
  return {
    id,
    kind: preset.kind,
    title: preset.title,
    target: preset.target,
    unit: preset.unit,
    status: 'active',
    criteria: preset.criteria,
    createdAt: nowIso,
    updatedAt: nowIso,
    schemaVersion: 3,
  };
}