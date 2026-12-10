import type { Exercise } from '../types';

export interface DemonstrationResolution {
  /** Exercício cujo motor visual será desenhado. */
  mediaExercise: Exercise;
  /** Exercício base quando a demo é herdada. */
  inheritedFrom: Exercise | null;
  /** Falso quando não há ficha/visual suficiente. */
  hasSpecific: boolean;
}

function sameSet(a: string[] = [], b: string[] = []): boolean {
  const left = [...a].sort().join('|');
  const right = [...b].sort().join('|');
  return left === right;
}

/**
 * Demo própria só para o próprio movimento. Variação que muda só pegada/amplitude/tempo
 * herda a demonstração do base e recebe rótulo visível. Nunca fabrica quadro.
 */
export function resolveDemonstration(exercise: Exercise, all: Exercise[]): DemonstrationResolution {
  if (exercise.executionSteps.length === 0) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: false };
  }

  const DIFF_ORDER = ['Iniciante', 'Intermediário', 'Avançado', 'Elite'];

  const parent = all
    .filter(item => item.id !== exercise.id && (
      item.variacoes?.includes(exercise.id) || exercise.variacoes?.includes(item.id)
    ))
    .filter(item => DIFF_ORDER.indexOf(item.difficulty) < DIFF_ORDER.indexOf(exercise.difficulty))
    .sort((a, b) => DIFF_ORDER.indexOf(a.difficulty) - DIFF_ORDER.indexOf(b.difficulty))[0];

  if (!parent) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: true };
  }

  const changedPath = parent.padrao !== exercise.padrao
    || parent.animationType !== exercise.animationType
    || Boolean(parent.estatico) !== Boolean(exercise.estatico)
    || !sameSet(parent.equipamento, exercise.equipamento);

  if (changedPath) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: true };
  }

  return { mediaExercise: parent, inheritedFrom: parent, hasSpecific: true };
}