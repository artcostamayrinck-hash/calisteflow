import { useState, useEffect, lazy, Suspense, useRef } from 'react';
import type { Routine, WorkoutSession, WorkoutStats, WeeklyPlan, ActiveWorkoutBackup, Exercise } from './types';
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
  syncHistoryFromIndexedDB,
  createAutomaticDataBackup,
} from './utils/storage';
import { completeProgramSession } from './utils/gamificationStorage';
import { idbStorage } from './utils/indexedDb';
import { runSchemaV3Migration } from './utils/schemaV3';
import { createBrowserMigrationAdapter } from './utils/schemaV3Browser';
import { HomeView } from './components/home/HomeView';
import { RoutineListView } from './components/routines/RoutineListView';
import { RoutineDetailModal } from './components/routines/RoutineDetailModal';
import { RoutineEditorModal } from './components/routines/RoutineEditorModal';
import { WorkoutSummaryModal } from './components/workout/WorkoutSummaryModal';
import { StorageHealthBanner } from './components/pwa/StorageHealthBanner';
import { WeeklyPlannerView } from './components/planner/WeeklyPlannerView';
import { OnboardingModal } from './components/planner/OnboardingModal';
import { HealthDisclaimerModal } from './components/safety/HealthDisclaimerModal';
import { SafeExecutionModal } from './components/safety/SafeExecutionModal';
import { UpdatePromptBanner } from './components/pwa/UpdatePromptBanner';
import { StorageRobustnessBanner } from './components/pwa/StorageRobustnessBanner';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { TreinosHubView } from './components/treinos/TreinosHubView';
import { PhysiqueView } from './components/physique/PhysiqueView';
import { ProfileView } from './components/profile/ProfileView';
import { soundManager } from './utils/audio';
import { requestPersistentStorage } from './utils/platform';
import { pwaManager } from './utils/pwaManager';
import { syncSeoMetadata } from './utils/seo';
import type { MobilityRegionId } from './data/mobilityRoutinesData';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { ProgramsModal } from './components/programs/ProgramsModal';
import { MobilityModal } from './components/mobility/MobilityModal';
import { IntervalTimerModal } from './components/workout/IntervalTimerModal';
import { Search, User } from 'lucide-react';
import { getAppSettings } from './utils/appSettings';
import logoImg from './assets/img/logo.png';

// Telas pesadas carregadas sob demanda para reduzir o JS da primeira dobra.
const WorkoutPlayer = lazy(() =>
  import('./components/workout/WorkoutPlayer').then(m => ({ default: m.WorkoutPlayer }))
);
const ExerciseLibraryView = lazy(() =>
  import('./components/exercises/ExerciseLibraryView').then(m => ({ default: m.ExerciseLibraryView }))
);
const HistoryView = lazy(() =>
  import('./components/history/HistoryView').then(m => ({ default: m.HistoryView }))
);

function ViewFallback() {
  return (
    <div className="py-16 text-center text-xs font-semibold text-slate-400" role="status">
      Carregando...
    </div>
  );
}

function parseInitialRoute(): { tab: NavTab; exerciseId: string | null } {
  if (typeof window === 'undefined') return { tab: 'home', exerciseId: null };
  try {
    const path = window.location.pathname;
    const search = new URLSearchParams(window.location.search);
    const hash = window.location.hash;

    const exParam = search.get('ex');
    if (exParam) {
      return { tab: 'exercises', exerciseId: exParam };
    }

    const shortcut = search.get('shortcut');
    if (hash.startsWith('#exercicio-')) {
      return { tab: 'exercises', exerciseId: hash.replace('#exercicio-', '') };
    }
    if (shortcut === 'exercises') return { tab: 'exercises', exerciseId: null };
    if (shortcut === 'today' || shortcut === 'planner') return { tab: 'planner', exerciseId: null };
    if (shortcut === 'routines') return { tab: 'routines', exerciseId: null };
    if (shortcut === 'history') return { tab: 'history', exerciseId: null };

    // Suporta rotas limpas /exercicios/:id e /calisteflow/exercicios/:id
    const exMatch = path.match(/\/exercicios\/([^/]+)/);
    if (exMatch && exMatch[1]) {
      return { tab: 'exercises', exerciseId: decodeURIComponent(exMatch[1]) };
    }

    // Lista canônica com filtros no URL: /exercicios?... e /calisteflow/exercicios?...
    if (/^\/(?:calisteflow\/)?exercicios\/?$/.test(path)) {
      return { tab: 'exercises', exerciseId: null };
    }
  } catch (e) {
    console.warn('[Routing] Erro ao analisar rota inicial:', e);
  }
  return { tab: 'home', exerciseId: null };
}

export function App() {
  const [initialRoute] = useState(parseInitialRoute);
  // App Navigation â€” default to initialRoute.tab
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

  // General safety guidance
  const [isSafeExecutionOpen, setIsSafeExecutionOpen] = useState<boolean>(false);

  const handleAcceptDisclaimer = () => {
    try {
      localStorage.setItem('calistheflow_health_disclaimer_accepted_v1', 'true');
    } catch {
      // ignore quota
    }
    setIsDisclaimerOpen(false);
  };

  const handleSelectAudienceProgram = (audienceProgramId: string) => {
    const routine = routines.find(r => r.id === audienceProgramId);
    if (routine) {
      setDetailRoutine(routine);
    } else {
      setActiveTab('routines');
    }
  };

  // Active Workout Player State & Crash Recovery
  const [activeWorkoutRoutine, setActiveWorkoutRoutine] = useState<Routine | null>(null);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState<boolean>(false);
  const [activeBackup, setActiveBackup] = useState<ActiveWorkoutBackup | null>(() => getActiveWorkoutBackup());

  useEffect(() => {
    requestPersistentStorage();
    pwaManager.checkForUpdate();

    // Migração e resiliência com IndexedDB (proteção contra o descarte de 7 dias do Safari)
    idbStorage.migrateFromLocalStorage().then(async () => {
      // Schema v3: aditivo, com snapshot e rollback. Sem UI nesta fase.
      try {
        await runSchemaV3Migration(createBrowserMigrationAdapter());
      } catch (error) {
        console.warn('[SchemaV3] Migração adiada:', error);
      }
      const restored = await syncHistoryFromIndexedDB();
      if (restored) setHistory(restored);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pwaManager.checkForUpdate();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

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

  // Modals
  const [detailRoutine, setDetailRoutine] = useState<Routine | null>(null);
  const [routineToEdit, setRoutineToEdit] = useState<Routine | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [summarySession, setSummarySession] = useState<WorkoutSession | null>(null);
  const [inspectExerciseId, setInspectExerciseId] = useState<string | null>(initialRoute.exerciseId);
  const [showGlobalSearch, setShowGlobalSearch] = useState<boolean>(false);
  const [showProgramsModal, setShowProgramsModal] = useState<boolean>(false);
  const [initialProgramId, setInitialProgramId] = useState<string | null>(null);
  const [showMobilityModal, setShowMobilityModal] = useState<boolean>(false);
  const [mobilityTab, setMobilityTab] = useState<'mobilidade' | 'preparacao' | 'postura'>('mobilidade');
  const [mobilityRegion, setMobilityRegion] = useState<MobilityRegionId | 'todas'>('todas');
  const [showIntervalTimer, setShowIntervalTimer] = useState<boolean>(false);
  const returnTabRef = useRef<NavTab | null>(null);

  useEffect(() => {
    syncSeoMetadata(activeTab, inspectExerciseId);
  }, [activeTab, inspectExerciseId]);

  // Escuta histórico de navegação do navegador (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const route = parseInitialRoute();
      setActiveTab(route.tab);
      setInspectExerciseId(route.exerciseId ?? null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keep stats in sync whenever history or weeklyPlan updates
  useEffect(() => {
    setStats(calculateStats(history, weeklyPlan));
  }, [history, weeklyPlan]);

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

  const handleExitWorkout = () => {
    setIsPlayerFullscreen(false);
    setActiveWorkoutRoutine(null);
    setActiveBackup(null);
  };

  const handleSaveSummarySession = (finalSession: WorkoutSession) => {
    const updatedHistory = saveWorkoutSession(finalSession);
    setHistory(updatedHistory);
    // Cópia automática útil: é o estado logo após concluir um treino.
    createAutomaticDataBackup();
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
    setActiveTab('home');
  };

  const handleDeleteHistorySession = (sessionId: string) => {
    const updated = deleteWorkoutSession(sessionId);
    setHistory(updated);
  };

  const handleImportBackup = (importedHistory: WorkoutSession[]) => {
    localStorage.setItem('calistheflow_history_v1', JSON.stringify(importedHistory));
    setHistory(importedHistory);
  };

  const handleInspectExerciseFromRoutine = (exerciseId: string) => {
    returnTabRef.current = activeTab;
    setDetailRoutine(null);
    setInspectExerciseId(exerciseId);
    setActiveTab('exercises');
  };

  const handleStartExercise = (exercise: Exercise) => {
    const rest = exercise.defaultRestSeconds || 60;
    const workSeconds = exercise.type === 'isometric' ? (exercise.defaultHoldSeconds || 30) : (exercise.defaultReps || 10) * 4;
    const routine: Routine = {
      id: `single-${exercise.id}-${Date.now()}`,
      title: exercise.name,
      description: exercise.description,
      category: exercise.category,
      difficulty: exercise.difficulty,
      estimatedMinutes: Math.max(3, Math.ceil((exercise.defaultSets * (workSeconds + rest)) / 60)),
      exercises: [{
        exerciseId: exercise.id,
        sets: exercise.defaultSets,
        ...(exercise.type === 'isometric' ? { targetHoldSeconds: exercise.defaultHoldSeconds } : { targetReps: exercise.defaultReps }),
        restSeconds: rest,
      }],
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    handleStartRoutine(routine);
  };

  return (
    <div className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col justify-between selection:bg-emerald-500/20 selection:text-emerald-300">

      {/* Barra superior: marca, busca e perfil */}
      <header className="sticky top-0 z-30 bg-[var(--cf-bg)]/95 border-b border-[var(--cf-border)] px-3 sm:px-6 backdrop-blur-2xl">
        <div className="max-w-[720px] mx-auto flex items-center justify-between gap-2 min-h-[53px]">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                setActiveTab('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="flex items-center gap-2 cursor-pointer active:scale-95 transition min-h-11"
            aria-label="CalisteFlow, ir para Início"
          >
            <span
              aria-hidden="true"
              className="block h-7 w-[40px] shrink-0 bg-[var(--cf-accent)]"
              style={{
                maskImage: `url(${logoImg})`,
                WebkitMaskImage: `url(${logoImg})`,
                maskSize: 'contain',
                WebkitMaskSize: 'contain',
                maskRepeat: 'no-repeat',
                WebkitMaskRepeat: 'no-repeat',
                maskPosition: 'center',
                WebkitMaskPosition: 'center',
              }}
            />
            <div>
              <span className="cf-display font-bold text-[15px] tracking-tight text-[var(--cf-text)] flex items-center">
                Caliste<span className="text-[var(--cf-accent)]">Flow</span>
              </span>
              <span className="hidden sm:block text-[11px] text-[var(--cf-muted)] -mt-0.5 font-medium">
                Rotinas de Calistenia & Postura
              </span>
            </div>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGlobalSearch(true)}
              className="flex items-center justify-center w-11 h-11 rounded-[14px] text-[var(--cf-text)] bg-[var(--cf-surface)] border border-[var(--cf-border)] active:scale-95"
              aria-label="Pesquisa global"
              title="Buscar exercícios, rotinas, programas e mobilidade"
            >
              <Search className="w-5 h-5 text-[var(--cf-accent)]" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('perfil')}
              className="flex items-center justify-center w-11 h-11 rounded-[14px] font-bold bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border border-[var(--cf-green-line)] active:scale-95 cf-display"
              aria-label="Abrir Perfil"
              title="Perfil"
            >
              {getAppSettings().userName.trim().charAt(0).toUpperCase() || <User className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* PWA Update Banner: faixa sticky abaixo do header, em fluxo */}
      <UpdatePromptBanner isWorkoutActive={Boolean(activeWorkoutRoutine || isPlayerFullscreen)} />

      {/* Aviso proativo de armazenamento: vive em Perfil, fora do caminho do treino */}
      {activeTab === 'perfil' && <StorageRobustnessBanner workoutCount={history.length} />}

      {/* Aviso de dados corrompidos ou sem espaço, com restauração */}
      <StorageHealthBanner />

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
                className="flex-1 sm:flex-none min-h-11 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition active:scale-95 shadow-md shadow-amber-500/20"
              >
                Retomar Treino
              </button>
              <button
                onClick={handleDismissActiveBackup}
                className="min-h-11 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-slate-300 font-semibold text-xs transition"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Content View */}
      <main className="flex-1 max-w-[720px] mx-auto w-full p-4 sm:p-6">
        <Suspense fallback={<ViewFallback />}>
        {activeTab === 'home' && (
          <HomeView
            stats={stats}
            history={history}
            weeklyPlan={weeklyPlan}
            routines={routines}
            onStartRoutine={handleStartRoutine}
            onNavigateTo={tab => setActiveTab(tab)}
            onOpenPrograms={() => {
              setInitialProgramId(null);
              setShowProgramsModal(true);
            }}
            onOpenMobility={(region = 'todas', tab = 'mobilidade') => {
              setMobilityRegion(region);
              setMobilityTab(tab);
              setShowMobilityModal(true);
            }}
            onOpenPhysique={() => setActiveTab('fisico')}
          />
        )}

        {activeTab === 'treinos' && (
          <TreinosHubView
            history={history}
            onOpen={tab => setActiveTab(tab)}
            onOpenPrograms={() => {
              setInitialProgramId(null);
              setShowProgramsModal(true);
            }}
          />
        )}

        {activeTab === 'fisico' && (
          <PhysiqueView
            history={history}
            weeklyPlan={weeklyPlan}
            currentStreakDays={stats.currentStreakDays}
          />
        )}

        {activeTab === 'perfil' && (
          <ProfileView
            workoutCount={history.length}
            onOpenSafety={() => setIsSafeExecutionOpen(true)}
            onOpenTimer={() => setShowIntervalTimer(true)}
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
            onOpenPrograms={() => {
              setInitialProgramId(null);
              setShowProgramsModal(true);
            }}
            onOpenMobility={() => {
              setMobilityRegion('todas');
              setMobilityTab('preparacao');
              setShowMobilityModal(true);
            }}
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
          <ExerciseLibraryView
            initialExerciseId={inspectExerciseId}
            onActiveExerciseChange={id => setInspectExerciseId(id)}
            onStartExercise={handleStartExercise}
            canReturnToOrigin={Boolean(returnTabRef.current)}
            onReturnToOrigin={() => {
              const tab = returnTabRef.current;
              returnTabRef.current = null;
              if (tab) setActiveTab(tab);
            }}
            onOpenMobility={() => {
              setMobilityRegion('todas');
              setMobilityTab('mobilidade');
              setShowMobilityModal(true);
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            history={history}
            stats={stats}
            onDeleteSession={handleDeleteHistorySession}
            onNavigateToRoutines={() => setActiveTab('routines')}
            onImportBackup={handleImportBackup}
          />
        )}
        </Suspense>
      </main>

      {/* Active Workout Fullscreen Mode */}
      {activeWorkoutRoutine && isPlayerFullscreen && (
        <Suspense fallback={<ViewFallback />}>
          <WorkoutPlayer
            routine={activeWorkoutRoutine}
            onFinishWorkout={handleWorkoutFinished}
            onExitWorkout={handleExitWorkout}
            initialBackup={activeBackup}
          />
        </Suspense>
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

      {/* Onboarding Wizard Modal */}
      {isOnboardingOpen && (
        <OnboardingModal
          onComplete={generated => {
            handleUpdateWeeklyPlan(generated);
            localStorage.setItem('calistheflow_onboarding_dismissed', 'true');
            setIsOnboardingOpen(false);
            setActiveTab('planner');
          }}
          onSkip={() => {
            localStorage.setItem('calistheflow_onboarding_dismissed', 'true');
            setIsOnboardingOpen(false);
          }}
        />
      )}

      {/* Health & Safety Disclaimer Modal (First Run) */}
      <HealthDisclaimerModal
        isOpen={isDisclaimerOpen}
        onAccept={handleAcceptDisclaimer}
      />

      {/* General safety guidance modal */}
      <SafeExecutionModal
        isOpen={isSafeExecutionOpen}
        onClose={() => setIsSafeExecutionOpen(false)}
        onSelectAudienceProgram={handleSelectAudienceProgram}
      />

      {/* Global Search, Programs, Mobility & Interval Timer Modals */}
      {showGlobalSearch && (
        <GlobalSearchModal
          isOpen={showGlobalSearch}
          routines={routines}
          onClose={() => setShowGlobalSearch(false)}
          onSelectExercise={exerciseId => {
            returnTabRef.current = activeTab;
            setInspectExerciseId(exerciseId);
            setActiveTab('exercises');
          }}
          onSelectRoutine={routine => setDetailRoutine(routine)}
          onSelectProgram={programId => {
            setInitialProgramId(programId);
            setShowProgramsModal(true);
          }}
          onSelectMobility={() => {
            setMobilityRegion('todas');
            setMobilityTab('mobilidade');
            setShowMobilityModal(true);
          }}
        />
      )}

      {showProgramsModal && (
        <ProgramsModal
          isOpen={showProgramsModal}
          initialProgramId={initialProgramId}
          onClose={() => setShowProgramsModal(false)}
          onStartRoutine={handleStartRoutine}
        />
      )}

      {showMobilityModal && (
        <MobilityModal
          isOpen={showMobilityModal}
          initialTab={mobilityTab}
          initialRegion={mobilityRegion}
          onClose={() => setShowMobilityModal(false)}
          onInspectExercise={exerciseId => {
            returnTabRef.current = activeTab;
            setInspectExerciseId(exerciseId);
            setActiveTab('exercises');
          }}
        />
      )}

      {showIntervalTimer && (
        <IntervalTimerModal
          isOpen={showIntervalTimer}
          onClose={() => setShowIntervalTimer(false)}
        />
      )}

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
