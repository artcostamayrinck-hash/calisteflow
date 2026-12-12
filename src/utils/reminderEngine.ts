/**
 * Fase 7 I4: lembrete local (14.5). Motor puro, sem rede.
 * Segue o relógio local do aparelho; dia de descanso nunca gera lembrete.
 */

import type { ReminderSettings, Routine, WeeklyPlan } from '../types';

export const REMINDER_STORAGE_KEY = 'calisteflow_reminder_v1';
export const DEFAULT_REMINDER_TIME = '18:00';

function two(n: number): string {
  return `${n}`.padStart(2, '0');
}

export function defaultReminderSettings(plan?: WeeklyPlan | null): ReminderSettings {
  const active = plan?.days.filter(day => day.isActive !== false && Boolean(day.routineId)).map(day => day.dayOfWeek) ?? [];
  return { enabled: false, time: DEFAULT_REMINDER_TIME, days: active, notifyEmptyDay: false };
}

export function loadReminderSettings(plan?: WeeklyPlan | null): ReminderSettings {
  const fallback = defaultReminderSettings(plan);
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    const time = /^\d{2}:\d{2}$/.test(parsed.time ?? '') ? parsed.time as string : fallback.time;
    return {
      enabled: parsed.enabled === true,
      time,
      days: Array.isArray(parsed.days) ? parsed.days.filter(day => Number.isInteger(day) && day >= 0 && day <= 6) : fallback.days,
      notifyEmptyDay: parsed.notifyEmptyDay === true,
    };
  } catch {
    return fallback;
  }
}

export function saveReminderSettings(settings: ReminderSettings): void {
  try { localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings)); } catch { /* sem espaço: lembrete não quebra o app */ }
}

export interface ReminderDecision {
  at: Date | null;
  /** 'routine' | 'empty' (sem rotina e o diretor pediu aviso) | 'skip' */
  kind: 'routine' | 'empty' | 'skip';
  text: string;
}

export function reminderText(dayPlan: { routineId?: string; state?: string } | undefined, routine: Routine | undefined): string {
  if (dayPlan?.state === 'rest') return '';
  if (routine) return `Treino de hoje: ${routine.title}`;
  return 'Hora do treino';
}

/**
 * Próximo disparo a partir de `now`, considerando dias escolhidos, horário,
 * descanso e dia sem rotina.
 */
export function nextReminder(settings: ReminderSettings, plan: WeeklyPlan, routines: Routine[], now: Date = new Date()): ReminderDecision {
  if (!settings.enabled) return { at: null, kind: 'skip', text: '' };
  const [hours, minutes] = settings.time.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return { at: null, kind: 'skip', text: '' };

  for (let offset = 0; offset < 8; offset += 1) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hours, minutes, 0, 0);
    if (candidate.getTime() <= now.getTime()) continue;
    const dayOfWeek = candidate.getDay();
    if (!settings.days.includes(dayOfWeek)) continue;
    const dayPlan = plan.days.find(day => day.dayOfWeek === dayOfWeek);
    if (dayPlan?.state === 'rest' || (dayPlan?.state === undefined && dayPlan?.isActive === false && !dayPlan?.routineId)) continue;
    const routine = dayPlan?.routineId ? routines.find(item => item.id === dayPlan.routineId) : undefined;
    if (!routine && !settings.notifyEmptyDay) continue;
    return {
      at: candidate,
      kind: routine ? 'routine' : 'empty',
      text: routine ? reminderText(dayPlan, routine) : 'Nenhuma rotina atribuída hoje',
    };
  }
  return { at: null, kind: 'skip', text: '' };
}

export function reminderPreview(settings: ReminderSettings, plan: WeeklyPlan, routines: Routine[], now: Date = new Date()): string {
  if (!settings.enabled) return 'Lembrete desligado. Nada é agendado no aparelho.';
  const next = nextReminder(settings, plan, routines, now);
  if (!next.at) return 'Nenhum lembrete nos próximos dias com estas escolhas.';
  const days = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  return `${days[next.at.getDay()]}, ${two(next.at.getHours())}:${two(next.at.getMinutes())}: ${next.text}`;
}