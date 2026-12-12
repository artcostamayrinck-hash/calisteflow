/**
 * Fase 7 I4: progressão sugerida (14.4).
 *
 * Regra pura: sugere subir o alvo após 2 sessões consecutivas com TODAS as
 * séries no topo da faixa, sem dor. Nunca aplica sozinha. Recuperação ruim nos
 * últimos 3 dias bloqueia. Recuperação desconhecida não bloqueia, mas o cartão
 * não afirma que o corpo está pronto.
 */

import type { Routine, RoutineExercise, WellnessLog, WorkoutSession } from '../types';
import { assessWellness } from './recoveryEngine';

export interface ProgressionSuggestion {
  routineId: string;
  routineTitle: string;
  exerciseId: string;
  exerciseName: string; // id cru; a UI resolve o nome na base pessoal
  kind: 'reps' | 'seconds';
  fromMin: number;
  fromMax: number;
  toMin: number;
  toMax: number;
  fromText: string;
  toText: string;
  daysUsing: number;
  sessionIds: string[];
  qualifiedCount: number;
}

export interface ProgressionBlock {
  routineId: string;
  exerciseId: string;
  reasons: string[];
}

export interface ProgressionResult {
  suggestions: ProgressionSuggestion[];
  blocked: ProgressionBlock[];
}

export interface ProgressionInput {
  history: WorkoutSession[];
  routines: Routine[];
  wellness?: WellnessLog[];
  now?: Date;
  /** qualifiedCount no momento em que o diretor adiou, por chave routineId:exerciseId. */
  dismissed?: Record<string, number>;
  /** Dias que usam cada rotina, para o aviso "muda a rotina em N dias". */
  daysUsing?: Record<string, number>;
}

export function progressionKey(routineId: string, exerciseId: string): string {
  return `${routineId}:${exerciseId}`;
}

function endTime(session: WorkoutSession): number {
  const t = new Date(session.endTime || session.startTime).getTime();
  return Number.isFinite(t) ? t : 0;
}

function rangeOf(item: RoutineExercise): { kind: 'reps' | 'seconds'; min: number; max: number } | null {
  const seconds = item.secondsMax ?? item.secondsMin ?? item.targetHoldSeconds;
  const reps = item.repsMax ?? item.repsMin ?? item.targetReps;
  if (seconds !== undefined && reps === undefined) {
    const min = item.secondsMin ?? item.targetHoldSeconds ?? seconds;
    const max = item.secondsMax ?? item.targetHoldSeconds ?? seconds;
    return max >= min && max > 0 ? { kind: 'seconds', min, max } : null;
  }
  if (reps !== undefined) {
    const min = item.repsMin ?? item.targetReps ?? reps;
    const max = item.repsMax ?? item.targetReps ?? reps;
    return max >= min && max > 0 ? { kind: 'reps', min, max } : null;
  }
  if (seconds !== undefined) {
    const min = item.secondsMin ?? item.targetHoldSeconds ?? seconds;
    const max = item.secondsMax ?? item.targetHoldSeconds ?? seconds;
    return max >= min && max > 0 ? { kind: 'seconds', min, max } : null;
  }
  return null;
}

/** Sessões elegíveis para um exercício, mais recentes primeiro. */
function sessionsFor(history: WorkoutSession[], exerciseId: string): Array<{ session: WorkoutSession; at: number }> {
  return history
    .filter(session => (session.exercises ?? []).some(ex => ex.exerciseId === exerciseId && ex.isWarmup !== true))
    .map(session => ({ session, at: endTime(session) }))
    .filter(item => item.at > 0)
    .sort((a, b) => b.at - a.at);
}

function topOfRange(session: WorkoutSession, exerciseId: string, kind: 'reps' | 'seconds', max: number): boolean {
  const exercise = (session.exercises ?? []).find(ex => ex.exerciseId === exerciseId && ex.isWarmup !== true);
  if (!exercise) return false;
  const completed = (exercise.sets ?? []).filter(set => set.completed);
  if (completed.length === 0) return false;
  return completed.every(set => {
    const value = kind === 'reps' ? set.completedReps : set.completedSeconds;
    return typeof value === 'number' && value >= max;
  });
}

/** Conta sessões qualificadas consecutivas no topo da faixa, mais recentes primeiro. */
function consecutiveQualified(history: WorkoutSession[], exerciseId: string, kind: 'reps' | 'seconds', max: number): number {
  let count = 0;
  for (const item of sessionsFor(history, exerciseId)) {
    if (!topOfRange(item.session, exerciseId, kind, max)) break;
    count += 1;
  }
  return count;
}

function lastSessionPain(history: WorkoutSession[]): boolean {
  const last = [...history].sort((a, b) => endTime(b) - endTime(a))[0];
  return Boolean(last?.jointPainFeedback?.length);
}

export function computeProgressionSuggestions(input: ProgressionInput): ProgressionResult {
  const now = input.now ?? new Date();
  const wellness = assessWellness(input.wellness ?? [], now.getTime());
  const pain = lastSessionPain(input.history);
  const hardBlock = wellness.compromised || pain;
  const blockReasons: string[] = [];
  if (wellness.compromised) blockReasons.push('recuperacao_ruim');
  if (pain) blockReasons.push('dor_ultima_sessao');

  const suggestions: ProgressionSuggestion[] = [];
  const blocked: ProgressionBlock[] = [];
  const seen = new Set<string>();

  for (const routine of input.routines) {
    for (const item of routine.exercises) {
      if (item.isWarmup) continue;
      const key = progressionKey(routine.id, item.exerciseId);
      if (seen.has(key)) continue;
      seen.add(key);
      const range = rangeOf(item);
      if (!range) continue;
      const qualifiedCount = consecutiveQualified(input.history, item.exerciseId, range.kind, range.max);
      if (qualifiedCount < 2) continue;
      if (hardBlock) {
        blocked.push({ routineId: routine.id, exerciseId: item.exerciseId, reasons: blockReasons });
        continue;
      }
      const base = input.dismissed?.[key] ?? 0;
      if (qualifiedCount < base + 2) continue;

      const step = range.kind === 'reps' ? 2 : 10;
      const singleRange = range.min === range.max;
      const toMin = range.min + step;
      const toMax = range.max + step;
      const unit = range.kind === 'reps' ? '' : ' s';
      const sessions = sessionsFor(input.history, item.exerciseId).slice(0, 2).map(item2 => item2.session.id);
      suggestions.push({
        routineId: routine.id,
        routineTitle: routine.title,
        exerciseId: item.exerciseId,
        exerciseName: item.exerciseId,
        kind: range.kind,
        fromMin: range.min,
        fromMax: range.max,
        toMin,
        toMax,
        fromText: singleRange ? `${range.max}${unit}` : `${range.min}-${range.max}${unit}`,
        toText: singleRange ? `${toMax}${unit}` : `${toMin}-${toMax}${unit}`,
        daysUsing: input.daysUsing?.[routine.id] ?? 1,
        sessionIds: sessions,
        qualifiedCount,
      });
    }
  }

  return { suggestions, blocked };
}