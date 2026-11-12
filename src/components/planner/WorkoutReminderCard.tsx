import React, { useState } from 'react';
import type { UserOnboardingProfile, WeeklyPlan } from '../../types';
import { downloadWeeklyPlanICS } from '../../utils/icsCalendar';
import { getNotificationSupportStatus, isIOS, isStandalone } from '../../utils/platform';
import { getStoredUserProfile, saveUserProfile } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { Bell, CalendarPlus, CheckCircle2, Clock, Info, Smartphone } from 'lucide-react';

interface WorkoutReminderCardProps {
  plan: WeeklyPlan;
  onExportSuccess?: (message: string) => void;
}

/**
 * Painel honesto de Lembretes de Treino para PWA sem servidor (1.5):
 * Explica limitações da plataforma e entrega lembrete ao abrir o app + exportação .ics para calendário.
 */
export const WorkoutReminderCard: React.FC<WorkoutReminderCardProps> = ({ plan, onExportSuccess }) => {
  const [profile, setProfile] = useState<UserOnboardingProfile | null>(() => getStoredUserProfile());
  const [preferredTime, setPreferredTime] = useState<string>(() => profile?.preferredTime || '07:30');
  const [icsFeedback, setIcsFeedback] = useState<string | null>(null);
  const [tabNotifMessage, setTabNotifMessage] = useState<string | null>(null);

  const notifStatus = getNotificationSupportStatus();
  const activeDaysCount = plan.days.filter(d => d.isActive && d.blocks.length > 0).length;

  const handleTimeChange = (nextTime: string) => {
    setPreferredTime(nextTime);
    if (profile) {
      const updated: UserOnboardingProfile = {
        ...profile,
        preferredTime: nextTime,
        updatedAt: new Date().toISOString(),
      };
      saveUserProfile(updated);
      setProfile(updated);
    }
  };

  const handleExportICS = () => {
    soundManager.triggerHaptic([30]);
    const res = downloadWeeklyPlanICS(plan, preferredTime);
    if (res.success) {
      soundManager.playSuccessChime();
      const msg = `Agenda exportada (${res.eventCount} ${res.eventCount === 1 ? 'dia ativo' : 'dias ativos'})! Abra o arquivo .ics no celular para ativar alertas nativos do Calendário.`;
      setIcsFeedback(msg);
      onExportSuccess?.(msg);
    } else {
      setIcsFeedback('Ative ao menos 1 dia de treino na semana para exportar a agenda .ics.');
    }
  };

  const handleOptionalTabAlert = async () => {
    soundManager.triggerHaptic([20]);
    if (!('Notification' in window)) {
      setTabNotifMessage('Este navegador não oferece API de notificação web.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setTabNotifMessage('Permissão concedida apenas enquanto o app estiver aberto (PWA sem servidor). Para alertas garantidos offline, use o Calendário (.ics).');
      } else {
        setTabNotifMessage('Sem permissão de notificação. Sem problemas: o lembrete ao abrir o app e a agenda .ics funcionam normalmente.');
      }
    } catch {
      setTabNotifMessage('Não foi possível solicitar permissão neste navegador.');
    }
  };

  return (
    <section
      aria-labelledby="workout-reminder-heading"
      className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 space-y-4 shadow-xl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
            <h3 id="workout-reminder-heading" className="text-sm sm:text-base font-black text-slate-100">
              Lembretes de Treino & Calendário (.ics)
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Lembretes nunca punem faltas: você vê um aviso leve ao abrir o app nos dias planejados e pode gerar alertas nativos offline no calendário do celular.
          </p>
        </div>

        <label className="flex items-center gap-2 bg-slate-900/90 border border-white/15 rounded-2xl px-3 py-2 min-h-[48px] shrink-0">
          <Clock className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold text-slate-200">Horário:</span>
          <input
            type="time"
            value={preferredTime}
            onChange={e => handleTimeChange(e.target.value)}
            aria-label="Horário preferido do lembrete"
            className="bg-transparent text-emerald-300 font-mono font-bold text-sm outline-none min-h-[36px]"
          />
        </label>
      </div>

      {/* Ação principal confiável offline: Calendário .ics */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <button
          type="button"
          onClick={handleExportICS}
          disabled={activeDaysCount === 0}
          className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-98 transition disabled:opacity-50"
        >
          <CalendarPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Exportar Semana para Calendário (.ics)</span>
        </button>

        {notifStatus.supported && (
          <button
            type="button"
            onClick={handleOptionalTabAlert}
            className="min-h-[48px] px-4 py-3 rounded-2xl glass-card border border-white/15 hover:border-cyan-400/50 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition active:scale-98"
          >
            <Smartphone className="w-4 h-4 text-cyan-400" />
            <span>Aviso com App Aberto</span>
          </button>
        )}
      </div>

      {icsFeedback && (
        <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{icsFeedback}</span>
        </div>
      )}

      {tabNotifMessage && (
        <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-xs text-cyan-100 flex items-start gap-2">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>{tabNotifMessage}</span>
        </div>
      )}

      {/* Transparência técnica sobre PWA vs Nativo/Servidor */}
      <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/10 space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
        <div className="flex items-center gap-1.5 font-bold text-slate-100">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Como funcionam os lembretes neste PWA 100% offline:</span>
        </div>
        <ul className="list-disc list-inside space-y-1 text-slate-300 pl-0.5">
          <li>
            <strong className="text-slate-100">Ao abrir o app:</strong> destacamos seu treino do dia de forma leve, sem zerar ou punir dias de descanso.
          </li>
          <li>
            <strong className="text-slate-100">Calendário (.ics):</strong> gera eventos semanais recorrentes com alarme nativo 15 min antes no celular, sem depender de internet ou servidor.
          </li>
          <li>
            <strong className="text-slate-100">Limitação do navegador:</strong> PWAs sem servidor externo (Web Push) não disparam notificações confiáveis com o app fechado
            {isIOS() && !isStandalone() ? ' (no iPhone, notificações web nem existem no Safari fora da Tela de Início)' : ''}. Notificações locais autônomas em segundo plano exigiriam app nativo (Capacitor).
          </li>
        </ul>
      </div>
    </section>
  );
};

