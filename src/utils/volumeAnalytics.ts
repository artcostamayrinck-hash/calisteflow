/**
 * Motor Analítico Local de Volume Load & Alerta de Picos (6.4)
 * IMPORTANTE: Todas as métricas de carga e equilíbrio são estimativas locais com fins educativos
 * para planejamento de treino e NÃO substituem diagnóstico clínico nem orientação de profissional CREF.
 */

import type { MuscleGroup, WorkoutSession } from '../types';
import { getExerciseById, MUSCLE_LABELS } from '../data/exercisesData';
import { getStoredUserProfile } from './storage';

export interface MuscleVolumeLoadSummary {
  muscle: MuscleGroup;
  muscleLabel: string;
  currentWeekLoadKg: number;
  rollingFourWeekAvgKg: number;
  ratio: number; // current / baseline (1.0 = igual à média de 4 sem.)
  isSpike: boolean;
  weeklySets: number;
}

export interface VolumeLoadAnalysis {
  usedBodyWeightKg: number;
  isDefaultBodyWeight: boolean;
  totalCurrentWeekLoadKg: number;
  totalRollingFourWeekAvgKg: number;
  acuteChronicRatio: number | null;
  hasSpikeAlert: boolean;
  spikeMuscles: MuscleVolumeLoadSummary[];
  muscleBreakdown: MuscleVolumeLoadSummary[];
  disclaimer: string;
}

function getRelativeBodyWeightLeverage(exerciseId: string): number {
  const id = exerciseId.toLowerCase();
  if (id.includes('pullup') || id.includes('chinup') || id.includes('barra') || id.includes('dip') || id.includes('mergulho') || id.includes('muscleup')) {
    return 0.95;
  }
  if (id.includes('hspu') || id.includes('handstand') || id.includes('planche') || id.includes('frontlever')) {
    return 0.9;
  }
  if (id.includes('pistol') || id.includes('agachamento') || id.includes('squat') || id.includes('afundo')) {
    return 0.85;
  }
  if (id.includes('australian') || id.includes('remada')) {
    return 0.55;
  }
  if (id.includes('pike') || id.includes('flexao') || id.includes('pushup') || id.includes('plank') || id.includes('prancha')) {
    return 0.65;
  }
  return 0.5;
}

function computeSessionExerciseLoad(
  ex: WorkoutSession['exercises'][number],
  bodyWeightKg: number
): { loadKg: number; setsCompleted: number; muscles: { primary: MuscleGroup[]; secondary: MuscleGroup[] } } {
  const exMeta = getExerciseById(ex.exerciseId);
  const leverage = getRelativeBodyWeightLeverage(ex.exerciseId);

  let loadKg = 0;
  let setsCompleted = 0;

  ex.sets.forEach(setRec => {
    if (!setRec.completed) return;
    setsCompleted++;
    const externalKg = typeof setRec.weightKg === 'number' && setRec.weightKg > 0 ? setRec.weightKg : 0;
    const effectiveMassKg = bodyWeightKg * leverage + externalKg;

    if (typeof setRec.completedReps === 'number' && setRec.completedReps > 0) {
      loadKg += setRec.completedReps * effectiveMassKg;
    } else if (typeof setRec.completedSeconds === 'number' && setRec.completedSeconds > 0) {
      // Converte segundos de tensão isométrica em equivalente de carga (TUT / 3s ~ 1 rep estimada)
      loadKg += (setRec.completedSeconds / 3) * effectiveMassKg;
    }
  });

  return {
    loadKg,
    setsCompleted,
    muscles: {
      primary: exMeta?.primaryMuscles || [],
      secondary: exMeta?.secondaryMuscles || [],
    },
  };
}

export function analyzeWeeklyVolumeLoad(history: WorkoutSession[]): VolumeLoadAnalysis {
  const profile = getStoredUserProfile();
  const hasSavedWeight = typeof profile?.bodyWeightKg === 'number' && profile.bodyWeightKg >= 25;
  const usedBodyWeightKg = hasSavedWeight ? profile!.bodyWeightKg! : 70;

  const nowMs = Date.now();
  const oneWeekMs = 7 * 86400000;
  const fiveWeeksMs = 35 * 86400000;

  const currentWeekByMuscle: Partial<Record<MuscleGroup, number>> = {};
  const currentSetsByMuscle: Partial<Record<MuscleGroup, number>> = {};
  const prevFourWeeksByMuscle: Partial<Record<MuscleGroup, number>> = {};

  let totalCurrent = 0;
  let totalPrevFourWeeks = 0;

  history.forEach(session => {
    const timeMs = new Date(session.endTime || session.startTime).getTime();
    if (Number.isNaN(timeMs) || nowMs - timeMs > fiveWeeksMs || timeMs > nowMs + 60000) return;

    const isCurrentWeek = nowMs - timeMs <= oneWeekMs;

    session.exercises.forEach(ex => {
      const exMeta = getExerciseById(ex.exerciseId);
      // Exclui aquecimento e alongamento da carga estrutural semanal
      if (exMeta?.fase === 'aquecimento' || exMeta?.fase === 'alongamento') return;

      const { loadKg, setsCompleted, muscles } = computeSessionExerciseLoad(ex, usedBodyWeightKg);
      if (loadKg <= 0) return;

      if (isCurrentWeek) totalCurrent += loadKg;
      else totalPrevFourWeeks += loadKg;

      const targets = muscles.primary.length > 0 ? muscles.primary : session.musclesWorked || [];
      targets.forEach(m => {
        if (isCurrentWeek) {
          currentWeekByMuscle[m] = (currentWeekByMuscle[m] || 0) + loadKg;
          currentSetsByMuscle[m] = (currentSetsByMuscle[m] || 0) + setsCompleted;
        } else {
          prevFourWeeksByMuscle[m] = (prevFourWeeksByMuscle[m] || 0) + loadKg;
        }
      });

      muscles.secondary.forEach(m => {
        if (isCurrentWeek) {
          currentWeekByMuscle[m] = (currentWeekByMuscle[m] || 0) + loadKg * 0.45;
          currentSetsByMuscle[m] = (currentSetsByMuscle[m] || 0) + Math.round(setsCompleted * 0.5);
        } else {
          prevFourWeeksByMuscle[m] = (prevFourWeeksByMuscle[m] || 0) + loadKg * 0.45;
        }
      });
    });
  });

  const totalRollingAvg = totalPrevFourWeeks / 4;
  const acuteChronicRatio =
    totalRollingAvg >= 500 ? Number((totalCurrent / totalRollingAvg).toFixed(2)) : null;

  const allMuscles = new Set<MuscleGroup>([
    ...(Object.keys(currentWeekByMuscle) as MuscleGroup[]),
    ...(Object.keys(prevFourWeeksByMuscle) as MuscleGroup[]),
  ]);

  const muscleBreakdown: MuscleVolumeLoadSummary[] = Array.from(allMuscles)
    .map(muscle => {
      const curr = Math.round(currentWeekByMuscle[muscle] || 0);
      const avg4w = Math.round((prevFourWeeksByMuscle[muscle] || 0) / 4);
      const ratio = avg4w >= 300 ? Number((curr / avg4w).toFixed(2)) : 1;
      const isSpike = avg4w >= 300 && ratio >= 1.35 && curr - avg4w >= 400;
      return {
        muscle,
        muscleLabel: MUSCLE_LABELS[muscle] || muscle,
        currentWeekLoadKg: curr,
        rollingFourWeekAvgKg: avg4w,
        ratio,
        isSpike,
        weeklySets: currentSetsByMuscle[muscle] || 0,
      };
    })
    .filter(item => item.currentWeekLoadKg > 0 || item.rollingFourWeekAvgKg > 0)
    .sort((a, b) => b.currentWeekLoadKg - a.currentWeekLoadKg);

  const spikeMuscles = muscleBreakdown.filter(m => m.isSpike);
  const hasSpikeAlert = Boolean(
    (acuteChronicRatio !== null && acuteChronicRatio >= 1.35) || spikeMuscles.length > 0
  );

  return {
    usedBodyWeightKg,
    isDefaultBodyWeight: !hasSavedWeight,
    totalCurrentWeekLoadKg: Math.round(totalCurrent),
    totalRollingFourWeekAvgKg: Math.round(totalRollingAvg),
    acuteChronicRatio,
    hasSpikeAlert,
    spikeMuscles,
    muscleBreakdown,
    disclaimer:
      'Estimativa local de volume load com fins educativos (não é diagnóstico médico e não substitui avaliação de profissional CREF).',
  };
}

