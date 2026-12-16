/** Fase 8 Onda 4: leitura de semana (Home e Semana) derivada de plano + histórico. */
import type { Routine, WeeklyPlan, WorkoutSession } from '../types';
import { dayKey } from './personalPlan';

export type WeekStartsOn = 0 | 1;

export type WeekDayState = 'feito' | 'descanso' | 'pendente';

export interface WeekStripDay {
  dateKey: string;
  dayOfWeek: number;
  letter: string;
  state: WeekDayState;
  isToday: boolean;
  planned: boolean;
  hasSession: boolean;
  sessionCount: number;
}

export interface WeekStripSummary {
  weekStart: Date;
  days: WeekStripDay[];
  completed: number;
  planned: number;
  sessions: number;
}

const LETTERS_BY_DOW = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function startOfWeek(date: Date, weekStartsOn: WeekStartsOn): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

export function addDays(date: Date, amount: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + amount);
  return d;
}

export function orderedWeekdays(weekStartsOn: WeekStartsOn): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
}

export function sessionTimestamp(session: WorkoutSession): number | null {
  const raw = session.endTime || session.startTime;
  const t = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
}

export function sessionDateKey(session: WorkoutSession): string {
  const t = sessionTimestamp(session);
  return t === null ? '' : dayKey(new Date(t));
}

/** Sessões cujo horário cai em [start, endExclusive). */
export function sessionsInRange(history: WorkoutSession[], start: Date, endExclusive: Date): WorkoutSession[] {
  const from = start.getTime();
  const to = endExclusive.getTime();
  return history.filter(session => {
    const t = sessionTimestamp(session);
    return t !== null && t >= from && t < to;
  });
}

/** Agrupa sessões por dia local (YYYY-MM-DD). */
export function sessionsByDateKey(history: WorkoutSession[]): Map<string, WorkoutSession[]> {
  const map = new Map<string, WorkoutSession[]>();
  history.forEach(session => {
    const key = sessionDateKey(session);
    if (!key) return;
    const list = map.get(key) ?? [];
    list.push(session);
    map.set(key, list);
  });
  return map;
}

export function buildWeekStrip(
  plan: WeeklyPlan,
  routines: Routine[],
  history: WorkoutSession[],
  now: Date,
  weekStartsOn: WeekStartsOn
): WeekStripSummary {
  const weekStart = startOfWeek(now, weekStartsOn);
  const weekEnd = addDays(weekStart, 7);
  const byDate = sessionsByDateKey(sessionsInRange(history, weekStart, weekEnd));
  const todayKey = dayKey(now);
  let completed = 0;
  let planned = 0;
  const days: WeekStripDay[] = orderedWeekdays(weekStartsOn).map((dayOfWeek, offset) => {
    const date = addDays(weekStart, offset);
    const dateKey = dayKey(date);
    const day = plan.days.find(item => item.dayOfWeek === dayOfWeek);
    const routine = day?.routineId ? routines.find(item => item.id === day.routineId) : undefined;
    const isRest = day?.state === 'rest' || (day?.state === undefined && day?.isActive === false && !day?.routineId);
    const sessionsHere = byDate.get(dateKey) ?? [];
    const matching = routine ? sessionsHere.some(session => session.routineId === routine.id) : false;
    const hasRoutine = Boolean(routine);
    if (hasRoutine) planned += 1;
    const state: WeekDayState = hasRoutine
      ? matching ? 'feito' : 'pendente'
      : isRest ? 'descanso' : 'pendente';
    if (state === 'feito') completed += 1;
    return {
      dateKey,
      dayOfWeek,
      letter: LETTERS_BY_DOW[dayOfWeek],
      state,
      isToday: dateKey === todayKey,
      planned: hasRoutine,
      hasSession: sessionsHere.length > 0,
      sessionCount: sessionsHere.length,
    };
  });
  const sessions = Array.from(byDate.values()).reduce((sum, list) => sum + list.length, 0);
  return { weekStart, days, completed, planned, sessions };
}

/** Texto curto de data relativa para a Home ("hoje", "ontem" ou dd/mm). */
export function relativeSessionDay(timestamp: number, now: Date = new Date()): string {
  const then = new Date(timestamp);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const diffDays = Math.round((startToday - startThen) / 86400000);
  if (diffDays === 0) return 'hoje';
  if (diffDays === 1) return 'ontem';
  return then.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
