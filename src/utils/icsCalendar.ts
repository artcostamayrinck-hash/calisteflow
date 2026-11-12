/**
 * Exportação local de agenda de treinos para Calendário (.ics / RFC 5545)
 * e avaliação de lembrete suave ao abrir o aplicativo (1.5 PWA sem servidor).
 */

import type { UserOnboardingProfile, WeeklyPlan, WorkoutSession } from '../types';

const INAPP_REMINDER_DISMISS_PREFIX = 'calistheflow_inapp_reminder_dismissed_';

const ICAL_WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function escapeICSText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatLocalICSDateTime(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}00`;
}

function formatUTCStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}

function parseTimeParts(timeStr?: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!match) return { hour: 7, minute: 30 };
  const hour = Math.max(0, Math.min(23, Number(match[1])));
  const minute = Math.max(0, Math.min(59, Number(match[2])));
  return { hour, minute };
}

function getNextDateForWeekday(targetDayOfWeek: number, hour: number, minute: number): Date {
  const now = new Date();
  const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  let diffDays = (targetDayOfWeek - now.getDay() + 7) % 7;
  if (diffDays === 0 && candidate.getTime() <= now.getTime()) {
    diffDays = 7;
  }
  candidate.setDate(candidate.getDate() + diffDays);
  return candidate;
}

/**
 * Gera conteúdo iCalendar (.ics) com recorrência semanal e VALARM de 15 minutos antes.
 */
export function buildWeeklyPlanICS(
  plan: WeeklyPlan,
  preferredTime: string = '07:30'
): { icsContent: string; eventCount: number } {
  const activeDays = plan.days.filter(d => d.isActive && d.blocks.length > 0);
  if (activeDays.length === 0) {
    return { icsContent: '', eventCount: 0 };
  }

  const nowStamp = formatUTCStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CalisteFlow//Agenda Offline//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:CalisteFlow Treinos',
  ];

  activeDays.forEach((day, idx) => {
    const { hour, minute } = parseTimeParts(day.timeReminder || preferredTime);
    const startDate = getNextDateForWeekday(day.dayOfWeek, hour, minute);
    const durationMin = day.targetDurationMinutes || 30;
    const endDate = new Date(startDate.getTime() + durationMin * 60000);
    const totalExercises = (day.blocks || []).reduce((acc, b) => acc + (b.exercises?.length || 0), 0);
    const byDayCode = ICAL_WEEKDAYS[day.dayOfWeek] || 'MO';

    const description = [
      `Sessão planejada no CalisteFlow (${day.dayName}): ${day.name}`,
      `Meta: ${day.goal} | ~${durationMin} min | ${totalExercises} exercícios`,
      'Pare se houver dor aguda. Este app não substitui profissional de Educação Física (CREF).',
    ].join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:calisteflow-day-${day.dayOfWeek}-${idx}@calistenflow.vercel.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${formatLocalICSDateTime(startDate)}`,
      `DTEND:${formatLocalICSDateTime(endDate)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDayCode}`,
      `SUMMARY:${escapeICSText(`CalisteFlow: ${day.name}`)}`,
      `DESCRIPTION:${escapeICSText(description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeICSText(`Hora do treino: ${day.name} no CalisteFlow (sem pressa, ajuste se precisar).`)}`,
      'TRIGGER:-PT15M',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return {
    icsContent: lines.join('\r\n') + '\r\n',
    eventCount: activeDays.length,
  };
}

/**
 * Baixa arquivo .ics para importar no Calendário nativo do celular (iOS/Android/Desktop).
 */
export function downloadWeeklyPlanICS(
  plan: WeeklyPlan,
  preferredTime: string = '07:30'
): { success: boolean; eventCount: number } {
  const { icsContent, eventCount } = buildWeeklyPlanICS(plan, preferredTime);
  if (!icsContent || eventCount === 0 || typeof document === 'undefined') {
    return { success: false, eventCount: 0 };
  }

  try {
    const fileName = 'calisteflow-treinos.ics';
    const anchor = document.createElement('a');
    let objectUrl: string | null = null;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      anchor.setAttribute('href', objectUrl);
    } else {
      anchor.setAttribute('href', 'data:text/calendar;charset=utf-8,' + encodeURIComponent(icsContent));
    }
    anchor.setAttribute('download', fileName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
    }
    return { success: true, eventCount };
  } catch {
    return { success: false, eventCount: 0 };
  }
}

export interface InAppWorkoutReminderStatus {
  active: boolean;
  todayPlanName: string;
  preferredTime: string;
  estimatedMinutes: number;
  title: string;
  subtitle: string;
}

export function isTodayReminderDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(`${INAPP_REMINDER_DISMISS_PREFIX}${getTodayIsoDate()}`) === 'true';
  } catch {
    return false;
  }
}

export function dismissTodayReminder(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${INAPP_REMINDER_DISMISS_PREFIX}${getTodayIsoDate()}`, 'true');
  } catch {
    // ignore
  }
}

/**
 * Avalia se há treino planejado para hoje ainda não concluído (lembrete ao abrir o app, sem punições).
 */
export function getInAppReminderStatus(
  plan: WeeklyPlan,
  history: WorkoutSession[],
  userProfile: UserOnboardingProfile | null
): InAppWorkoutReminderStatus {
  const todayStr = getTodayIsoDate();
  const todayDayNum = new Date().getDay();
  const todayPlan = plan.days.find(d => d.dayOfWeek === todayDayNum);
  const preferredTime = todayPlan?.timeReminder || userProfile?.preferredTime || '07:30';

  if (!todayPlan?.isActive || todayPlan.blocks.length === 0) {
    return {
      active: false,
      todayPlanName: '',
      preferredTime,
      estimatedMinutes: 0,
      title: '',
      subtitle: '',
    };
  }

  const doneToday = history.some(s => {
    const rawDate = s.endTime || s.startTime;
    if (!rawDate) return false;
    const d = new Date(rawDate);
    const sDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return sDate === todayStr;
  });

  if (doneToday || isTodayReminderDismissed()) {
    return {
      active: false,
      todayPlanName: todayPlan.name,
      preferredTime,
      estimatedMinutes: todayPlan.targetDurationMinutes,
      title: '',
      subtitle: '',
    };
  }

  const now = new Date();
  const { hour, minute } = parseTimeParts(preferredTime);
  const reminderMoment = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  const passedPreferred = now.getTime() >= reminderMoment.getTime();

  return {
    active: true,
    todayPlanName: todayPlan.name,
    preferredTime,
    estimatedMinutes: todayPlan.targetDurationMinutes,
    title: passedPreferred
      ? `Lembrete de hoje: ${todayPlan.name}`
      : `Treino previsto para hoje (${preferredTime}): ${todayPlan.name}`,
    subtitle: passedPreferred
      ? `Seu treino de ~${todayPlan.targetDurationMinutes} min está pronto quando você puder — sem pressão se precisar ajustar para outro horário.`
      : `Sessão estimada de ~${todayPlan.targetDurationMinutes} min. Adicione ao calendário (.ics) para receber alerta nativo no celular.`,
  };
}

