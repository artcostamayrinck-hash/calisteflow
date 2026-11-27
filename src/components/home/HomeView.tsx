import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import type { Routine, WorkoutStats, WeeklyPlan } from '../../types';
import {
  convertDayPlanToRoutine,
  getActiveWorkoutBackup,
  clearActiveWorkoutBackup,
  getPersonalRecords,
  getStoredUserProfile,
  getFrozenRestDates,
  toggleFrozenRestDate,
  calculateStats,
} from '../../utils/storage';
import { calculatePerformanceProfile } from '../../utils/progressionStorage';
import { soundManager } from '../../utils/audio';
import { speechVoice } from '../../utils/speechVoice';
import { getAppSettings, saveAppSettings, prefersReducedMotion } from '../../utils/appSettings';
import type { AppSettings } from '../../utils/appSettings';
import {
  getInAppReminderStatus,
  dismissTodayReminder,
  downloadWeeklyPlanICS,
} from '../../utils/icsCalendar';
import { getActiveProfile } from '../../utils/profileManager';
import {
  Play,
  Zap,
  Flame,
  Calendar,
  CalendarPlus,
  Clock,
  ChevronRight,
  Dumbbell,
  TrendingUp,
  Sparkles,
  Settings,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  MessageSquare,
  HelpCircle,
  Activity,
  Download,
  RotateCcw,
  ShieldAlert,
  X,
  Database,
  LayoutGrid,
  UserCheck,
  Users,
  Wand2,
  Sliders,
  Bell,
  Snowflake,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { GuidedJourneyCard } from '../retention/GuidedJourneyCard';
import { ThemeSelector } from '../layout/ThemeSelector';
import {
  getDashboardConfig,
  type DashboardModuleConfig,
} from '../../utils/dashboardConfig';
import { isFeatureEnabled } from '../../utils/featureFlags';
import type { WorkoutSession, ActiveWorkoutBackup, MuscleGroup } from '../../types';
import type { BiomechanicsHubTab } from '../../types/biomechanics';

// Code Splitting / Lazy Loading de Modais Secundários (Fase 6 Performance)
const ProgressionHubModal = lazy(() =>
  import('../progression/ProgressionHubModal').then(m => ({ default: m.ProgressionHubModal }))
);
const BiomechanicsHubModal = lazy(() =>
  import('../biomechanics/BiomechanicsHubModal').then(m => ({ default: m.BiomechanicsHubModal }))
);
const FeatureFlagsModal = lazy(() =>
  import('../settings/FeatureFlagsModal').then(m => ({ default: m.FeatureFlagsModal }))
);
const PrivacyLgpdModal = lazy(() =>
  import('../settings/PrivacyLgpdModal').then(m => ({ default: m.PrivacyLgpdModal }))
);
const WorkoutGeneratorModal = lazy(() =>
  import('../workout/WorkoutGeneratorModal').then(m => ({ default: m.WorkoutGeneratorModal }))
);
const TrainingProfileModal = lazy(() =>
  import('../profile/TrainingProfileModal').then(m => ({ default: m.TrainingProfileModal }))
);
const BackupRestoreModal = lazy(() =>
  import('../pwa/BackupRestoreModal').then(m => ({ default: m.BackupRestoreModal }))
);
const InstallGuideModal = lazy(() =>
  import('../pwa/InstallGuideModal').then(m => ({ default: m.InstallGuideModal }))
);
const StrengthRadarModal = lazy(() =>
  import('../assessment/StrengthRadarModal').then(m => ({ default: m.StrengthRadarModal }))
);
const StyleComparisonGalleryModal = lazy(() =>
  import('../visuals/figure/StyleComparisonGalleryModal').then(m => ({ default: m.StyleComparisonGalleryModal }))
);
const DashboardCustomizerModal = lazy(() =>
  import('./DashboardCustomizerModal').then(m => ({ default: m.DashboardCustomizerModal }))
);

interface HomeViewProps {
  stats: WorkoutStats;
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  routines: Routine[];
  onStartRoutine: (routine: Routine) => void;
  onNavigateTo: (tab: 'routines' | 'planner' | 'exercises' | 'history') => void;
  onOpenOnboarding: () => void;
  onOpenSafeExecution?: () => void;
  onOpenFeedback?: () => void;
  onOpenFaq?: () => void;
  onOpenProfilesModal?: (initialTab?: 'perfis' | 'consultoria_coach' | 'consultoria_aluno') => void;
}

/** Greeting based on the hour of the day */
function getDayGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Day-of-week number → short name */
function todayShortName(): string {
  return ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][new Date().getDay()];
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
  onOpenSafeExecution,
  onOpenFeedback,
  onOpenFaq,
  onOpenProfilesModal,
}) => {
  const [reminderDismissed, setReminderDismissed] = useState(false);
  const [icsDownloadedFeedback, setIcsDownloadedFeedback] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(getAppSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'visual' | 'ergonomics' | 'audio' | 'system'>('visual');
  const [showStyleComparison, setShowStyleComparison] = useState(false);
  const [showBackupRestoreModal, setShowBackupRestoreModal] = useState(false);
  const [recordPulse, setRecordPulse] = useState(false);
  const [dashboardConfig, setDashboardConfig] = useState<DashboardModuleConfig>(getDashboardConfig);
  const [showCustomizerModal, setShowCustomizerModal] = useState(false);
  const [activeBackup, setActiveBackup] = useState<ActiveWorkoutBackup | null>(() => getActiveWorkoutBackup());

  // Fase 2: Perfil do Praticante & Gerador Inteligente
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showGeneratorModal, setShowGeneratorModal] = useState(false);

  // D13, D14, D18: Modais de Avaliação, Skills e Instalação PWA
  const [showStrengthRadar, setShowStrengthRadar] = useState(false);
  const [showSkillTree, setShowSkillTree] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showFeatureFlagsModal, setShowFeatureFlagsModal] = useState(false);
  const [showPrivacyLgpdModal, setShowPrivacyLgpdModal] = useState(false);

  // Fase 3: Anatomia, Biomecânica e Mobilidade
  const [showBiomechanicsHub, setShowBiomechanicsHub] = useState<boolean>(false);
  const [biomechanicsHubTab, setBiomechanicsHubTab] = useState<BiomechanicsHubTab>('muscle_map');
  const [selectedMuscleForHub] = useState<MuscleGroup | null>(null);

  // Fase 4: Perfil de Desempenho Atlético & Progressão Técnica
  const performanceProfile = useMemo(
    () => calculatePerformanceProfile(history, stats, getPersonalRecords()),
    [history, stats]
  );

  // D10: Detecção de Treino Perdido de Ontem
  const [dismissedReschedule, setDismissedReschedule] = useState(false);
  // D15: Detecção de Semana de Deload
  const [dismissedDeload, setDismissedDeload] = useState(false);
  // Item 2: Controle de expansão de avisos secundários
  const [showSecondaryNotices, setShowSecondaryNotices] = useState(false);

  const noMotion = prefersReducedMotion();
  const todayDayNum = new Date().getDay();
  const todayPlan = weeklyPlan.days.find(d => d.dayOfWeek === todayDayNum);
  const hasTodayWorkout = todayPlan?.isActive && todayPlan.blocks.length > 0;

  const userProfileForReminder = getStoredUserProfile();
  const inAppReminder = reminderDismissed
    ? { active: false, todayPlanName: '', preferredTime: '07:30', estimatedMinutes: 0, title: '', subtitle: '' }
    : getInAppReminderStatus(weeklyPlan, history, userProfileForReminder);
  const activeProfileMeta = getActiveProfile();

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

  const showRescheduleNotice = wasYesterdayActive && !hasTrainedYesterday && !dismissedReschedule && Boolean(yesterdayPlan);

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

  const [frozenDates, setFrozenDates] = useState<string[]>(() => getFrozenRestDates());
  const liveStats = useMemo(
    () => calculateStats(history, weeklyPlan),
    [history, weeklyPlan, frozenDates]
  );

  const toLocalDateStr = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayDateStr = toLocalDateStr(new Date());
  const isTodayFrozen = frozenDates.includes(todayDateStr);

  // Weekly stats derived strictly from real workout history (Mon..Sun of current week)
  const totalActiveDays = weeklyPlan.days.filter(d => d.isActive).length;
  const { completedThisWeek, trainedWeekDaysSet, frozenWeekDaysSet } = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    monday.setHours(0, 0, 0, 0);

    const weekDateToDow = new Map<string, number>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      weekDateToDow.set(toLocalDateStr(d), d.getDay());
    }

    const trainedDows = new Set<number>();
    let weekSessions = 0;
    history.forEach(s => {
      const sessionDate = new Date(s.endTime || s.startTime);
      if (sessionDate.getTime() >= monday.getTime()) {
        weekSessions++;
        const key = toLocalDateStr(sessionDate);
        const dow = weekDateToDow.get(key);
        if (dow !== undefined) trainedDows.add(dow);
      }
    });

    const frozenDows = new Set<number>();
    frozenDates.forEach(fKey => {
      const dow = weekDateToDow.get(fKey);
      if (dow !== undefined) frozenDows.add(dow);
    });

    return {
      completedThisWeek: weekSessions,
      trainedWeekDaysSet: trainedDows,
      frozenWeekDaysSet: frozenDows,
    };
  }, [history, frozenDates]);

  const handleToggleFreezeToday = () => {
    soundManager.triggerHaptic([20]);
    const next = toggleFrozenRestDate(todayDateStr);
    setFrozenDates(next);
  };

  // Trigger a subtle record pulse when stats are great
  useEffect(() => {
    if (stats.currentStreakDays >= 7 && !noMotion) {
      setRecordPulse(true);
      const t = setTimeout(() => setRecordPulse(false), 3000);
      return () => clearTimeout(t);
    }
  }, [stats.currentStreakDays, noMotion]);

  const updateSetting = useCallback(<K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    soundManager.triggerHaptic([20]);
    setSettings(prev => {
      const next = { ...prev, [key]: val };
      saveAppSettings(next);
      return next;
    });
  }, []);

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
      className={`space-y-5 safe-dock-pb ${lt ? 'text-base' : ''}`}
      style={lhm ? { direction: 'rtl' } : undefined}
    >
      {/* ── HERO SECTION ── */}
      <div
        className="relative rounded-3xl overflow-hidden glass-card border border-white/10 shadow-2xl p-5 sm:p-6"
        style={{ direction: 'ltr' }} // always LTR inside hero
      >
        {/* Background decorative blobs */}
        <div
          className={`absolute -top-10 -right-10 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none ${noMotion ? '' : 'animate-pulse'}`}
        />
        <div className="absolute -bottom-8 -left-8 w-40 h-40 rounded-full bg-cyan-500/8 blur-2xl pointer-events-none" />

        <div className="relative z-10">
          {/* Greeting + Settings toggle */}
          <div className={`flex items-start justify-between mb-4 ${lhm ? 'flex-row-reverse' : ''}`}>
            <div className="flex items-center gap-3 sm:gap-3.5">
              <img
                src="./assets/img/logo-512.png"
                alt="CalisteFlow"
                width="48"
                height="48"
                className="w-10 sm:w-12 h-auto object-contain shrink-0"
              />
              <div>
                <p className={`${lt ? 'text-sm' : 'text-xs'} text-slate-400 font-medium`}>
                  {getDayGreeting()} 👋
                </p>
                <h1
                  className={`${lt ? 'text-3xl' : 'text-2xl sm:text-3xl'} font-black text-slate-100 tracking-tight leading-none mt-0.5`}
                >
                  Vamos{' '}
                  <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                    treinar?
                  </span>
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([20]);
                    setShowSkillTree(true);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 transition cursor-pointer active:scale-95"
                  aria-label="Ver progresso técnico e objetivos"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-[11px] font-bold text-slate-200">
                    {performanceProfile.totalWorkouts} {performanceProfile.totalWorkouts === 1 ? 'treino' : 'treinos'}
                  </span>
                  <span className="text-[10px] font-mono text-cyan-400 font-bold">• {performanceProfile.masteredSkillsCount} skills dominadas</span>
                  <ChevronRight className="w-3 h-3 text-cyan-400" />
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setShowSettings(s => !s);
              }}
              className="p-2.5 rounded-2xl glass-card border border-white/10 text-slate-400 hover:text-white active:scale-90 transition shrink-0 mt-0.5"
              aria-label="Preferências de exibição"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Quick settings panel */}
          {showSettings && (
            <div
              className={`mb-4 p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5 ${noMotion ? '' : 'animate-in fade-in duration-150'}`}
              style={{ direction: 'ltr' }}
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Preferências do Aplicativo
                </p>
              </div>

              {/* Reorganização Categórica em 4 Abas Estruturadas */}
              <div className="flex items-center gap-1 p-1 bg-black/40 rounded-xl border border-white/5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'visual', label: 'Aparência & Visual' },
                  { id: 'ergonomics', label: 'Ergonomia & A11y' },
                  { id: 'audio', label: 'Áudio & Treino' },
                  { id: 'system', label: 'Dados & Sistema' },
                ].map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setSettingsTab(cat.id as 'visual' | 'ergonomics' | 'audio' | 'system');
                    }}
                    className={`flex-1 min-h-[38px] px-2 rounded-lg text-[11px] font-bold whitespace-nowrap transition active:scale-95 ${
                      settingsTab === cat.id
                        ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* ABA 1: APARÊNCIA & VISUAL */}
              {settingsTab === 'visual' && (
                <div className="space-y-2.5">
                  {/* Tema Visual (Escuro / Claro Sol / Auto / Alto Contraste) */}
                  <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                    <div>
                      <span className="text-xs font-bold text-slate-200 block">Tema da Interface</span>
                      <span className="text-[10px] text-slate-400">Escuro padrão, Claro ao sol ou Alto Contraste (WCAG AAA)</span>
                    </div>
                    <ThemeSelector
                      currentTheme={settings.theme}
                      onThemeChange={newTheme => updateSetting('theme', newTheme)}
                    />
                  </div>

                  {(
                    [
                      { key: 'outdoorMode', label: 'Modo Outdoor (Alto Contraste)', desc: 'Preto puro e elementos ampliados para sol direto' },
                      { key: 'playAnimations', label: 'Reproduzir Animações', desc: 'Loop de movimento biomecânico nos exercícios' },
                      { key: 'reducedMotion', label: 'Reduzir Animações', desc: 'Desativa microinterações e transições contínuas' },
                      { key: 'visualFlashEnabled', label: 'Alerta Visual no Cronômetro', desc: 'Destaque pulsante em 3-2-1 (sol direto / modo mudo)' },
                    ] as { key: keyof AppSettings; label: string; desc: string }[]
                  ).map(({ key, label, desc }) => (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={!!settings[key]}
                      aria-label={label}
                      onClick={() => updateSetting(key, !settings[key])}
                      className={`w-full min-h-[48px] flex items-center justify-between p-2.5 rounded-xl transition active:scale-98 border ${
                        settings[key]
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'border-white/5 text-slate-400'
                      }`}
                    >
                      <div className="text-left pr-2">
                        <span className="text-xs font-bold block">{label}</span>
                        <span className="text-[10px] text-slate-400">{desc}</span>
                      </div>
                      <div
                        className={`w-8 h-4.5 rounded-full transition-colors relative shrink-0 ${
                          settings[key] ? 'bg-emerald-500' : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                            settings[key] ? 'translate-x-3.5' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  ))}

                  {/* Avatar & Estilos de Figura */}
                  <button
                    type="button"
                    onClick={() => setShowStyleComparison(true)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/15 to-blue-500/10 hover:from-cyan-500/20 hover:to-blue-500/15 text-cyan-300 transition active:scale-98 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div>
                        <span className="text-xs font-bold block text-slate-100">Avatar & Estilos de Figura</span>
                        <span className="text-[10px] text-cyan-300/90">
                          Esqueleto Geométrico, Silhueta Ativa, Análise Mocap, Anatômico
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-cyan-400 shrink-0" />
                  </button>

                  {/* Personalizar Módulos da Tela Inicial */}
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([25]);
                      setShowCustomizerModal(true);
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/[0.03] border border-white/10 hover:border-emerald-500/40 flex items-center justify-between text-left transition active:scale-98"
                  >
                    <div className="flex items-center gap-2.5">
                      <LayoutGrid className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <span className="text-xs font-bold text-slate-100 block">Personalizar Tela Inicial</span>
                        <span className="text-[10px] text-slate-400">Escolha quais módulos deseja exibir na tela principal</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              )}

              {/* ABA 2: ERGONOMIA & ACESSIBILIDADE */}
              {settingsTab === 'ergonomics' && (
                <div className="space-y-2.5">
                  {(
                    [
                      { key: 'leftHandMode', label: 'Modo Mão Esquerda', desc: 'Inverte controles para a esquerda na tela de treino' },
                      { key: 'largeText', label: 'Texto Grande', desc: 'Aumenta legibilidade e escala tipográfica em treino' },
                      { key: 'wakeLockEnabled', label: 'Tela Sempre Ligada (Wake Lock)', desc: 'Evita bloqueio automático de tela no treino' },
                      { key: 'mandatoryWarmupEnabled', label: 'Aquecimento Articular (3min)', desc: 'Rotina guiada de mobilidade pré-treino para punhos e ombros' },
                    ] as { key: keyof AppSettings; label: string; desc: string }[]
                  ).map(({ key, label, desc }) => (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={!!settings[key]}
                      aria-label={label}
                      onClick={() => updateSetting(key, !settings[key])}
                      className={`w-full min-h-[48px] flex items-center justify-between p-2.5 rounded-xl transition active:scale-98 border ${
                        settings[key]
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'border-white/5 text-slate-400'
                      }`}
                    >
                      <div className="text-left pr-2">
                        <span className="text-xs font-bold block">{label}</span>
                        <span className="text-[10px] text-slate-400">{desc}</span>
                      </div>
                      <div
                        className={`w-8 h-4.5 rounded-full transition-colors relative shrink-0 ${
                          settings[key] ? 'bg-emerald-500' : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                            settings[key] ? 'translate-x-3.5' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  ))}

                  {/* Tempo Padrão de Descanso entre Séries */}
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
                          className={`flex-1 py-1 rounded-lg text-[10px] font-bold transition ${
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

                  {/* Meu Perfil de Treino */}
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setShowProfileModal(true);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/15 to-teal-500/10 hover:from-emerald-500/20 hover:to-teal-500/15 text-emerald-300 transition active:scale-98 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <span className="text-xs font-bold block text-slate-100">Meu Perfil de Treino</span>
                        <span className="text-[10px] text-emerald-300/80">
                          Nível, metas, equipamentos, tempo e preferências
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                </div>
              )}

              {/* ABA 3: ÁUDIO & TREINO */}
              {settingsTab === 'audio' && (
                <div className="space-y-2.5">
                  {(
                    [
                      { key: 'soundEnabled', label: 'Efeitos Sonoros & Beeps', desc: 'Alarmes de descanso e início via Web Audio' },
                      { key: 'vibrateEnabled', label: 'Vibração / Haptics', desc: 'Pulso tátil ao concluir séries e descansos' },
                      { key: 'voiceEnabled', label: 'Narração de Treino por Voz', desc: 'Anuncia exercícios e descanso em português (Web Speech)' },
                      { key: 'autoProgressionEnabled', label: 'Progressão Adaptativa Sugerida', desc: 'Sugere +reps, +carga, menos pausa ou próximo nível' },
                    ] as { key: keyof AppSettings; label: string; desc: string }[]
                  ).map(({ key, label, desc }) => (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={!!settings[key]}
                      aria-label={label}
                      onClick={() => updateSetting(key, !settings[key])}
                      className={`w-full min-h-[48px] flex items-center justify-between p-2.5 rounded-xl transition active:scale-98 border ${
                        settings[key]
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'border-white/5 text-slate-400'
                      }`}
                    >
                      <div className="text-left pr-2">
                        <span className="text-xs font-bold block">{label}</span>
                        <span className="text-[10px] text-slate-400">{desc}</span>
                      </div>
                      <div
                        className={`w-8 h-4.5 rounded-full transition-colors relative shrink-0 ${
                          settings[key] ? 'bg-emerald-500' : 'bg-white/15'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                            settings[key] ? 'translate-x-3.5' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  ))}

                  {/* Volume e Timbre */}
                  {settings.soundEnabled && (
                    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                        <span>Volume do Cronômetro</span>
                        <span className="text-emerald-400 font-mono">{Math.round(settings.soundVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={settings.soundVolume}
                        aria-label="Volume do cronômetro"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(settings.soundVolume * 100)}
                        onChange={e => updateSetting('soundVolume', parseFloat(e.target.value))}
                        className="w-full accent-emerald-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                      />
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-400 font-semibold">Timbre do Alarme</span>
                        <div className="flex gap-1.5">
                          {(['padrao', 'suave', 'apito'] as const).map(t => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                updateSetting('soundTimbre', t);
                                soundManager.playStartBeep();
                              }}
                              className={`px-3 min-h-[40px] rounded-xl text-xs font-bold capitalize transition ${
                                settings.soundTimbre === t
                                  ? 'bg-emerald-500 text-slate-950 font-black'
                                  : 'bg-white/5 text-slate-300 hover:text-white'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Seletor de Voz TTS */}
                  {settings.voiceEnabled && (
                    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-200">Voz da Narração (TTS)</span>
                        <button
                          type="button"
                          onClick={() => speechVoice.speak('Preparado para a próxima série!', true)}
                          className="px-3 min-h-[40px] rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold active:scale-95"
                        >
                          Testar Voz
                        </button>
                      </div>
                      <select
                        value={settings.ttsVoiceURI || ''}
                        onChange={e => updateSetting('ttsVoiceURI', e.target.value)}
                        aria-label="Selecionar voz da narração"
                        className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-200"
                      >
                        <option value="">Padrão automático (PT-BR)</option>
                        {speechVoice.getAvailableVoices().map(v => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* ABA 4: DADOS & SISTEMA */}
              {settingsTab === 'system' && (
                <div className="space-y-2.5">
                  {/* Unidade e Passo de Carga */}
                  <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-2">
                    <span className="text-xs font-bold text-slate-200 block">Unidade & Passo de Carga Extra</span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(['kg', 'lb'] as const).map(unit => (
                          <button
                            key={unit}
                            type="button"
                            onClick={() => updateSetting('weightUnit', unit)}
                            className={`px-3 min-h-[44px] rounded-xl text-xs font-bold uppercase transition ${
                              settings.weightUnit === unit
                                ? 'bg-emerald-500 text-slate-950 font-black'
                                : 'bg-white/5 text-slate-300'
                            }`}
                          >
                            {unit}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {([0.5, 1, 2.5] as const).map(step => (
                          <button
                            key={step}
                            type="button"
                            onClick={() => updateSetting('weightStep', step)}
                            className={`px-2.5 min-h-[44px] rounded-xl text-xs font-mono font-bold transition ${
                              settings.weightStep === step
                                ? 'bg-cyan-500 text-slate-950 font-black'
                                : 'bg-white/5 text-slate-300'
                            }`}
                          >
                            ±{step}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Gerador de Treinos */}
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setShowGeneratorModal(true);
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-blue-500/30 bg-gradient-to-r from-blue-500/15 to-cyan-500/10 hover:from-blue-500/20 hover:to-cyan-500/15 text-blue-300 transition active:scale-98 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <Wand2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div>
                        <span className="text-xs font-bold block text-slate-100">Gerador Sob Demanda</span>
                        <span className="text-[10px] text-blue-300/80">
                          Sessões personalizadas considerando histórico recente
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-cyan-400 shrink-0" />
                  </button>

                  {/* Múltiplos Perfis & Modo Consultoria */}
                  {onOpenProfilesModal && (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([25]);
                        onOpenProfilesModal('perfis');
                      }}
                      className="w-full min-h-[48px] p-3 rounded-xl bg-gradient-to-r from-purple-500/15 via-cyan-500/10 to-purple-500/5 border border-purple-500/30 hover:border-purple-400/50 flex items-center justify-between text-left transition active:scale-98 shadow-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <Users className="w-4 h-4 text-purple-300 shrink-0" />
                        <div>
                          <span className="text-xs font-bold text-slate-100 block">
                            Perfis Locais & Consultoria ({activeProfileMeta.avatarEmoji} {activeProfileMeta.name})
                          </span>
                          <span className="text-[10px] text-purple-200/90">
                            Trocar aluno/perfil com PIN, importar ficha ou exportar relatório
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-purple-300 shrink-0" />
                    </button>
                  )}

                  {/* Backup & Restauração de Dados */}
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
                        <span className="text-[10px] text-emerald-300/80">
                          Exportar ou importar treinos, rotinas e recordes offline
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>

                  {/* Guia de Instalação PWA */}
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
                        <span className="text-[10px] text-slate-400">Guia passo a passo para iPhone e Android</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              )}

              {/* D18: Guia de Instalação PWA */}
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
                    <span className="text-[10px] text-slate-400">Guia passo a passo para iPhone e Android</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([20]);
                  setShowPrivacyLgpdModal(true);
                }}
                className="w-full p-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:border-emerald-500/30 flex items-center justify-between text-left transition"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">Privacidade &amp; LGPD</span>
                    <span className="text-[10px] text-slate-400">100% local, offline e sem cookies</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400 px-1">
                <span>Versão do CalisteFlow</span>
                <span className="font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                  v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.2.0'}
                </span>
              </div>
            </div>
          )}

          {/* Item 2: Avisos Secundários Recolhidos em Área Expansível */}
          {(() => {
            const hasInAppReminder = Boolean(inAppReminder.active && todayPlan);
            const hasReschedule = Boolean(showRescheduleNotice && yesterdayPlan);
            const hasDeload = Boolean(isDeloadRecommended && !dismissedDeload);
            const hasSecondaryResume = Boolean(hasTodayWorkout && activeBackup && dashboardConfig.resumeBanner);
            const secondaryCount =
              (hasInAppReminder ? 1 : 0) +
              (hasReschedule ? 1 : 0) +
              (hasDeload ? 1 : 0) +
              (hasSecondaryResume ? 1 : 0);

            if (secondaryCount === 0) return null;

            return (
              <div className="mb-4 rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden transition-all">
                <button
                  type="button"
                  onClick={() => setShowSecondaryNotices(prev => !prev)}
                  className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-left text-xs font-bold text-slate-300 hover:text-white transition"
                  aria-expanded={showSecondaryNotices}
                  aria-label={`Avisos e lembretes (${secondaryCount})`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
                      <Bell className="w-3.5 h-3.5" />
                    </div>
                    <span>Avisos & Lembretes ({secondaryCount})</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>{showSecondaryNotices ? 'Recolher' : 'Exibir'}</span>
                    {showSecondaryNotices ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {showSecondaryNotices && (
                  <div className="p-3 pt-0 space-y-3 border-t border-white/5 animate-in fade-in duration-150">
                    {/* Treino Interrompido (quando o treino de hoje já é o hero principal) */}
                    {hasSecondaryResume && activeBackup && (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Play className="w-4 h-4 text-emerald-400 fill-current" />
                            <h4 className="text-xs font-bold text-slate-100">
                              Treino em andamento: {activeBackup.routine.title}
                            </h4>
                          </div>
                          <span className="text-[10px] text-emerald-300 font-mono">
                            {Math.floor(activeBackup.totalElapsedSeconds / 60)} min
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.triggerHaptic([50]);
                              onStartRoutine(activeBackup.routine);
                            }}
                            className="min-h-[48px] flex-1 py-2 px-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs transition active:scale-95"
                          >
                            Retomar Treino
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.triggerHaptic([20]);
                              clearActiveWorkoutBackup();
                              setActiveBackup(null);
                            }}
                            className="min-h-[48px] px-3 py-2 rounded-xl bg-white/5 text-slate-300 hover:text-white text-xs font-bold transition"
                          >
                            Descartar
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Lembrete ao abrir o app */}
                    {hasInAppReminder && (
                      <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4 text-cyan-300" />
                            <h4 className="text-xs font-bold text-slate-100">{inAppReminder.title}</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              dismissTodayReminder();
                              setReminderDismissed(true);
                            }}
                            aria-label="Dispensar lembrete de hoje"
                            className="min-w-[48px] min-h-[48px] flex items-center justify-center text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-300">{inAppReminder.subtitle}</p>
                        {icsDownloadedFeedback && (
                          <p className="text-[11px] text-emerald-300 font-semibold">
                            ✓ Agenda (.ics) baixada! Abra o arquivo no celular para ativar alertas nativos.
                          </p>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.triggerHaptic([20]);
                              const res = downloadWeeklyPlanICS(weeklyPlan, inAppReminder.preferredTime);
                              if (res.success) setIcsDownloadedFeedback(true);
                            }}
                            className="min-h-[48px] px-3 py-2 rounded-xl bg-cyan-500/20 text-cyan-200 text-xs font-bold flex items-center gap-1.5"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            Salvar no Calendário (.ics)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Reagendamento de ontem */}
                    {hasReschedule && yesterdayPlan && (
                      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <RotateCcw className="w-4 h-4 text-amber-300" />
                            <h4 className="text-xs font-bold text-slate-100">
                              Pendente de ontem: {yesterdayPlan.name}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDismissedReschedule(true)}
                            aria-label="Dispensar aviso de ontem"
                            className="min-w-[48px] min-h-[48px] flex items-center justify-center text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.triggerHaptic([35]);
                              onStartRoutine(convertDayPlanToRoutine(yesterdayPlan));
                            }}
                            className="min-h-[48px] flex-1 py-2 px-3 rounded-xl bg-amber-500 text-slate-950 font-black text-xs"
                          >
                            Treinar Ontem Hoje
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleToggleFreezeToday();
                              setDismissedReschedule(true);
                            }}
                            className="min-h-[48px] px-3 py-2 rounded-xl bg-cyan-500/20 text-cyan-200 text-xs font-bold"
                          >
                            Congelar
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Alerta de Deload */}
                    {hasDeload && (
                      <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/30 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ShieldAlert className="w-4 h-4 text-teal-300" />
                            <h4 className="text-xs font-bold text-slate-100">Semana de Deload Sugerida</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDismissedDeload(true)}
                            aria-label="Dispensar sugestão de deload"
                            className="min-w-[48px] min-h-[48px] flex items-center justify-center text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-300">
                          Você acumulou 4 semanas de consistência! Reduza 30-40% do volume para recuperar articulações.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Item 2: HERO DE AÇÃO PRIORITÁRIA (Apenas UM card em destaque absoluto) */}
          {dashboardConfig.recommendedWorkout && (
            (() => {
              // Prioridade 1: Treino de Hoje Agendado
              if (hasTodayWorkout) {
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className={`${lt ? 'text-sm' : 'text-xs'} font-bold text-emerald-400 uppercase tracking-wider`}>
                        Treino de hoje • {todayShortName()}
                      </span>
                    </div>

                    <button
                      onClick={handleStartTodayWorkout}
                      className={`w-full min-h-[64px] flex items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black shadow-2xl shadow-emerald-500/30 hover:brightness-110 active:scale-98 transition ${
                        noMotion ? '' : 'animate-pulse-ring'
                      } glow-emerald`}
                      aria-label={`Iniciar treino: ${todayPlan?.name}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-950/20 flex items-center justify-center shrink-0">
                          <Play className="w-5 h-5 fill-current" />
                        </div>
                        <div className="text-left">
                          <span className={`${lt ? 'text-base' : 'text-sm'} font-black block leading-tight`}>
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
                      className="w-full min-h-[48px] flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl glass-card border border-white/10 text-slate-200 hover:border-white/20 transition active:scale-98"
                    >
                      <Zap className="w-4 h-4 text-amber-400" />
                      <span className={`${lt ? 'text-sm' : 'text-xs'} font-bold`}>
                        Treino Curto (10 min)
                      </span>
                    </button>
                  </div>
                );
              }

              // Prioridade 2: Retomar Treino Interrompido
              if (activeBackup && dashboardConfig.resumeBanner) {
                return (
                  <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-emerald-500/10 border border-emerald-500/50 shadow-xl shadow-emerald-950/30 space-y-3 animate-in fade-in">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center font-black shadow-md shrink-0">
                          <Play className="w-5 h-5 fill-current" />
                        </div>
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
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
                        className="min-w-[48px] min-h-[48px] shrink-0 flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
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
                        className="min-h-[56px] flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs sm:text-sm shadow-md hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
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
                        className="min-h-[56px] py-3 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 font-bold text-xs active:scale-95 transition cursor-pointer"
                      >
                        Descartar
                      </button>
                    </div>
                  </div>
                );
              }

              // Prioridade 3: Descanso Ativo
              return (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/5 text-center space-y-2">
                    <div className="text-2xl">🛌</div>
                    <p className={`${lt ? 'text-sm' : 'text-xs'} text-slate-300 font-semibold`}>
                      Hoje é dia de descanso ativo.
                    </p>
                    {nextActiveDay && (
                      <p className={`${lt ? 'text-xs' : 'text-[11px]'} text-slate-400`}>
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
              );
            })()
          )}
        </div>
      </div>

      {/* ── CALISTEFLOW 2.0: SISTEMA DE TREINAMENTO INTELIGENTE ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" style={{ direction: 'ltr' }}>
        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setShowGeneratorModal(true);
          }}
          className="p-4 sm:p-5 rounded-3xl glass-card border border-cyan-500/25 hover:border-cyan-500/50 bg-gradient-to-br from-cyan-500/10 via-slate-900/60 to-blue-500/5 text-left flex flex-col justify-between space-y-3 transition active:scale-98 shadow-lg shadow-cyan-950/20 group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 shrink-0 group-hover:scale-110 transition">
              <Wand2 className="w-5 h-5" />
            </div>
            <span className="text-[10px] uppercase font-black tracking-wider px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              Personalizado
            </span>
          </div>
          <div>
            <h3 className="font-black text-sm sm:text-base text-slate-100 group-hover:text-cyan-200 transition">
              Gerador Inteligente
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Crie treinos de Força, Hipertrofia, Resistência ou Skills considerando seu nível e fadiga recente.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-black text-cyan-400 pt-1">
            <span>Gerar Treino Agora</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setShowProfileModal(true);
          }}
          className="p-4 sm:p-5 rounded-3xl glass-card border border-emerald-500/25 hover:border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 via-slate-900/60 to-teal-500/5 text-left flex flex-col justify-between space-y-3 transition active:scale-98 shadow-lg shadow-emerald-950/20 group cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0 group-hover:scale-110 transition">
              <UserCheck className="w-5 h-5" />
            </div>
            <span className="text-[10px] uppercase font-black tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Perfil
            </span>
          </div>
          <div>
            <h3 className="font-black text-sm sm:text-base text-slate-100 group-hover:text-emerald-200 transition">
              Perfil do Praticante
            </h3>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Ajuste seus equipamentos, tempo disponível, limitações articulares e preferências de descanso.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400 pt-1">
            <span>Configurar Meu Perfil</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
          </div>
        </button>
      </div>

          {/* Guided Journey Card uses liveStats */}
      {dashboardConfig.weeklyGoals && (
        <GuidedJourneyCard
          stats={liveStats}
          history={history}
          onStartQuickWorkout={handleStartQuickWorkout}
          onNavigateToExercises={() => onNavigateTo('exercises')}
        />
      )}

      {/* ── WEEKLY OVERVIEW ── */}
      {dashboardConfig.weekSummary && (
        <div className="glass-card rounded-3xl border border-white/10 p-4 sm:p-5 space-y-3" style={{ direction: 'ltr' }}>
          <div className={`flex items-center justify-between gap-2 ${lhm ? 'flex-row-reverse' : ''}`}>
            <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
              <Calendar className="w-4 h-4 text-teal-400" />
              Semana Atual
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleFreezeToday}
                aria-pressed={isTodayFrozen}
                title="Congelar hoje como dia de descanso sem quebrar seu streak"
                className={`min-h-[48px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border transition active:scale-95 ${
                  isTodayFrozen
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                    : 'bg-white/[0.04] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Snowflake className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isTodayFrozen ? 'Hoje Congelado' : 'Congelar Dia'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTo('planner')}
                className="min-h-[48px] px-2.5 text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 active:scale-95 transition"
              >
                Ver plano <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Day pills */}
          <div className="grid grid-cols-7 gap-1">
            {weeklyPlan.days.map(d => {
              const isToday = d.dayOfWeek === todayDayNum;
              const done = trainedWeekDaysSet.has(d.dayOfWeek);
              const frozen = frozenWeekDaysSet.has(d.dayOfWeek);
              return (
                <div
                  key={d.dayOfWeek}
                  title={`${d.dayName}: ${done ? 'Treino concluído' : frozen ? 'Descanso congelado' : d.isActive ? 'Treino planejado' : 'Descanso programado'}`}
                  className={`flex flex-col items-center gap-1 py-2 rounded-xl transition ${done
                      ? 'bg-emerald-500/15 border border-emerald-500/40'
                      : frozen
                        ? 'bg-cyan-500/15 border border-cyan-500/40'
                        : isToday
                          ? 'bg-emerald-500/20 border border-emerald-500/50'
                          : 'border border-white/5'
                    }`}
                >
                  <span
                    className={`text-[10px] font-black uppercase ${done ? 'text-emerald-300' : frozen ? 'text-cyan-300' : isToday ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                  >
                    {d.shortName}
                  </span>
                  <div
                    className={`w-3 h-3 rounded-full flex items-center justify-center ${done
                        ? 'bg-emerald-400 text-slate-950'
                        : frozen
                          ? 'bg-cyan-400'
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

          {/* Week stats row */}
          <div className={`grid grid-cols-3 gap-2 pt-1 ${lhm ? 'flex-row-reverse' : ''}`}>
            {[
              {
                icon: <Flame className="w-4 h-4 text-amber-400" />,
                value: `${liveStats.currentStreakDays}d`,
                label: `melhor: ${liveStats.bestStreakDays ?? liveStats.currentStreakDays}d`,
                highlight: liveStats.currentStreakDays >= 7,
              },
              {
                icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
                value: `${completedThisWeek}/${Math.max(1, totalActiveDays)}`,
                label: 'meta semana',
                highlight: completedThisWeek >= Math.max(1, totalActiveDays),
              },
              {
                icon: <Clock className="w-4 h-4 text-teal-400" />,
                value: fmtMinSec(liveStats.totalMinutes * 60),
                label: 'tempo total',
                highlight: false,
              },
            ].map((s, i) => (
              <div
                key={i}
                className={`flex flex-col items-center gap-0.5 p-2.5 rounded-2xl glass-card border ${s.highlight
                    ? `border-amber-500/30 bg-amber-500/10 ${recordPulse && !noMotion ? 'animate-pulse' : ''}`
                    : 'border-white/5'
                  }`}
              >
                {s.icon}
                <span
                  className={`${lt ? 'text-base' : 'text-sm'} font-black font-mono text-slate-100 leading-tight mt-0.5`}
                >
                  {s.value}
                </span>
                <span className="text-[10px] text-slate-300 font-medium">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── NEXT WORKOUT PREVIEW ── */}
      {dashboardConfig.activeProgram && nextActiveDay && (
        <div className="glass-card rounded-3xl border border-white/10 p-4 sm:p-5 space-y-3" style={{ direction: 'ltr' }}>
          <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            Próximo Treino
          </h2>

          <div
            className={`flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-white/5 ${lhm ? 'flex-row-reverse' : ''
              }`}
          >
            <div>
              <p className={`${lt ? 'text-sm' : 'text-xs'} font-bold text-slate-200`}>
                {nextActiveDay.dayName} — {nextActiveDay.name}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {nextActiveDay.targetDurationMinutes} min •{' '}
                {nextActiveDay.focuses.slice(0, 3).join(', ')}
              </p>
            </div>
            <button
              onClick={() => onNavigateTo('planner')}
              className="min-w-[48px] min-h-[48px] p-2.5 rounded-xl glass-card border border-white/10 text-slate-300 hover:text-white active:scale-90 transition shrink-0 flex items-center justify-center"
              aria-label="Ver plano semanal"
            >
              <Calendar className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── ATALHO PARA POSTURA & MOBILIDADE ARTICULAR ── */}
      {dashboardConfig.postureMobility && (
        <div className="glass-card rounded-3xl border border-teal-500/20 p-4 sm:p-5 space-y-3" style={{ direction: 'ltr' }}>
          <div className={`flex items-center justify-between ${lhm ? 'flex-row-reverse' : ''}`}>
            <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
              <Activity className="w-4 h-4 text-teal-400" />
              Postura & Mobilidade Articular
            </h2>
            <button
              onClick={() => {
                soundManager.triggerHaptic([20]);
                setBiomechanicsHubTab('posture_breaks');
                setShowBiomechanicsHub(true);
              }}
              className="text-xs text-teal-400 hover:text-teal-300 font-bold flex items-center gap-1 active:scale-95 transition"
            >
              Módulo Completo <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { name: 'Punhos & Mãos', icon: '🖐️', desc: 'Prepara flexão/prancha', tab: 'prehab' as const },
              { name: 'Ombros & Escápulas', icon: '💪', desc: 'Prepara barra e dips', tab: 'prehab' as const },
              { name: 'Coluna & Torácica', icon: '🧘', desc: 'Descompressão espinhal', tab: 'posture_breaks' as const },
              { name: 'Quadril & Pelve', icon: '🦵', desc: 'Pistol e agachamentos', tab: 'mobility_library' as const },
            ].map(item => (
              <button
                key={item.name}
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([20]);
                  setBiomechanicsHubTab(item.tab);
                  setShowBiomechanicsHub(true);
                }}
                className="p-3 rounded-2xl bg-white/[0.04] hover:bg-teal-500/10 border border-white/5 hover:border-teal-500/30 transition text-left active:scale-95 group"
              >
                <span className="text-xl block mb-1">{item.icon}</span>
                <p className="text-xs font-bold text-slate-200 group-hover:text-teal-300 transition">
                  {item.name}
                </p>
                <span className="text-[10px] text-slate-400 block mt-0.5">{item.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── D13 & D14: PILARES & PROGRESSÃO TÉCNICA ── */}
      {dashboardConfig.recentAchievements && (
        <div className="grid grid-cols-2 gap-3" style={{ direction: 'ltr' }}>
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([30]);
              setShowStrengthRadar(true);
            }}
            className="p-4 rounded-3xl glass-card border border-cyan-500/20 hover:border-cyan-500/40 bg-cyan-500/5 text-left flex flex-col justify-between space-y-3 transition active:scale-98"
          >
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Activity className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-cyan-400 block">
                Radar Pentagonal
              </span>
              <p className="font-bold text-xs sm:text-sm text-slate-100 mt-0.5">
                Avaliação de Força
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                5 testes e gráfico SVG dos pilares
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([30]);
              setShowSkillTree(true);
            }}
            className="p-4 rounded-3xl glass-card border border-cyan-500/20 hover:border-cyan-500/40 bg-cyan-500/5 text-left flex flex-col justify-between space-y-3 transition active:scale-98"
          >
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <TrendingUp className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-cyan-400 block">
                Progressão & Metas
              </span>
              <p className="font-bold text-xs sm:text-sm text-slate-100 mt-0.5">
                Roteiro Técnico & Objetivos
              </p>
              <p className="text-[10px] text-slate-400 mt-1">
                Habilidades, programas guiados e metas de treino
              </p>
            </div>
          </button>
        </div>
      )}

      {/* ── SAFETY & CREF BIOMECHANICS BANNER ── */}
      {onOpenSafeExecution && (
        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            onOpenSafeExecution();
          }}
          className="w-full p-4 rounded-3xl glass-card border border-emerald-500/20 hover:border-emerald-500/40 bg-emerald-500/5 transition flex items-center justify-between gap-3 text-left active:scale-98"
          style={{ direction: 'ltr' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 glow-emerald">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 block">
                Saúde & Biomecânica
              </span>
              <p className="font-bold text-xs sm:text-sm text-slate-100">
                Guia de Execução Segura & Checklist CREF
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Regra de ouro da dor, móveis em casa e programas por público.
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-emerald-400 shrink-0" />
        </button>
      )}

      {/* ── QUICK-START ROUTINES ── */}
      {dashboardConfig.quickAccess && routines.length > 0 && (
        <div className="space-y-3" style={{ direction: 'ltr' }}>
          <div className={`flex items-center justify-between ${lhm ? 'flex-row-reverse' : ''}`}>
            <h2 className={`${lt ? 'text-base' : 'text-sm'} font-black text-slate-100 flex items-center gap-2`}>
              <Dumbbell className="w-4 h-4 text-emerald-400" />
              Rotinas Rápidas
            </h2>
            <button
              onClick={() => onNavigateTo('routines')}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 active:scale-95 transition"
            >
              Ver todas <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            {routines.slice(0, 3).map(routine => (
              <button
                key={routine.id}
                onClick={() => handleStartFromRoutine(routine)}
                className={`w-full min-h-[56px] flex items-center justify-between gap-3 p-3.5 rounded-2xl glass-card border border-white/5 hover:border-emerald-500/30 hover:bg-emerald-500/5 transition active:scale-98 group ${lhm ? 'flex-row-reverse text-right' : ''
                  }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0 text-left">
                    <p className={`${lt ? 'text-sm' : 'text-xs'} font-bold text-slate-200 truncate`}>
                      {routine.title}
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                      {routine.estimatedMinutes} min • {routine.exercises.length} exercícios •{' '}
                      {routine.difficulty}
                    </p>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/0 group-hover:bg-emerald-500/15 flex items-center justify-center transition shrink-0">
                  <Play className="w-4 h-4 text-emerald-400 fill-emerald-400 opacity-0 group-hover:opacity-100 transition" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── ONBOARDING PROMPT (if no plan configured) ── */}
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

      {/* ── FOOTER: HELP, FAQ & ANONYMOUS FEEDBACK (G4) ── */}
      <div className="pt-2 pb-6 flex items-center justify-center gap-4 text-xs" style={{ direction: 'ltr' }}>
        {onOpenFaq && (
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onOpenFaq();
            }}
            className="text-slate-400 hover:text-emerald-400 font-bold flex items-center gap-1.5 transition active:scale-95"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>FAQ & Novidades</span>
          </button>
        )}

        <span className="text-white/10">•</span>

        {onOpenFeedback && (
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onOpenFeedback();
            }}
            className="text-slate-400 hover:text-emerald-400 font-bold flex items-center gap-1.5 transition active:scale-95"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Feedback & Erros</span>
          </button>
        )}

        <span className="text-white/10">•</span>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([20]);
            setShowFeatureFlagsModal(true);
          }}
          className="text-slate-400 hover:text-purple-400 font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Configurações e Feature Flags"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Flags</span>
        </button>

        <span className="text-white/10">•</span>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([20]);
            setShowPrivacyLgpdModal(true);
          }}
          className="text-slate-400 hover:text-emerald-400 font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Privacidade & LGPD"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Privacidade</span>
        </button>
      </div>

      <div className="text-center pt-2 pb-6 text-[11px] text-slate-500 font-mono tracking-tight">
        CalisteFlow v4.3.0 • Plataforma Local-First de Calistenia • 100% Offline
      </div>

      {/* D13, D14, D18: Modais Interativos com Carregamento sob Demanda */}
      <Suspense fallback={null}>
        {showStrengthRadar && <StrengthRadarModal onClose={() => setShowStrengthRadar(false)} />}
        {showSkillTree && isFeatureEnabled('skillTree') && (
          <ProgressionHubModal
            isOpen={showSkillTree}
            onClose={() => setShowSkillTree(false)}
            stats={stats}
            history={history}
            personalRecords={getPersonalRecords()}
            onStartRoutine={onStartRoutine}
            onOpenExerciseDetails={() => {
              setShowSkillTree(false);
              onNavigateTo('exercises');
            }}
          />
        )}
        {showInstallGuide && <InstallGuideModal onClose={() => setShowInstallGuide(false)} />}
        {showStyleComparison && (
          <StyleComparisonGalleryModal
            isOpen={showStyleComparison}
            onClose={() => setShowStyleComparison(false)}
          />
        )}
        {showBackupRestoreModal && (
          <BackupRestoreModal
            isOpen={showBackupRestoreModal}
            onClose={() => setShowBackupRestoreModal(false)}
          />
        )}
        {showFeatureFlagsModal && (
          <FeatureFlagsModal
            isOpen={showFeatureFlagsModal}
            onClose={() => setShowFeatureFlagsModal(false)}
          />
        )}
        {showPrivacyLgpdModal && (
          <PrivacyLgpdModal
            isOpen={showPrivacyLgpdModal}
            onClose={() => setShowPrivacyLgpdModal(false)}
          />
        )}
        {showCustomizerModal && (
          <DashboardCustomizerModal
            isOpen={showCustomizerModal}
            onClose={() => setShowCustomizerModal(false)}
            config={dashboardConfig}
            onChange={setDashboardConfig}
          />
        )}
        {/* Fase 2: Perfil do Praticante & Gerador Inteligente */}
        {showProfileModal && (
          <TrainingProfileModal
            isOpen={showProfileModal}
            onClose={() => setShowProfileModal(false)}
          />
        )}
        {showGeneratorModal && (
          <WorkoutGeneratorModal
            isOpen={showGeneratorModal}
            onClose={() => setShowGeneratorModal(false)}
            onStartRoutine={onStartRoutine}
            history={history}
          />
        )}
        {/* Fase 3: Anatomia, Biomecânica e Mobilidade Hub */}
        {showBiomechanicsHub && (
          <BiomechanicsHubModal
            isOpen={showBiomechanicsHub}
            onClose={() => setShowBiomechanicsHub(false)}
            initialTab={biomechanicsHubTab}
            initialMuscleGroup={selectedMuscleForHub}
            onNavigateToExercisesWithMuscle={() => {
              setShowBiomechanicsHub(false);
              onNavigateTo('exercises');
            }}
          />
        )}
      </Suspense>
    </div>
  );
};

