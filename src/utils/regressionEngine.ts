import type { WorkoutSession } from '../types';
import { getExerciseById } from '../data/exercisesData';

export interface RegressionSuggestion {
  exerciseId: string;
  exerciseName: string;
  suggestedExerciseId: string;
  suggestedExerciseName: string;
  reason: string;
  consecutiveMisses: number;
}

/**
 * Verifica se um exercício ficou abaixo da meta em 2 treinos seguidos no histórico.
 * Em caso positivo, retorna a sugestão automática de regressão biomecânica sem tom punitivo.
 */
export function checkAutomaticRegression(
  exerciseId: string,
  history: WorkoutSession[],
  targetReps?: number,
  targetHoldSeconds?: number
): RegressionSuggestion | null {
  if (!history || history.length === 0 || !exerciseId) return null;

  // Filtrar sessões mais recentes que contêm esse exercício (ordenadas da mais recente para a mais antiga)
  const sessionsWithEx = history
    .filter(s => s.exercises && s.exercises.some(e => e.exerciseId === exerciseId))
    .sort((a, b) => new Date(b.startTime || 0).getTime() - new Date(a.startTime || 0).getTime())
    .slice(0, 5);

  if (sessionsWithEx.length < 2) return null;

  const currentExercise = getExerciseById(exerciseId);
  if (!currentExercise || !currentExercise.regressoes || currentExercise.regressoes.length === 0) {
    return null;
  }

  const suggestedId = currentExercise.regressoes[0];
  const suggestedEx = getExerciseById(suggestedId);
  if (!suggestedEx) return null;

  let consecutiveMisses = 0;

  for (const session of sessionsWithEx.slice(0, 2)) {
    const record = session.exercises.find(e => e.exerciseId === exerciseId);
    if (!record || !record.sets || record.sets.length === 0) {
      consecutiveMisses++;
      continue;
    }

    const completedSets = record.sets.filter(s => s.completed);
    if (completedSets.length === 0) {
      consecutiveMisses++;
      continue;
    }

    const tReps = targetReps || currentExercise.defaultReps || 10;
    const tSeconds = targetHoldSeconds || currentExercise.defaultHoldSeconds || 30;

    if (currentExercise.estatico || currentExercise.type === 'isometric') {
      const totalSec = completedSets.reduce((sum, s) => sum + (s.completedSeconds || 0), 0);
      const avgSec = totalSec / completedSets.length;
      if (avgSec < tSeconds * 0.85) {
        consecutiveMisses++;
      }
    } else {
      const totalReps = completedSets.reduce((sum, s) => sum + (s.completedReps || 0), 0);
      const avgReps = totalReps / completedSets.length;
      if (avgReps < tReps * 0.85) {
        consecutiveMisses++;
      }
    }
  }

  if (consecutiveMisses >= 2) {
    return {
      exerciseId,
      exerciseName: currentExercise.name,
      suggestedExerciseId: suggestedId,
      suggestedExerciseName: suggestedEx.name,
      consecutiveMisses,
      reason:
        'Regredir a alavanca constrói a base muscular e articular para avançar com consistência e sem dores.',
    };
  }

  return null;
}

