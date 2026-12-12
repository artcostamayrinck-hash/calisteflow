/**
 * Fase 7 I4: agendamento do lembrete local (14.5). Nenhuma chamada de rede.
 * Preferência: service worker (funciona instalado/offline). Sem SW, agenda no
 * app aberto. Se o navegador não suportar notificação local, o Perfil avisa.
 */

import type { ReminderSettings, Routine, WeeklyPlan } from '../types';
import { nextReminder } from './reminderEngine';

export type ReminderSupport = 'ok' | 'unsupported' | 'blocked';

export function reminderSupport(): ReminderSupport {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  if (!('serviceWorker' in navigator)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return 'ok';
}

let localTimer: number | null = null;

function clearLocalTimer() {
  if (localTimer !== null) {
    window.clearTimeout(localTimer);
    localTimer = null;
  }
}

async function serviceWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (!('serviceWorker' in navigator)) return null;
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

async function clearServiceWorkerReminder() {
  const registration = await serviceWorker();
  registration?.active?.postMessage({ type: 'CLEAR_REMINDER' });
}

function showLocalNotification(text: string) {
  try {
    new Notification('CalisteFlow', { body: text, icon: '/icon-192.png', tag: 'calisteflow-reminder' });
  } catch { /* sem notificação permissão: ignora */ }
}

/** Agenda (ou remove) o próximo lembrete local. Devolve o instante agendado. */
export async function applyReminder(
  settings: ReminderSettings,
  plan: WeeklyPlan,
  routines: Routine[],
  now: Date = new Date()
): Promise<Date | null> {
  clearLocalTimer();
  await clearServiceWorkerReminder();
  if (!settings.enabled) return null;
  if (reminderSupport() !== 'ok') return null;

  const next = nextReminder(settings, plan, routines, now);
  if (!next.at) return null;
  const delay = next.at.getTime() - now.getTime();

  const registration = await serviceWorker();
  if (registration) {
    const triggerCtor = (window as unknown as { TimestampTrigger?: new (at: number) => unknown }).TimestampTrigger;
    if (triggerCtor && 'showTrigger' in Notification.prototype) {
      try {
        await registration.showNotification('CalisteFlow', {
          body: next.text,
          icon: '/icon-192.png',
          tag: 'calisteflow-reminder',
          showTrigger: new triggerCtor(next.at.getTime()),
        } as NotificationOptions);
        return next.at;
      } catch { /* cai para o agendamento do service worker */ }
    }
  }
  if (registration?.active) {
    registration.active.postMessage({ type: 'SCHEDULE_REMINDER', at: next.at.getTime(), text: next.text });
  }
  // Enquanto o app estiver aberto, o timer da página garante o disparo.
  if (delay <= 2147483647) {
    localTimer = window.setTimeout(() => {
      showLocalNotification(next.text);
      void applyReminder(settings, plan, routines, new Date(next.at!.getTime() + 1000));
    }, delay);
  }
  return next.at;
}

/** Pede permissão só quando o diretor liga o lembrete. */
export async function requestReminderPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}