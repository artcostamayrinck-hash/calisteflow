import { useState, useEffect, lazy, Suspense, useRef } from 'react';
import type { Routine, WorkoutSession, WorkoutStats, WeeklyPlan, ActiveWorkoutBackup } from './types';
import {
  getStoredRoutines,
  saveSingleRoutine,
  deleteRoutineById,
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

import { idbStorage } from './utils/indexedDb';
import { runSchemaV3Migration } from './utils/schemaV3';
import { createBrowserMigrationAdapter } from './utils/schemaV3Browser';
import { reconcilePersonalRecords } from './utils/personalRecords';
import { HomeView } from './components/home/HomeView';
import { RoutineListView } from './components/routines/RoutineListView';
import { RoutineDetailModal } from './components/routines/RoutineDetailModal';
import { RoutineEditorModal } from './components/routines/RoutineEditorModal';
import { WorkoutSummaryModal } from './components/workout/WorkoutSummaryModal';
import { StorageHealthBanner } from './components/pwa/StorageHealthBanner';
import { WeeklyPlannerView } from './components/planner/WeeklyPlannerView';
import { HealthDisclaimerModal } from './components/safety/HealthDisclaimerModal';
import { SafeExecutionModal } from './components/safety/SafeExecutionModal';
import { PersonalExercisesView } from './components/exercises/PersonalExercisesView';
import { detachRoutineFromPlan } from './utils/personalPlan';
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
import { MobilityModal } from './components/mobility/MobilityModal';
import { IntervalTimerModal } from './components/workout/IntervalTimerModal';
import { Search, User } from 'lucide-react';
import { getAppSettings } from './utils/appSettings';
import logoImg from './assets/img/logo.png';

// Telas pesadas carregadas sob demanda para reduzir o JS da primeira dobra.
const WorkoutPlayer = lazy(() =>
  import('./components/workout/WorkoutPlayer').then(m => ({ default: m.WorkoutPlayer }))
);
const CircuitPlayer = lazy(() =>
  import('./components/workout/CircuitPlayer').then(m => ({ default: m.CircuitPlayer }))
);
const HistoryView = lazy(() =>
  import('./components/history/HistoryView').then(m => ({ default: m.HistoryView }))
);

function ViewFallback() {
  return (
    <div className="py-16 text-center text-[0.75rem] font-semibold text-[var(--cf-muted)]" role="status">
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

  // Active Workout Player State & Crash Recovery
  const [activeWorkoutRoutine, setActiveWorkoutRoutine] = useState<Routine | null>(null);
  const [activeSourceDay, setActiveSourceDay] = useState<number | null>(null);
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
      // PRs antigos que so existiam em localStorage chegam a loja records do IDB.
      try {
        await reconcilePersonalRecords();
      } catch (error) {
        console.warn('[PR] Reconciliacao adiada:', error);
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
  const [showMobilityModal, setShowMobilityModal] = useState<boolean>(false);
  const [mobilityTab, setMobilityTab] = useState<'mobilidade' | 'preparacao' | 'postura'>('mobilidade');
  const [mobilityRegion, setMobilityRegion] = useState<MobilityRegionId | 'todas'>('todas');
  const [showIntervalTimer, setShowIntervalTimer] = useState<boolean>(false);
  const returnTabRef = useRef<NavTab | null>(null);

  useEffect(() => {
    syncSeoMetadata(activeTab, inspectExerciseId);
  }, [activeTab, inspectExerciseId]);

  // Trocar de vista começa do topo (evita herdar a rolagem da tela anterior).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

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
  const handleStartRoutine = (routine: Routine, sourceDay?: number) => {
    soundManager.unlockAudio();
    setActiveSourceDay(sourceDay ?? null);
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
    setWeeklyPlan(current => {
      const next = detachRoutineFromPlan(current, id);
      saveWeeklyPlan(next);
      return next;
    });
  };

  const handleSaveRoutine = (routine: Routine) => {
    const updated = saveSingleRoutine(routine);
    setRoutines(updated);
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
    setActiveSourceDay(null);
    setActiveBackup(null);
    setSummarySession(session);
  };

  const handleExitWorkout = () => {
    setIsPlayerFullscreen(false);
    setActiveWorkoutRoutine(null);
    setActiveSourceDay(null);
    setActiveBackup(null);
  };

  const handleSaveSummarySession = async (finalSession: WorkoutSession) => {
    const updatedHistory = saveWorkoutSession(finalSession);
    setHistory(updatedHistory);
    // Garante que os PRs da sessao chegaram a loja records antes do backup automatico.
    try {
      await reconcilePersonalRecords();
    } catch (error) {
      console.warn('[PR] Reconciliacao adiada:', error);
    }
    // Cópia automática útil: é o estado logo após concluir um treino.
    createAutomaticDataBackup();
    setSummarySession(null);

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

  return (
    <div className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col justify-between">

      {/* Barra superior: marca, busca e perfil */}
      <header className="sticky top-0 z-30 bg-[var(--cf-bg)]/95 border-b border-[var(--cf-border)] px-3 sm:px-6 backdrop-blur-2xl">
        <div className="max-w-[840px] mx-auto flex items-center justify-between gap-2 min-h-[53px]">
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
              <span className="cf-display font-bold text-[0.9375rem] tracking-tight text-[var(--cf-text)] flex items-center">
                Caliste<span className="text-[var(--cf-accent)]">Flow</span>
              </span>
              <span className="hidden sm:block text-[0.75rem] text-[var(--cf-muted)] -mt-0.5 font-semibold">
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
              title="Buscar exercícios, rotinas e mobilidade"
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
        <div className="bg-[var(--cf-warn-bg)] border-b border-[var(--cf-warn)] px-4 py-2.5">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--cf-warn)] animate-pulse shrink-0" />
              <span className="text-[0.75rem] text-[var(--cf-warn)] font-semibold">
                Treino interrompido detectado ({Math.max(1, Math.round((Date.now() - activeBackup.timestamp) / 60000))} min atrás):{' '}
                <strong className="text-[var(--cf-text)]">{activeBackup.routine.title}</strong>{' '}
                {activeBackup.routine.circuit
                  ? `(Exercício ${activeBackup.exerciseIndex + 1}, Volta ${activeBackup.setIndex + 1})`
                  : `(Ex. ${activeBackup.exerciseIndex + 1}, Série ${activeBackup.setIndex + 1})`}
              </span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleResumeActiveBackup}
                className="flex-1 sm:flex-none min-h-11 px-3.5 py-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-warn)] hover:opacity-90 text-[var(--cf-accent-ink)] font-bold text-[0.75rem] transition active:scale-[0.98]"
              >
                Retomar Treino
              </button>
              <button
                onClick={handleDismissActiveBackup}
                className="min-h-11 px-3 py-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] hover:bg-[var(--cf-surface-2)] border border-[var(--cf-warn)] text-[var(--cf-warn)] font-semibold text-[0.75rem] transition"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Content View */}
      <div className="flex-1 w-full md:pl-[132px]">
      <main className="max-w-[840px] mx-auto w-full p-4 sm:p-6 pb-[calc(var(--dock-top-offset,5.5rem)+1rem)] md:pb-6">
        <Suspense fallback={<ViewFallback />}>
        {activeTab === 'home' && (
          <HomeView
            stats={stats}
            history={history}
            weeklyPlan={weeklyPlan}
            routines={routines}
            hasActiveWorkout={Boolean(activeWorkoutRoutine || activeBackup)}
            onStartRoutine={handleStartRoutine}
            onNavigateTo={tab => setActiveTab(tab)}
            onOpenMobility={(region = 'todas', tab = 'mobilidade') => {
              setMobilityRegion(region);
              setMobilityTab(tab);
              setShowMobilityModal(true);
            }}
          />
        )}

        {activeTab === 'treinos' && (
          <TreinosHubView
            history={history}
            onOpen={tab => setActiveTab(tab)}
            onOpenMobility={() => {
              setMobilityRegion('todas');
              setMobilityTab('mobilidade');
              setShowMobilityModal(true);
            }}
          />
        )}

        {activeTab === 'fisico' && (
          <PhysiqueView
            history={history}
            weeklyPlan={weeklyPlan}
            onGoHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'perfil' && (
          <ProfileView
            workoutCount={history.length}
            routines={routines}
            weeklyPlan={weeklyPlan}
            onOpenSafety={() => setIsSafeExecutionOpen(true)}
            onOpenTimer={() => setShowIntervalTimer(true)}
          />
        )}

        {activeTab === 'routines' && (
          <RoutineListView
            routines={routines}
            weeklyPlan={weeklyPlan}
            history={history}
            onStartRoutine={handleStartRoutine}
            onEditRoutine={handleEditRoutine}
            onDuplicateRoutine={handleDuplicateRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onCreateNewRoutine={handleCreateNewRoutine}
            onOpenWeek={() => setActiveTab('planner')}
          />
        )}

        {activeTab === 'planner' && (
          <WeeklyPlannerView
            plan={weeklyPlan}
            routines={routines}
            history={history}
            onUpdatePlan={handleUpdateWeeklyPlan}
            onOpenRoutines={() => setActiveTab('routines')}
          />
        )}

        {activeTab === 'exercises' && (
          <PersonalExercisesView
            history={history}
            onBackToToday={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            history={history}
            routines={routines}
            weeklyPlan={weeklyPlan}
            onSaveRoutine={handleSaveRoutine}
            onDeleteSession={handleDeleteHistorySession}
            onNavigateToRoutines={() => setActiveTab('routines')}
            onImportBackup={handleImportBackup}
          />
        )}
        </Suspense>
      </main>
      </div>

      {/* Active Workout Fullscreen Mode */}
      {activeWorkoutRoutine && isPlayerFullscreen && (
        <Suspense fallback={<ViewFallback />}>
          {activeWorkoutRoutine.circuit ? (
            <CircuitPlayer
              routine={activeWorkoutRoutine}
              sourceDay={activeSourceDay ?? undefined}
              onFinishWorkout={handleWorkoutFinished}
              onExitWorkout={handleExitWorkout}
              initialBackup={activeBackup}
            />
          ) : (
            <WorkoutPlayer
              routine={activeWorkoutRoutine}
              sourceDay={activeSourceDay ?? undefined}
              onFinishWorkout={handleWorkoutFinished}
              onExitWorkout={handleExitWorkout}
              initialBackup={activeBackup}
            />
          )}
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

      {/* Health & Safety Disclaimer Modal (First Run) */}
      <HealthDisclaimerModal
        isOpen={isDisclaimerOpen}
        onAccept={handleAcceptDisclaimer}
      />

      {/* General safety guidance modal */}
      <SafeExecutionModal
        isOpen={isSafeExecutionOpen}
        onClose={() => setIsSafeExecutionOpen(false)}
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
          onSelectMobility={() => {
            setMobilityRegion('todas');
            setMobilityTab('mobilidade');
            setShowMobilityModal(true);
          }}
        />
      )}

      {showMobilityModal && (
        <MobilityModal
          isOpen={showMobilityModal}
          initialTab={mobilityTab}
          initialRegion={mobilityRegion}
          onClose={() => setShowMobilityModal(false)}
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
