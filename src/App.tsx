import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import type { Routine, WorkoutSession, WorkoutStats, WeeklyPlan, ActiveWorkoutBackup } from './types';
import {
  getStoredRoutines,
  saveSingleRoutine,
  deleteRoutineById,
  resetToDefaultRoutines,
  getWorkoutHistory,
  saveWorkoutSession,
  deleteWorkoutSession,
  calculateStats,
  getStoredWeeklyPlan,
  saveWeeklyPlan,
  getActiveWorkoutBackup,
  clearActiveWorkoutBackup,
  syncAllStateFromIndexedDB,
  getPersonalRecords,
} from './utils/storage';
import { getExerciseById } from './data/exercisesData';
import {
  getActiveProfile,
  syncCurrentProfileVault,
  type LocalProfileMeta,
} from './utils/profileManager';
import {
  decodeSharedRoutine,
  type DecodedRoutineResult,
} from './utils/routineShareCodec';
import { completeProgramSession } from './utils/progressionStorage';
import { idbStorage, mirrorRawKeyToIDB } from './utils/indexedDb';
import { trackEvent } from './utils/analytics';
import { HomeView } from './components/home/HomeView';
import { RoutineListView } from './components/routines/RoutineListView';
import { RoutineDetailModal } from './components/routines/RoutineDetailModal';
import { RoutineEditorModal } from './components/routines/RoutineEditorModal';
import { WorkoutPlayer } from './components/workout/WorkoutPlayer';
import { WorkoutSummaryModal } from './components/workout/WorkoutSummaryModal';
import { ExerciseLibraryView } from './components/exercises/ExerciseLibraryView';
import { HistoryView } from './components/history/HistoryView';
import { WeeklyPlannerView } from './components/planner/WeeklyPlannerView';
import { OnboardingModal } from './components/planner/OnboardingModal';
import { HealthDisclaimerModal } from './components/safety/HealthDisclaimerModal';
import { SafeExecutionModal } from './components/safety/SafeExecutionModal';
import { FeedbackModal } from './components/retention/FeedbackModal';
import { ChangelogFaqModal } from './components/retention/ChangelogFaqModal';
import { UpdatePromptBanner } from './components/pwa/UpdatePromptBanner';
import { StorageRobustnessBanner } from './components/pwa/StorageRobustnessBanner';
import { OfflineIndicatorBanner } from './components/pwa/OfflineIndicatorBanner';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { soundManager } from './utils/audio';
import { requestPersistentStorage } from './utils/platform';
import { pwaManager } from './utils/pwaManager';
import { Flame, ShieldCheck, ClipboardCheck, ShieldAlert, X, CheckCircle2 } from 'lucide-react';
import logoImg from './assets/img/logo.png';

const QuickTimerModal = lazy(() =>
  import('./components/workout/QuickTimerModal').then(m => ({ default: m.QuickTimerModal }))
);
const BackupRestoreModal = lazy(() =>
  import('./components/pwa/BackupRestoreModal').then(m => ({ default: m.BackupRestoreModal }))
);
const ProfilesAndConsultoriaModal = lazy(() =>
  import('./components/profile/ProfilesAndConsultoriaModal').then(m => ({
    default: m.ProfilesAndConsultoriaModal,
  }))
);

function parseInitialRoute(): {
  tab: NavTab;
  exerciseId: string | null;
  openQuickTimer: boolean;
  sharedToken: string | null;
} {
  if (typeof window === 'undefined') {
    return { tab: 'home', exerciseId: null, openQuickTimer: false, sharedToken: null };
  }
  try {
    const path = window.location.pathname;
    const search = new URLSearchParams(window.location.search);
    const hash = window.location.hash;

    const consultoriaParam = search.get('consultoria') || search.get('importRoutine');
    if (consultoriaParam) {
      return {
        tab: 'routines',
        exerciseId: null,
        openQuickTimer: false,
        sharedToken: consultoriaParam,
      };
    }

    const exParam = search.get('ex');
    if (exParam) {
      return { tab: 'exercises', exerciseId: exParam, openQuickTimer: false, sharedToken: null };
    }

    const shortcut = search.get('shortcut');
    if (shortcut === 'exercises') return { tab: 'exercises', exerciseId: null, openQuickTimer: false, sharedToken: null };
    if (shortcut === 'today') return { tab: 'home', exerciseId: null, openQuickTimer: false, sharedToken: null };
    if (shortcut === 'planner') return { tab: 'planner', exerciseId: null, openQuickTimer: false, sharedToken: null };
    if (shortcut === 'routines') return { tab: 'routines', exerciseId: null, openQuickTimer: false, sharedToken: null };
    if (shortcut === 'history') return { tab: 'history', exerciseId: null, openQuickTimer: false, sharedToken: null };
    if (shortcut === 'timer') return { tab: 'home', exerciseId: null, openQuickTimer: true, sharedToken: null };

    // Suporta rotas limpas /exercicios/:id e retrocompatibilidade /calisteflow/exercicios/:id
    const exMatch = path.match(/\/exercicios\/([^/]+)/);
    if (exMatch && exMatch[1]) {
      return { tab: 'exercises', exerciseId: decodeURIComponent(exMatch[1]), openQuickTimer: false, sharedToken: null };
    }

    if (hash.startsWith('#exercicio-')) {
      return { tab: 'exercises', exerciseId: hash.replace('#exercicio-', ''), openQuickTimer: false, sharedToken: null };
    }
  } catch (e) {
    console.warn('[Routing] Erro ao analisar rota inicial:', e);
  }
  return { tab: 'home', exerciseId: null, openQuickTimer: false, sharedToken: null };
}

export function App() {
  const [initialRoute] = useState(parseInitialRoute);
  // App Navigation — default to initialRoute.tab
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);

  // Persistence State
  const [routines, setRoutines] = useState<Routine[]>(() => getStoredRoutines());
  const [history, setHistory] = useState<WorkoutSession[]>(() => getWorkoutHistory());
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan>(() => getStoredWeeklyPlan());
  const [stats, setStats] = useState<WorkoutStats>(() => calculateStats(getWorkoutHistory(), getStoredWeeklyPlan()));
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    try {
      const hasProfile = localStorage.getItem('calistheflow_user_profile_v1');
      const hasDismissed = localStorage.getItem('calistheflow_onboarding_dismissed');
      return !hasProfile && !hasDismissed;
    } catch {
      return false;
    }
  });

  // Health and safety disclaimer state (first run)
  const [isDisclaimerOpen, setIsDisclaimerOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('calistheflow_health_disclaimer_accepted_v1');
    } catch {
      return false;
    }
  });

  // Safe Execution & CREF Biomechanics Modal
  const [isSafeExecutionOpen, setIsSafeExecutionOpen] = useState<boolean>(false);

  // Modals (declarados antes dos handlers/callbacks que os referenciam)
  const [detailRoutine, setDetailRoutine] = useState<Routine | null>(null);
  const [routineToEdit, setRoutineToEdit] = useState<Routine | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [summarySession, setSummarySession] = useState<WorkoutSession | null>(null);
  const [inspectExerciseId, setInspectExerciseId] = useState<string | null>(initialRoute.exerciseId);

  const handleAcceptDisclaimer = () => {
    const acceptanceRecord = JSON.stringify({
      version: '1.0',
      acceptedAt: new Date().toISOString(),
    });
    try {
      localStorage.setItem('calistheflow_health_disclaimer_accepted_v1', acceptanceRecord);
      mirrorRawKeyToIDB('calistheflow_health_disclaimer_accepted_v1', acceptanceRecord);
    } catch {
      // ignore quota
    }
    setIsDisclaimerOpen(false);
    // Encadeamento de modais: abre o questionário de onboarding somente após o aceite do termo de segurança
    try {
      const hasProfile = localStorage.getItem('calistheflow_user_profile_v1');
      const hasDismissed = localStorage.getItem('calistheflow_onboarding_dismissed');
      if (!hasProfile && !hasDismissed) {
        setIsOnboardingOpen(true);
      }
    } catch {
      // ignore
    }
  };

  const handleSelectAudienceProgram = (audienceProgramId: string) => {
    const routine = routines.find(r => r.id === audienceProgramId);
    if (routine) {
      setDetailRoutine(routine);
    } else {
      setActiveTab('routines');
    }
  };

  // Record-beat micro-interaction state (used in handleSaveSummarySession)
  const triggerRecordVibrate = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([80, 40, 80]);
    }
    soundManager.playSuccessChime();
  }, []);

  // Active Workout Player State & Crash Recovery
  const [activeWorkoutRoutine, setActiveWorkoutRoutine] = useState<Routine | null>(null);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState<boolean>(false);
  const [activeBackup, setActiveBackup] = useState<ActiveWorkoutBackup | null>(() => getActiveWorkoutBackup());

  // Additional modals (Feedback, FAQ, Quick Timer, Backup, Perfis & Consultoria)
  const [isFeedbackOpen, setIsFeedbackOpen] = useState<boolean>(false);
  const [isFaqOpen, setIsFaqOpen] = useState<boolean>(false);
  const [isQuickTimerOpen, setIsQuickTimerOpen] = useState<boolean>(initialRoute.openQuickTimer);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [activeProfile, setActiveProfile] = useState<LocalProfileMeta>(() => getActiveProfile());
  const [isProfilesModalOpen, setIsProfilesModalOpen] = useState<boolean>(false);
  const [profilesModalTab, setProfilesModalTab] = useState<'perfis' | 'consultoria_coach' | 'consultoria_aluno'>('perfis');
  const [pendingSharedImport, setPendingSharedImport] = useState<DecodedRoutineResult | null>(() =>
    initialRoute.sharedToken ? decodeSharedRoutine(initialRoute.sharedToken) : null
  );

  const reloadStateForActiveProfile = useCallback(() => {
    const freshProfile = getActiveProfile();
    setActiveProfile(freshProfile);
    const freshHistory = getWorkoutHistory();
    const freshRoutines = getStoredRoutines();
    const freshPlan = getStoredWeeklyPlan();
    setHistory(freshHistory);
    setRoutines(freshRoutines);
    setWeeklyPlan(freshPlan);
    setStats(calculateStats(freshHistory, freshPlan));
    setActiveBackup(getActiveWorkoutBackup());
    setActiveWorkoutRoutine(null);
    setIsPlayerFullscreen(false);
    setSummarySession(null);
    setDetailRoutine(null);
    try {
      const hasProfile = localStorage.getItem('calistheflow_user_profile_v1');
      const hasDismissed = localStorage.getItem('calistheflow_onboarding_dismissed');
      setIsOnboardingOpen(!hasProfile && !hasDismissed);
      setIsDisclaimerOpen(!localStorage.getItem('calistheflow_health_disclaimer_accepted_v1'));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    trackEvent('app_opened');
    requestPersistentStorage();
    pwaManager.checkForUpdate();

    // Migração versionada e recuperação completa com IndexedDB (proteção contra descarte de 7 dias do Safari)
    idbStorage.migrateFromLocalStorage().then(() => {
      syncAllStateFromIndexedDB().then((restored) => {
        if (restored.history) setHistory(restored.history);
        if (restored.routines) setRoutines(restored.routines);
        if (restored.weeklyPlan) setWeeklyPlan(restored.weeklyPlan);
        if (restored.disclaimerAccepted) setIsDisclaimerOpen(false);
        if (restored.onboardingDismissed) setIsOnboardingOpen(false);
        setActiveProfile(getActiveProfile());
        syncCurrentProfileVault().catch(() => {});
      });
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pwaManager.checkForUpdate();
      } else {
        syncCurrentProfileVault().catch(() => {});
      }
    };

    const handlePageHide = () => {
      syncCurrentProfileVault().catch(() => {});
    };

    window.addEventListener('calisteflow-profile-changed', reloadStateForActiveProfile);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('calisteflow-profile-changed', reloadStateForActiveProfile);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [reloadStateForActiveProfile]);

  const handleResumeActiveBackup = () => {
    if (!activeBackup) return;
    soundManager.unlockAudio();
    const routine = routines.find(r => r.id === activeBackup.routine.id) || activeBackup.routine;
    setActiveWorkoutRoutine(routine);
    setIsPlayerFullscreen(true);
  };

  const handleDismissActiveBackup = () => {
    clearActiveWorkoutBackup();
    setActiveBackup(null);
  };

  // Escuta histórico de navegação do navegador (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const route = parseInitialRoute();
      setActiveTab(route.tab);
      setIsQuickTimerOpen(route.openQuickTimer);
      if (route.exerciseId) {
        setInspectExerciseId(route.exerciseId);
      }
      if (route.sharedToken) {
        setPendingSharedImport(decodeSharedRoutine(route.sharedToken));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keep stats in sync whenever history, weeklyPlan, or journey freeze state updates
  useEffect(() => {
    setStats(calculateStats(history, weeklyPlan));
  }, [history, weeklyPlan]);

  useEffect(() => {
    const refresh = () => setStats(calculateStats(history, weeklyPlan));
    window.addEventListener('calistheflow:journey-changed', refresh);
    return () => window.removeEventListener('calistheflow:journey-changed', refresh);
  }, [history, weeklyPlan]);

  useEffect(() => {
    const refreshPlans = () => {
      setRoutines(getStoredRoutines());
      setWeeklyPlan(getStoredWeeklyPlan());
    };
    window.addEventListener('calistheflow:plans-changed', refreshPlans);
    return () => window.removeEventListener('calistheflow:plans-changed', refreshPlans);
  }, []);

  // Routine Handlers
  const handleStartRoutine = (routine: Routine) => {
    soundManager.unlockAudio();
    setActiveWorkoutRoutine(routine);
    setIsPlayerFullscreen(true);
    setDetailRoutine(null);
  };

  const handleCreateNewRoutine = () => {
    setRoutineToEdit(null);
    setIsEditorOpen(true);
  };

  const handleEditRoutine = (routine: Routine) => {
    setRoutineToEdit(routine);
    setIsEditorOpen(true);
  };

  const handleDuplicateRoutine = (routine: Routine) => {
    const duplicated: Routine = {
      ...routine,
      id: `custom-copy-${Date.now()}`,
      title: `${routine.title} (Cópia)`,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updated = saveSingleRoutine(duplicated);
    setRoutines(updated);
  };

  const handleDeleteRoutine = (id: string) => {
    const updated = deleteRoutineById(id);
    setRoutines(updated);
  };

  const handleSaveRoutine = (routine: Routine) => {
    const updated = saveSingleRoutine(routine);
    setRoutines(updated);
  };

  const handleResetDefaults = () => {
    const defaults = resetToDefaultRoutines();
    setRoutines(defaults);
  };

  // Weekly Planner Handlers
  const handleUpdateWeeklyPlan = (updated: WeeklyPlan) => {
    setWeeklyPlan(updated);
    saveWeeklyPlan(updated);
  };

  // Workout Completion & Summary Handlers
  const handleWorkoutFinished = (session: WorkoutSession) => {
    setIsPlayerFullscreen(false);
    setActiveWorkoutRoutine(null);
    setActiveBackup(null);
    setSummarySession(session);
  };

  const handleExitWorkout = (keepBackup = false) => {
    setIsPlayerFullscreen(false);
    setActiveWorkoutRoutine(null);
    if (!keepBackup) {
      setActiveBackup(null);
    } else {
      setActiveBackup(getActiveWorkoutBackup());
    }
  };

  const handleSaveSummarySession = (finalSession: WorkoutSession) => {
    const updatedHistory = saveWorkoutSession(finalSession);
    setHistory(updatedHistory);
    setSummarySession(null);

    // Se o treino finalizado pertencia a um programa ativo, marca a sessão como concluída
    if (finalSession.routineId && finalSession.routineId.startsWith('prog-')) {
      const parts = finalSession.routineId.replace('prog-', '').split('-');
      if (parts.length >= 2) {
        const programId = parts[0];
        const sessionId = parts.slice(1).join('-');
        completeProgramSession(programId, sessionId, finalSession.id);
      }
    }

    // Vibrate + chime to celebrate
    triggerRecordVibrate();
    setActiveTab('home');
  };

  const handleDeleteHistorySession = (sessionId: string) => {
    const updated = deleteWorkoutSession(sessionId);
    setHistory(updated);
  };

  const handleOpenBackupModal = () => {
    setIsBackupModalOpen(true);
  };

  const handleDataRestoredFromBackup = () => {
    setHistory(getWorkoutHistory());
    setRoutines(getStoredRoutines());
    setWeeklyPlan(getStoredWeeklyPlan());
    syncCurrentProfileVault().catch(() => {});
  };

  const clearSharedUrlQueryParam = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('consultoria');
      url.searchParams.delete('importRoutine');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore
    }
  };

  const handleConfirmPendingSharedImport = () => {
    if (!pendingSharedImport || !pendingSharedImport.valid) {
      setPendingSharedImport(null);
      clearSharedUrlQueryParam();
      return;
    }
    const updated = saveSingleRoutine(pendingSharedImport.routine);
    setRoutines(updated);
    setDetailRoutine(pendingSharedImport.routine);
    setPendingSharedImport(null);
    clearSharedUrlQueryParam();
    setActiveTab('routines');
  };

  const handleDismissPendingSharedImport = () => {
    setPendingSharedImport(null);
    clearSharedUrlQueryParam();
  };

  const handleInspectExerciseFromRoutine = (exerciseId: string) => {
    setDetailRoutine(null);
    setInspectExerciseId(exerciseId);
    setActiveTab('exercises');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-emerald-500/20 selection:text-emerald-300">
      {/* Top Main Navigation Header */}
      <header className="sticky top-0 z-30 bg-[#020617]/95 border-b border-white/[0.08] px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top,0.75rem))] pb-3 backdrop-blur-2xl">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          {/* Logo Brand Link */}
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                setActiveTab('routines');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer group active:scale-95 transition min-w-0"
            aria-label="CalisteFlow"
          >
            <img
              src={logoImg}
              alt="CalisteFlow"
              width="57"
              height="40"
              className="h-8 sm:h-10 w-auto object-contain transition-transform duration-200 group-hover:scale-105 shrink-0"
              loading="eager"
            />
            <div className="min-w-0">
              <span className="font-extrabold text-sm sm:text-lg tracking-tight text-slate-100 flex items-center">
                Caliste<span className="text-cyan-400">Flow</span>
              </span>
              <span className="hidden sm:block text-[10px] text-slate-400 -mt-0.5 font-medium">
                Rotinas de Calistenia & Postura
              </span>
            </div>
          </a>

          {/* Header Quick Status */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfilesModalTab('perfis');
                setIsProfilesModalOpen(true);
              }}
              className="min-h-[48px] px-2.5 sm:px-3 py-1.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-100 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 max-w-[96px] sm:max-w-[175px]"
              title="Perfis Locais & Consultoria"
              aria-label={`Perfil ativo: ${activeProfile.name}. Abrir perfis e consultoria`}
            >
              <span aria-hidden="true" className="shrink-0">{activeProfile.avatarEmoji}</span>
              <span className="truncate">{activeProfile.name}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSafeExecutionOpen(true)}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 rounded-2xl border border-emerald-500/30 transition active:scale-95 glow-emerald"
              title="Guia de Execução Segura & Biomecânica"
              aria-label="Guia de Execução Segura"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline font-bold">Segurança</span>
            </button>

            {stats.currentStreakDays > 0 && (
              <div
                onClick={() => setActiveTab('history')}
                className="flex items-center gap-1 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 rounded-2xl text-amber-300 text-xs font-bold cursor-pointer hover:bg-amber-500/20 transition active:scale-95 glow-amber"
                title={`${stats.currentStreakDays} dias de streak`}
              >
                <Flame className="w-3.5 h-3.5 fill-current text-amber-400 animate-bounce shrink-0" />
                <span>
                  {stats.currentStreakDays}
                  <span className="sm:hidden">d</span>
                  <span className="hidden sm:inline"> {stats.currentStreakDays === 1 ? 'dia' : 'dias'}</span>
                </span>
              </div>
            )}

            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-300 bg-white/[0.04] px-3 py-1.5 rounded-2xl border border-white/[0.06]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 glow-emerald animate-pulse" />
              <span>Offline & Local</span>
            </div>
          </div>
        </div>
      </header>

      {/* Offline Status & Recovery Banner */}
      <OfflineIndicatorBanner />

      {/* PWA Update Banner - Protegido contra recarga em treino ativo */}
      <UpdatePromptBanner isWorkoutActive={Boolean(activeWorkoutRoutine || isPlayerFullscreen)} />

      {/* Safari 7-Day Inactivity & Proactive Storage Banner */}
      <StorageRobustnessBanner workoutCount={history.length} />

      {/* Crash Recovery Notification Banner */}
      {activeBackup && !isPlayerFullscreen && (
        <div className="bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border-b border-amber-500/30 px-4 py-2.5 backdrop-blur-md">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span className="text-xs text-amber-200 font-bold">
                Treino interrompido detectado ({Math.max(1, Math.round((Date.now() - activeBackup.timestamp) / 60000))} min atrás):{' '}
                <strong className="text-white">{activeBackup.routine.title}</strong> (Ex. {activeBackup.exerciseIndex + 1}, Série {activeBackup.setIndex + 1})
              </span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleResumeActiveBackup}
                className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition active:scale-95 shadow-md shadow-amber-500/20"
              >
                Retomar Treino
              </button>
              <button
                onClick={handleDismissActiveBackup}
                className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-slate-300 font-semibold text-xs transition"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Content View */}
      <ErrorBoundary>
        <main key={activeProfile.id} className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-6 pb-32">
          {activeTab === 'home' && (
            <HomeView
              stats={stats}
              history={history}
              weeklyPlan={weeklyPlan}
              routines={routines}
              onStartRoutine={handleStartRoutine}
              onNavigateTo={tab => setActiveTab(tab)}
              onOpenOnboarding={() => setIsOnboardingOpen(true)}
              onOpenSafeExecution={() => setIsSafeExecutionOpen(true)}
              onOpenFeedback={() => setIsFeedbackOpen(true)}
              onOpenFaq={() => setIsFaqOpen(true)}
              onOpenProfilesModal={(tabName = 'perfis') => {
                setProfilesModalTab(tabName);
                setIsProfilesModalOpen(true);
              }}
            />
          )}

          {activeTab === 'routines' && (
            <RoutineListView
              routines={routines}
              history={history}
              onStartRoutine={handleStartRoutine}
              onEditRoutine={handleEditRoutine}
              onDuplicateRoutine={handleDuplicateRoutine}
              onDeleteRoutine={handleDeleteRoutine}
              onViewDetails={routine => setDetailRoutine(routine)}
              onCreateNewRoutine={handleCreateNewRoutine}
              onResetDefaults={handleResetDefaults}
            />
          )}

          {activeTab === 'planner' && (
            <WeeklyPlannerView
              plan={weeklyPlan}
              onUpdatePlan={handleUpdateWeeklyPlan}
              onStartScheduledWorkout={handleStartRoutine}
              onOpenOnboarding={() => setIsOnboardingOpen(true)}
            />
          )}

          {activeTab === 'exercises' && (
            <ExerciseLibraryView initialExerciseId={inspectExerciseId} />
          )}

          {activeTab === 'history' && (
            <HistoryView
              history={history}
              stats={stats}
              onDeleteSession={handleDeleteHistorySession}
              onNavigateToRoutines={() => setActiveTab('routines')}
              onOpenBackupModal={handleOpenBackupModal}
              onOpenConsultoriaReport={() => {
                setProfilesModalTab('consultoria_aluno');
                setIsProfilesModalOpen(true);
              }}
            />
          )}
        </main>
      </ErrorBoundary>

      {/* Active Workout Fullscreen Mode */}
      {activeWorkoutRoutine && isPlayerFullscreen && (
        <WorkoutPlayer
          routine={activeWorkoutRoutine}
          onFinishWorkout={handleWorkoutFinished}
          onExitWorkout={handleExitWorkout}
          initialBackup={activeBackup}
        />
      )}

      {/* Routine Detail Modal */}
      <RoutineDetailModal
        routine={detailRoutine}
        onClose={() => setDetailRoutine(null)}
        onStart={handleStartRoutine}
        onSelectExerciseToInspect={handleInspectExerciseFromRoutine}
      />

      {/* Routine Editor Modal (Create or Edit) */}
      <RoutineEditorModal
        isOpen={isEditorOpen}
        routineToEdit={routineToEdit}
        onClose={() => setIsEditorOpen(false)}
        onSave={handleSaveRoutine}
      />

      {/* Workout Finished Celebration & Summary Modal */}
      {summarySession && (
        <WorkoutSummaryModal
          session={summarySession}
          onSaveAndClose={handleSaveSummarySession}
        />
      )}

      {/* Onboarding Wizard Modal — encadeado estritamente após aceitar o termo de segurança */}
      {!isDisclaimerOpen && isOnboardingOpen && (
        <OnboardingModal
          onComplete={generated => {
            handleUpdateWeeklyPlan(generated);
            localStorage.setItem('calistheflow_onboarding_dismissed', 'true');
            mirrorRawKeyToIDB('calistheflow_onboarding_dismissed', 'true');
            setIsOnboardingOpen(false);
            setActiveTab('planner');
          }}
          onSkip={() => {
            localStorage.setItem('calistheflow_onboarding_dismissed', 'true');
            mirrorRawKeyToIDB('calistheflow_onboarding_dismissed', 'true');
            setIsOnboardingOpen(false);
          }}
        />
      )}

      {/* Health & Safety Disclaimer Modal (First Run) */}
      <HealthDisclaimerModal
        isOpen={isDisclaimerOpen}
        onAccept={handleAcceptDisclaimer}
      />

      {/* Safe Execution & CREF Biomechanics Guide Modal */}
      <SafeExecutionModal
        isOpen={isSafeExecutionOpen}
        onClose={() => setIsSafeExecutionOpen(false)}
        onSelectAudienceProgram={handleSelectAudienceProgram}
      />

      {/* Anonymous Feedback & Error Reporter Modal */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />

      {/* Changelog & Interactive FAQ Modal */}
      <ChangelogFaqModal
        isOpen={isFaqOpen}
        onClose={() => setIsFaqOpen(false)}
      />

      {/* Pré-visualização de Importação via Link / QR Code (?consultoria= / ?importRoutine=) */}
      {pendingSharedImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pending-import-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
        >
          <div className="w-full max-w-lg glass-panel border border-white/15 rounded-3xl shadow-2xl p-5 space-y-4 max-h-[90dvh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300 shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="pending-import-title" className="text-base font-black text-slate-100">
                    {pendingSharedImport.valid
                      ? pendingSharedImport.kind === 'consultoria'
                        ? 'Ficha de Consultoria Recebida'
                        : 'Ficha Compartilhada Recebida'
                      : 'Link de Ficha Inválido'}
                  </h2>
                  <p className="text-xs text-slate-300">
                    Pré-visualização antes de salvar no perfil ativo ({activeProfile.name})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismissPendingSharedImport}
                aria-label="Fechar pré-visualização da ficha"
                className="min-w-[48px] min-h-[48px] rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pendingSharedImport.valid ? (
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
                  <h3 className="text-sm font-black text-slate-100">{pendingSharedImport.routine.title}</h3>
                  <p className="text-xs text-slate-300">
                    {pendingSharedImport.routine.difficulty} • ~{pendingSharedImport.routine.estimatedMinutes} min •{' '}
                    {pendingSharedImport.routine.exercises.length} exercícios
                  </p>
                  {pendingSharedImport.consultoria?.coachName && (
                    <p className="text-xs text-emerald-300 font-semibold pt-1">
                      Profissional: {pendingSharedImport.consultoria.coachName}
                      {pendingSharedImport.consultoria.coachCref ? ` (${pendingSharedImport.consultoria.coachCref})` : ''}
                    </p>
                  )}
                  {pendingSharedImport.consultoria?.notes && (
                    <p className="text-xs text-slate-200 bg-slate-900/70 p-2 rounded-xl mt-1">
                      {pendingSharedImport.consultoria.notes}
                    </p>
                  )}
                </div>

                {pendingSharedImport.missingExerciseIds.length > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                    <span>
                      Alguns IDs não foram reconhecidos no catálogo atual: {pendingSharedImport.missingExerciseIds.join(', ')}.
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  {pendingSharedImport.routine.exercises.map((ex, i) => {
                    const name = getExerciseById(ex.exerciseId)?.name || ex.exerciseId;
                    return (
                      <div
                        key={`${ex.exerciseId}-${i}`}
                        className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-100">
                          {i + 1}. {name}
                        </span>
                        <span className="font-mono font-bold text-emerald-300 shrink-0 ml-2">
                          {ex.sets} x {ex.targetReps ? `${ex.targetReps}r` : `${ex.targetHoldSeconds}s`}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200">
                  Aviso: Pare imediatamente se houver dor aguda. Este app não substitui acompanhamento presencial de profissional (CREF).
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                {pendingSharedImport.error}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              {pendingSharedImport.valid && (
                <button
                  type="button"
                  onClick={handleConfirmPendingSharedImport}
                  className="min-h-[48px] flex-1 px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Importar para Minhas Rotinas
                </button>
              )}
              <button
                type="button"
                onClick={handleDismissPendingSharedImport}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-200 font-bold text-xs transition"
              >
                {pendingSharedImport.valid ? 'Cancelar' : 'Fechar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PWA App Shortcut (?shortcut=timer), Backup & Perfis/Consultoria Modal */}
      <Suspense fallback={null}>
        {isQuickTimerOpen && (
          <QuickTimerModal
            isOpen={isQuickTimerOpen}
            onClose={() => setIsQuickTimerOpen(false)}
          />
        )}
        {isBackupModalOpen && (
          <BackupRestoreModal
            isOpen={isBackupModalOpen}
            onClose={() => setIsBackupModalOpen(false)}
            onDataRestored={handleDataRestoredFromBackup}
          />
        )}
        {isProfilesModalOpen && (
          <ProfilesAndConsultoriaModal
            isOpen={isProfilesModalOpen}
            onClose={() => setIsProfilesModalOpen(false)}
            routines={routines}
            history={history}
            personalRecords={getPersonalRecords()}
            initialTab={profilesModalTab}
            onProfileSwitched={reloadStateForActiveProfile}
            onRoutineImported={(imported) => {
              const updated = saveSingleRoutine(imported);
              setRoutines(updated);
              setDetailRoutine(imported);
              setActiveTab('routines');
            }}
          />
        )}
      </Suspense>

      {/* Mobile-First Bottom Dock Navigation */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={tab => {
          setActiveTab(tab);
          if (tab !== 'exercises') setInspectExerciseId(null);
        }}
        activeWorkoutRoutineTitle={activeWorkoutRoutine ? activeWorkoutRoutine.title : null}
        onResumeWorkout={() => setIsPlayerFullscreen(true)}
      />
    </div>
  );
}

export default App;
