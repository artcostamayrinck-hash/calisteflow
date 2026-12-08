import type { Exercise, Routine, TrainingDiaryEntry, WorkoutSession } from '../types';
import { getExerciseById } from '../data/exercisesData';

export const JOINT_KEYS = ['punho', 'ombro', 'cotovelo', 'joelho', 'lombar', 'tornozelo', 'quadril'] as const;
export type JointKey = (typeof JOINT_KEYS)[number];

export const JOINT_LABELS: Record<JointKey, string> = {
  punho: 'punho',
  ombro: 'ombro',
  cotovelo: 'cotovelo',
  joelho: 'joelho',
  lombar: 'lombar',
  tornozelo: 'tornozelo',
  quadril: 'quadril',
};

const DAY_MS = 86400000;

export interface DiscomfortSummary {
  joints: JointKey[];
  labels: string[];
  mostRecentDate: string;
  fromDiary: boolean;
}

function extractJoints(text?: string): JointKey[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  return JOINT_KEYS.filter(joint => lower.includes(joint));
}

function sessionJoints(session: WorkoutSession): JointKey[] {
  return (session.jointPainFeedback || []).filter(joint => joint !== 'nenhum') as JointKey[];
}

/**
 * Reúne o desconforto articular registrado nos últimos dias, tanto no
 * resumo do treino quanto no diário. Sem registro recente, retorna null.
 */
export function getRecentDiscomfort(
  history: WorkoutSession[],
  diaryEntries: TrainingDiaryEntry[],
  now: number = Date.now(),
  maxAgeDays = 7
): DiscomfortSummary | null {
  const cutoff = now - maxAgeDays * DAY_MS;
  const sessionsById = new Map(history.map(session => [session.id, session]));
  const joints = new Set<JointKey>();
  let mostRecent = 0;
  let fromDiary = false;

  for (const session of history) {
    const time = new Date(session.endTime || session.startTime).getTime();
    if (!Number.isFinite(time) || time < cutoff) continue;
    const flagged = sessionJoints(session);
    if (flagged.length === 0) continue;
    flagged.forEach(joint => joints.add(joint));
    if (time > mostRecent) mostRecent = time;
  }

  for (const entry of diaryEntries) {
    if (entry.feeling !== 'desconforto') continue;
    const time = new Date(entry.date || entry.createdAt).getTime();
    if (!Number.isFinite(time) || time < cutoff) continue;
    const linked = entry.workoutSessionId ? sessionsById.get(entry.workoutSessionId) : undefined;
    const found = new Set<JointKey>([
      ...(linked ? sessionJoints(linked) : []),
      ...extractJoints(entry.difficulties),
      ...extractJoints(entry.observations),
    ]);
    if (found.size === 0) continue;
    found.forEach(joint => joints.add(joint));
    fromDiary = true;
    if (time > mostRecent) mostRecent = time;
  }

  if (joints.size === 0) return null;

  return {
    joints: [...joints],
    labels: [...joints].map(joint => JOINT_LABELS[joint]),
    mostRecentDate: new Date(mostRecent || now).toISOString(),
    fromDiary,
  };
}

export interface JointSwap {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  joint: JointKey;
}

export interface JointSafeRoutineResult {
  routine: Routine;
  swaps: JointSwap[];
}

/** Alternativas reais para a articulação (ignora o próprio exercício). */
function jointAlternatives(source: Exercise, joint: JointKey): string[] {
  const alternatives = source.adaptacoes?.[joint];
  if (!alternatives) return [];
  return alternatives.filter(id => id !== source.id);
}

/** Primeira alternativa do exercício que alivia uma das articulações indicadas. */
export function findJointAlternative(
  exerciseId: string,
  joints: JointKey[]
): { exercise: Exercise; joint: JointKey } | null {
  const source = getExerciseById(exerciseId);
  if (!source) return null;

  // Só entra na troca a articulação que o exercício declara carregar
  // (adaptacoes[joint] com outra opção). Autorreferência não conta como carga.
  const declaredJoints = joints.filter(joint => jointAlternatives(source, joint).length > 0);

  for (const joint of joints) {
    for (const altId of jointAlternatives(source, joint)) {
      const alternative = getExerciseById(altId);
      if (alternative) return { exercise: alternative, joint };
    }
  }

  // Regressão só como fallback, nunca reclassificando exercício sem carga articular.
  if (declaredJoints.length > 0) {
    const regressionId = source.regressoes?.find(id => id !== exerciseId);
    if (regressionId) {
      const alternative = getExerciseById(regressionId);
      if (alternative) return { exercise: alternative, joint: declaredJoints[0] };
    }
  }

  return null;
}

/** Conta quantos exercícios da rotina têm uma alternativa para o desconforto. */
export function countAdaptableExercises(routine: Routine, joints: JointKey[]): number {
  return routine.exercises.filter(item => findJointAlternative(item.exerciseId, joints) !== null).length;
}

/** Substitui na rotina apenas os exercícios que carregam a articulação incomodada. */
export function buildJointSafeRoutine(routine: Routine, joints: JointKey[]): JointSafeRoutineResult {
  const swaps: JointSwap[] = [];

  const exercises = routine.exercises.map(item => {
    const source = getExerciseById(item.exerciseId);
    const alternative = findJointAlternative(item.exerciseId, joints);
    if (!alternative) return item;

    swaps.push({
      fromId: item.exerciseId,
      fromName: source?.name || item.exerciseId,
      toId: alternative.exercise.id,
      toName: alternative.exercise.name,
      joint: alternative.joint,
    });

    return {
      ...item,
      exerciseId: alternative.exercise.id,
      targetReps: alternative.exercise.defaultReps || item.targetReps,
      targetHoldSeconds: alternative.exercise.defaultHoldSeconds || item.targetHoldSeconds,
      notes: `Versão adaptada para desconforto no ${JOINT_LABELS[alternative.joint]}`,
    };
  });

  return {
    routine: {
      ...routine,
      exercises,
    },
    swaps,
  };
}
