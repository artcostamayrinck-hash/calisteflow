import React, { useState, useEffect, useCallback } from 'react';
import type { Routine, WorkoutStats, WeeklyPlan } from '../../types';
import { convertDayPlanToRoutine, getActiveWorkoutBackup, clearActiveWorkoutBackup, clearAllLocalAppData } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { getAppSettings, saveAppSettings, prefersReducedMotion } from '../../utils/appSettings';
import type { AppSettings } from '../../utils/appSettings';
import type { MobilityRegionId } from '../../data/mobilityRoutinesData';
import { getActiveProgram } from '../../utils/gamificationStorage';
import { STRUCTURED_PROGRAMS } from '../../data/programsData';
import {
  Play,
  Zap,
  Calendar,
  Clock,
  ChevronRight,
  Dumbbell,
  Sparkles,
  Settings,
  CheckCircle2,
  ArrowRight,
  Activity,
  Download,
  ShieldAlert,
  X,
  Database,
  Trash2,
} from 'lucide-react';
import { InstallGuideModal } from '../pwa/InstallGuideModal';
import { BackupRestoreModal } from '../pwa/BackupRestoreModal';
import { ThemeSelector } from '../layout/ThemeSelector';
import type { WorkoutSession, ActiveWorkoutBackup } from '../../types';

interface HomeViewProps {
  stats: WorkoutStats;
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  routines: Routine[];
  onStartRoutine: (routine: Routine) => void;
  onNavigateTo: (tab: 'routines' | 'planner' | 'exercises' | 'history') => void;
  onOpenOnboarding: () => void;
  onOpenPrograms?: () => void;
  onOpenMobility?: (region?: MobilityRegionId | 'todas', tab?: 'mobilidade' | 'preparacao' | 'postura') => void;
  onOpenSearch?: () => void;
  onOpenTimer?: () => void;
}

/** Greeting based on the hour of the day */
function getDayGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Format seconds → "Xm Ys" */
function fmtMinSec(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m${s > 0 ? ` ${s}s` : ''}` : `${s}s`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  stats,
  history,
  weeklyPlan,
  routines,
  onStartRoutine,
  onNavigateTo,
  onOpenOnboarding,
  onOpenPrograms,
  onOpenMobility,
  onOpenSearch,
  onOpenTimer,
}) => {
  const [settings, setSettings] = useState<AppSettings>(getAppSettings);
  const [showDeleteDataConfirmation, setShowDeleteDataConfirmation] = useState(false);
  const [deleteDataError, setDeleteDataError] = useState<string | null>(null);
  const [isDeletingData, setIsDeletingData] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showBackupRestoreModal, setShowBackupRestoreModal] = useState(false);
  const [activeBackup, setActiveBackup] = useState<ActiveWorkoutBackup | null>(() => getActiveWorkoutBackup());

  const [showInstallGuide, setShowInstallGuide] = useState(false);

  // D10: Detecção de Treino Perdido de Ontem
  const [dismissedReschedule, setDismissedReschedule] = useState(() => {
    try {
      // Data local, igual à gravação em todayDateStr (evita divergência UTC 21h-23h em SP)
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return localStorage.getItem(`calistheflow_yesterday_notice_${day}`) === '1';
    } catch {
      return false;
    }
  });
  // D15: Detecção de Semana de Deload
  const [dismissedDeload, setDismissedDeload] = useState(false);

  const noMotion = prefersReducedMotion();
  const todayDayNum = new Date().getDay();
  const todayPlan = weeklyPlan.days.find(d => d.dayOfWeek === todayDayNum);
  const hasTodayWorkout = todayPlan?.isActive && todayPlan.blocks.length > 0;

  // D10: Análise de ontem
  const yesterdayDayNum = (todayDayNum + 6) % 7;
  const yesterdayPlan = weeklyPlan.days.find(d => d.dayOfWeek === yesterdayDayNum);
  const wasYesterdayActive = Boolean(yesterdayPlan?.isActive && yesterdayPlan.blocks.length > 0);

  const yesterdayDateStr = (() => {
    const d = new Date(Date.now() - 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const hasTrainedYesterday = history.some(s => {
    const d = new Date(s.endTime || s.startTime);
    const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return str === yesterdayDateStr;
  });

  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const hasTrainedToday = history.some(s => {
    const d = new Date(s.endTime || s.startTime);
    const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return str === todayDateStr;
  });

  const dismissRescheduleNotice = () => {
    setDismissedReschedule(true);
    try {
      localStorage.setItem(`calistheflow_yesterday_notice_${todayDateStr}`, '1');
    } catch {
      // sem localStorage, dispensa só nesta sessão
    }
  };

  const showRescheduleNotice =
    wasYesterdayActive &&
    !hasTrainedYesterday &&
    !hasTrainedToday &&
    !dismissedReschedule &&
    history.length > 0 &&
    Boolean(yesterdayPlan);

  // D15: Sugestão de Deload após 4 semanas intensas seguidas
  const isDeloadRecommended = (() => {
    if (history.length < 12) return false;
    const now = Date.now();
    const fourWeeksMs = 28 * 86400000;
    const recentWorkouts = history.filter(s => {
      const time = new Date(s.endTime || s.startTime).getTime();
      return now - time <= fourWeeksMs;
    });
    return recentWorkouts.length >= 12;
  })();

  // Find next scheduled training day (starting from tomorrow)
  const nextActiveDay = (() => {
    for (let i = 1; i <= 7; i++) {
      const dayNum = (todayDayNum + i) % 7;
      const d = weeklyPlan.days.find(dd => dd.dayOfWeek === dayNum);
      if (d?.isActive && d.blocks.length > 0) return d;
    }
    return null;
  })();

  // Weekly stats derived from weeklyPlan
  const totalActiveDays = weeklyPlan.days.filter(d => d.isActive).length;
  const completedThisWeek = (() => {
    // Compare history sessions to this week's start (Monday)
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    monday.setHours(0, 0, 0, 0);
    return history.filter(session => {
      const completedAt = new Date(session.endTime || session.startTime);
      return completedAt >= monday && completedAt <= now;
    }).length;
  })();

  const thisWeekCompletedDays = (() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    monday.setHours(0, 0, 0, 0);
    const doneDays = new Set<number>();
    history.forEach(session => {
      const dt = new Date(session.endTime || session.startTime);
      if (dt >= monday && dt <= now) doneDays.add(dt.getDay());
    });
    return doneDays;
  })();

  const lastSession = history[0] || null;
  const activeProgram = getActiveProgram();
  const activeProgramInfo = activeProgram
    ? STRUCTURED_PROGRAMS.find(p => p.id === activeProgram.programId) || null
    : null;

  useEffect(() => {
    soundManager.hapticsEnabled = settings.hapticsEnabled;
  }, [settings.hapticsEnabled]);

  const updateSetting = useCallback(<K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    soundManager.triggerHaptic([20]);
    if (key === 'hapticsEnabled') soundManager.hapticsEnabled = Boolean(val);
    setSettings(prev => {
      const next = { ...prev, [key]: val };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleDeleteLocalData = async () => {
    if (isDeletingData) return;
    setIsDeletingData(true);
    setDeleteDataError(null);
    const result = await clearAllLocalAppData();
    if (!result.success) {
      setDeleteDataError(result.error || 'Não foi possível excluir os dados locais.');
      setIsDeletingData(false);
      return;
    }
    window.location.reload();
  };

  const handleStartTodayWorkout = () => {
    soundManager.triggerHaptic([50]);
    if (!todayPlan || !hasTodayWorkout) return;
    const routine = convertDayPlanToRoutine(todayPlan);
    onStartRoutine(routine);
  };

  const handleStartQuickWorkout = () => {
    soundManager.triggerHaptic([40]);
    // Start the first routine from the library as a quick session
    if (routines.length > 0) {
      onStartRoutine(routines[0]);
    } else {
      onNavigateTo('routines');
    }
  };

  const handleStartFromRoutine = (routine: Routine) => {
    soundManager.triggerHaptic([40]);
    onStartRoutine(routine);
  };

  // Large-text multiplier applied to key text size classes
  const lt = settings.largeText;
  // Left-hand mode: flex-row-reverse for action rows
  const lhm = settings.leftHandMode;

  return (
    <div
      className={`space-y-3 home-dock-pb ${lt ? 'text-base' : ''}`}
      style={lhm ? { direction: 'rtl' } : undefined}
    >
      {/* ── HERO SECTION ── */}
      <div
        className="relative rounded-3xl overflow-hidden glass-card border border-white/10 shadow-2xl p-4 min-h-[224px]"
        style={{ direction: 'ltr' }} // always LTR inside hero
      >
        {/* Background decorative blobs */}
        <div
          className={`absolute -top-10 -right-10 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none ${noMotion ? '' : 'animate-pulse'}`}
        />
        <div className="absolute -bottom-8 -left-8 w-40 h-40 rounded-full bg-cyan-500/8 blur-2xl pointer-events-none" />

        <div className="relative z-10">
          {/* Greeting + Settings toggle */}
          <div className={`flex items-start justify-between mb-3 ${lhm ? 'flex-row-reverse' : ''}`}>
            <div className="min-w-0">
              <p className={`${lt ? 'text-base' : 'text-sm'} text-slate-400 font-medium`}>
                {getDayGreeting()}{settings.userName?.trim() ? `, ${settings.userName.trim()}` : ''} 👋
              </p>
              <h1
                className={`${lt ? 'text-3xl' : 'text-2xl'} font-black text-slate-100 tracking-tight leading-none mt-1`}
              >
                {hasTodayWorkout ? <>Vamos{' '}</> : <>Dia de{' '}</>}
                <span className="home-hero-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                  {hasTodayWorkout ? 'treinar?' : 'descanso'}
                </span>
              </h1>
            </div>

            <button
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setShowSettings(s => !s);
              }}
              className="w-11 h-11 flex items-center justify-center rounded-2xl glass-card border border-white/10 text-slate-400 hover:text-white active:scale-90 transition shrink-0"
              aria-label="Preferências de exibição"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Quick settings panel */}
          {showSettings && (
            <div
              className={`prefs-panel mb-4 p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5 ${noMotion ? '' : 'animate-in fade-in duration-150'}`}
              style={{ direction: 'ltr' }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Preferências do Aplicativo
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-300">Seu nome (opcional na saudação)</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={settings.userName || ''}
                    onChange={e => updateSetting('userName', e.target.value)}
                    placeholder="Ex: Arthur"
                    className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-bold text-slate-300">Unidade de Carga Extra</span>
                  <div className="flex gap-1">
                    {(['kg', 'lb'] as const).map(unit => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => updateSetting('weightUnit', unit)}
                        className={`min-h-11 min-w-11 px-3 py-1 rounded-lg text-[11px] font-bold uppercase ${
                          settings.weightUnit === unit ? 'bg-cyan-500 text-slate-950 font-black' : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <h3 className="pt-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Acessibilidade e experiência
              </h3>

              {(
                [
                  { key: 'playAnimations', label: 'Reproduzir Animações', desc: 'Loop de movimento biomecânico nos exercícios' },
                  { key: 'outdoorMode', label: 'Modo Outdoor (Alto Contraste)', desc: 'Preto puro e elementos ampliados para sol direto' },
                  { key: 'leftHandMode', label: 'Modo Mão Esquerda', desc: 'Inverte controles para a esquerda' },
                  { key: 'largeText', label: 'Texto Grande', desc: 'Aumenta legibilidade em treino' },
                  { key: 'reducedMotion', label: 'Reduzir Animações', desc: 'Desativa microinterações' },
                  { key: 'wakeLockEnabled', label: 'Tela Sempre Ligada (Wake Lock)', desc: 'Evita bloqueio automático de tela no treino' },
                  { key: 'soundEnabled', label: 'Efeitos Sonoros & Beeps', desc: 'Alarmes de descanso e início' },
                  { key: 'hapticsEnabled', label: 'Vibração', desc: 'Vibrações curtas nos controles e no timer, quando disponíveis' },
                  { key: 'voiceEnabled', label: 'Narração de Treino por Voz', desc: 'Anuncia exercícios e descanso em português (Web Speech)' },
                ] as { key: keyof AppSettings; label: string; desc: string }[]
              ).map(({ key, label, desc }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateSetting(key, !settings[key])}
                  aria-pressed={Boolean(settings[key])}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl transition active:scale-98 border ${settings[key]
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'border-white/5 text-slate-400'
                    }`}
                >
                  <div className="text-left">
                    <span className="text-xs font-bold block">{label}</span>
                    <span className="text-xs text-slate-400">{desc}</span>
                  </div>
                  <div
                    className={`w-8 h-4.5 rounded-full transition-colors relative shrink-0 ${settings[key] ? 'bg-emerald-500' : 'bg-white/15'
                      }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${settings[key] ? 'translate-x-3.5' : 'translate-x-0'
                        }`}
                    />
                  </div>
                </button>
              ))}

              {/* Tema Visual (Escuro / Claro Sol / Auto / Alto Contraste) */}
              <h3 className="pt-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Aparência
              </h3>
              <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                <div>
                  <span className="text-xs font-bold text-slate-200 block">Tema da Interface</span>
                  <span className="text-xs text-slate-400">Escuro padrão, Claro de alta legibilidade ao sol, Automático ou Alto Contraste (WCAG AAA)</span>
                </div>
                <ThemeSelector
                  currentTheme={settings.theme}
                  onThemeChange={newTheme => updateSetting('theme', newTheme)}
                />
              </div>

              {/* Tempo Padrão de Descanso entre Séries */}
              <h3 className="pt-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Treino e timer
              </h3>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    Tempo Padrão de Descanso
                  </span>
                  <span className="font-mono text-cyan-400 font-bold">{settings.defaultRestSeconds || 60}s</span>
                </div>
                <div className="flex gap-1 justify-between pt-1">
                  {[30, 45, 60, 90, 120].map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => updateSetting('defaultRestSeconds', s)}
                      className={`flex-1 min-h-11 py-1 rounded-lg text-xs font-bold transition ${
                        (settings.defaultRestSeconds || 60) === s
                          ? 'bg-cyan-500 text-slate-950 font-black shadow'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5">
                <span className="text-xs font-bold text-slate-300">Início da semana no planejador</span>
                <div className="flex gap-2">
                  {([
                    { value: 'monday', label: 'Segunda' },
                    { value: 'sunday', label: 'Domingo' },
                  ] as const).map(option => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={settings.weekStartsOn === option.value}
                      onClick={() => updateSetting('weekStartsOn', option.value)}
                      className={`flex-1 min-h-11 py-2 rounded-lg text-xs font-bold transition ${
                        settings.weekStartsOn === option.value
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backup & Restauração de Dados */}
              <h3 className="pt-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Dados e privacidade
              </h3>
              <p className="px-1 text-xs leading-relaxed text-slate-400">
                Seus treinos e preferências ficam armazenados neste dispositivo. Exporte um backup para manter uma cópia ou transferir seus dados.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([25]);
                  setShowBackupRestoreModal(true);
                }}
                className="w-full p-2.5 rounded-xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-emerald-500/5 border border-emerald-500/30 hover:border-emerald-500/50 flex items-center justify-between text-left transition active:scale-98 shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-slate-100 block">Backup & Restauração (JSON)</span>
                    <span className="text-xs text-emerald-300/80">
                      Exportar ou importar treinos, rotinas e recordes offline
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
              <a
                href="./privacy.html"
                className="w-full p-2.5 rounded-xl bg-white/[0.03] border border-white/10 hover:border-emerald-500/40 flex items-center justify-between text-left transition"
              >
                <span>
                  <span className="text-xs font-bold text-slate-100 block">Política de Privacidade</span>
                  <span className="text-xs text-slate-400">Armazenamento, rede, backups e exclusão</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>
              <button
                type="button"
                aria-expanded={showDeleteDataConfirmation}
                aria-controls="delete-local-data-confirmation"
                onClick={() => {
                  setDeleteDataError(null);
                  setShowDeleteDataConfirmation(value => !value);
                }}
                className="w-full p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/25 hover:border-rose-500/50 flex items-center justify-between text-left transition"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-300" />
                  <span>
                    <span className="text-xs font-bold text-slate-100 block">Excluir dados deste dispositivo</span>
                    <span className="text-xs text-slate-400">Apaga histórico, perfil e preferências locais</span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-rose-300" />
              </button>
              {showDeleteDataConfirmation && (
                <div id="delete-local-data-confirmation" className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-200">
                    Esta ação apaga seu histórico, rotinas personalizadas, progresso, perfil e preferências salvos neste navegador. Não pode ser desfeita; exporte um backup antes. Rotinas padrão, instalação e arquivos offline do app permanecem.
                  </p>
                  {deleteDataError && (
                    <p role="alert" className="text-xs leading-relaxed text-rose-200">
                      {deleteDataError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isDeletingData}
                      onClick={() => setShowDeleteDataConfirmation(false)}
                      className="flex-1 py-2 rounded-lg bg-white/10 text-slate-200 text-xs font-bold disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingData}
                      onClick={handleDeleteLocalData}
                      className="flex-1 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {isDeletingData ? 'Excluindo…' : 'Confirmar exclusão'}
                    </button>
                  </div>
                </div>
              )}

              {/* D18: Guia de Instalação PWA */}
              <h3 className="pt-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Sobre
              </h3>
              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([25]);
                  setShowInstallGuide(true);
                }}
                className="w-full p-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:border-emerald-500/30 flex items-center justify-between text-left transition"
              >
                <div className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-400" />
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">Como Instalar no Celular</span>
                    <span className="text-xs text-slate-400">Guia passo a passo para iPhone e Android</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400 px-1">
                <span>Versão do CalisteFlow</span>
                <span className="font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                  v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.2.0'}
                </span>
              </div>
            </div>
          )}

          {/* Aviso de ontem migrou para depois do cartão Semana */}

          {/* TODAY's WORKOUT – Primary CTA */}
          {hasTodayWorkout ? (
            <div className="space-y-2">
              <button
                onClick={handleStartTodayWorkout}
                className={`w-full min-h-[64px] flex items-center justify-between gap-3 px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black shadow-2xl shadow-emerald-500/30 hover:brightness-110 active:scale-98 transition ${noMotion ? '' : 'animate-pulse-ring'
                  } glow-emerald`}
                aria-label={`Iniciar treino: ${todayPlan?.name}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-950/20 flex items-center justify-center shrink-0">
                    <Play className="w-5 h-5 fill-current" />
                  </div>
                  <div className="text-left">
                    <span className={`${lt ? 'text-lg' : 'text-base'} font-black block leading-tight`}>
                      Treinar Agora
                    </span>
                    <span className="text-xs font-semibold opacity-80 block">
                      {todayPlan?.name} • {todayPlan?.targetDurationMinutes} min
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-6 h-6 stroke-[3] shrink-0" />
              </button>

              {/* Quick workout shortcut */}
              <button
                onClick={handleStartQuickWorkout}
                className="w-full min-h-11 flex items-center justify-center gap-2.5 py-2 px-4 rounded-2xl glass-card border border-white/10 text-slate-200 hover:border-white/20 transition active:scale-98"
              >
                <Zap className="w-4 h-4 text-amber-400" />
                <span className={`${lt ? 'text-sm' : 'text-xs'} font-bold`}>
                  Treino Curto (10 min)
                </span>
              </button>
            </div>
          ) : (
            /* NO workout today */
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/5 text-center space-y-2">
                <div className="text-2xl">🛌</div>
                <p className={`${lt ? 'text-sm' : 'text-xs'} text-slate-300 font-semibold`}>
                  Hoje é dia de descanso ativo.
                </p>
                {nextActiveDay && (
                  <p className={`${lt ? 'text-sm' : 'text-xs'} text-slate-400`}>
                    Próximo treino: <strong className="text-emerald-400">{nextActiveDay.dayName}</strong>{' '}
                    — {nextActiveDay.name}
                  </p>
                )}
              </div>

              <button
                onClick={handleStartQuickWorkout}
                className="w-full min-h-[56px] flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl bg-white/[0.06] border border-white/10 text-slate-200 hover:border-emerald-500/40 transition active:scale-98"
              >
                <Zap className="w-5 h-5 text-amber-400" />
                <span className={`${lt ? 'text-sm' : 'text-sm'} font-bold`}>
                  Fazer treino curto mesmo assim
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── WEEKLY OVERVIEW ── */}
      <div className="glass-card rounded-3xl border border-white/10 p-2 space-y-1.5" style={{ direction: 'ltr' }}>
        <div className={`h-11 flex items-center justify-between gap-2 ${lhm ? 'flex-row-reverse' : ''}`}>
          <div className="min-w-0">
            <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
              <Calendar className="w-4 h-4 text-teal-400" />
              Semana Atual
            </h2>
            <p className="text-xs text-slate-400 font-medium truncate">
              {completedThisWeek}/{totalActiveDays} treinos • {stats.totalMinutes > 0 ? fmtMinSec(stats.totalMinutes * 60) : '0 min'}
            </p>
          </div>
          <button
            onClick={() => onNavigateTo('planner')}
            className="min-h-11 px-2 -mr-2 text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 active:scale-95 transition shrink-0"
          >
            Ver plano <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Day pills */}
        <div className="grid grid-cols-7 gap-1">
          {weeklyPlan.days.map(d => {
            const isToday = d.dayOfWeek === todayDayNum;
            const done = thisWeekCompletedDays.has(d.dayOfWeek);
            return (
              <div
                key={d.dayOfWeek}
                className={`h-9 flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${isToday
                    ? 'bg-emerald-500/20 border border-emerald-500/50'
                    : 'border border-white/5'
                  }`}
              >
                <span
                  className={`text-[11px] leading-none font-black uppercase ${isToday ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                >
                  {d.shortName}
                </span>
                <div
                  className={`w-2.5 h-2.5 rounded-full ${done
                      ? 'bg-emerald-400'
                      : d.isActive
                        ? isToday
                          ? 'bg-emerald-400 animate-pulse'
                          : 'bg-emerald-500/40'
                        : 'bg-white/10'
                    }`}
                />
              </div>
            );
          })}
        </div>

        <p className="h-4 text-xs text-slate-400 truncate">
          {nextActiveDay
            ? <>Próximo: <strong className="text-emerald-400">{nextActiveDay.shortName} · {nextActiveDay.name}</strong></>
            : 'Sem próximo treino ativo'}
        </p>
      </div>

      {/* Aviso de ontem: linha neutra, depois da semana e antes dos atalhos */}
      {showRescheduleNotice && yesterdayPlan && (
        <div className="notice-bar h-[52px] px-3 rounded-2xl bg-slate-900/60 border border-white/10 flex items-center gap-2" style={{ direction: 'ltr' }}>
          <p className="min-w-0 flex-1 text-xs sm:text-sm font-semibold text-slate-200 truncate">
            Ontem: {yesterdayPlan.name.split(/[:(•]/)[0].trim()} não registrado
          </p>
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([35]);
              dismissRescheduleNotice();
              onStartRoutine(convertDayPlanToRoutine(yesterdayPlan));
            }}
            className="min-h-11 px-2.5 rounded-xl bg-white/[0.06] text-emerald-300 font-bold text-xs active:scale-95 transition shrink-0"
          >
            Fazer hoje
          </button>
          <button
            type="button"
            onClick={dismissRescheduleNotice}
            aria-label="Dispensar aviso de ontem"
            className="min-h-11 min-w-11 rounded-xl text-slate-400 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── TREINO (uma linha) ── */}
      {lastSession && (
        <div className="h-20 px-3 rounded-3xl glass-card border border-white/10 flex items-center gap-3" style={{ direction: 'ltr' }}>
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-100 truncate">{lastSession.routineTitle}</p>
            <p className="text-xs text-slate-400 truncate">
              {new Date(lastSession.endTime || lastSession.startTime).toLocaleDateString('pt-BR')} • {fmtMinSec(lastSession.durationSeconds)} • {stats.totalWorkouts} {stats.totalWorkouts === 1 ? 'treino' : 'treinos'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTo('history')}
            aria-label="Ver evolução"
            className="min-h-11 min-w-11 rounded-xl text-emerald-400 hover:text-emerald-300 flex items-center justify-center shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── QUICK-START ROUTINES ── */}
      {routines.length > 0 && (
        <div className="space-y-2" style={{ direction: 'ltr' }}>
          <div className={`h-11 flex items-center justify-between ${lhm ? 'flex-row-reverse' : ''}`}>
            <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
              <Dumbbell className="w-4 h-4 text-emerald-400" />
              Rotinas Rápidas
            </h2>
            <button
              onClick={() => onNavigateTo('routines')}
              className="min-h-11 px-2 -mr-2 text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 active:scale-95 transition"
            >
              Ver todas <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {routines.slice(0, 3).map((routine, index) => (
              <button
                key={routine.id}
                onClick={() => handleStartFromRoutine(routine)}
                className={`${index >= 2 ? 'hidden sm:flex' : 'flex'} w-full h-14 items-center justify-between gap-2 px-2.5 rounded-2xl glass-card border border-white/5 hover:border-emerald-500/30 hover:bg-emerald-500/5 transition active:scale-98 group ${lhm ? 'flex-row-reverse text-right' : ''
                  }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className={`${lt ? 'text-sm' : 'text-sm'} font-bold text-slate-200 truncate`}>
                      {routine.title}
                    </p>
                    <p className="text-xs text-slate-400 font-medium truncate">
                      {routine.estimatedMinutes} min • {routine.exercises.length} exercícios
                    </p>
                  </div>
                </div>
                <Play className="w-4 h-4 text-emerald-400 fill-emerald-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

            {/* FERRAMENTAS FORA DA PRIMEIRA TELA */}
{/* CONTINUAR TREINO EM ANDAMENTO (RESUME BANNER) */}
          {activeBackup && (
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-emerald-500/10 border border-emerald-500/50 shadow-xl shadow-emerald-950/30 space-y-3 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center font-black shadow-md shrink-0">
                    <Play className="w-5 h-5 fill-current" />
                  </div>
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-400 block">
                      Treino em Andamento
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-slate-100">
                      {activeBackup.routine.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Exercício {activeBackup.exerciseIndex + 1} de {activeBackup.routine.exercises.length} • {Math.floor(activeBackup.totalElapsedSeconds / 60)} min decorridos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([20]);
                    clearActiveWorkoutBackup();
                    setActiveBackup(null);
                  }}
                  aria-label="Descartar treino salvo"
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([50]);
                    onStartRoutine(activeBackup.routine);
                  }}
                  className="flex-1 min-h-11 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs sm:text-sm shadow-md hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Continuar Treino
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([20]);
                    clearActiveWorkoutBackup();
                    setActiveBackup(null);
                  }}
                  className="min-h-11 py-3 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 font-bold text-xs active:scale-95 transition cursor-pointer"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* D15: Alerta Inteligente de Semana de Deload */}
          {isDeloadRecommended && !dismissedDeload && (
            <div className="p-4 rounded-3xl bg-teal-500/10 border border-teal-500/30 space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-300 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-4 h-4 text-teal-300" />
                  </div>
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-teal-300 block">
                      Recuperação & Supercompensação
                    </span>
                    <h3 className="text-xs font-bold text-slate-100">
                      Sugestão de Semana de Deload
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedDeload(true)}
                  aria-label="Dispensar sugestão de deload"
                  className="text-slate-400 hover:text-white min-h-11 min-w-11 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                Você acumulou 4 semanas consecutivas de treinos regulares! Uma <strong>Semana de Deload</strong> (reduzir 30-40% do volume de séries mantendo o plano) previne inflamação nos tendões e acelera ganhos de força.
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-teal-400 italic font-semibold">
                  Pare se houver dor aguda articular.
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedDeload(true)}
                  className="inline-flex items-center min-h-11 px-1 text-xs text-teal-300 hover:underline font-bold"
                >
                  Entendido
                </button>
              </div>
            </div>
          )}

          {/* ATALHOS RÁPIDOS DE ACESSO */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" style={{ direction: 'ltr' }}>
        <button
          type="button"
          onClick={() => onOpenSearch?.()}
          className="h-14 px-2.5 rounded-2xl glass-card border border-white/10 hover:border-cyan-500/35 text-left transition active:scale-95 flex flex-col justify-center"
        >
          <span className="text-[11px] leading-tight font-black uppercase text-cyan-400 block">Busca Global</span>
          <span className="text-xs font-bold text-slate-100 truncate block">Encontrar Conteúdo</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenPrograms?.()}
          className="h-14 px-2.5 rounded-2xl glass-card border border-white/10 hover:border-emerald-500/35 text-left transition active:scale-95 flex flex-col justify-center"
        >
          <span className="text-[11px] leading-tight font-black uppercase text-emerald-400 block">
            {activeProgramInfo ? 'Em Andamento' : '7 Programas'}
          </span>
          <span className="text-xs font-bold text-slate-100 truncate block">
            {activeProgramInfo ? activeProgramInfo.title : 'Programas Guiados'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTo('exercises')}
          className="h-14 px-2.5 rounded-2xl glass-card border border-white/10 hover:border-emerald-500/35 text-left transition active:scale-95 flex flex-col justify-center"
        >
          <span className="text-[11px] leading-tight font-black uppercase text-emerald-400 block">Biblioteca</span>
          <span className="text-xs font-bold text-slate-100 truncate block">208 Exercícios</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenTimer?.()}
          className="h-14 px-2.5 rounded-2xl glass-card border border-white/10 hover:border-teal-500/35 text-left transition active:scale-95 flex flex-col justify-center"
        >
          <span className="text-[11px] leading-tight font-black uppercase text-teal-400 block">Temporizador</span>
          <span className="text-xs font-bold text-slate-100 truncate block">Cronômetro Livre</span>
        </button>
      </div>

      {/* MOBILIDADE (uma linha, Punhos e Ombros mantidos) */}
      <div className="h-12 px-2 rounded-2xl glass-card border border-teal-500/20 flex items-center gap-1.5" style={{ direction: 'ltr' }}>
        <Activity className="w-4 h-4 text-teal-400 shrink-0 ml-1" aria-hidden="true" />
        <span className="text-xs font-bold text-slate-200 truncate flex-1 whitespace-nowrap">Mobilidade<span className="hidden sm:inline"> 3–5 min</span></span>
        {([
          { label: 'Punhos', region: 'punhos' as MobilityRegionId },
          { label: 'Ombros', region: 'ombros' as MobilityRegionId },
        ]).map(item => (
          <button
            key={item.region}
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onOpenMobility?.(item.region, 'mobilidade');
            }}
            className="min-h-11 px-2 rounded-xl bg-white/[0.04] border border-white/5 hover:border-teal-500/30 text-xs font-bold text-slate-200 active:scale-95 transition shrink-0"
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onOpenMobility?.('todas', 'mobilidade')}
          aria-label="Ver as 7 regiões de mobilidade"
          className="min-h-11 min-w-11 px-2 rounded-xl text-teal-400 hover:text-teal-300 flex items-center justify-center gap-1 shrink-0"
        >
          <span className="text-xs font-bold">Todas</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* ONBOARDING PROMPT (if no plan configured) */}
      {weeklyPlan.days.every(d => !d.isActive) && (
        <div
          className="glass-card rounded-3xl border border-emerald-500/20 p-5 space-y-3 text-center"
          style={{ direction: 'ltr' }}
        >
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h3 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100`}>
              Monte seu plano de treino
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Responda 8 perguntas rápidas e geramos sua semana personalizada.
            </p>
          </div>
          <button
            onClick={() => {
              soundManager.triggerHaptic([40]);
              onOpenOnboarding();
            }}
            className="w-full min-h-[48px] py-3 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/25 hover:brightness-110 active:scale-98 transition glow-emerald"
          >
            <Sparkles className="w-4 h-4" />
            Criar Meu Plano Agora
          </button>
        </div>
      )}

      {showInstallGuide && <InstallGuideModal onClose={() => setShowInstallGuide(false)} />}
      {showBackupRestoreModal && (
        <BackupRestoreModal
          isOpen={showBackupRestoreModal}
          onClose={() => setShowBackupRestoreModal(false)}
        />
      )}


    </div>
  );
};
