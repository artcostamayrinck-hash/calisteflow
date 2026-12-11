/**
 * Fase 5: motor puro de sobrecarga e recuperação.
 *
 * Limiares aprovados pelo diretor:
 * 1. 2 dores na mesma região em 14 dias; OU
 * 2. 3 dias seguidos de fadiga alta; OU
 * 3. volume semanal > 1,5× a média das 4 semanas anteriores.
 *
 * Regras de honestidade:
 * - ausência de bem-estar é `known: false`, neutra: não conta como bem nem como mal;
 * - com sono/fadiga/recuperação ruins a sugestão NUNCA aumenta volume;
 * - sem semanas anteriores não existe razão de volume inventada.
 */

import type { WellnessLog, WellnessPainArea, WorkoutSession } from '../types';

const DAY_MS = 86400000;
export const PAIN_WINDOW_DAYS = 14;
export const FATIGUE_STREAK_DAYS = 3;
export const FATIGUE_HIGH = 4;
export const VOLUME_WINDOW_DAYS = 7;
export const VOLUME_BASELINE_WEEKS = 4;
export const VOLUME_SPIKE_RATIO = 1.5;

export type VolumeChange = 'increase' | 'maintain' | 'reduce';

export interface WellnessAssessment {
  known: boolean;
  compromised: boolean;
  recovered: boolean | null;
  date: string | null;
  reasons: string[];
}

export interface OverloadSignals {
  painRecurrence: { count: number; region: WellnessPainArea | null; triggered: boolean };
  fatigueStreak: { days: number; triggered: boolean };
  volumeSpike: {
    recentWeekSets: number;
    baselineWeeklySets: number | null;
    ratio: number | null;
    triggered: boolean;
  };
}

export interface OverloadAssessment {
  windowDays: number;
  signals: OverloadSignals;
  highLoad: boolean;
  wellness: WellnessAssessment;
  overload: boolean;
  deloadSuggested: boolean;
  volumeChange: VolumeChange;
  reasons: string[];
}

function timeOf(value?: string): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

function sessionTime(session: WorkoutSession): number | null {
  return timeOf(session.endTime) ?? timeOf(session.startTime);
}

function completedSets(session: WorkoutSession): number {
  let total = 0;
  for (const exercise of session.exercises ?? []) {
    for (const set of exercise.sets ?? []) {
      if (set.completed) total += 1;
    }
  }
  return total > 0 ? total : Math.max(0, session.totalSetsCompleted || 0);
}

/** Avalia o bem-estar mais recente dentro da janela. Ausência = neutro. */
export function assessWellness(logs: WellnessLog[], now: number = Date.now()): WellnessAssessment {
  const cutoff = now - 3 * DAY_MS;
  const recent = logs
    .map(log => ({ log, t: timeOf(log.date) ?? timeOf(log.createdAt) }))
    .filter((item): item is { log: WellnessLog; t: number } => item.t !== null && item.t >= cutoff)
    .sort((a, b) => b.t - a.t);
  const latest = recent[0]?.log;
  if (!latest) {
    return { known: false, compromised: false, recovered: null, date: null, reasons: ['wellness_ausente'] };
  }

  const hasSignal = latest.sleepHours !== undefined
    || latest.sleepQuality !== undefined
    || latest.fatigue !== undefined
    || latest.soreness !== undefined
    || latest.recovery !== undefined
    || (latest.painAreas?.length ?? 0) > 0;
  if (!hasSignal) {
    return { known: false, compromised: false, recovered: null, date: null, reasons: ['wellness_ausente'] };
  }

  const reasons: string[] = [];
  const compromised = (latest.sleepHours !== undefined && latest.sleepHours < 6)
    || (latest.sleepQuality !== undefined && latest.sleepQuality <= 2)
    || (latest.fatigue !== undefined && latest.fatigue >= FATIGUE_HIGH)
    || (latest.recovery !== undefined && latest.recovery <= 2)
    || (latest.soreness !== undefined && latest.soreness >= 4)
    || (latest.painAreas?.length ?? 0) > 0;
  if (latest.sleepHours !== undefined && latest.sleepHours < 6) reasons.push('sono_baixo');
  if (latest.sleepQuality !== undefined && latest.sleepQuality <= 2) reasons.push('qualidade_sono_baixa');
  if (latest.fatigue !== undefined && latest.fatigue >= FATIGUE_HIGH) reasons.push('fadiga_alta');
  if (latest.recovery !== undefined && latest.recovery <= 2) reasons.push('recuperacao_baixa');
  if (latest.soreness !== undefined && latest.soreness >= 4) reasons.push('dor_muscular_alta');
  if ((latest.painAreas?.length ?? 0) > 0) reasons.push('dor_relatada');

  const recovered = !compromised
    && ((latest.sleepQuality !== undefined && latest.sleepQuality >= 4)
      || (latest.recovery !== undefined && latest.recovery >= 4))
    && (latest.fatigue === undefined || latest.fatigue <= 2);

  if (reasons.length === 0) reasons.push(recovered ? 'wellness_ok' : 'wellness_neutro');
  return { known: true, compromised, recovered, date: latest.date, reasons };
}

function painRecurrence(logs: WellnessLog[], now: number): OverloadSignals['painRecurrence'] {
  const cutoff = now - PAIN_WINDOW_DAYS * DAY_MS;
  const counts = new Map<WellnessPainArea, number>();
  for (const log of logs) {
    const t = timeOf(log.date) ?? timeOf(log.createdAt);
    if (t === null || t < cutoff) continue;
    for (const area of log.painAreas ?? []) {
      counts.set(area, (counts.get(area) ?? 0) + 1);
    }
  }
  let region: WellnessPainArea | null = null;
  let count = 0;
  for (const [area, value] of counts) {
    if (value > count) { count = value; region = area; }
  }
  return { count, region, triggered: count >= 2 };
}

/** Data local YYYY-MM-DD a partir do campo date (preserva o dia informado). */
function dayKey(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function fatigueStreak(logs: WellnessLog[], now: number): OverloadSignals['fatigueStreak'] {
  const cutoff = now - PAIN_WINDOW_DAYS * DAY_MS;
  const byDay = new Map<string, number>();
  for (const log of logs) {
    const t = timeOf(log.date) ?? timeOf(log.createdAt);
    if (t === null || t < cutoff) continue;
    const key = dayKey(log.date);
    if (!key || log.fatigue === undefined) continue;
    byDay.set(key, Math.max(byDay.get(key) ?? 0, log.fatigue));
  }
  let best = 0;
  for (const [key] of byDay) {
    let streak = 0;
    let cursor = key;
    while (byDay.has(cursor) && (byDay.get(cursor) as number) >= FATIGUE_HIGH) {
      streak += 1;
      const t = Date.parse(`${cursor}T00:00:00.000Z`);
      cursor = new Date(t - DAY_MS).toISOString().slice(0, 10);
    }
    best = Math.max(best, streak);
  }
  return { days: best, triggered: best >= FATIGUE_STREAK_DAYS };
}

function volumeSpike(sessions: WorkoutSession[], now: number): OverloadSignals['volumeSpike'] {
  const recentCutoff = now - VOLUME_WINDOW_DAYS * DAY_MS;
  const baselineCutoff = now - (VOLUME_WINDOW_DAYS + VOLUME_BASELINE_WEEKS * 7) * DAY_MS;

  let recentWeekSets = 0;
  let baselineSets = 0;
  for (const session of sessions) {
    const t = sessionTime(session);
    if (t === null) continue;
    if (t >= recentCutoff) recentWeekSets += completedSets(session);
    else if (t >= baselineCutoff) baselineSets += completedSets(session);
  }
  const baselineWeeklySets = baselineSets > 0 ? baselineSets / VOLUME_BASELINE_WEEKS : null;
  const ratio = baselineWeeklySets !== null && baselineWeeklySets > 0
    ? recentWeekSets / baselineWeeklySets
    : null;
  return {
    recentWeekSets,
    baselineWeeklySets: baselineWeeklySets === null ? null : Math.round(baselineWeeklySets * 10) / 10,
    ratio: ratio === null ? null : Math.round(ratio * 100) / 100,
    triggered: ratio !== null && ratio > VOLUME_SPIKE_RATIO,
  };
}

/**
 * Cruza carga e bem-estar nos limiares aprovados. Qualquer limiar dispara
 * alerta e deload; a sugestão nunca aumenta volume.
 */
export function assessOverload(
  sessions: WorkoutSession[],
  wellnessLogs: WellnessLog[],
  now: number = Date.now()
): OverloadAssessment {
  const pain = painRecurrence(wellnessLogs, now);
  const fatigue = fatigueStreak(wellnessLogs, now);
  const volume = volumeSpike(sessions, now);
  const wellness = assessWellness(wellnessLogs, now);

  const overload = pain.triggered || fatigue.triggered || volume.triggered;
  const deloadSuggested = overload;
  const reasons: string[] = [];
  if (pain.triggered) reasons.push('dor_recorrente_mesma_regiao');
  if (fatigue.triggered) reasons.push('fadiga_alta_3_dias');
  if (volume.triggered) reasons.push('volume_semanal_alto');

  // Regra dura: bem-estar ruim ou ausente jamais aumenta volume. O motor só
  // emite manter ou reduzir por construção.
  const volumeChange: VolumeChange = deloadSuggested ? 'reduce' : 'maintain';
  if (reasons.length === 0) reasons.push('sem_limiar_de_sobrecarga');

  return {
    windowDays: VOLUME_WINDOW_DAYS,
    signals: { painRecurrence: pain, fatigueStreak: fatigue, volumeSpike: volume },
    highLoad: volume.triggered,
    wellness,
    overload,
    deloadSuggested,
    volumeChange,
    reasons: [...reasons, ...wellness.reasons],
  };
}