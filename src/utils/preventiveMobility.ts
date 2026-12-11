/**
 * Fase 5: ligação preventiva pura entre o treino do dia e as rotinas de
 * mobilidade existentes. Mapeia articulações por padrão motor e por adaptações
 * já declaradas no exercício; não cria rotina nem inventa articulação.
 */

import type { Exercise, MovementPattern } from '../types';
import { MOBILITY_ROUTINES, type MobilityRoutine } from '../data/mobilityRoutinesData';

export const PREVENTIVE_JOINTS = ['punho', 'ombro', 'cotovelo', 'joelho', 'lombar', 'tornozelo', 'quadril'] as const;
export type PreventiveJoint = (typeof PREVENTIVE_JOINTS)[number];

type MobilityRegion = MobilityRoutine['region'];

const PATTERN_JOINTS: Partial<Record<MovementPattern, PreventiveJoint[]>> = {
  'empurrar-horizontal': ['punho', 'ombro', 'cotovelo'],
  'empurrar-vertical': ['punho', 'ombro', 'cotovelo'],
  mergulhos: ['punho', 'ombro', 'cotovelo'],
  'puxar-vertical': ['punho', 'ombro', 'cotovelo'],
  'puxar-horizontal': ['ombro', 'cotovelo', 'punho'],
  'core-anterior': ['lombar', 'quadril'],
  'core-lateral': ['lombar', 'quadril'],
  'costas-baixa': ['lombar', 'quadril'],
  'agachamento-pernas': ['quadril', 'joelho', 'tornozelo'],
  skills: ['ombro', 'punho', 'quadril'],
};

const JOINT_REGIONS: Record<PreventiveJoint, MobilityRegion[]> = {
  punho: ['punhos'],
  ombro: ['ombros'],
  cotovelo: ['cotovelos', 'ombros'],
  joelho: ['pernas', 'joelhos'],
  lombar: ['toracica', 'quadril'],
  tornozelo: ['pernas', 'tornozelos'],
  quadril: ['pernas', 'quadril'],
};

function isJoint(key: string): key is PreventiveJoint {
  return (PREVENTIVE_JOINTS as readonly string[]).includes(key);
}

/** Articulações de um exercício: adaptações declaradas + padrão motor. */
export function jointsForExercise(exercise: Exercise): PreventiveJoint[] {
  const found = new Set<PreventiveJoint>();
  Object.keys(exercise.adaptacoes ?? {}).forEach(key => {
    if (isJoint(key)) found.add(key);
  });
  for (const joint of (exercise.padrao ? PATTERN_JOINTS[exercise.padrao] ?? [] : [])) found.add(joint);
  return PREVENTIVE_JOINTS.filter(joint => found.has(joint));
}

export interface PreventiveRoutineMatch {
  routine: MobilityRoutine;
  matchedJoints: PreventiveJoint[];
}

export interface PreventiveMobility {
  joints: PreventiveJoint[];
  routines: PreventiveRoutineMatch[];
  unmatchedJoints: PreventiveJoint[];
}

/**
 * Dado o treino do dia, devolve as rotinas existentes que cobrem as articulações
 * envolvidas. Ordem determinística: articulações canônicas e, em cada região,
 * preparação antes de mobilidade (spec §2.1).
 */
export function preventiveMobilityForExercises(exercises: Exercise[]): PreventiveMobility {
  const jointSet = new Set<PreventiveJoint>();
  exercises.forEach(exercise => jointsForExercise(exercise).forEach(joint => jointSet.add(joint)));
  const joints = PREVENTIVE_JOINTS.filter(joint => jointSet.has(joint));

  const byRoutine = new Map<string, PreventiveRoutineMatch>();
  const unmatchedJoints: PreventiveJoint[] = [];

  for (const joint of joints) {
    let matched = false;
    for (const region of JOINT_REGIONS[joint]) {
      const candidates = MOBILITY_ROUTINES.filter(routine => routine.region === region);
      const routine = candidates.find(item => item.kind === 'preparacao') ?? candidates[0];
      if (!routine) continue;
      matched = true;
      const existing = byRoutine.get(routine.id);
      if (existing) {
        if (!existing.matchedJoints.includes(joint)) existing.matchedJoints.push(joint);
      } else {
        byRoutine.set(routine.id, { routine, matchedJoints: [joint] });
      }
      break;
    }
    if (!matched) unmatchedJoints.push(joint);
  }

  // Preserva a ordem do catálogo de rotinas para leitura estável.
  const routines = MOBILITY_ROUTINES
    .filter(routine => byRoutine.has(routine.id))
    .map(routine => byRoutine.get(routine.id) as PreventiveRoutineMatch);

  return { joints, routines, unmatchedJoints };
}