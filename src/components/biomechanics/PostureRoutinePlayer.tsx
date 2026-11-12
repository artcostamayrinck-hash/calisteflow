import React, { useState, useEffect, useRef } from 'react';
import type { PostureRoutine, PostureReminderConfig } from '../../types/biomechanics';
import { POSTURE_ROUTINES } from '../../data/biomechanicsData';
import {
  savePostureLog,
  getPostureReminderSettings,
  savePostureReminderSettings,
  getPostureLogs,
} from '../../utils/biomechanicsStorage';
import { soundManager } from '../../utils/audio';
import { getNotificationSupportStatus } from '../../utils/platform';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Clock,
  Sparkles,
  Bell,
  ShieldAlert,
  ChevronRight,
} from 'lucide-react';

interface PostureRoutinePlayerProps {
  initialRoutineId?: string;
  onClose?: () => void;
}

export const PostureRoutinePlayer: React.FC<PostureRoutinePlayerProps> = ({
  initialRoutineId = 'pausa-pescoco-cervical',
  onClose,
}) => {
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(initialRoutineId);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(45);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [perceivedRelief, setPerceivedRelief] = useState<number>(4);
  const [reminderConfig, setReminderConfig] = useState<PostureReminderConfig>(() => getPostureReminderSettings());
  const [recentLogs, setRecentLogs] = useState(() => getPostureLogs());

  const routine: PostureRoutine =
    POSTURE_ROUTINES.find(r => r.id === selectedRoutineId) || POSTURE_ROUTINES[0];

  const currentStep = routine.steps[currentStepIndex] || routine.steps[0];
  const timerRef = useRef<number | null>(null);
  const stepTargetMsRef = useRef<number | null>(null);

  // Troca de rotina reseta o player
  const handleSelectRoutine = (rId: string) => {
    soundManager.triggerHaptic([20]);
    stepTargetMsRef.current = null;
    setSelectedRoutineId(rId);
    setCurrentStepIndex(0);
    const targetRoutine = POSTURE_ROUTINES.find(r => r.id === rId) || POSTURE_ROUTINES[0];
    setSecondsRemaining(targetRoutine.steps[0].durationSeconds);
    setIsRunning(false);
    setIsCompleted(false);
  };

  useEffect(() => {
    if (!isRunning) {
      stepTargetMsRef.current = null;
      return;
    }

    if (!stepTargetMsRef.current) {
      stepTargetMsRef.current = Date.now() + Math.max(0, secondsRemaining) * 1000;
    }

    const syncClock = () => {
      if (!stepTargetMsRef.current) return;
      const rem = Math.max(0, Math.ceil((stepTargetMsRef.current - Date.now()) / 1000));
      setSecondsRemaining(rem);

      if (rem <= 0) {
        soundManager.triggerHaptic([40, 60]);
        if (currentStepIndex < routine.steps.length - 1) {
          const nextIndex = currentStepIndex + 1;
          const nextSec = routine.steps[nextIndex].durationSeconds;
          stepTargetMsRef.current = Date.now() + nextSec * 1000;
          setCurrentStepIndex(nextIndex);
          setSecondsRemaining(nextSec);
        } else {
          stepTargetMsRef.current = null;
          setIsRunning(false);
          setIsCompleted(true);
          savePostureLog({
            routineId: routine.id,
            routineTitle: routine.title,
            durationSeconds: routine.estimatedMinutes * 60,
            perceivedReliefScore: perceivedRelief,
          });
          setRecentLogs(getPostureLogs());
        }
      }
    };

    syncClock();
    timerRef.current = window.setInterval(syncClock, 250);
    document.addEventListener('visibilitychange', syncClock);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [isRunning, currentStepIndex, routine, perceivedRelief]);

  const togglePlay = () => {
    soundManager.triggerHaptic([30]);
    setIsRunning(prev => {
      const next = !prev;
      stepTargetMsRef.current = next ? Date.now() + Math.max(0, secondsRemaining) * 1000 : null;
      return next;
    });
  };

  const handleReset = () => {
    soundManager.triggerHaptic([20]);
    stepTargetMsRef.current = null;
    setIsRunning(false);
    setIsCompleted(false);
    setCurrentStepIndex(0);
    setSecondsRemaining(routine.steps[0].durationSeconds);
  };

  const handleNextStep = () => {
    soundManager.triggerHaptic([20]);
    if (currentStepIndex < routine.steps.length - 1) {
      const nextIndex = currentStepIndex + 1;
      const nextSec = routine.steps[nextIndex].durationSeconds;
      setCurrentStepIndex(nextIndex);
      setSecondsRemaining(nextSec);
      stepTargetMsRef.current = isRunning ? Date.now() + nextSec * 1000 : null;
    } else {
      stepTargetMsRef.current = null;
      setIsRunning(false);
      setIsCompleted(true);
      savePostureLog({
        routineId: routine.id,
        routineTitle: routine.title,
        durationSeconds: routine.estimatedMinutes * 60,
        perceivedReliefScore: perceivedRelief,
      });
      setRecentLogs(getPostureLogs());
    }
  };

  const handleToggleReminder = () => {
    const nextConfig: PostureReminderConfig = {
      ...reminderConfig,
      enabled: !reminderConfig.enabled,
    };
    const notifStatus = getNotificationSupportStatus();
    if (nextConfig.enabled && notifStatus.supported && notifStatus.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    setReminderConfig(nextConfig);
    savePostureReminderSettings(nextConfig);
  };

  const handleChangeInterval = (mins: number) => {
    const nextConfig: PostureReminderConfig = {
      ...reminderConfig,
      intervalMinutes: mins,
    };
    setReminderConfig(nextConfig);
    savePostureReminderSettings(nextConfig);
  };

  const totalSteps = routine.steps.length;
  const progressPct = Math.round(((currentStepIndex + (currentStep.durationSeconds - secondsRemaining) / currentStep.durationSeconds) / totalSteps) * 100);

  return (
    <div className="w-full flex flex-col space-y-5 text-slate-100">
      {/* ── SELETOR DE ROTINAS POSTURAIS (3-5 MIN) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {POSTURE_ROUTINES.map(r => {
          const isSelected = r.id === selectedRoutineId;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSelectRoutine(r.id)}
              className={`p-3 rounded-2xl text-left border transition flex flex-col justify-between ${
                isSelected
                  ? 'border-teal-400 bg-teal-500/20 text-white shadow-lg shadow-teal-500/10'
                  : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1">
                <span className="text-[10px] font-black uppercase text-teal-400">
                  {r.estimatedMinutes} min
                </span>
                {isSelected && <span className="w-2 h-2 rounded-full bg-teal-400 glow-teal" />}
              </div>
              <p className="text-xs font-bold leading-tight line-clamp-2 text-slate-200">
                {r.title}
              </p>
            </button>
          );
        })}
      </div>

      {/* ── REPRODUTOR GUIADO COM CRONÔMETRO ── */}
      <div className="glass-card p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl relative overflow-hidden">
        {/* Barra de Progresso Superior */}
        <div className="w-full h-1.5 bg-slate-800 rounded-full mb-5 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>

        {!isCompleted ? (
          <div className="space-y-5">
            {/* Cabeçalho do Passo Atual */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-teal-400 bg-teal-950/50 border border-teal-500/30 px-2 py-0.5 rounded-md">
                    Passo {currentStep.stepNumber} de {totalSteps}
                  </span>
                  <span className="text-xs text-slate-400 font-semibold">
                    {routine.title}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-white mt-1">
                  {currentStep.title}
                </h3>
              </div>

              {/* Display do Cronômetro Digital */}
              <div className="flex flex-col items-end shrink-0">
                <div className="text-3xl sm:text-4xl font-black font-mono text-teal-300">
                  00:{secondsRemaining < 10 ? `0${secondsRemaining}` : secondsRemaining}
                </div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  tempo guiado
                </span>
              </div>
            </div>

            {/* Instruções do Passo */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium">
                {currentStep.instructions}
              </p>
              <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-start gap-2 text-xs text-teal-300">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Foco Biomecânico:</strong> {currentStep.biomechanicalCue}
                </span>
              </div>
            </div>

            {/* Dica Respiratória da Rotina */}
            <p className="text-xs text-slate-400 italic">
              🌬️ <strong>Respiração:</strong> {routine.breathingGuideline}
            </p>

            {/* Controles de Reprodução */}
            <div className="flex items-center justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-w-[48px] min-h-[48px] p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition active:scale-95 flex items-center justify-center shrink-0"
                title="Reiniciar rotina"
                aria-label="Reiniciar rotina"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                className="flex-1 min-h-[52px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-teal-500/20 hover:brightness-110 active:scale-98 transition glow-teal"
              >
                {isRunning ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" /> Pausar Pausa Ativa
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current ml-0.5" /> Iniciar Pausa de Movimento
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleNextStep}
                className="min-h-[48px] min-w-[48px] py-3 px-4 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shrink-0"
              >
                Próximo <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* Tela de Conclusão da Pausa */
          <div className="py-6 flex flex-col items-center text-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-3xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 glow-teal">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white">Pausa Postural Concluída!</h3>
              <p className="text-xs text-slate-300 max-w-sm mt-1">
                Você quebrou o padrão sedentário com movimentos funcionais e oxigenou suas articulações.
              </p>
            </div>

            {/* Avaliação Subjetiva de Alívio */}
            <div className="w-full max-w-xs p-3 rounded-2xl bg-white/[0.03] border border-white/5">
              <span className="text-[11px] font-bold text-slate-400 block mb-2">
                Percepção de Alívio Tensional:
              </span>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map(score => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setPerceivedRelief(score);
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl font-black text-xs transition ${
                      perceivedRelief === score
                        ? 'bg-teal-400 text-slate-950 scale-110 shadow-lg glow-teal'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {score}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 block mt-1.5">
                (1 = Pouco alívio | 5 = Relaxamento total)
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="py-3 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
              >
                Fazer Outra Rotina
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="py-3 px-6 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs transition"
                >
                  Concluir & Voltar
                </button>
              )}
            </div>
          </div>
        )}

        {/* Salvaguarda Ética Médica Obrigatória */}
        <div className="mt-5 pt-3 border-t border-white/5 flex items-start gap-2 text-[10px] text-slate-500">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
          <span>{routine.ethicalDisclaimer}</span>
        </div>
      </div>

      {/* ── CONFIGURAÇÃO DE LEMBRETES DE MOVIMENTO & HISTÓRICO ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card de Configuração de Lembretes */}
        <div className="p-4 rounded-3xl glass-card border border-white/10 bg-slate-900/60 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-black uppercase text-slate-200 flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-teal-400" />
              Lembretes para Levantar e Mover-se
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={reminderConfig.enabled}
              aria-label="Ativar lembretes visuais de pausa postural"
              onClick={handleToggleReminder}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                reminderConfig.enabled ? 'bg-teal-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                  reminderConfig.enabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Exibe lembretes visuais enquanto o CalisteFlow estiver aberto no aparelho (sem notificações com o app fechado).
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-300 font-semibold">Intervalo:</span>
            {[45, 60, 90, 120].map(mins => (
              <button
                key={mins}
                type="button"
                onClick={() => handleChangeInterval(mins)}
                disabled={!reminderConfig.enabled}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  reminderConfig.intervalMinutes === mins
                    ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                } ${!reminderConfig.enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
              >
                {mins}m
              </button>
            ))}
          </div>
        </div>

        {/* Histórico Recente de Atividades Posturais */}
        <div className="p-4 rounded-3xl glass-card border border-white/10 bg-slate-900/60 space-y-2 max-h-[160px] overflow-y-auto">
          <span className="text-xs font-black uppercase text-slate-300 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-400" />
            Histórico Recente de Pausas ({recentLogs.length})
          </span>
          {recentLogs.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-2">
              Nenhuma pausa registrada ainda. Faça sua primeira sessão acima!
            </p>
          ) : (
            recentLogs.slice(0, 5).map(log => (
              <div
                key={log.id}
                className="p-2 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-200 block">{log.routineTitle}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(log.completedAt).toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-teal-300 bg-teal-500/10 px-2 py-0.5 rounded-lg border border-teal-500/20">
                  Alívio {log.perceivedReliefScore}/5 ⭐
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
