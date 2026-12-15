/** Fase 7: leitura do dia, atribuição de rotina e validação da rotina fixa. */

import type { Routine, RoutineExercise, WeeklyDayPlan, WeeklyPlan, WorkoutSession } from '../types';
import { getPersonalExercise, PERSONAL_MUSCLE_LABELS, type PersonalMuscleGroup } from '../data/personalExercises';
import { circuitEstimatedSeconds, isValidCircuit } from './circuit';

export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export type TodayStatus = 'routine' | 'done' | 'rest' | 'missing-routine' | 'no-routine' | 'no-routines';

export interface TodayResolution {
  status: TodayStatus;
  day: WeeklyDayPlan | null;
  routine: Routine | null;
  /** Próximo dia com rotina, quando hoje é descanso. */
  next: { day: WeeklyDayPlan; routine: Routine } | null;
  session: WorkoutSession | null;
  /** Outro treino salvo hoje que não é a rotina fixa do dia. */
  otherSession?: WorkoutSession | null;
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`;
}

function sessionTime(session: WorkoutSession): number | null {
  const raw = session.endTime || session.startTime;
  const t = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
}

/** Sessão salva hoje, a mais recente. */
export function latestSessionToday(history: WorkoutSession[], now: Date): WorkoutSession | null {
  const today = dayKey(now);
  const todaySessions = history
    .filter(session => {
      const t = sessionTime(session);
      return t !== null && dayKey(new Date(t)) === today;
    })
    .sort((a, b) => (sessionTime(b) ?? 0) - (sessionTime(a) ?? 0));
  return todaySessions[0] ?? null;
}

/**
 * Resolve o dia sem fallback para `routines[0]`. Rotina apagada não vira
 * outra rotina silenciosamente.
 */
export function resolveToday(
  plan: WeeklyPlan,
  routines: Routine[],
  history: WorkoutSession[],
  now: Date = new Date()
): TodayResolution {
  const day = plan.days.find(item => item.dayOfWeek === now.getDay()) ?? null;
  const session = latestSessionToday(history, now);
  if (!day) return { status: 'no-routine', day: null, routine: null, next: null, session };

  // Primeiro uso: sem nenhuma rotina e sem vínculo, o estado honesto não é "descanso".
  if (day.state === 'none') {
    return { status: 'no-routine', day, routine: null, next: null, session };
  }

  if (day.state === 'rest') {
    return { status: 'rest', day, routine: null, next: nextRoutineDay(plan, routines, now), session };
  }

  // Planos antigos sem `state`: isActive false ainda significa descanso.
  if (day.state !== 'routine' && day.isActive === false) {
    return { status: 'rest', day, routine: null, next: nextRoutineDay(plan, routines, now), session };
  }

  if (!day.routineId) {
    return {
      status: routines.length === 0 ? 'no-routines' : 'no-routine',
      day,
      routine: null,
      next: null,
      session,
    };
  }

  const routine = routines.find(item => item.id === day.routineId) ?? null;
  if (!routine) {
    return { status: 'missing-routine', day, routine: null, next: null, session };
  }

  // Só a rotina fixa do dia marca o treino como concluído. Outro treino salvo
  // hoje (circuito extra, outro dia) aparece à parte e deixa o dia disponível.
  const todaySessions = history.filter(item => {
    const t = sessionTime(item);
    return t !== null && dayKey(new Date(t)) === dayKey(now);
  });
  const matching = todaySessions
    .filter(item => item.routineId === routine.id)
    .sort((a, b) => (sessionTime(b) ?? 0) - (sessionTime(a) ?? 0))[0] ?? null;
  const otherSession = session && session.routineId !== routine.id ? session : null;
  return { status: matching ? 'done' : 'routine', day, routine, next: null, session: matching, otherSession };
}

export function nextRoutineDay(plan: WeeklyPlan, routines: Routine[], now: Date): { day: WeeklyDayPlan; routine: Routine } | null {
  for (let offset = 1; offset <= 7; offset += 1) {
    const dayOfWeek = (now.getDay() + offset) % 7;
    const day = plan.days.find(item => item.dayOfWeek === dayOfWeek);
    if (!day || day.isActive === false || !day.routineId) continue;
    const routine = routines.find(item => item.id === day.routineId);
    if (routine) return { day, routine };
  }
  return null;
}

/** Atribui rotina, descanso ou nenhuma, sem copiar exercícios para o dia. */
export function assignDay(
  plan: WeeklyPlan,
  dayOfWeek: number,
  choice: { kind: 'routine'; routineId: string } | { kind: 'rest' } | { kind: 'none' }
): WeeklyPlan {
  const days = plan.days.map(day => {
    if (day.dayOfWeek !== dayOfWeek) return day;
    if (choice.kind === 'routine') {
      return { ...day, routineId: choice.routineId, isActive: true, state: 'routine' as const, name: '', blocks: [] };
    }
    if (choice.kind === 'rest') {
      return { ...day, routineId: undefined, isActive: false, state: 'rest' as const, name: '', blocks: [] };
    }
    return { ...day, routineId: undefined, isActive: false, state: 'none' as const, name: '', blocks: [] };
  });
  return { ...plan, days, updatedAt: new Date().toISOString() };
}

/** Apaga a rotina do dia quando a rotina é excluída; mantém o vínculo para o estado honesto. */
export function detachRoutineFromPlan(plan: WeeklyPlan, routineId: string): WeeklyPlan {
  let changed = false;
  const days = plan.days.map(day => {
    if (day.routineId !== routineId) return day;
    changed = true;
    return { ...day, isActive: true, state: 'routine' as const, name: '', blocks: [] };
  });
  return changed ? { ...plan, days, updatedAt: new Date().toISOString() } : plan;
}

export function routineDays(plan: WeeklyPlan, routineId: string): number[] {
  return plan.days.filter(day => day.routineId === routineId).map(day => day.dayOfWeek);
}

export function routineTotalSets(routine: Routine): number {
  return routine.exercises.reduce((sum, exercise) => sum + (Number.isFinite(exercise.sets) ? exercise.sets : 0), 0);
}

export function routineMinutes(routine: Routine): number {
  if (routine.circuit && isValidCircuit(routine.circuit)) {
    return Math.max(1, Math.round(circuitEstimatedSeconds(routine.exercises.length, routine.circuit) / 60));
  }
  const seconds = routine.exercises.reduce((sum, exercise) => {
    const work = exercise.targetHoldSeconds ?? (exercise.targetReps ?? 10) * 4;
    return sum + exercise.sets * (work + (exercise.restSeconds || 60));
  }, 0);
  return Math.max(1, Math.round(seconds / 60));
}

/** Grupos só quando TODOS os exercícios da rotina declaram grupo. */
export function routineMuscleLabels(routine: Routine): string[] {
  const labels = new Set<string>();
  for (const item of routine.exercises) {
    const exercise = getPersonalExercise(item.exerciseId);
    if (!exercise?.muscleGroup) return [];
    labels.add(PERSONAL_MUSCLE_LABELS[exercise.muscleGroup as PersonalMuscleGroup]);
  }
  return Array.from(labels);
}

export interface RoutineValidation {
  valid: boolean;
  errors: string[];
}

export function validatePersonalRoutine(title: string, exercises: RoutineExercise[]): RoutineValidation {
  const errors: string[] = [];
  if (!title.trim()) errors.push('Informe o nome da rotina.');
  if (exercises.length === 0) errors.push('Adicione pelo menos um exercício.');
  if (exercises.length > 20) errors.push('Use no máximo 20 exercícios.');
  const ids = new Set<string>();
  for (const item of exercises) {
    if (!item.exerciseId) errors.push('Exercício sem identificação.');
    if (ids.has(item.exerciseId)) errors.push(`Exercício repetido: ${item.exerciseId}.`);
    ids.add(item.exerciseId);
    if (!Number.isInteger(item.sets) || item.sets < 1 || item.sets > 20) errors.push('Séries precisam ficar entre 1 e 20.');
    const reps = item.targetReps ?? 0;
    const seconds = item.targetHoldSeconds ?? 0;
    if ((reps > 0) === (seconds > 0)) errors.push('Escolha repetições OU segundos, nunca os dois.');
    if (reps > 100) errors.push('Repetições acima de 100 não são aceitas.');
    if (seconds > 600) errors.push('Tempo acima de 600 segundos não é aceito.');
  }
  return { valid: errors.length === 0, errors };
}