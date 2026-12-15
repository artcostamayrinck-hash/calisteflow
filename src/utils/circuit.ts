/** Fase 7 I6: modo circuito opcional. Funções puras para o player e o editor. */

import type { CircuitConfig, RoutineExercise, WorkoutExerciseRecord, WorkoutSession } from '../types';
import { getPersonalExercise, PERSONAL_MUSCLE_LABELS } from '../data/personalExercises';

export const CIRCUIT_DEFAULTS: CircuitConfig = { workSeconds: 30, restSeconds: 30, rounds: 2 };

export const CIRCUIT_LIMITS = {
  workMin: 5,
  workMax: 300,
  restMin: 0,
  restMax: 300,
  roundsMin: 1,
  roundsMax: 20,
};

export function isValidCircuit(circuit?: CircuitConfig | null): circuit is CircuitConfig {
  if (!circuit) return false;
  const { workSeconds, restSeconds, rounds } = circuit;
  return Number.isInteger(workSeconds) && Number.isInteger(restSeconds) && Number.isInteger(rounds)
    && workSeconds >= CIRCUIT_LIMITS.workMin && workSeconds <= CIRCUIT_LIMITS.workMax
    && restSeconds >= CIRCUIT_LIMITS.restMin && restSeconds <= CIRCUIT_LIMITS.restMax
    && rounds >= CIRCUIT_LIMITS.roundsMin && rounds <= CIRCUIT_LIMITS.roundsMax;
}

export function validateCircuit(circuit: CircuitConfig): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(circuit.workSeconds) || circuit.workSeconds < CIRCUIT_LIMITS.workMin || circuit.workSeconds > CIRCUIT_LIMITS.workMax) {
    errors.push('Esforço do circuito precisa ficar entre 5 e 300 segundos.');
  }
  if (!Number.isInteger(circuit.restSeconds) || circuit.restSeconds < CIRCUIT_LIMITS.restMin || circuit.restSeconds > CIRCUIT_LIMITS.restMax) {
    errors.push('Descanso do circuito precisa ficar entre 0 e 300 segundos.');
  }
  if (!Number.isInteger(circuit.rounds) || circuit.rounds < CIRCUIT_LIMITS.roundsMin || circuit.rounds > CIRCUIT_LIMITS.roundsMax) {
    errors.push('Voltas do circuito precisam ficar entre 1 e 20.');
  }
  return errors;
}

/** Todos os exercícios do circuito contam em segundos: 1 bloco de esforço por volta. */
export function normalizeCircuitExercises(exercises: RoutineExercise[], workSeconds: number): RoutineExercise[] {
  return exercises.map(item => ({
    exerciseId: item.exerciseId,
    sets: 1,
    targetHoldSeconds: workSeconds,
    restSeconds: 0,
    isWarmup: item.isWarmup,
    notes: item.notes,
  }));
}

/** Duração estimada: sem descanso depois do último bloco da última volta. */
export function circuitEstimatedSeconds(exerciseCount: number, circuit: CircuitConfig): number {
  if (exerciseCount <= 0) return 0;
  const blocks = exerciseCount * circuit.rounds;
  return blocks * circuit.workSeconds + Math.max(0, blocks - 1) * circuit.restSeconds;
}

export interface CircuitStep {
  round: number;
  exerciseIndex: number;
  phase: 'work' | 'rest';
}

export type CircuitTransition = { done: true } | { done: false; step: CircuitStep };

/** Depois de terminar o esforço de um exercício. */
export function circuitAfterWork(step: CircuitStep, circuit: CircuitConfig, exerciseCount: number): CircuitTransition {
  const isLastExercise = step.exerciseIndex >= exerciseCount - 1;
  const isLastRound = step.round >= circuit.rounds - 1;
  if (isLastExercise && isLastRound) return { done: true };
  if (circuit.restSeconds > 0) return { done: false, step: { ...step, phase: 'rest' } };
  return circuitAfterRest(step, circuit, exerciseCount);
}

/** Depois do descanso (ou direto, quando o descanso é zero). */
export function circuitAfterRest(step: CircuitStep, circuit: CircuitConfig, exerciseCount: number): CircuitTransition {
  if (step.exerciseIndex < exerciseCount - 1) {
    return { done: false, step: { round: step.round, exerciseIndex: step.exerciseIndex + 1, phase: 'work' } };
  }
  if (step.round < circuit.rounds - 1) {
    return { done: false, step: { round: step.round + 1, exerciseIndex: 0, phase: 'work' } };
  }
  return { done: true };
}

/** Registros iniciais: um bloco por exercício por volta, todos por completar. */
export function createCircuitRecords(exercises: RoutineExercise[], rounds: number): WorkoutExerciseRecord[] {
  return exercises.map(item => {
    const personal = getPersonalExercise(item.exerciseId);
    return {
      exerciseId: item.exerciseId,
      exerciseName: personal?.name ?? item.exerciseId,
      perSide: personal?.perSide === true,
      sets: Array.from({ length: rounds }, (_, index) => ({ setNumber: index + 1, completed: false })),
      completed: false,
    };
  });
}

/** Marca o bloco concluído (por volta) e devolve cópia nova. */
export function recordCircuitWork(
  records: WorkoutExerciseRecord[],
  exerciseIndex: number,
  round: number,
  seconds: number
): WorkoutExerciseRecord[] {
  return records.map((record, index) => {
    if (index !== exerciseIndex) return record;
    const sets = record.sets.map((set, setIdx) => setIdx === round
      ? { setNumber: round + 1, completed: true, completedSeconds: seconds }
      : set);
    return { ...record, sets, completed: sets.every(set => set.completed) };
  });
}

export interface CircuitSessionInput {
  routineId: string;
  routineTitle: string;
  sourceDay?: number;
  circuit: CircuitConfig;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  records: WorkoutExerciseRecord[];
  exercises: RoutineExercise[];
}

export function buildCircuitSession(input: CircuitSessionInput): WorkoutSession {
  let totalSets = 0;
  let totalSeconds = 0;
  for (const record of input.records) {
    for (const set of record.sets) {
      if (!set.completed) continue;
      totalSets += 1;
      totalSeconds += set.completedSeconds ?? 0;
    }
  }
  const muscles = new Set<string>();
  for (const item of input.exercises) {
    const group = getPersonalExercise(item.exerciseId)?.muscleGroup;
    if (group) muscles.add(PERSONAL_MUSCLE_LABELS[group] ?? group);
  }
  return {
    id: `workout-${Date.now()}`,
    routineId: input.routineId,
    routineTitle: input.routineTitle,
    sourceDay: input.sourceDay,
    startTime: input.startTime,
    endTime: input.endTime,
    durationSeconds: input.durationSeconds,
    exercises: input.records.map(record => ({ ...record, completed: record.sets.every(set => set.completed) })),
    totalSetsCompleted: totalSets,
    totalRepsCompleted: 0,
    totalIsometricSeconds: totalSeconds,
    musclesWorked: Array.from(muscles) as WorkoutSession['musclesWorked'],
    userNotes: `Circuito: ${input.circuit.rounds} volta(s) · ${input.circuit.workSeconds} s de esforço / ${input.circuit.restSeconds} s de descanso.`,
  };
}
