/**
 * Fase 3: motores puros de treino inteligente.
 *
 * Regras de honestidade:
 * - ausência de RPE não é evolução nem queda; fica como `null`;
 * - sem desempenho registrado, não existe número inventado;
 * - recuperação é apenas uma interface de leitura (sono/fadiga entram na F5).
 */

import type { AdaptiveProgressionSuggestion, RecordEntry, WorkoutExerciseRecord, WorkoutSession, WorkoutSetRecord } from '../types';

const DAY_MS = 86400000;

/** Grava RPE apenas na série concluída; nunca copia para as outras. */
export function applySetRpe(
  records: WorkoutExerciseRecord[],
  exerciseIndex: number,
  setIndex: number,
  rpe: number
): WorkoutExerciseRecord[] {
  const clean = validRpe(rpe);
  if (clean === null) return records;
  return records.map((exercise, exIndex) => exIndex === exerciseIndex
    ? { ...exercise, sets: exercise.sets.map((set, sIndex) => sIndex === setIndex ? { ...set, rpe: clean } : set) }
    : exercise);
}

/** Grava o descanso real na série que terminou. */
export function applySetRest(
  records: WorkoutExerciseRecord[],
  exerciseIndex: number,
  setIndex: number,
  restSeconds: number
): WorkoutExerciseRecord[] {
  const clean = validRest(restSeconds);
  if (clean === null) return records;
  return records.map((exercise, exIndex) => exIndex === exerciseIndex
    ? { ...exercise, sets: exercise.sets.map((set, sIndex) => sIndex === setIndex ? { ...set, restSeconds: clean } : set) }
    : exercise);
}

export type PerformanceBasis = 'reps' | 'seconds' | 'load';

export interface SetPerformance {
  setNumber: number;
  reps: number | null;
  seconds: number | null;
  weightKg: number | null;
  rpe: number | null;
  restSeconds: number | null;
  completed: boolean;
}

export interface ExercisePerformance {
  sessionId: string;
  at: number;
  basis: PerformanceBasis;
  value: number;
  reps: number;
  seconds: number;
  loadVolume: number;
  /** RPE médio; para sessão legada pode vir do esforço percebido da sessão. */
  rpe: number | null;
  /** RPE apenas das séries registradas: null quando não houve RPE por série. */
  setRpe: number | null;
  completed: boolean;
  sets: SetPerformance[];
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function validRpe(value: unknown): number | null {
  const n = finiteOrNull(value);
  if (n === null) return null;
  const rounded = Math.round(n);
  return rounded >= 1 && rounded <= 10 ? rounded : null;
}

function validRest(value: unknown): number | null {
  const n = finiteOrNull(value);
  if (n === null || n < 0 || n > 3600) return null;
  return Math.round(n);
}

export function normalizeSetPerformance(set: WorkoutSetRecord): SetPerformance {
  return {
    setNumber: Number.isFinite(set.setNumber) ? Math.round(set.setNumber) : 0,
    reps: finiteOrNull(set.completedReps) !== null ? Math.max(0, Math.round(set.completedReps as number)) : null,
    seconds: finiteOrNull(set.completedSeconds) !== null ? Math.max(0, Math.round(set.completedSeconds as number)) : null,
    weightKg: finiteOrNull(set.weightKg) !== null ? Math.max(0, set.weightKg as number) : null,
    rpe: validRpe(set.rpe),
    restSeconds: validRest(set.restSeconds),
    completed: Boolean(set.completed),
  };
}

export function sessionRpe(session: WorkoutSession): number | null {
  return validRpe(session.sessionRpe) ?? validRpe(session.perceivedEffort);
}

function average(values: number[]): number | null {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Desempenho de um exercício numa sessão. Usa carga total quando existe peso. */
export function exercisePerformance(session: WorkoutSession, exerciseId: string): ExercisePerformance | null {
  const exercise = session.exercises.find(ex => ex.exerciseId === exerciseId);
  if (!exercise) return null;

  const sets = exercise.sets.map(normalizeSetPerformance).sort((a, b) => a.setNumber - b.setNumber);
  const reps = sets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
  const seconds = sets.reduce((sum, set) => sum + (set.seconds ?? 0), 0);
  const loadVolume = sets.reduce((sum, set) => sum + (set.reps !== null && set.weightKg !== null ? set.reps * set.weightKg : 0), 0);
  const setRpes = sets.map(set => set.rpe).filter((value): value is number => value !== null);
  const avgSetRpe = average(setRpes);
  const rpe = avgSetRpe !== null ? Math.round(avgSetRpe * 10) / 10 : sessionRpe(session);

  const basis: PerformanceBasis = loadVolume > 0 ? 'load' : reps > 0 ? 'reps' : 'seconds';
  const value = basis === 'load' ? loadVolume : basis === 'reps' ? reps : seconds;
  if (value <= 0) return null;

  const at = new Date(session.endTime || session.startTime).getTime();
  if (!Number.isFinite(at)) return null;

  return {
    sessionId: session.id,
    at,
    basis,
    value,
    reps,
    seconds,
    loadVolume,
    rpe,
    setRpe: avgSetRpe !== null ? Math.round(avgSetRpe * 10) / 10 : null,
    completed: sets.length > 0 && sets.every(set => set.completed),
    sets,
  };
}

function performancesFor(history: WorkoutSession[], exerciseId: string): ExercisePerformance[] {
  return history
    .map(session => exercisePerformance(session, exerciseId))
    .filter((value): value is ExercisePerformance => value !== null)
    .sort((a, b) => a.at - b.at);
}

export interface StagnationOptions {
  /** Janela sem evolução. Padrão: 3 semanas. */
  weeks?: number;
  /** Mínimo de sessões para afirmar estagnação. Padrão: 6. */
  minSessions?: number;
  now?: Date;
}

export interface StagnationResult {
  exerciseId: string;
  exerciseName: string;
  stagnated: boolean;
  trigger: 'semanas' | 'sessoes' | null;
  basis: PerformanceBasis | null;
  weeks: number;
  sessionCount: number;
  baselineValue: number | null;
  currentBest: number | null;
  deltaPct: number | null;
  rpeAvg: number | null;
  rpeKnownSessions: number;
  reason: string;
}

function basisLabel(basis: PerformanceBasis): string {
  return basis === 'load' ? 'carga' : basis === 'seconds' ? 'tempo' : 'repetições';
}

function noDataResult(exerciseId: string, exerciseName: string, weeks: number): StagnationResult {
  return {
    exerciseId,
    exerciseName,
    stagnated: false,
    trigger: null,
    basis: null,
    weeks,
    sessionCount: 0,
    baselineValue: null,
    currentBest: null,
    deltaPct: null,
    rpeAvg: null,
    rpeKnownSessions: 0,
    reason: 'sem sessões registradas para este exercício',
  };
}

export function detectExerciseStagnation(
  history: WorkoutSession[],
  exerciseId: string,
  options: StagnationOptions = {}
): StagnationResult {
  const now = options.now ?? new Date();
  const weeks = Math.max(1, Math.round(options.weeks ?? 3));
  const minSessions = Math.max(2, Math.round(options.minSessions ?? 6));
  const all = performancesFor(history, exerciseId);
  const exerciseName = history
    .flatMap(session => session.exercises)
    .find(ex => ex.exerciseId === exerciseId)?.exerciseName ?? exerciseId;

  if (all.length === 0) return noDataResult(exerciseId, exerciseName, weeks);

  const basis = all[all.length - 1].basis;
  const comparable = all.filter(item => item.basis === basis);

  if (comparable.length < minSessions) {
    return {
      exerciseId,
      exerciseName,
      stagnated: false,
      trigger: null,
      basis,
      weeks,
      sessionCount: comparable.length,
      baselineValue: null,
      currentBest: null,
      deltaPct: null,
      rpeAvg: average(comparable.map(item => item.rpe).filter((value): value is number => value !== null)),
      rpeKnownSessions: comparable.filter(item => item.rpe !== null).length,
      reason: `histórico insuficiente: ${comparable.length} de ${minSessions} sessões`,
    };
  }

  // Últimas 6 sessões comparadas com o melhor resultado anterior (ou a primeira delas).
  const recent = comparable.slice(-minSessions);
  const before = comparable.slice(0, comparable.length - recent.length);
  const baseline = before.length > 0 ? Math.max(...before.map(item => item.value)) : recent[0].value;
  const comparisonWindow = before.length > 0 ? recent : recent.slice(1);
  const currentBest = Math.max(...comparisonWindow.map(item => item.value));
  const rpeValues = recent.map(item => item.rpe).filter((value): value is number => value !== null);
  const rpeAvg = average(rpeValues);
  const rpeKnownSessions = rpeValues.length;
  const deltaPct = baseline > 0 ? ((currentBest - baseline) / baseline) * 100 : null;
  const spanDays = (now.getTime() - recent[0].at) / DAY_MS;
  const trigger: 'semanas' | 'sessoes' = spanDays >= weeks * 7 ? 'semanas' : 'sessoes';

  const firstRpe = recent[0].rpe;
  const lastRpe = recent[recent.length - 1].rpe;
  const sameLoadLessEffort = currentBest === baseline
    && firstRpe !== null && lastRpe !== null
    && lastRpe < firstRpe - 0.2
    && recent[recent.length - 1].value >= baseline;

  if (currentBest > baseline || sameLoadLessEffort) {
    return {
      exerciseId,
      exerciseName,
      stagnated: false,
      trigger: null,
      basis,
      weeks,
      sessionCount: recent.length,
      baselineValue: baseline,
      currentBest,
      deltaPct,
      rpeAvg,
      rpeKnownSessions,
      reason: sameLoadLessEffort
        ? 'mesma carga com RPE menor: houve evolução'
        : `houve evolução de ${basisLabel(basis)} em ${recent.length} sessões`,
    };
  }

  if (rpeAvg !== null && rpeAvg < 7) {
    return {
      exerciseId,
      exerciseName,
      stagnated: false,
      trigger: null,
      basis,
      weeks,
      sessionCount: recent.length,
      baselineValue: baseline,
      currentBest,
      deltaPct,
      rpeAvg,
      rpeKnownSessions,
      reason: `sem evolução, mas RPE médio ${rpeAvg.toFixed(1)}/10 indica esforço baixo, não estagnação`,
    };
  }

  return {
    exerciseId,
    exerciseName,
    stagnated: true,
    trigger,
    basis,
    weeks,
    sessionCount: recent.length,
    baselineValue: baseline,
    currentBest,
    deltaPct,
    rpeAvg,
    rpeKnownSessions,
    reason: trigger === 'semanas'
      ? `sem evolução de ${basisLabel(basis)} em ${Math.floor(spanDays / 7)} semanas`
      : `sem evolução de ${basisLabel(basis)} em ${recent.length} sessões`,
  };
}

export function detectStagnation(history: WorkoutSession[], options: StagnationOptions = {}): StagnationResult[] {
  const ids = new Map<string, string>();
  history.forEach(session => session.exercises.forEach(ex => ids.set(ex.exerciseId, ex.exerciseName)));
  return Array.from(ids.entries()).map(([id, name]) => {
    const result = detectExerciseStagnation(history, id, options);
    return result.exerciseName === id ? { ...result, exerciseName: name } : result;
  });
}

export interface CatalogExercise {
  id: string;
  name: string;
  type?: 'reps' | 'isometric' | string;
  progressions?: string[];
}

export interface RecoverySignals {
  /** 0–100. Fonte definida na F5 (sono/fadiga). Hoje é só leitura opcional. */
  readinessScore?: number | null;
  sleepHours?: number | null;
  restingHeartRate?: number | null;
  source?: string;
}

export interface ProgressionSignalSet {
  adaptive: boolean;
  record: boolean;
  recovery: number | null;
}

export interface ProgressionSuggestion extends AdaptiveProgressionSuggestion {
  confidence: 'alta' | 'media' | 'baixa';
  signals: ProgressionSignalSet;
}

export interface ProgressionInput {
  history: WorkoutSession[];
  records?: RecordEntry[];
  catalog: CatalogExercise[];
}

export interface ProgressionOptions {
  now?: Date;
  recentSessions?: number;
  maxRpe?: number;
  recordWindowDays?: number;
  recovery?: RecoverySignals | null;
  decisions?: Record<string, { accepted?: boolean; dismissed?: boolean }>;
}

function latestRecordFor(records: RecordEntry[], exerciseId: string, nowMs: number, windowDays: number): { latest: RecordEntry; improved: boolean } | null {
  const all = records
    .filter(record => record.exerciseId === exerciseId)
    .map(record => ({ record, at: new Date(record.achievedAt).getTime() }))
    .filter(item => Number.isFinite(item.at) && item.at <= nowMs)
    .sort((a, b) => a.at - b.at);
  if (all.length === 0) return null;
  const latest = all[all.length - 1];
  if (nowMs - latest.at > windowDays * DAY_MS) return null;
  const previous = all.length > 1 ? all[all.length - 2] : null;
  return { latest: latest.record, improved: !previous || latest.record.value > previous.record.value };
}

/** Une adaptativo (2–3 sessões com RPE controlado), recordes e recuperação opcional. */
export function computeProgressionSuggestions(
  input: ProgressionInput,
  options: ProgressionOptions = {}
): ProgressionSuggestion[] {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const recentCount = Math.max(2, Math.round(options.recentSessions ?? 3));
  const maxRpe = options.maxRpe ?? 7.5;
  const recordWindowDays = Math.max(1, Math.round(options.recordWindowDays ?? 28));
  const recoveryScore = finiteOrNull(options.recovery?.readinessScore);
  const recovery = recoveryScore !== null && recoveryScore >= 0 && recoveryScore <= 100 ? recoveryScore : null;
  if (recovery !== null && recovery < 50) return [];

  const catalog = new Map(input.catalog.map(item => [item.id, item]));
  const sessions = new Map<string, ExercisePerformance[]>();
  input.history.forEach(session => {
    session.exercises.forEach(ex => {
      const performance = exercisePerformance(session, ex.exerciseId);
      if (!performance) return;
      const list = sessions.get(ex.exerciseId) ?? [];
      list.push(performance);
      sessions.set(ex.exerciseId, list);
    });
  });

  const suggestions: ProgressionSuggestion[] = [];
  catalog.forEach((entry, id) => {
    const nextId = entry.progressions?.[0];
    if (!nextId) return;
    const next = catalog.get(nextId);
    if (!next) return;

    const all = (sessions.get(id) ?? []).sort((a, b) => a.at - b.at).filter(item => item.completed);
    if (all.length < 2) return;
    const recent = all.slice(-Math.min(recentCount, all.length));
    // Sugestão exige RPE POR SÉRIE registrado (decisão #9). O esforço percebido
    // legado da sessão não conta, mesmo que exista.
    const rpeValues = recent.map(item => item.setRpe).filter((value): value is number => value !== null);
    const avgRpe = average(rpeValues);
    // Sem RPE registrado em todas as sessões avaliadas não existe sugestão.
    const adaptive = recent.length >= 2 && rpeValues.length === recent.length && avgRpe !== null && avgRpe <= maxRpe;
    if (!adaptive) return;
    const record = latestRecordFor(input.records ?? [], id, nowMs, recordWindowDays);

    const suggestionId = `prog-${id}-${nextId}`;
    const decision = options.decisions?.[suggestionId];
    if (decision?.dismissed) return;

    const rpeText = avgRpe === null ? 'RPE não informado' : `RPE médio ${avgRpe.toFixed(1)}/10`;
    const avgVolume = Math.round(recent.reduce((sum, item) => sum + (entry.type === 'isometric' ? item.seconds : item.reps), 0) / recent.length);
    const reasonParts: string[] = [];
    if (adaptive) reasonParts.push(`${recent.length} sessões concluídas com ${rpeText}`);
    if (record?.improved) reasonParts.push(`recorde recente de ${record.latest.value} ${record.latest.unit}`);
    if (recovery !== null && recovery >= 70) reasonParts.push(`recuperação favorável (${Math.round(recovery)}/100)`);

    const confidence: ProgressionSuggestion['confidence'] =
      recovery !== null && recovery < 60 ? 'baixa'
        : adaptive && record?.improved ? 'alta'
          : adaptive ? 'media'
            : 'baixa';

    suggestions.push({
      id: suggestionId,
      fromExerciseId: id,
      fromExerciseName: entry.name,
      toExerciseId: next.id,
      toExerciseName: next.name,
      reason: `${reasonParts.join('; ')}. Próxima progressão: ${next.name}.`,
      metric: adaptive
        ? `${avgVolume} ${entry.type === 'isometric' ? 's' : 'reps'} em média (${rpeText})`
        : `recorde: ${record?.latest.value ?? 0} ${record?.latest.unit ?? ''}`.trim(),
      suggestedAt: now.toISOString(),
      accepted: decision?.accepted ?? false,
      dismissed: false,
      confidence,
      signals: { adaptive, record: Boolean(record?.improved), recovery },
    });
  });

  return suggestions;
}

export interface SetComparison {
  setNumber: number;
  current: SetPerformance | null;
  previous: SetPerformance | null;
  deltaReps: number | null;
  deltaSeconds: number | null;
  deltaWeightKg: number | null;
}

export interface ExerciseSessionComparison {
  exerciseId: string;
  exerciseName: string;
  currentSessionId: string;
  previousSessionId: string;
  currentAt: number;
  previousAt: number;
  sets: SetComparison[];
  totals: {
    currentReps: number;
    previousReps: number;
    deltaReps: number;
    currentSeconds: number;
    previousSeconds: number;
    deltaSeconds: number;
    currentLoadVolume: number;
    previousLoadVolume: number;
    deltaLoadVolume: number;
  };
  currentRpe: number | null;
  previousRpe: number | null;
}

function delta(a: number, b: number): number {
  return Math.round((a - b) * 10) / 10;
}

function setsFor(performance: ExercisePerformance | null): Map<number, SetPerformance> {
  return new Map((performance?.sets ?? []).map(set => [set.setNumber, set]));
}

export function compareExerciseSessions(
  current: WorkoutSession,
  previous: WorkoutSession,
  exerciseId: string
): ExerciseSessionComparison | null {
  const currentPerformance = exercisePerformance(current, exerciseId);
  const previousPerformance = exercisePerformance(previous, exerciseId);
  if (!currentPerformance || !previousPerformance) return null;

  const currentSets = setsFor(currentPerformance);
  const previousSets = setsFor(previousPerformance);
  const setNumbers = Array.from(new Set([...currentSets.keys(), ...previousSets.keys()])).sort((a, b) => a - b);
  const sets: SetComparison[] = setNumbers.map(setNumber => {
    const cur = currentSets.get(setNumber) ?? null;
    const prev = previousSets.get(setNumber) ?? null;
    const curReps = cur?.reps ?? null;
    const prevReps = prev?.reps ?? null;
    const curSeconds = cur?.seconds ?? null;
    const prevSeconds = prev?.seconds ?? null;
    const curWeight = cur?.weightKg ?? null;
    const prevWeight = prev?.weightKg ?? null;
    return {
      setNumber,
      current: cur,
      previous: prev,
      deltaReps: curReps !== null && prevReps !== null ? delta(curReps, prevReps) : null,
      deltaSeconds: curSeconds !== null && prevSeconds !== null ? delta(curSeconds, prevSeconds) : null,
      deltaWeightKg: curWeight !== null && prevWeight !== null ? delta(curWeight, prevWeight) : null,
    };
  });

  const exerciseName = current.exercises.find(ex => ex.exerciseId === exerciseId)?.exerciseName
    ?? previous.exercises.find(ex => ex.exerciseId === exerciseId)?.exerciseName
    ?? exerciseId;

  return {
    exerciseId,
    exerciseName,
    currentSessionId: current.id,
    previousSessionId: previous.id,
    currentAt: currentPerformance.at,
    previousAt: previousPerformance.at,
    sets,
    totals: {
      currentReps: currentPerformance.reps,
      previousReps: previousPerformance.reps,
      deltaReps: delta(currentPerformance.reps, previousPerformance.reps),
      currentSeconds: currentPerformance.seconds,
      previousSeconds: previousPerformance.seconds,
      deltaSeconds: delta(currentPerformance.seconds, previousPerformance.seconds),
      currentLoadVolume: currentPerformance.loadVolume,
      previousLoadVolume: previousPerformance.loadVolume,
      deltaLoadVolume: delta(currentPerformance.loadVolume, previousPerformance.loadVolume),
    },
    currentRpe: currentPerformance.setRpe,
    previousRpe: previousPerformance.setRpe,
  };
}

/** Compara a sessão mais recente com a anterior que contém o exercício. */
export function compareLatestExerciseSessions(history: WorkoutSession[], exerciseId: string): ExerciseSessionComparison | null {
  const withExercise = history
    .filter(session => session.exercises.some(ex => ex.exerciseId === exerciseId))
    .map(session => ({ session, at: new Date(session.endTime || session.startTime).getTime() }))
    .filter(item => Number.isFinite(item.at))
    .sort((a, b) => b.at - a.at);
  if (withExercise.length < 2) return null;
  return compareExerciseSessions(withExercise[0].session, withExercise[1].session, exerciseId);
}