import { useState, useEffect, useRef, useMemo } from 'react';
import type { Routine, WorkoutSession, WorkoutExerciseRecord, MuscleGroup, ActiveWorkoutBackup, Exercise, PersonalRecord } from '../../types';
import { EXERCISES_DATABASE, getExerciseById } from '../../data/exercisesData';
import { soundManager } from '../../utils/audio';
import { getAppSettings, saveAppSettings, SETTINGS_CHANGED_EVENT, type AppSettings } from '../../utils/appSettings';
import { saveActiveWorkoutBackup, clearActiveWorkoutBackup, checkAndRecordPR, getWorkoutHistory } from '../../utils/storage';
import { speechVoice, isUnilateralExercise } from '../../utils/speechVoice';
import { ExercisePostureVisual } from '../visuals/ExercisePostureVisual';
import { ExerciseMedia } from '../visuals/figure/ExerciseMedia';
import { MuscleMap } from '../visuals/MuscleMap';
import { CadenceMetronome } from './CadenceMetronome';
import { ExerciseVideoPlayer } from './ExerciseVideoPlayer';
import { QuickProgressionReference } from '../exercises/QuickProgressionReference';
import { WarmupChecklistModal } from './WarmupChecklistModal';
import { BiomechanicMirrorModal } from './BiomechanicMirrorModal';
import { DailyContextCheckinModal } from './DailyContextCheckinModal';
import { checkAutomaticRegression, type RegressionSuggestion } from '../../utils/regressionEngine';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { dispatchLocalNotification } from '../../utils/platform';
import {
  Play,
  Pause,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  Plus,
  Minus,
  HelpCircle,
  Flame,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Sun,
  Maximize2,
  Minimize2,
  ArrowUpDown,
  BellRing,
  Eye,
  EyeOff,
  Camera,
  LayoutList,
  SlidersHorizontal,
} from 'lucide-react';

interface WorkoutPlayerProps {
  routine: Routine;
  onFinishWorkout: (session: WorkoutSession) => void;
  onExitWorkout: (keepBackup?: boolean) => void;
  initialBackup?: ActiveWorkoutBackup | null;
}

export const WorkoutPlayer: React.FC<WorkoutPlayerProps> = ({
  routine,
  onFinishWorkout,
  onExitWorkout,
  initialBackup,
}) => {
  useBodyScrollLock(true);

  // Navigation & Step State (supports restoring from active backup)
  const [exerciseIndex, setExerciseIndex] = useState<number>(initialBackup?.exerciseIndex || 0);
  const [setIndex, setSetIndex] = useState<number>(initialBackup?.setIndex || 0);
  const [phase, setPhase] = useState<'exercise' | 'rest'>(initialBackup?.phase || 'exercise');

  // Timers & Pause timestamp tracking (100% resiliente a descarte/suspensão de abas)
  const [totalElapsedSeconds, setTotalElapsedSeconds] = useState<number>(initialBackup?.totalElapsedSeconds || 0);
  const [isWorkoutPaused, setIsWorkoutPaused] = useState<boolean>(initialBackup?.isWorkoutPaused || false);
  const [pausedAtTimestamp, setPausedAtTimestamp] = useState<number | null>(initialBackup?.pausedAtTimestamp || null);
  const [totalPausedDurationMs, setTotalPausedDurationMs] = useState<number>(initialBackup?.totalPausedDurationMs || 0);

  // Rest Timer State
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(() => {
    if (initialBackup?.phase === 'rest' && initialBackup.restTargetTimestamp) {
      return Math.max(0, Math.ceil((initialBackup.restTargetTimestamp - Date.now()) / 1000));
    }
    return 60;
  });
  const [restInitialSeconds, setRestInitialSeconds] = useState<number>(60);
  const [restTargetTimestamp, setRestTargetTimestamp] = useState<number | null>(() => {
    if (initialBackup?.phase === 'rest' && initialBackup.restTargetTimestamp && initialBackup.restTargetTimestamp > Date.now()) {
      return initialBackup.restTargetTimestamp;
    }
    return null;
  });
  const [isRestTimerRunning, setIsRestTimerRunning] = useState<boolean>(true);
  const [showRestDoneAlert, setShowRestDoneAlert] = useState<boolean>(false);

  // Isometric Exercise Timer State (Timestamp-based)
  const [isometricTimerRunning, setIsometricTimerRunning] = useState<boolean>(false);
  const [isometricTargetTimestamp, setIsometricTargetTimestamp] = useState<number | null>(null);
  const [isometricSecondsLeft, setIsometricSecondsLeft] = useState<number>(initialBackup?.isometricSecondsLeft || 30);
  const [isometricInitialSeconds, setIsometricInitialSeconds] = useState<number>(initialBackup?.isometricSecondsLeft || 30);
  const [overrideExecutionType, setOverrideExecutionType] = useState<'reps' | 'isometric' | null>(null);

  // D3: Contagem preparatória de 5 segundos para isometria
  const [countdown5s, setCountdown5s] = useState<number | null>(null);

  // Acessibilidade: Anunciador por marcos para leitores de tela sem sobrecarregar a cada segundo
  const [a11yAnnounce, setA11yAnnounce] = useState<string>('');

  // D5: Modo Foco (distraction-free) e Modo Outdoor (Alto Contraste para Luz Solar Direta)
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isCompactView, setIsCompactView] = useState<boolean>(false);
  const [showMirrorModal, setShowMirrorModal] = useState<boolean>(false);
  const [showCheckinModal, setShowCheckinModal] = useState<boolean>(false);
  const [isOutdoorMode, setIsOutdoorMode] = useState<boolean>(() => getAppSettings().outdoorMode);

  // 1.4 Screen Wake Lock State & Sentinel Ref
  type WakeLockStatus = 'idle' | 'active' | 'paused' | 'disabled' | 'unsupported' | 'denied';
  const [wakeLockStatus, setWakeLockStatus] = useState<WakeLockStatus>(() => {
    const settings = getAppSettings();
    if (!settings.wakeLockEnabled) return 'disabled';
    if (typeof navigator !== 'undefined' && !('wakeLock' in navigator)) return 'unsupported';
    return 'idle';
  });
  const [showWakeLockFallbackTip, setShowWakeLockFallbackTip] = useState<boolean>(false);
  const wakeLockSentinelRef = useRef<{
    release: () => Promise<void>;
    addEventListener?: (type: string, cb: () => void) => void;
  } | null>(null);
  const activeBackupSnapshotRef = useRef<ActiveWorkoutBackup | null>(null);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));

  // Voice narration & audio coach state
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => getAppSettings().voiceEnabled);
  const [speechSpeed, setSpeechSpeed] = useState<number>(() => speechVoice.getSpeed());

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    soundManager.triggerHaptic([20]);
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
      }
    } catch (err) {
      console.warn('Fullscreen toggle not permitted:', err);
    }
  };

  // D11: Lista de novos Recordes Pessoais (PRs) batidos durante a sessão
  const [sessionPRs, setSessionPRs] = useState<PersonalRecord[]>([]);

  // App Settings reativos durante o treino (Mão Esquerda, Unidade/Passo de Carga, Multi-Sensório)
  const [appSettings, setAppSettings] = useState<AppSettings>(() => getAppSettings());

  useEffect(() => {
    const syncSettings = () => {
      const s = getAppSettings();
      setAppSettings(s);
      soundManager.enabled = s.soundEnabled;
      soundManager.hapticsEnabled = s.vibrateEnabled;
      setVoiceEnabled(s.voiceEnabled);
      setIsOutdoorMode(s.outdoorMode);
    };
    syncSettings();
    window.addEventListener(SETTINGS_CHANGED_EVENT, syncSettings);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, syncSettings);
  }, []);

  const leftHandMode = appSettings.leftHandMode;
  const weightUnit = appSettings.weightUnit || 'kg';
  const weightStep = appSettings.weightStep || 1;
  const vibrateEnabled = appSettings.vibrateEnabled !== false;
  const visualFlashEnabled = appSettings.visualFlashEnabled !== false;

  // Alerta visual pulsante para contagem final / conclusão (audível ao sol ou modo mudo)
  const [visualAlertPulse, setVisualAlertPulse] = useState<{ label: string; kind: 'tick' | 'done' } | null>(null);
  const [showAudioPlatformTip, setShowAudioPlatformTip] = useState<boolean>(false);

  const triggerVisualFlash = (label: string, kind: 'tick' | 'done') => {
    if (!getAppSettings().visualFlashEnabled) return;
    setVisualAlertPulse({ label, kind });
    setTimeout(() => setVisualAlertPulse(null), kind === 'done' ? 1400 : 750);
  };

  // Current set reps & load adjustment
  const [currentReps, setCurrentReps] = useState<number>(10);
  const [currentWeightKg, setCurrentWeightKg] = useState<number>(initialBackup?.currentWeightKg || 0);

  // Audio / Sound toggle
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getAppSettings().soundEnabled);

  // Active routine state supporting dynamic in-workout adaptation without session interruption
  const [activeRoutine, setActiveRoutine] = useState<Routine>(routine);

  // Posture modal drawer
  const [showPostureDrawer, setShowPostureDrawer] = useState<boolean>(false);

  // Escada rápida de progressões e regressões
  const [showProgressionDrawer, setShowProgressionDrawer] = useState<boolean>(false);

  // Adaptation / Regression drawer
  const [showAdaptationModal, setShowAdaptationModal] = useState<boolean>(false);

  // Quick notice banner
  const [quickNotice, setQuickNotice] = useState<string | null>(null);

  // Unlocked progressions to recommend
  const [unlockedProgressions, setUnlockedProgressions] = useState<Array<{ from: string; to: string; toName: string }>>([]);

  // Set comfort / effort feedback
  const [lastSetFeedback, setLastSetFeedback] = useState<'facil' | 'ideal' | 'dificil' | 'dor' | null>(null);
  const [currentRir, setCurrentRir] = useState<number | null>(null);

  // Confirm exit dialog
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  // Item 15: Aquecimento articular pré-treino 3min (obrigatório por padrão se não restaurando backup)
  const [showWarmupModal, setShowWarmupModal] = useState<boolean>(
    () => !initialBackup && getAppSettings().mandatoryWarmupEnabled !== false
  );

  // Item 16: Lista de IDs de regressões descartadas pelo usuário nesta sessão
  const [dismissedRegressionIds, setDismissedRegressionIds] = useState<string[]>([]);

  // Completed records tracking (restores from backup if available)
  const [sessionStartTime] = useState<string>(initialBackup?.sessionStartTime || new Date().toISOString());
  const [completedRecords, setCompletedRecords] = useState<WorkoutExerciseRecord[]>(() => {
    if (initialBackup?.completedRecords && initialBackup.completedRecords.length > 0) {
      return initialBackup.completedRecords;
    }
    return routine.exercises.map(re => {
      const ex = getExerciseById(re.exerciseId) || EXERCISES_DATABASE.find(e => e.id === re.exerciseId);
      return {
        exerciseId: re.exerciseId,
        exerciseName: ex ? ex.name : re.exerciseId,
        completed: false,
        sets: Array.from({ length: re.sets }, (_, i) => ({
          setNumber: i + 1,
          completed: false,
          completedReps: re.targetReps || 0,
          completedSeconds: re.targetHoldSeconds || 0,
        })),
      };
    });
  });

  const currentRoutineExercise = activeRoutine.exercises[exerciseIndex];
  const currentExerciseData = getExerciseById(currentRoutineExercise.exerciseId) || EXERCISES_DATABASE.find(e => e.id === currentRoutineExercise.exerciseId);
  const activeExecutionType = overrideExecutionType || (currentExerciseData?.type === 'isometric' ? 'isometric' : 'reps');
  const isIsometric = activeExecutionType === 'isometric';

  // Item 16: Sugestão automática de regressão se a meta foi perdida em 2 sessões seguidas
  const regressionSuggestion: RegressionSuggestion | null = useMemo(() => {
    if (!currentExerciseData || dismissedRegressionIds.includes(currentExerciseData.id)) {
      return null;
    }
    const history = getWorkoutHistory();
    return checkAutomaticRegression(
      currentExerciseData.id,
      history,
      currentRoutineExercise?.targetReps,
      currentRoutineExercise?.targetHoldSeconds
    );
  }, [currentExerciseData, currentRoutineExercise, dismissedRegressionIds]);

  // Última carga registrada no histórico para sugerir em 1 toque
  const lastRecordedWeightKg = useMemo(() => {
    if (!currentExerciseData?.id) return null;
    try {
      const history = getWorkoutHistory();
      for (const session of history) {
        const matchEx = session.exercises.find(ex => ex.exerciseId === currentExerciseData.id);
        if (matchEx) {
          const withWeight = [...matchEx.sets].reverse().find(s => typeof s.weightKg === 'number' && s.weightKg > 0);
          if (withWeight?.weightKg) return withWeight.weightKg;
        }
      }
    } catch {
      return null;
    }
    return null;
  }, [currentExerciseData?.id]);

  // Dynamic on-the-fly exercise adaptation
  const handleSwapCurrentExercise = (newEx: Exercise) => {
    soundManager.triggerHaptic([30]);
    setActiveRoutine(prev => {
      const nextExs = [...prev.exercises];
      nextExs[exerciseIndex] = {
        ...nextExs[exerciseIndex],
        exerciseId: newEx.id,
        notes: `Adaptado durante treino: ${newEx.name}`,
        targetReps: newEx.defaultReps || nextExs[exerciseIndex].targetReps,
        targetHoldSeconds: newEx.defaultHoldSeconds || nextExs[exerciseIndex].targetHoldSeconds,
      };
      return { ...prev, exercises: nextExs };
    });

    setCompletedRecords(prev => {
      const copy = [...prev];
      if (copy[exerciseIndex]) {
        copy[exerciseIndex].exerciseId = newEx.id;
        copy[exerciseIndex].exerciseName = newEx.name;
      }
      return copy;
    });

    if (newEx.type === 'isometric') {
      const sec = newEx.defaultHoldSeconds || 30;
      setIsometricSecondsLeft(sec);
      setIsometricInitialSeconds(sec);
      setIsometricTimerRunning(false);
      setIsometricTargetTimestamp(null);
    } else {
      setCurrentReps(newEx.defaultReps || 10);
    }

    setShowAdaptationModal(false);
    setLastSetFeedback(null);
    setQuickNotice(`Exercício adaptado com sucesso para: ${newEx.name}`);
    setTimeout(() => setQuickNotice(null), 4000);
  };

  // Advance to next set or exercise after rest
  const advanceToNextSetOrExercise = () => {
    setRestTargetTimestamp(null);
    setShowRestDoneAlert(false);
    setIsRestTimerRunning(true);
    setOverrideExecutionType(null);
    setCurrentRir(null);
    setLastSetFeedback(null);
    if (setIndex < currentRoutineExercise.sets - 1) {
      // Next set in current exercise
      setSetIndex(prev => prev + 1);
      setPhase('exercise');
    } else if (exerciseIndex < activeRoutine.exercises.length - 1) {
      // Next exercise
      setExerciseIndex(prev => prev + 1);
      setSetIndex(0);
      setPhase('exercise');
    } else {
      // All exercises finished!
      handleTriggerFinish();
    }
  };

  // Item 17: Registro opcional de RIR (Repetições na Reserva) para calibragem de esforço
  const handleSelectRir = (rirValue: number) => {
    soundManager.triggerHaptic([20]);
    setCurrentRir(rirValue);
    setCompletedRecords(prev => {
      const copy = [...prev];
      if (copy[exerciseIndex] && copy[exerciseIndex].sets[setIndex]) {
        copy[exerciseIndex].sets[setIndex] = {
          ...copy[exerciseIndex].sets[setIndex],
          rir: rirValue,
        };
      }
      return copy;
    });
  };

  // Record set with load
  const recordCurrentSet = (reps?: number, seconds?: number, weightKg?: number) => {
    setCompletedRecords(prev => {
      const copy = [...prev];
      if (copy[exerciseIndex] && copy[exerciseIndex].sets[setIndex]) {
        copy[exerciseIndex].sets[setIndex] = {
          setNumber: setIndex + 1,
          completed: true,
          completedReps: reps,
          completedSeconds: seconds,
          weightKg: weightKg || undefined,
        };
        const allSetsCompleted = copy[exerciseIndex].sets.every(s => s.completed);
        copy[exerciseIndex].completed = allSetsCompleted;
      }
      return copy;
    });
  };

  // Complete Reps Set
  const handleCompleteRepsSet = () => {
    recordCurrentSet(currentReps, undefined, currentWeightKg);

    // D11: Registro de Recorde Pessoal (PR) de Repetições (apenas treino principal)
    const isMainPhase = !currentExerciseData || (currentExerciseData.fase !== 'aquecimento' && currentExerciseData.fase !== 'alongamento');
    if (isMainPhase && currentReps > 0 && currentExerciseData) {
      const { isNewPR, record } = checkAndRecordPR(
        currentExerciseData.id,
        currentExerciseData.name,
        currentReps,
        'reps'
      );
      if (isNewPR) {
        soundManager.playSuccessChime();
        setSessionPRs(prev => [...prev.filter(p => !(p.exerciseId === currentExerciseData.id && p.type === 'reps')), record]);
        setQuickNotice(`🔥 NOVO RECORDE PESSOAL: ${record.value} reps em ${currentExerciseData.name}!`);
        setTimeout(() => setQuickNotice(null), 5000);
      }
      if (currentWeightKg > 0) {
        const weightRes = checkAndRecordPR(
          currentExerciseData.id,
          currentExerciseData.name,
          currentWeightKg,
          'weight_kg'
        );
        if (weightRes.isNewPR) {
          soundManager.playSuccessChime();
          setSessionPRs(prev => [
            ...prev.filter(p => !(p.exerciseId === currentExerciseData.id && p.type === 'weight_kg')),
            weightRes.record,
          ]);
          setQuickNotice(`🏋️ RECORDE DE CARGA: +${weightRes.record.value}kg em ${currentExerciseData.name}!`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    const isLastSet = setIndex >= currentRoutineExercise.sets - 1;
    const isLastExercise = exerciseIndex >= activeRoutine.exercises.length - 1;

    // Check advancement criterion celebration on completing exercise sets
    if (isLastSet && currentExerciseData?.progressoes && currentExerciseData.progressoes.length > 0) {
      const targetReps = currentRoutineExercise.targetReps || currentExerciseData.defaultReps || 10;
      if (currentReps >= targetReps) {
        const nextProgId = currentExerciseData.progressoes[0];
        const nextProgEx = getExerciseById(nextProgId);
        if (nextProgEx) {
          setUnlockedProgressions(prev => {
            if (prev.some(p => p.to === nextProgId)) return prev;
            return [...prev, { from: currentExerciseData.name, to: nextProgId, toName: nextProgEx.name }];
          });
          setQuickNotice(`🎉 Meta atingida em ${currentExerciseData.name}! Próxima progressão sugerida: ${nextProgEx.name}`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    if (isLastSet && isLastExercise) {
      soundManager.playSuccessChime();
      handleTriggerFinish();
      return;
    }

    const restTime = currentRoutineExercise.restSeconds || 60;
    setRestInitialSeconds(restTime);
    setRestSecondsLeft(restTime);
    setRestTargetTimestamp(Date.now() + restTime * 1000);
    setPhase('rest');
    soundManager.playCountdownBeep();
    const nextExercise = (setIndex < currentRoutineExercise.sets - 1)
      ? currentExerciseData?.name
      : (activeRoutine.exercises[exerciseIndex + 1] ? (getExerciseById(activeRoutine.exercises[exerciseIndex + 1].exerciseId)?.name || 'próximo exercício') : undefined);
    speechVoice.speakRestStart(restTime, nextExercise);
  };

  // Complete Isometric Set
  const handleCompleteIsometricSet = () => {
    setIsometricTimerRunning(false);
    setIsometricTargetTimestamp(null);
    setCountdown5s(null);
    const elapsedOrCompleted = isometricInitialSeconds - Math.max(0, isometricSecondsLeft);
    const completedSec = elapsedOrCompleted || isometricInitialSeconds;
    recordCurrentSet(undefined, completedSec, currentWeightKg);

    // D3 & D11: Registro de Recorde Pessoal (PR) de Isometria (apenas treino principal)
    const isMainPhase = !currentExerciseData || (currentExerciseData.fase !== 'aquecimento' && currentExerciseData.fase !== 'alongamento');
    if (isMainPhase && currentExerciseData && completedSec > 0) {
      const { isNewPR, record } = checkAndRecordPR(
        currentExerciseData.id,
        currentExerciseData.name,
        completedSec,
        'isometric_seconds'
      );
      if (isNewPR) {
        soundManager.playSuccessChime();
        setSessionPRs(prev => [...prev.filter(p => !(p.exerciseId === currentExerciseData.id && p.type === 'isometric_seconds')), record]);
        setQuickNotice(`🔥 NOVO RECORDE DE ISOMETRIA: ${record.value}s em ${currentExerciseData.name}!`);
        setTimeout(() => setQuickNotice(null), 5000);
      }
      if (currentWeightKg > 0) {
        const weightRes = checkAndRecordPR(
          currentExerciseData.id,
          currentExerciseData.name,
          currentWeightKg,
          'weight_kg'
        );
        if (weightRes.isNewPR) {
          soundManager.playSuccessChime();
          setSessionPRs(prev => [
            ...prev.filter(p => !(p.exerciseId === currentExerciseData.id && p.type === 'weight_kg')),
            weightRes.record,
          ]);
          setQuickNotice(`🏋️ RECORDE DE CARGA: +${weightRes.record.value}kg em ${currentExerciseData.name}!`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    const isLastSet = setIndex >= currentRoutineExercise.sets - 1;
    const isLastExercise = exerciseIndex >= activeRoutine.exercises.length - 1;

    // Check advancement criterion for isometric
    if (isLastSet && currentExerciseData?.progressoes && currentExerciseData.progressoes.length > 0) {
      const targetSec = currentRoutineExercise.targetHoldSeconds || currentExerciseData.defaultHoldSeconds || 20;
      if (completedSec >= targetSec) {
        const nextProgId = currentExerciseData.progressoes[0];
        const nextProgEx = getExerciseById(nextProgId);
        if (nextProgEx) {
          setUnlockedProgressions(prev => {
            if (prev.some(p => p.to === nextProgId)) return prev;
            return [...prev, { from: currentExerciseData.name, to: nextProgId, toName: nextProgEx.name }];
          });
          setQuickNotice(`🎉 Meta atingida em ${currentExerciseData.name}! Próxima progressão: ${nextProgEx.name}`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    if (isLastSet && isLastExercise) {
      soundManager.playSuccessChime();
      handleTriggerFinish();
      return;
    }

    const restTime = currentRoutineExercise.restSeconds || 60;
    setRestInitialSeconds(restTime);
    setRestSecondsLeft(restTime);
    setRestTargetTimestamp(Date.now() + restTime * 1000);
    setPhase('rest');
    soundManager.playCountdownBeep();
    const nextExercise = (setIndex < currentRoutineExercise.sets - 1)
      ? currentExerciseData?.name
      : (activeRoutine.exercises[exerciseIndex + 1] ? (getExerciseById(activeRoutine.exercises[exerciseIndex + 1].exerciseId)?.name || 'próximo exercício') : undefined);
    speechVoice.speakRestStart(restTime, nextExercise);
  };

  // Workout pause toggle with pause-duration accumulation
  const toggleWorkoutPause = () => {
    soundManager.triggerHaptic([30]);
    if (!isWorkoutPaused) {
      setIsWorkoutPaused(true);
      setPausedAtTimestamp(Date.now());
      if (restTargetTimestamp) {
        setRestSecondsLeft(Math.max(0, Math.ceil((restTargetTimestamp - Date.now()) / 1000)));
        setRestTargetTimestamp(null);
      }
      if (isometricTargetTimestamp) {
        setIsometricSecondsLeft(Math.max(0, Math.ceil((isometricTargetTimestamp - Date.now()) / 1000)));
        setIsometricTargetTimestamp(null);
      }
    } else {
      setIsWorkoutPaused(false);
      if (pausedAtTimestamp) {
        setTotalPausedDurationMs(prev => prev + (Date.now() - pausedAtTimestamp));
        setPausedAtTimestamp(null);
      }
      if (phase === 'rest') {
        setRestTargetTimestamp(Date.now() + restSecondsLeft * 1000);
      }
      if (phase === 'exercise' && isIsometric && isometricTimerRunning) {
        setIsometricTargetTimestamp(Date.now() + isometricSecondsLeft * 1000);
      }
    }
  };

  // D3: Isometric timer controls com contagem preparatória de 5 segundos
  const toggleIsometricTimer = () => {
    soundManager.triggerHaptic([30]);
    if (countdown5s !== null) {
      // Cancelar contagem preparatória se tocar novamente
      setCountdown5s(null);
      return;
    }

    if (!isometricTimerRunning) {
      // Disparar contagem preparatória de 5s para posicionamento
      setCountdown5s(5);
      soundManager.playCountdownBeep();
      speechVoice.speak('Prepare-se: 5');
    } else {
      if (isometricTargetTimestamp) {
        setIsometricSecondsLeft(Math.max(0, Math.ceil((isometricTargetTimestamp - Date.now()) / 1000)));
      }
      setIsometricTargetTimestamp(null);
      setIsometricTimerRunning(false);
    }
  };

  const resetIsometricTimer = () => {
    soundManager.triggerHaptic([20]);
    setCountdown5s(null);
    setIsometricTimerRunning(false);
    setIsometricTargetTimestamp(null);
    setIsometricSecondsLeft(isometricInitialSeconds);
  };

  // D3: Efeito do contador preparatório de 5s
  useEffect(() => {
    if (countdown5s === null) return;

    if (countdown5s <= 1) {
      const timer = setTimeout(() => {
        soundManager.playStartBeep();
        speechVoice.speak('Segure!');
        setCountdown5s(null);
        setIsometricTargetTimestamp(Date.now() + isometricSecondsLeft * 1000);
        setIsometricTimerRunning(true);
      }, 1000);
      return () => clearTimeout(timer);
    }

    const timer = setTimeout(() => {
      soundManager.playCountdownBeep();
      const next = countdown5s - 1;
      setCountdown5s(next);
      speechVoice.speak(String(next));
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown5s, isometricSecondsLeft]);

  // Mantém o snapshot mais recente em ref para salvar sem recriar listeners a cada segundo
  activeBackupSnapshotRef.current = {
    routine,
    exerciseIndex,
    setIndex,
    phase,
    totalElapsedSeconds,
    completedRecords,
    sessionStartTime,
    timestamp: Date.now(),
    restTargetTimestamp,
    isometricSecondsLeft,
    isWorkoutPaused,
    pausedAtTimestamp,
    totalPausedDurationMs,
    currentWeightKg,
  };

  // 1.4 Screen Wake Lock dedicado: ativa ao iniciar/retomar, libera ao pausar/sair, reativa ao voltar à aba
  useEffect(() => {
    let cancelled = false;

    const releaseLock = async () => {
      if (wakeLockSentinelRef.current) {
        try {
          await wakeLockSentinelRef.current.release();
        } catch {
          // Ignore release failures on backgrounded tabs
        }
        wakeLockSentinelRef.current = null;
      }
    };

    const requestLock = async () => {
      const settings = getAppSettings();
      if (!settings.wakeLockEnabled) {
        await releaseLock();
        if (!cancelled) setWakeLockStatus('disabled');
        return;
      }

      if (isWorkoutPaused) {
        await releaseLock();
        if (!cancelled) setWakeLockStatus('paused');
        return;
      }

      if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
        if (!cancelled) {
          setWakeLockStatus('unsupported');
          setShowWakeLockFallbackTip(true);
        }
        return;
      }

      if (document.visibilityState !== 'visible') return;

      try {
        const sentinel = await (navigator as unknown as {
          wakeLock: {
            request: (type: 'screen') => Promise<{
              release: () => Promise<void>;
              addEventListener?: (type: string, cb: () => void) => void;
            }>;
          };
        }).wakeLock.request('screen');

        if (cancelled || isWorkoutPaused) {
          sentinel.release().catch(() => {});
          return;
        }

        wakeLockSentinelRef.current = sentinel;
        setWakeLockStatus('active');
        setShowWakeLockFallbackTip(false);

        sentinel.addEventListener?.('release', () => {
          if (wakeLockSentinelRef.current === sentinel) {
            wakeLockSentinelRef.current = null;
          }
          if (!cancelled && !isWorkoutPaused && document.visibilityState === 'visible') {
            // Re-aquisição ativa do Wake Lock sob split-screen ou economia de bateria
            requestLock();
          } else if (!cancelled && document.visibilityState === 'visible') {
            setWakeLockStatus((prev) => (prev === 'paused' || prev === 'disabled' ? prev : 'paused'));
          }
        });
      } catch {
        if (!cancelled) {
          setWakeLockStatus('denied');
          setShowWakeLockFallbackTip(true);
        }
      }
    };

    requestLock();

    const onVisibilityWakeLock = () => {
      if (document.visibilityState === 'visible') {
        requestLock();
      } else {
        releaseLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityWakeLock);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityWakeLock);
      releaseLock();
    };
  }, [isWorkoutPaused]);

  // Lock-screen timer catchup & background crash-recovery snapshot
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        // 1. Re-sync elapsed workout time accurately from timestamps
        if (!isWorkoutPaused) {
          const sessionStartMs = new Date(sessionStartTime).getTime();
          const now = Date.now();
          const currentPaused = pausedAtTimestamp ? now - pausedAtTimestamp : 0;
          const actualElapsed = Math.max(
            0,
            Math.floor((now - sessionStartMs - totalPausedDurationMs - currentPaused) / 1000)
          );
          setTotalElapsedSeconds(actualElapsed);
        }

        // 2. Re-check rest timer if screen was locked
        if (phase === 'rest' && !isWorkoutPaused && restTargetTimestamp) {
          const remaining = Math.max(0, Math.ceil((restTargetTimestamp - Date.now()) / 1000));
          setRestSecondsLeft(remaining);
          if (remaining <= 0) {
            soundManager.playSuccessChime();
            setRestTargetTimestamp(null);
            advanceToNextSetOrExercise();
          }
        }

        // 3. Re-check isometric timer if screen was locked
        if (phase === 'exercise' && isIsometric && isometricTimerRunning && isometricTargetTimestamp) {
          const remaining = Math.max(0, Math.ceil((isometricTargetTimestamp - Date.now()) / 1000));
          setIsometricSecondsLeft(remaining);
          if (remaining <= 0) {
            soundManager.playSuccessChime();
            setIsometricTimerRunning(false);
            setIsometricTargetTimestamp(null);
            handleCompleteIsometricSet();
          }
        }
      } else if (document.visibilityState === 'hidden' && activeBackupSnapshotRef.current) {
        saveActiveWorkoutBackup({ ...activeBackupSnapshotRef.current, timestamp: Date.now() });
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeBackupSnapshotRef.current) {
        saveActiveWorkoutBackup({ ...activeBackupSnapshotRef.current, timestamp: Date.now() });
      }
      e.preventDefault();
      e.returnValue = '';
    };

    const handlePopState = () => {
      setShowExitConfirm(true);
      window.history.pushState({ inWorkout: true }, '');
    };

    if (typeof window !== 'undefined') {
      window.history.pushState({ inWorkout: true }, '');
      window.addEventListener('popstate', handlePopState);
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (typeof window !== 'undefined') {
        window.removeEventListener('popstate', handlePopState);
      }
    };
  }, [
    isWorkoutPaused,
    sessionStartTime,
    pausedAtTimestamp,
    totalPausedDurationMs,
    phase,
    restTargetTimestamp,
    isIsometric,
    isometricTimerRunning,
    isometricTargetTimestamp,
  ]);

  // Sync state when exercise changes
  useEffect(() => {
    if (!currentRoutineExercise) return;
    if (isIsometric) {
      const targetSec = currentRoutineExercise.targetHoldSeconds || 30;
      setIsometricSecondsLeft(targetSec);
      setIsometricInitialSeconds(targetSec);
      setIsometricTimerRunning(false);
      setIsometricTargetTimestamp(null);
    } else {
      setCurrentReps(currentRoutineExercise.targetReps || 10);
    }
    setPhase('exercise');
  }, [exerciseIndex, setIndex]);

  // Overall Workout Elapsed Timer (Calculado por timestamp real: Date.now() - sessionStartTime - pausas)
  useEffect(() => {
    if (isWorkoutPaused) return;
    const startMs = new Date(sessionStartTime).getTime();

    const updateElapsed = () => {
      const now = Date.now();
      const currentPaused = pausedAtTimestamp ? now - pausedAtTimestamp : 0;
      const actualElapsed = Math.max(
        0,
        Math.floor((now - startMs - totalPausedDurationMs - currentPaused) / 1000)
      );
      setTotalElapsedSeconds(actualElapsed);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 500);
    return () => clearInterval(interval);
  }, [isWorkoutPaused, sessionStartTime, totalPausedDurationMs, pausedAtTimestamp]);

  // Active workout snapshot for crash/tab-close recovery
  useEffect(() => {
    saveActiveWorkoutBackup({
      routine,
      exerciseIndex,
      setIndex,
      phase,
      totalElapsedSeconds,
      completedRecords,
      sessionStartTime,
      timestamp: Date.now(),
      restTargetTimestamp,
      isometricSecondsLeft,
      isWorkoutPaused,
      pausedAtTimestamp,
      totalPausedDurationMs,
      currentWeightKg,
    });
  }, [
    routine,
    exerciseIndex,
    setIndex,
    phase,
    isWorkoutPaused,
    completedRecords,
    sessionStartTime,
    restTargetTimestamp,
    isometricSecondsLeft,
    pausedAtTimestamp,
    totalPausedDurationMs,
    currentWeightKg,
  ]);

  const lastRestAlertSecondRef = useRef<number | null>(null);
  const lastIsoAlertSecondRef = useRef<number | null>(null);
  const hasAnnouncedHalfwayRef = useRef<boolean>(false);

  // Rest Countdown Timer (Timestamp-based, resilient to background screen lock)
  useEffect(() => {
    if (phase !== 'rest' || isWorkoutPaused || !restTargetTimestamp) {
      lastRestAlertSecondRef.current = null;
      return;
    }

    const checkRestTime = () => {
      const remaining = Math.max(0, Math.ceil((restTargetTimestamp - Date.now()) / 1000));
      setRestSecondsLeft(remaining);

      if (remaining <= 0) {
        soundManager.playSuccessChime();
        soundManager.triggerHaptic([200, 100, 200, 100, 400]);
        triggerVisualFlash('DESCANSO CONCLUÍDO!', 'done');
        speechVoice.speak('Descanso concluído! Prepare-se para a próxima série.');
        setA11yAnnounce('Descanso concluído! Prepare-se para a próxima série.');

        // Item 10: Notificação local best-effort ao término do descanso
        const nextExerciseName = routine.exercises[exerciseIndex]?.exerciseId
          ? (getExerciseById(routine.exercises[exerciseIndex].exerciseId)?.name || 'Próxima série')
          : 'Próxima série';
        dispatchLocalNotification('Descanso Concluído! 💪', {
          body: `Hora de retomar: ${nextExerciseName}`,
          tag: 'calisteflow-rest-done',
        }).catch(() => {});

        setRestTargetTimestamp(null);
        setShowRestDoneAlert(true);
        setIsRestTimerRunning(false);
        lastRestAlertSecondRef.current = null;
        return;
      }

      if (remaining === 30 && lastRestAlertSecondRef.current !== 30) {
        lastRestAlertSecondRef.current = 30;
        setA11yAnnounce('Restam 30 segundos de descanso');
      } else if (remaining === 10 && lastRestAlertSecondRef.current !== 10) {
        lastRestAlertSecondRef.current = 10;
        setA11yAnnounce('Restam 10 segundos de descanso');
      } else if (remaining <= 3 && remaining > 0 && lastRestAlertSecondRef.current !== remaining) {
        lastRestAlertSecondRef.current = remaining;
        setA11yAnnounce(`${remaining}`);
        soundManager.playCountdownBeep();
        soundManager.triggerHaptic([70]);
        triggerVisualFlash(`PREPARE-SE: ${remaining}`, 'tick');
        if (remaining === 3) {
          speechVoice.speakRestEnding();
        }
      }
    };

    checkRestTime();
    const timer = setInterval(checkRestTime, 250);
    return () => clearInterval(timer);
  }, [phase, restTargetTimestamp, isWorkoutPaused]);

  const hasAnnouncedExerciseRef = useRef<string | null>(null);

  // Auto-announcement of exercise and set (Audio Coach)
  useEffect(() => {
    if (phase === 'exercise' && currentExerciseData && !isWorkoutPaused) {
      const key = `${exerciseIndex}-${setIndex}-${currentExerciseData.id}`;
      if (hasAnnouncedExerciseRef.current !== key) {
        hasAnnouncedExerciseRef.current = key;
        const target = isIsometric
          ? (currentRoutineExercise.targetHoldSeconds || currentExerciseData.defaultHoldSeconds || 30)
          : (currentRoutineExercise.targetReps || currentExerciseData.defaultReps || 10);
        speechVoice.speakExerciseIntro(
          currentExerciseData.name,
          isIsometric,
          target,
          setIndex + 1,
          currentRoutineExercise.sets
        );
      }
    }
  }, [phase, exerciseIndex, setIndex, currentExerciseData, isIsometric, isWorkoutPaused, currentRoutineExercise]);

  // Isometric Exercise Countdown / Stopwatch (Timestamp-based)
  useEffect(() => {
    if (phase !== 'exercise' || !isometricTimerRunning || isWorkoutPaused || !isometricTargetTimestamp) {
      lastIsoAlertSecondRef.current = null;
      hasAnnouncedHalfwayRef.current = false;
      return;
    }

    const checkIsometricTime = () => {
      const remaining = Math.max(0, Math.ceil((isometricTargetTimestamp - Date.now()) / 1000));
      setIsometricSecondsLeft(remaining);

      if (remaining <= 0) {
        soundManager.playSuccessChime();
        soundManager.triggerHaptic([200, 100, 200, 100, 400]);
        triggerVisualFlash('SÉRIE ISOMÉTRICA CONCLUÍDA!', 'done');
        speechVoice.speak('Série isométrica concluída!');
        setA11yAnnounce('Série isométrica concluída!');
        setIsometricTimerRunning(false);
        setIsometricTargetTimestamp(null);
        lastIsoAlertSecondRef.current = null;
        hasAnnouncedHalfwayRef.current = false;
        handleCompleteIsometricSet();
        return;
      }

      // Item 13: Aviso de troca de lado na metade do tempo para exercícios unilaterais
      const halfTime = Math.floor(isometricInitialSeconds / 2);
      if (
        isUnilateralExercise(currentExerciseData) &&
        isometricInitialSeconds >= 10 &&
        remaining === halfTime &&
        !hasAnnouncedHalfwayRef.current
      ) {
        hasAnnouncedHalfwayRef.current = true;
        setA11yAnnounce('Metade da isometria! Troque de lado.');
        speechVoice.speakSwitchSide();
        triggerVisualFlash('TROQUE DE LADO!', 'tick');
      }

      // Item 14 & 11: Acessibilidade calibrada e alertas sonoros a cada 5s
      if (remaining === 30 && lastIsoAlertSecondRef.current !== 30) {
        lastIsoAlertSecondRef.current = 30;
        setA11yAnnounce('Restam 30 segundos de sustentação');
      } else if (remaining === 10 && lastIsoAlertSecondRef.current !== 10) {
        lastIsoAlertSecondRef.current = 10;
        setA11yAnnounce('Restam 10 segundos');
      } else if (remaining > 3 && remaining % 5 === 0 && lastIsoAlertSecondRef.current !== remaining) {
        lastIsoAlertSecondRef.current = remaining;
        soundManager.playIntervalBeep();
        triggerVisualFlash(`${remaining}s`, 'tick');
      } else if (remaining <= 3 && remaining > 0 && lastIsoAlertSecondRef.current !== remaining) {
        lastIsoAlertSecondRef.current = remaining;
        setA11yAnnounce(`${remaining}`);
        soundManager.playCountdownBeep();
        soundManager.triggerHaptic([70]);
        triggerVisualFlash(`${remaining}s...`, 'tick');
      }
    };

    checkIsometricTime();
    const timer = setInterval(checkIsometricTime, 250);
    return () => clearInterval(timer);
  }, [phase, isometricTimerRunning, isometricTargetTimestamp, isWorkoutPaused]);

  const handleSkipRest = () => {
    setRestTargetTimestamp(null);
    setShowRestDoneAlert(false);
    advanceToNextSetOrExercise();
  };

  const handleAdjustRest = (deltaSeconds: number) => {
    soundManager.triggerHaptic([20]);
    setRestSecondsLeft(prev => {
      const next = Math.max(5, prev + deltaSeconds);
      if (isRestTimerRunning) {
        setRestTargetTimestamp(Date.now() + next * 1000);
      }
      return next;
    });
  };

  const handleSetRestDuration = (duration: number) => {
    soundManager.triggerHaptic([25]);
    setRestInitialSeconds(duration);
    setRestSecondsLeft(duration);
    setRestTargetTimestamp(Date.now() + duration * 1000);
    setIsRestTimerRunning(true);
    setShowRestDoneAlert(false);
  };

  const toggleRestTimer = () => {
    soundManager.triggerHaptic([25]);
    if (isRestTimerRunning) {
      setIsRestTimerRunning(false);
      if (restTargetTimestamp) {
        setRestSecondsLeft(Math.max(0, Math.ceil((restTargetTimestamp - Date.now()) / 1000)));
        setRestTargetTimestamp(null);
      }
    } else {
      setIsRestTimerRunning(true);
      setRestTargetTimestamp(Date.now() + restSecondsLeft * 1000);
    }
  };

  const handleSkipBlock = () => {
    if (!currentExerciseData) return;
    if (currentExerciseData.fase === 'aquecimento') {
      const firstWorkoutIdx = activeRoutine.exercises.findIndex(re => {
        const ex = getExerciseById(re.exerciseId) || EXERCISES_DATABASE.find(e => e.id === re.exerciseId);
        return ex && ex.fase === 'treino';
      });
      if (firstWorkoutIdx > -1) {
        if (window.confirm('Deseja pular o bloco de aquecimento e ir direto para o Treino Principal?')) {
          soundManager.triggerHaptic([30]);
          setExerciseIndex(firstWorkoutIdx);
          setSetIndex(0);
          setPhase('exercise');
        }
      }
    } else if (currentExerciseData.fase === 'alongamento') {
      if (window.confirm('Deseja finalizar o treino sem realizar os alongamentos finais?')) {
        soundManager.triggerHaptic([30]);
        handleTriggerFinish();
      }
    }
  };

  const handleTriggerFinish = () => {
    let totalSetsDone = 0;
    let totalRepsDone = 0;
    let totalIsoSecDone = 0;

    completedRecords.forEach(ex => {
      const exData = getExerciseById(ex.exerciseId) || EXERCISES_DATABASE.find(e => e.id === ex.exerciseId);
      const isWarmupOrStretch = exData?.fase === 'aquecimento' || exData?.fase === 'alongamento';
      ex.sets.forEach(s => {
        if (s.completed) {
          // Aquecimento e alongamento não contam no volume de séries ou repetições de sobrecarga
          if (!isWarmupOrStretch) {
            totalSetsDone++;
            if (s.completedReps) totalRepsDone += s.completedReps;
            if (s.completedSeconds) totalIsoSecDone += s.completedSeconds;
          }
        }
      });
    });

    // Aggregate unique muscles worked
    const musclesWorked = Array.from(
      new Set(
        activeRoutine.exercises.flatMap(re => {
          const ex = getExerciseById(re.exerciseId) || EXERCISES_DATABASE.find(e => e.id === re.exerciseId);
          return ex ? [...ex.primaryMuscles, ...ex.secondaryMuscles] : [];
        })
      )
    ) as MuscleGroup[];

    const progressionSummary = unlockedProgressions.length > 0
      ? `🏆 Progressões recomendadas com base nas metas atingidas hoje: ${unlockedProgressions.map(p => `${p.from} ➔ ${p.toName}`).join(' | ')}`
      : undefined;

    const session: WorkoutSession = {
      id: `workout-${Date.now()}`,
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      startTime: sessionStartTime,
      endTime: new Date().toISOString(),
      durationSeconds: totalElapsedSeconds,
      exercises: completedRecords,
      totalSetsCompleted: totalSetsDone,
      totalRepsCompleted: totalRepsDone,
      totalIsometricSeconds: totalIsoSecDone,
      musclesWorked,
      userNotes: progressionSummary,
      newPRs: sessionPRs.length > 0 ? sessionPRs : undefined,
    };

    clearActiveWorkoutBackup();
    onFinishWorkout(session);
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    soundManager.enabled = next;
    setSoundEnabled(next);
    const cur = getAppSettings();
    saveAppSettings({ ...cur, soundEnabled: next });
  };

  const formatMmSs = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Progress calculations
  const totalWorkoutSets = routine.exercises.reduce((acc, curr) => acc + curr.sets, 0);
  const completedSetsCount = completedRecords.reduce(
    (acc, curr) => acc + curr.sets.filter(s => s.completed).length,
    0
  );
  const progressPercent = Math.min(100, Math.round((completedSetsCount / totalWorkoutSets) * 100));

  // Rest radial progress ring calculations
  const restCircumference = 2 * Math.PI * 80;
  const restStrokeDashoffset = restCircumference - (restSecondsLeft / (restInitialSeconds || 1)) * restCircumference;

  // Next up preview
  const nextIsSameExercise = setIndex < currentRoutineExercise.sets - 1;
  const nextExerciseData = nextIsSameExercise
    ? currentExerciseData
    : EXERCISES_DATABASE.find(e => e.id === routine.exercises[exerciseIndex + 1]?.exerciseId);

  const isFirstSetOfFirstExercise = exerciseIndex === 0 && setIndex === 0;
  const isLastSetOfLastExercise =
    exerciseIndex >= routine.exercises.length - 1 &&
    setIndex >= currentRoutineExercise.sets - 1;

  const handlePreviousStep = () => {
    soundManager.triggerHaptic([20]);
    if (setIndex > 0) {
      setSetIndex(setIndex - 1);
      setPhase('exercise');
    } else if (exerciseIndex > 0) {
      const prevEx = routine.exercises[exerciseIndex - 1];
      setExerciseIndex(exerciseIndex - 1);
      setSetIndex(Math.max(0, (prevEx?.sets || 1) - 1));
      setPhase('exercise');
    }
  };

  const handleNextStep = () => {
    soundManager.triggerHaptic([20]);
    if (setIndex < currentRoutineExercise.sets - 1) {
      setSetIndex(setIndex + 1);
      setPhase('exercise');
    } else if (exerciseIndex < routine.exercises.length - 1) {
      setExerciseIndex(exerciseIndex + 1);
      setSetIndex(0);
      setPhase('exercise');
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between h-[100dvh] max-h-[100dvh] w-full overflow-hidden box-border ${
        isOutdoorMode
          ? 'bg-black text-white'
          : 'bg-[#060913] text-slate-100'
      } ${
        visualAlertPulse
          ? visualAlertPulse.kind === 'done'
            ? 'ring-4 ring-inset ring-emerald-400'
            : 'ring-4 ring-inset ring-amber-400'
          : ''
      }`}
    >
      {/* Alerta visual de alto contraste visível sob sol direto / modo silencioso */}
      {visualAlertPulse && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl border-2 font-black text-sm shadow-2xl animate-pulse pointer-events-none ${
            visualAlertPulse.kind === 'done'
              ? 'bg-emerald-400 text-slate-950 border-white'
              : 'bg-amber-400 text-slate-950 border-white'
          }`}
        >
          {visualAlertPulse.label}
        </div>
      )}

      {/* Item 14: Região de acessibilidade para anúncios de marcos do cronômetro sem sobrecarregar a cada segundo */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {a11yAnnounce}
      </div>

      {/* Top HUD Bar (compacta para caber em 360px sem estouro horizontal + >=48px touch) */}
      <header
        className={`px-2.5 pt-[max(0.5rem,env(safe-area-inset-top,0.5rem))] pb-2 sm:px-4 sm:py-3 border-b flex items-center justify-between gap-2 shrink-0 w-full min-w-0 ${
          leftHandMode ? 'flex-row-reverse' : ''
        } ${
          isOutdoorMode
            ? 'bg-black border-white/20'
            : 'glass-panel border-white/[0.08] backdrop-blur-2xl'
        }`}
      >
        {/* Workout elapsed timer & Pause */}
        <div className={`flex items-center gap-2 min-w-0 flex-1 ${leftHandMode ? 'flex-row-reverse' : ''}`}>
          <button
            type="button"
            onClick={toggleWorkoutPause}
            className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl border transition active:scale-95 flex items-center justify-center shrink-0 ${
              isWorkoutPaused
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 glow-amber'
                : isOutdoorMode
                ? 'bg-black text-white border-2 border-white'
                : 'glass-card text-slate-300 hover:text-white border-white/10'
            }`}
            title={isWorkoutPaused ? 'Retomar treino' : 'Pausar treino'}
            aria-label={isWorkoutPaused ? 'Retomar treino' : 'Pausar treino'}
          >
            {isWorkoutPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5" />}
          </button>

          <div className={`min-w-0 flex-1 overflow-hidden ${leftHandMode ? 'text-right' : ''}`}>
            <div className={`flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-400 min-w-0 ${leftHandMode ? 'justify-end' : ''}`}>
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="tracking-wider tabular-nums shrink-0">{formatMmSs(totalElapsedSeconds)}</span>
              {wakeLockStatus === 'active' && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 text-[9px] uppercase font-sans px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30 shrink-0"
                  title="Tela mantida acesa durante o treino (Wake Lock ativo)"
                >
                  <Sun className="w-2.5 h-2.5 text-emerald-400" />
                  Tela Ativa
                </span>
              )}
              {(wakeLockStatus === 'unsupported' || wakeLockStatus === 'denied') && (
                <button
                  type="button"
                  onClick={() => setShowWakeLockFallbackTip(prev => !prev)}
                  className="inline-flex items-center gap-1 text-[9px] uppercase font-sans px-1.5 min-h-[32px] rounded-md bg-amber-500/20 text-amber-200 font-bold border border-amber-500/40 shrink-0 hover:bg-amber-500/30 transition"
                  title="Wake Lock indisponível — ver plano B"
                >
                  <AlertTriangle className="w-2.5 h-2.5 text-amber-300" />
                  <span className="hidden sm:inline">Tela sem trava</span>
                </button>
              )}
              {isWorkoutPaused && (
                <span className="text-[9px] uppercase font-sans px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 shrink-0">
                  Pausado
                </span>
              )}
            </div>
            <div className={`text-[11px] font-semibold truncate block w-full max-w-full ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
              {routine.title}
            </div>
          </div>
        </div>

        {/* Controles primários do topo (48x48px sem estourar 360px) */}
        <div className={`flex items-center gap-1.5 shrink-0 ${leftHandMode ? 'flex-row-reverse' : ''}`}>
          <button
            type="button"
            onClick={toggleSound}
            className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl border transition active:scale-95 flex items-center justify-center shrink-0 ${
              soundEnabled
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 glow-emerald'
                : 'glass-card text-slate-400 border-white/10'
            }`}
            title={soundEnabled ? 'Silenciar bipes' : 'Ativar bipes de áudio'}
            aria-label={soundEnabled ? 'Silenciar bipes' : 'Ativar bipes de áudio'}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl glass-card text-slate-300 hover:text-rose-400 hover:bg-rose-500/10 border border-white/10 transition active:scale-95 flex items-center justify-center shrink-0"
            title="Encerrar ou Sair do Treino"
            aria-label="Encerrar ou Sair do Treino"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Progress Bar under HUD */}
      <div
        className="w-full bg-slate-900/80 h-1.5 shrink-0 overflow-hidden"
        role="progressbar"
        aria-valuenow={progressPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progresso do treino"
      >
        <div
          className="h-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 transition-all duration-300 glow-emerald"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Barra Sensorial & Utilidades (>=48px em container com rolagem horizontal segura) */}
      <div className="w-full px-2.5 py-1.5 bg-slate-950/75 border-b border-white/5 flex items-center gap-2 text-xs shrink-0 select-none overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => {
            const cur = getAppSettings();
            const next = !cur.outdoorMode;
            saveAppSettings({ ...cur, outdoorMode: next });
            setIsOutdoorMode(next);
          }}
          className={`min-h-[48px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border transition active:scale-95 ${
            isOutdoorMode
              ? 'bg-amber-400 text-slate-950 border-white font-black'
              : 'bg-white/5 text-slate-300 border-white/10'
          }`}
          aria-label={isOutdoorMode ? 'Desativar Modo Outdoor' : 'Ativar Modo Outdoor'}
        >
          <Sun className="w-4 h-4" />
          <span>Sol</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setShowMirrorModal(true);
          }}
          className="min-h-[48px] px-3 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 shrink-0 transition active:scale-95 hover:bg-emerald-500/25"
          title="Espelho Biomecânico Local com Grade"
          aria-label="Abrir Espelho Biomecânico"
        >
          <Camera className="w-4 h-4" />
          <span>Espelho</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setIsCompactView(prev => !prev);
          }}
          className={`min-h-[48px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border transition active:scale-95 ${
            isCompactView
              ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
              : 'bg-white/5 text-slate-300 border-white/10'
          }`}
          title="Alternar entre Modo Guiado e Modo Planilha"
          aria-label={isCompactView ? 'Voltar para Modo Guiado' : 'Alternar para Modo Planilha'}
        >
          <LayoutList className="w-4 h-4" />
          <span>{isCompactView ? 'Guiado' : 'Planilha'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setShowCheckinModal(true);
          }}
          className="min-h-[48px] px-3 rounded-xl bg-white/5 text-amber-300 border border-amber-500/20 text-xs font-bold flex items-center gap-1.5 shrink-0 transition active:scale-95 hover:bg-amber-500/10"
          title="Check-in Articular e Adaptação Diária"
          aria-label="Check-in Diário"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Adaptar</span>
        </button>

        <button
          type="button"
          onClick={() => setIsFocusMode(prev => !prev)}
          className={`min-h-[48px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border transition active:scale-95 ${
            isFocusMode
              ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
              : 'bg-white/5 text-slate-300 border-white/10'
          }`}
          aria-label={isFocusMode ? 'Sair do Modo Foco' : 'Ativar Modo Foco'}
        >
          {isFocusMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>Foco</span>
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="min-h-[48px] min-w-[48px] px-2.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 flex items-center justify-center shrink-0 transition active:scale-95"
          aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => {
            const cur = getAppSettings();
            saveAppSettings({ ...cur, vibrateEnabled: !vibrateEnabled });
          }}
          className={`min-h-[48px] px-3 rounded-xl text-xs font-bold shrink-0 border transition active:scale-95 ${
            vibrateEnabled
              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
              : 'bg-white/5 text-slate-400 border-white/10'
          }`}
        >
          {vibrateEnabled ? 'Vibra: On' : 'Vibra: Off'}
        </button>

        <button
          type="button"
          onClick={() => {
            const cur = getAppSettings();
            saveAppSettings({ ...cur, visualFlashEnabled: !visualFlashEnabled });
          }}
          className={`min-h-[48px] px-3 rounded-xl text-xs font-bold shrink-0 border transition active:scale-95 ${
            visualFlashEnabled
              ? 'bg-amber-500/15 text-amber-200 border-amber-500/35'
              : 'bg-white/5 text-slate-400 border-white/10'
          }`}
        >
          {visualFlashEnabled ? 'Visual: On' : 'Visual: Off'}
        </button>

        <button
          type="button"
          onClick={() => {
            const next = speechVoice.toggleVoice();
            setVoiceEnabled(next);
          }}
          className={`flex items-center gap-1.5 px-3 min-h-[48px] rounded-xl text-xs font-bold shrink-0 transition active:scale-95 border ${
            voiceEnabled
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              : 'bg-white/5 text-slate-300 border-white/10'
          }`}
          aria-label="Ativar ou desativar narração por voz"
        >
          <BellRing className={`w-4 h-4 ${voiceEnabled ? 'text-emerald-400 animate-pulse' : ''}`} />
          <span>{voiceEnabled ? 'Voz: On' : 'Voz: Off'}</span>
        </button>

        {voiceEnabled && (
          <>
            <button
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([20]);
                speechVoice.repeatLastSpeech();
              }}
              className="flex items-center gap-1 px-3 min-h-[48px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold border border-white/10 shrink-0 active:scale-95"
              aria-label="Repetir última instrução falada"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              <span>Repetir</span>
            </button>
            {[0.8, 1.0, 1.2].map(speed => (
              <button
                key={speed}
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([15]);
                  speechVoice.setSpeed(speed);
                  setSpeechSpeed(speed);
                }}
                className={`px-3 min-h-[48px] rounded-xl text-xs font-bold font-mono shrink-0 transition ${
                  Math.abs(speechSpeed - speed) < 0.05
                    ? 'bg-cyan-500 text-slate-950 font-black'
                    : 'bg-white/5 text-slate-300 border border-white/10'
                }`}
              >
                {speed}x
              </button>
            ))}
          </>
        )}

        <button
          type="button"
          onClick={() => setShowAudioPlatformTip(prev => !prev)}
          className="min-w-[48px] min-h-[48px] px-2.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 flex items-center justify-center shrink-0 text-xs font-bold"
          title="Avisos sobre modo silencioso do iPhone e segundo plano"
          aria-label="Informações de áudio no celular"
        >
          iOS?
        </button>
      </div>

      {showAudioPlatformTip && (
        <div
          role="status"
          className="w-full px-3 py-2 bg-slate-900 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs text-slate-200 shrink-0"
        >
          <p className="leading-snug">
            No <strong>iPhone (Safari)</strong>, a chave física de silencioso muta beeps Web Audio e o sistema pode pausar áudio com tela bloqueada. O cronômetro continua exato via relógio real e o <strong>Alerta Visual</strong> mantém os sinais visíveis.
          </p>
          <button
            type="button"
            onClick={() => setShowAudioPlatformTip(false)}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 shrink-0"
            aria-label="Fechar dica de áudio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1.4 Plano B quando Wake Lock não é suportado ou bloqueado pelo aparelho */}
      {showWakeLockFallbackTip && (wakeLockStatus === 'unsupported' || wakeLockStatus === 'denied') && (
        <div
          role="status"
          className="w-full px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-2 text-[11px] text-amber-100 shrink-0"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="leading-snug">
              <strong className="text-amber-200">
                {wakeLockStatus === 'unsupported'
                  ? 'Bloqueio automático de tela não disponível neste navegador.'
                  : 'Não foi possível travar a tela acesa (economia de bateria ou permissão).'}
              </strong>{' '}
              <span className="text-slate-200">
                Plano B: aumente o tempo de espera da tela no celular ou use a{' '}
                {!voiceEnabled ? (
                  <button
                    type="button"
                    onClick={() => {
                      const next = speechVoice.toggleVoice();
                      setVoiceEnabled(next);
                    }}
                    className="underline font-bold text-emerald-300 hover:text-emerald-200"
                  >
                    Narração por Voz
                  </button>
                ) : (
                  <strong className="text-emerald-300">Narração por Voz (ativa)</strong>
                )}{' '}
                com bipes sonoros.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowWakeLockFallbackTip(false)}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-amber-200 hover:bg-white/10 shrink-0"
            aria-label="Fechar aviso de Wake Lock"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* D3: Overlay de Contagem Preparatória de 5 Segundos para Isometria */}
      {countdown5s !== null && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 backdrop-blur-md animate-in fade-in duration-200 p-6 text-center">
          <p className="text-xs sm:text-sm font-bold uppercase tracking-widest text-amber-300 mb-2">
            Prepare a postura...
          </p>
          <div className="w-32 h-32 rounded-full border-4 border-amber-400/40 flex items-center justify-center bg-amber-500/15 shadow-2xl glow-amber animate-pulse mb-6">
            <span className="font-mono text-6xl font-black text-amber-300">
              {countdown5s}
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-xs mb-6 font-medium">
            Posicione-se em <strong>{currentExerciseData?.name}</strong>. A contagem da isometria iniciará automaticamente ao final dos 5s.
          </p>
          <button
            type="button"
            onClick={() => setCountdown5s(null)}
            className="px-6 py-2.5 rounded-2xl glass-card text-slate-400 hover:text-white text-xs font-bold border border-white/10 active:scale-95"
          >
            Cancelar Início
          </button>
        </div>
      )}

      {/* Main Active Training Stage */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 flex flex-col items-center justify-start max-w-md sm:max-w-xl mx-auto w-full box-border pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]">
        
        {isCompactView ? (
          /* ================= MODO COMPACTO: PLANILHA DE SÉRIES ================= */
          <div className="w-full flex-1 flex flex-col space-y-4 animate-in fade-in duration-200">
            {/* Header da Planilha */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="flex items-center gap-2">
                <LayoutList className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-black text-slate-200">Modo Planilha</span>
                <span className="text-[10px] text-slate-400 font-mono">({activeRoutine.exercises.length} exerc.)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsCompactView(false)}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 transition active:scale-95"
              >
                Voltar ao Modo Guiado
              </button>
            </div>

            {/* Banner Flutuante de Descanso se Ativo */}
            {restTargetTimestamp !== null && restSecondsLeft > 0 && (
              <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 flex items-center justify-between shadow-xl glow-emerald animate-in fade-in">
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-emerald-400 animate-pulse" />
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Descanso em Andamento</span>
                    <span className="text-2xl font-black font-mono text-emerald-400 tabular-nums">
                      {formatMmSs(restSecondsLeft)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                    setRestSecondsLeft(s => s + 15);
                    setRestTargetTimestamp(ts => ts ? ts + 15000 : Date.now() + 15000);
                  }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white/10 text-xs font-bold text-slate-200 hover:bg-white/20 transition active:scale-95"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipRest}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black hover:brightness-110 transition active:scale-95 shadow-md"
                  >
                    Pular
                  </button>
                </div>
              </div>
            )}

            {/* Lista dos Exercícios em Tabela de Séries */}
            <div className="space-y-3">
              {activeRoutine.exercises.map((exItem, exIdx) => {
                const exData = getExerciseById(exItem.exerciseId);
                const isCurrentEx = exIdx === exerciseIndex;
                const isDone = exIdx < exerciseIndex;

                return (
                  <div
                    key={exItem.exerciseId + exIdx}
                    className={`p-3.5 rounded-2xl border transition ${
                      isCurrentEx
                        ? 'bg-emerald-500/[0.08] border-emerald-500/40 shadow-lg'
                        : isDone
                        ? 'bg-white/[0.02] border-white/5 opacity-75'
                        : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-emerald-500 text-slate-950'
                            : isCurrentEx
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-white/10 text-slate-400'
                        }`}>
                          {isDone ? '✓' : exIdx + 1}
                        </span>
                        <span className="text-xs font-black text-slate-100 truncate">
                          {exData?.name || exItem.exerciseId}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {exItem.sets} × {exItem.targetReps ? `${exItem.targetReps} reps` : `${exItem.targetHoldSeconds}s`}
                      </span>
                    </div>

                    {/* Séries em Pílulas */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {Array.from({ length: exItem.sets }).map((_, sIdx) => {
                        const isSetDone = isDone || (isCurrentEx && sIdx < setIndex);
                        const isCurrentSet = isCurrentEx && sIdx === setIndex;

                        return (
                          <div
                            key={sIdx}
                            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold flex items-center gap-1 transition ${
                              isSetDone
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : isCurrentSet
                                ? 'bg-emerald-500 text-slate-950 font-black shadow-md scale-105'
                                : 'bg-white/5 text-slate-400 border border-white/10'
                            }`}
                          >
                            <span>Série {sIdx + 1}</span>
                            {isSetDone && <span>✓</span>}
                          </div>
                        );
                      })}
                    </div>

                    {/* Ação Rápida de Conclusão se for o Exercício Atual */}
                    {isCurrentEx && restTargetTimestamp === null && (
                      <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCurrentReps(r => Math.max(1, r - 1))}
                            className="w-10 h-10 rounded-xl bg-white/10 text-slate-300 flex items-center justify-center font-bold text-sm active:scale-95"
                          >
                            -
                          </button>
                          <span className="font-mono font-bold text-lg text-emerald-400 min-w-[36px] text-center">
                            {currentReps}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCurrentReps(r => r + 1)}
                            className="w-10 h-10 rounded-xl bg-white/10 text-slate-300 flex items-center justify-center font-bold text-sm active:scale-95"
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleCompleteRepsSet}
                          className="flex-1 min-h-[44px] py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs shadow-md hover:brightness-110 active:scale-95 transition"
                        >
                          Concluir Série {setIndex + 1}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : isFocusMode ? (
          /* ================= D5: MODO FOCO (DISTRACTION-FREE) ================= */
          <div className="w-full flex-1 flex flex-col justify-between py-4 space-y-6 animate-in fade-in duration-200">
            {/* Header Foco */}
            <div className="text-center space-y-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-purple-400 bg-purple-500/15 border border-purple-500/30 px-3 py-1 rounded-full inline-block">
                Modo Foco • Série {setIndex + 1} de {currentRoutineExercise.sets}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-2">
                {currentExerciseData?.name}
              </h2>
            </div>

            {/* Display Gigante */}
            <div className="flex-1 flex flex-col items-center justify-center py-6">
              {phase === 'rest' ? (
                <div className="text-center space-y-3">
                  <span className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                    Tempo de Descanso
                  </span>
                  <div className="font-mono text-7xl sm:text-8xl font-black text-cyan-400 tracking-wider">
                    {restSecondsLeft}s
                  </div>
                  <div className={`flex items-center gap-2 justify-center pt-2 ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                    <button
                      type="button"
                      onClick={() => handleAdjustRest(15)}
                      className="min-h-[48px] min-w-[48px] px-4 py-2 rounded-2xl glass-card border border-white/10 text-xs font-bold text-slate-200 active:scale-95"
                    >
                      +15s
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipRest}
                      className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-cyan-500 text-slate-950 font-black text-xs active:scale-95"
                    >
                      Pular Descanso
                    </button>
                  </div>
                </div>
              ) : isIsometric ? (
                <div className="text-center space-y-3">
                  <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                    Isometria Contínua
                  </span>
                  <div className="font-mono text-7xl sm:text-8xl font-black text-emerald-400 tracking-wider">
                    {isometricSecondsLeft}s
                  </div>
                  <div className="flex items-center gap-3 justify-center pt-2">
                    <button
                      type="button"
                      onClick={toggleIsometricTimer}
                      className={`min-h-[56px] px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2 active:scale-95 ${
                        isometricTimerRunning
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-500 text-slate-950'
                      }`}
                    >
                      {isometricTimerRunning ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                      <span>{isometricTimerRunning ? 'Pausar' : 'Iniciar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCompleteIsometricSet}
                      className="min-h-[56px] px-6 rounded-2xl bg-white/15 border border-white/20 text-white font-black text-sm active:scale-95"
                    >
                      Concluir Série
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-4">
                  <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                    Meta de Repetições
                  </span>
                  <div className="flex items-center justify-center gap-6">
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setCurrentReps(prev => Math.max(1, prev - 1));
                      }}
                      className="w-16 h-16 rounded-3xl glass-card border border-white/10 text-white flex items-center justify-center active:scale-90 text-2xl font-black"
                    >
                      <Minus className="w-8 h-8" />
                    </button>
                    <span className="font-mono text-7xl sm:text-8xl font-black text-emerald-400 tracking-wider">
                      {currentReps}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setCurrentReps(prev => prev + 1);
                      }}
                      className="w-16 h-16 rounded-3xl glass-card border border-white/10 text-white flex items-center justify-center active:scale-90 text-2xl font-black"
                    >
                      <Plus className="w-8 h-8" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteRepsSet}
                    className="w-full min-h-[64px] py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-2xl active:scale-98 glow-emerald"
                  >
                    <CheckCircle2 className="w-6 h-6 stroke-[3]" />
                    <span>Concluir Série ({currentReps} reps)</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sair do Modo Foco */}
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setIsFocusMode(false)}
                className="text-xs text-slate-400 hover:text-white underline"
              >
                Voltar à visualização detalhada
              </button>
            </div>
          </div>
        ) : phase === 'exercise' ? (
          /* ================= PHASE 1: EXECUTING SET ================= */
          <div className="w-full flex flex-col items-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
            {/* Exercise Header & Posture/Adaptation Triggers */}
            <div className="w-full glass-card border border-white/10 rounded-2xl p-3.5 sm:p-4 shadow-xl flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                    Exercício {exerciseIndex + 1} de {routine.exercises.length}
                  </span>
                  {currentExerciseData?.fase && (
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                      currentExerciseData.fase === 'aquecimento'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : currentExerciseData.fase === 'alongamento'
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    }`}>
                      {currentExerciseData.fase === 'aquecimento' ? '🔥 Aquecimento' :
                       currentExerciseData.fase === 'alongamento' ? '🧘 Alongamento' :
                       '🎯 Treino Principal'}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-white/[0.06] text-slate-300 border border-white/[0.08]">
                    {currentExerciseData?.difficulty}
                  </span>
                  {currentExerciseData?.fase === 'aquecimento' && (
                    <button
                      type="button"
                      onClick={handleSkipBlock}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border border-amber-500/30 transition active:scale-95"
                    >
                      Pular Aquecimento ➔
                    </button>
                  )}
                  {currentExerciseData?.fase === 'alongamento' && (
                    <button
                      type="button"
                      onClick={handleSkipBlock}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 border border-cyan-500/30 transition active:scale-95"
                    >
                      Finalizar Treino ➔
                    </button>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-100 tracking-tight truncate">
                  {currentExerciseData ? currentExerciseData.name : currentRoutineExercise.exerciseId}
                </h2>
                {currentRoutineExercise.notes && (
                  <p className="text-[11px] text-amber-300/90 mt-1 italic font-medium truncate">
                    💡 {currentRoutineExercise.notes}
                  </p>
                )}
                {currentExerciseData?.safetyCautions && currentExerciseData.safetyCautions.length > 0 && (
                  <div className="flex items-center gap-1.5 text-[10px] text-amber-300/90 bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20 mt-1.5 max-w-full">
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="truncate">{currentExerciseData.safetyCautions[0]}</span>
                  </div>
                )}

                {/* Item 16: Sugestão Automática de Regressão Biomecânica após 2 sessões consecutivas abaixo da meta */}
                {regressionSuggestion && (
                  <div className="w-full glass-card border border-amber-500/40 bg-amber-500/15 rounded-2xl p-3.5 space-y-2 mt-2">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          Ajuste Biomecânico Sugerido
                        </span>
                        <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                          As últimas 2 sessões deste exercício foram muito exigentes. {regressionSuggestion.reason}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const targetEx = getExerciseById(regressionSuggestion.suggestedExerciseId);
                          if (targetEx) handleSwapCurrentExercise(targetEx);
                        }}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs active:scale-95 transition shadow-md"
                      >
                        Treinar com {regressionSuggestion.suggestedExerciseName}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDismissedRegressionIds(prev => [...prev, regressionSuggestion.exerciseId])}
                        className="min-h-[44px] px-3 py-1.5 rounded-xl glass-card text-slate-400 hover:text-white font-bold text-xs active:scale-95 transition"
                      >
                        Manter Atual
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* View Posture Guide, Quick Adapt & Progression Buttons */}
              <div className={`flex items-center gap-2 shrink-0 ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                {currentExerciseData && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([25]);
                      setShowProgressionDrawer(true);
                    }}
                    className={`min-h-[48px] min-w-[48px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 border ${
                      isOutdoorMode
                        ? 'border-2 border-cyan-400 bg-black text-cyan-300 font-black'
                        : 'glass-card text-cyan-300 hover:text-white hover:bg-white/[0.08] border-cyan-500/30'
                    }`}
                    title="Escada rápida de progressões e regressões"
                    aria-label="Progressão"
                  >
                    <ArrowUpDown className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="hidden sm:inline">Progressão</span>
                  </button>
                )}

                {currentExerciseData && (
                  <button
                    type="button"
                    onClick={() => setShowPostureDrawer(true)}
                    className="min-h-[48px] min-w-[48px] px-3 py-2 rounded-xl glass-card text-emerald-300 hover:text-white hover:bg-white/[0.08] border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 glow-emerald"
                    title="Guia de postura biomecânica"
                    aria-label="Postura"
                  >
                    <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="hidden sm:inline">Postura</span>
                  </button>
                )}

                {currentExerciseData && (
                  <button
                    type="button"
                    onClick={() => setShowAdaptationModal(true)}
                    className="min-h-[48px] min-w-[48px] px-3 py-2 rounded-xl glass-card text-amber-300 hover:text-white hover:bg-white/[0.08] border border-amber-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
                    title="Sentiu dor ou está pesado? Trocar versão"
                    aria-label="Adaptar exercício"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="hidden sm:inline">Adaptar</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Notice / Celebration Banner */}
            {quickNotice && (
              <div className="w-full bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-bold p-3 rounded-2xl shadow-xl flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center gap-2 truncate">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{quickNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickNotice(null)}
                  className="min-w-[48px] min-h-[48px] flex items-center justify-center text-slate-300 hover:text-white shrink-0 rounded-xl"
                  aria-label="Fechar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Two-column layout in landscape/tablets, stacked on mobile portrait */}
            <div className="w-full grid grid-cols-1 md:landscape:grid-cols-2 lg:grid-cols-2 gap-4 items-start">
              {/* Left Column (Landscape): Biomechanical Animation Loop */}
              <div className="w-full flex flex-col space-y-4 order-2 md:landscape:order-1 lg:order-1">
                {currentExerciseData && (
                  <ExerciseVideoPlayer
                    exercise={currentExerciseData}
                    isPaused={isWorkoutPaused}
                    phase={phase}
                    autoLoop={true}
                  />
                )}
              </div>

              {/* Right Column (Landscape): Progression Pills, Execution HUD & Finish CTA */}
              <div className="w-full flex flex-col space-y-4 items-center order-1 md:landscape:order-2 lg:order-2">
                {/* Set Progression Pills */}
                <div className="flex items-center gap-1.5 flex-wrap justify-center w-full">
                  {Array.from({ length: currentRoutineExercise.sets }).map((_, idx) => {
                    const isCompleted = completedRecords[exerciseIndex]?.sets[idx]?.completed;
                    const isCurrent = idx === setIndex;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all tabular-nums ${
                          isCurrent
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-md shadow-emerald-500/30 glow-emerald'
                            : isCompleted
                            ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                            : 'glass-card text-slate-500 border-white/5'
                        }`}
                      >
                        {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" /> : null}
                        <span>Série {idx + 1}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Seletor Rápido: Modo Repetições vs Isometria (Holds) */}
                <div className={`flex items-center justify-between w-full max-w-sm px-1 text-xs ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                    Modo de Registro:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([25]);
                      setOverrideExecutionType(isIsometric ? 'reps' : 'isometric');
                    }}
                    className={`px-3.5 min-h-[48px] rounded-xl text-xs font-bold transition active:scale-95 flex items-center gap-1.5 border ${
                      isOutdoorMode
                        ? isIsometric
                          ? 'border-2 border-emerald-400 bg-emerald-400 text-black font-black'
                          : 'border-2 border-white bg-black text-white font-black'
                        : isIsometric
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 glow-emerald font-black'
                        : 'glass-card border-white/10 text-slate-300 hover:text-white font-bold'
                    }`}
                    title="Alternar entre contagem de repetições e sustentação isométrica em segundos"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{isIsometric ? '⏱️ Isometria (Segundos)' : '🔄 Repetições'}</span>
                  </button>
                </div>

                {/* Execution Card: Isometric vs Reps */}
                {isIsometric ? (
              /* ISOMETRIC EXERCISE HUD */
              <div
                className={`w-full rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center space-y-4 shadow-xl relative ${
                  isOutdoorMode
                    ? 'bg-black border-2 border-white text-white'
                    : 'glass-card border border-white/10'
                }`}
              >
                <div className="text-[11px] uppercase font-extrabold tracking-widest text-slate-400 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-400 animate-bounce" /> Sustentação Isométrica (Hold)
                </div>

                {/* Big Isometric Timer */}
                <div className="relative w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90 filter drop-shadow-md">
                    <circle
                      cx="50%"
                      cy="50%"
                      r="76"
                      stroke={isOutdoorMode ? '#333333' : 'rgba(255,255,255,0.08)'}
                      strokeWidth="10"
                      fill="none"
                    />
                    <circle
                      cx="50%"
                      cy="50%"
                      r="76"
                      stroke={isOutdoorMode ? '#00FF88' : '#10b981'}
                      strokeWidth="10"
                      strokeDasharray={2 * Math.PI * 76}
                      strokeDashoffset={
                        2 * Math.PI * 76 -
                        (isometricSecondsLeft / (isometricInitialSeconds || 1)) * (2 * Math.PI * 76)
                      }
                      strokeLinecap="round"
                      fill="none"
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span
                      aria-hidden="true"
                      className={`text-6xl sm:text-7xl font-black font-mono tracking-tight tabular-nums ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}
                    >
                      {isometricSecondsLeft}s
                    </span>
                    <span className="text-xs text-slate-400 font-semibold mt-1 tabular-nums">Meta: {isometricInitialSeconds}s</span>
                  </div>
                </div>

                {/* Steppers (-15s, -5s, +5s, +15s) & Presets de Tempo de Isometria (>=48px) */}
                <div className={`flex items-center justify-center gap-2 w-full ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => Math.max(5, prev - 15));
                      setIsometricSecondsLeft(prev => Math.max(5, prev - 15));
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-xs shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Diminuir 15 segundos da meta"
                    aria-label="Diminuir 15 segundos"
                  >
                    -15s
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => Math.max(5, prev - 5));
                      setIsometricSecondsLeft(prev => Math.max(5, prev - 5));
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-xs shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Diminuir 5 segundos da meta"
                    aria-label="Diminuir 5 segundos"
                  >
                    -5s
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => prev + 5);
                      setIsometricSecondsLeft(prev => prev + 5);
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-xs shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Aumentar 5 segundos da meta"
                    aria-label="Aumentar 5 segundos"
                  >
                    +5s
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => prev + 15);
                      setIsometricSecondsLeft(prev => prev + 15);
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-xs shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Aumentar 15 segundos da meta"
                    aria-label="Aumentar 15 segundos"
                  >
                    +15s
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1 no-scrollbar">
                  {[10, 15, 20, 30, 45, 60].map(sec => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setIsometricInitialSeconds(sec);
                        setIsometricSecondsLeft(sec);
                      }}
                      className={`min-w-[48px] min-h-[48px] px-3 rounded-xl text-xs font-bold transition active:scale-95 shrink-0 ${
                        isometricInitialSeconds === sec
                          ? 'bg-emerald-500 text-slate-950 font-black'
                          : isOutdoorMode
                          ? 'border-2 border-white/50 text-white'
                          : 'bg-white/5 text-slate-300 hover:text-white border border-white/10'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>

                {/* Isometric Controls (min 56px touch targets) */}
                <div className="flex items-center gap-2.5 w-full max-w-xs justify-center">
                  <button
                    type="button"
                    onClick={toggleIsometricTimer}
                    className={`min-h-[56px] px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-95 flex-1 ${
                      isometricTimerRunning
                        ? 'bg-amber-500 text-slate-950 shadow-amber-500/25 glow-amber'
                        : isOutdoorMode
                        ? 'bg-emerald-400 text-black border-2 border-white'
                        : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 shadow-emerald-500/25 glow-emerald hover:brightness-110'
                    }`}
                  >
                    {isometricTimerRunning ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                    <span>{isometricTimerRunning ? 'Pausar' : 'Iniciar Hold'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetIsometricTimer}
                    className={`w-14 h-14 min-w-[56px] min-h-[56px] rounded-2xl transition active:scale-95 flex items-center justify-center shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card text-slate-300 hover:text-white border border-white/10'
                    }`}
                    title="Reiniciar tempo"
                    aria-label="Reiniciar tempo"
                  >
                    <RotateCcw className="w-5 h-5" />
                  </button>
                </div>

                {/* Complete Isometric Set Button (Jumbo Touch Target: min 68px height) */}
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([40]);
                    handleCompleteIsometricSet();
                  }}
                  className={`w-full min-h-[68px] py-4 px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition active:scale-98 ${
                    isOutdoorMode
                      ? 'border-2 border-emerald-400 bg-emerald-400 text-black font-black text-base shadow-xl'
                      : 'glass-card hover:bg-white/[0.08] text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span>Concluir Série Isométrica ({isometricInitialSeconds - Math.max(0, isometricSecondsLeft) || isometricInitialSeconds}s)</span>
                </button>
              </div>
            ) : (
              /* REPETITIONS EXERCISE HUD */
              <div
                className={`w-full rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center space-y-4 shadow-xl ${
                  isOutdoorMode
                    ? 'bg-black border-2 border-white text-white'
                    : 'glass-card border border-white/10'
                }`}
              >
                <div className={`text-[11px] uppercase font-extrabold tracking-widest text-center ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                  Repetições Concluídas nesta Série
                </div>

                {/* Large Reps Counter with Steppers (min 56px to 64px touch targets; mirrored in Left-Hand Mode) */}
                <div className={`flex items-center justify-center gap-5 w-full ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setCurrentReps(Math.max(1, currentReps - 1));
                    }}
                    className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] rounded-2xl flex items-center justify-center active:scale-90 transition shadow-lg shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white text-3xl font-black'
                        : 'glass-card hover:bg-white/[0.1] border border-white/10 text-slate-100'
                    }`}
                    aria-label="Diminuir repetição"
                  >
                    <Minus className="w-7 h-7" />
                  </button>

                  <div className="flex flex-col items-center min-w-[90px]">
                    <span className={`text-6xl sm:text-7xl font-black font-mono tracking-tight drop-shadow-md tabular-nums leading-none ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}>
                      {currentReps}
                    </span>
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider mt-1">repetições</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setCurrentReps(currentReps + 1);
                    }}
                    className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] rounded-2xl flex items-center justify-center active:scale-90 transition shadow-lg shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white text-3xl font-black'
                        : 'glass-card hover:bg-white/[0.1] border border-white/10 text-slate-100'
                    }`}
                    aria-label="Aumentar repetição"
                  >
                    <Plus className="w-7 h-7" />
                  </button>
                </div>

                {/* Weight / Extra Load Selector (>=48px touch targets, kg/lb, configurable step, 1-tap last weight) */}
                <div className={`w-full max-w-sm p-3 rounded-2xl text-xs border space-y-2.5 ${
                  isOutdoorMode
                    ? 'bg-black border-2 border-white text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-200">Carga Extra:</span>
                      <button
                        type="button"
                        onClick={() => {
                          const cur = getAppSettings();
                          saveAppSettings({ ...cur, weightUnit: weightUnit === 'kg' ? 'lb' : 'kg' });
                        }}
                        className="px-2.5 min-h-[48px] rounded-xl bg-white/10 text-cyan-300 font-black uppercase text-xs border border-white/10 active:scale-95"
                        aria-label="Alternar unidade kg ou lb"
                      >
                        {weightUnit}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {([0.5, 1, 2.5] as const).map(st => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            const cur = getAppSettings();
                            saveAppSettings({ ...cur, weightStep: st });
                          }}
                          className={`px-2.5 min-h-[48px] rounded-xl text-[11px] font-mono font-bold transition ${
                            weightStep === st
                              ? 'bg-cyan-500 text-slate-950 font-black'
                              : 'bg-white/5 text-slate-300 border border-white/10'
                          }`}
                        >
                          ±{st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`flex items-center justify-between gap-2 ${leftHandMode ? 'flex-row-reverse' : ''}`}>
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([15]);
                        const deltaKg = weightUnit === 'lb' ? weightStep / 2.20462 : weightStep;
                        setCurrentWeightKg(prev => Math.max(0, Number((prev - deltaKg).toFixed(2))));
                      }}
                      className="min-w-[48px] min-h-[48px] px-3 rounded-xl glass-card text-slate-100 font-black active:scale-90 flex items-center justify-center border border-white/15 text-xs"
                      aria-label={`Diminuir carga em ${weightStep}${weightUnit}`}
                    >
                      -{weightStep}
                    </button>

                    <span className="font-mono font-extrabold text-sm text-emerald-400 text-center tabular-nums flex-1">
                      {currentWeightKg > 0
                        ? `+${weightUnit === 'lb' ? (currentWeightKg * 2.20462).toFixed(1) : Number(currentWeightKg.toFixed(1))} ${weightUnit}`
                        : `0 ${weightUnit} (Livre)`}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([15]);
                        const deltaKg = weightUnit === 'lb' ? weightStep / 2.20462 : weightStep;
                        setCurrentWeightKg(prev => Number((prev + deltaKg).toFixed(2)));
                      }}
                      className="min-w-[48px] min-h-[48px] px-3 rounded-xl glass-card text-slate-100 font-black active:scale-90 flex items-center justify-center border border-white/15 text-xs"
                      aria-label={`Aumentar carga em ${weightStep}${weightUnit}`}
                    >
                      +{weightStep}
                    </button>
                  </div>

                  {lastRecordedWeightKg && Math.abs(currentWeightKg - lastRecordedWeightKg) > 0.05 && (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setCurrentWeightKg(lastRecordedWeightKg);
                      }}
                      className="w-full min-h-[48px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <span>Último treino: +{weightUnit === 'lb' ? (lastRecordedWeightKg * 2.20462).toFixed(1) : lastRecordedWeightKg} {weightUnit} — Aplicar</span>
                    </button>
                  )}
                </div>

                {/* Big Finish Set CTA (Jumbo Touch Target: min 68px height) */}
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([50]);
                    handleCompleteRepsSet();
                  }}
                  className={`w-full min-h-[68px] py-4 px-6 rounded-2xl font-black text-base tracking-wide flex items-center justify-center gap-2.5 shadow-xl transition active:scale-98 shrink-0 ${
                    isOutdoorMode
                      ? 'border-2 border-white bg-emerald-400 text-black shadow-2xl text-lg'
                      : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 shadow-emerald-500/25 hover:brightness-110 glow-emerald'
                  }`}
                >
                  <CheckCircle2 className="w-6 h-6 stroke-[3]" />
                  <span>CONCLUIR SÉRIE ({currentReps} REPS)</span>
                </button>

                {/* Cadence TUT Metronome */}
                <CadenceMetronome />
              </div>
            )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= PHASE 2: REST TIMER SCREEN ================= */
          <div className="w-full flex flex-col items-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
            {/* Alerta Visual de Descanso Concluído */}
            {showRestDoneAlert && (
              <div className="w-full p-4 rounded-3xl bg-emerald-500 text-slate-950 flex flex-col items-center justify-center space-y-2.5 animate-bounce shadow-2xl border-2 border-white">
                <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wider">
                  <BellRing className="w-6 h-6 fill-current animate-pulse" />
                  Descanso Finalizado!
                </div>
                <p className="text-xs font-bold text-slate-950 text-center">
                  Recuperação concluída. Hora de iniciar a próxima série!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([40]);
                    setShowRestDoneAlert(false);
                    advanceToNextSetOrExercise();
                  }}
                  className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-slate-950 text-white font-black text-sm active:scale-98 shadow-xl mt-1 flex items-center justify-center gap-2"
                >
                  <span>Iniciar Próxima Série Agora</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" />
                </button>
              </div>
            )}

            <div className="text-center">
              <span className="px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 glow-emerald">
                Intervalo de Recuperação
              </span>
              <h3 className={`text-xl sm:text-2xl font-black mt-2 tracking-tight ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}>
                Respire Fundo & Recupere
              </h3>
            </div>

            {/* Glowing Circular Countdown */}
            <div className={`relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center rounded-full transition-all duration-300 ${
              restSecondsLeft <= 3 && restSecondsLeft > 0 ? 'ring-8 ring-rose-500/80 bg-rose-500/10 animate-pulse' : ''
            }`}>
              <div className="absolute inset-4 rounded-full bg-emerald-500/5 blur-2xl animate-pulse" />
              <svg className="w-full h-full -rotate-90 filter drop-shadow-xl">
                <circle
                  cx="50%"
                  cy="50%"
                  r="80"
                  stroke={isOutdoorMode ? '#222222' : 'rgba(255,255,255,0.08)'}
                  strokeWidth="12"
                  fill="none"
                />
                <circle
                  cx="50%"
                  cy="50%"
                  r="80"
                  stroke={restSecondsLeft <= 5 ? '#f43f5e' : isOutdoorMode ? '#00FF88' : '#10b981'}
                  strokeWidth="12"
                  strokeDasharray={restCircumference}
                  strokeDashoffset={restStrokeDashoffset}
                  strokeLinecap="round"
                  fill="none"
                  className="transition-all duration-300"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  aria-hidden="true"
                  className={`text-6xl sm:text-7xl font-black font-mono tracking-tight tabular-nums transition-transform ${
                    restSecondsLeft <= 3
                      ? 'text-rose-500 scale-110 drop-shadow-[0_0_15px_rgba(244,63,94,0.8)]'
                      : restSecondsLeft <= 5
                      ? 'text-rose-400 animate-pulse'
                      : isOutdoorMode
                      ? 'text-[#00FF88]'
                      : 'text-slate-100'
                  }`}
                >
                  {formatMmSs(restSecondsLeft)}
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mt-1">
                  {isRestTimerRunning ? 'Descanso Ativo' : 'Descanso Pausado'}
                </span>
              </div>
            </div>

            {/* Presets Configuráveis de Descanso */}
            <div className="flex flex-col items-center space-y-1.5 w-full max-w-xs">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                Ajustar Tempo de Descanso:
              </span>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {[30, 45, 60, 90, 120, 180].map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleSetRestDuration(sec)}
                    className={`min-w-[48px] min-h-[48px] px-3 rounded-xl text-xs font-black transition active:scale-95 ${
                      restInitialSeconds === sec
                        ? 'bg-cyan-500 text-slate-950 shadow-md font-black'
                        : isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Rest Adjusters (-15s / Pause / +15s / Skip) with min 56px touch height (Fat-Finger Friendly) */}
            <div className={`flex items-center gap-2 w-full max-w-xs justify-center ${leftHandMode ? 'flex-row-reverse' : ''}`}>
              <button
                type="button"
                onClick={() => handleAdjustRest(-15)}
                className={`h-14 min-h-[56px] px-4 rounded-2xl text-xs font-black transition active:scale-95 flex items-center justify-center shrink-0 touch-manipulation ${
                  isOutdoorMode
                    ? 'border-2 border-white bg-black text-white'
                    : 'glass-card text-slate-200 hover:bg-white/[0.08]'
                }`}
                aria-label="Diminuir 15 segundos"
              >
                -15s
              </button>

              <button
                type="button"
                onClick={toggleRestTimer}
                className={`h-14 min-h-[56px] px-4 rounded-2xl text-xs font-black transition active:scale-95 flex items-center justify-center shrink-0 border touch-manipulation ${
                  !isRestTimerRunning
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-black shadow-md'
                    : isOutdoorMode
                    ? 'border-2 border-white bg-black text-white'
                    : 'glass-card text-slate-200 border-white/10 hover:text-white'
                }`}
                title={isRestTimerRunning ? 'Pausar descanso' : 'Retomar descanso'}
                aria-label={isRestTimerRunning ? 'Pausar descanso' : 'Retomar descanso'}
              >
                {isRestTimerRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([40]);
                  handleSkipRest();
                }}
                className={`h-14 min-h-[56px] px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xl transition active:scale-95 flex-1 truncate touch-manipulation ${
                  isOutdoorMode
                    ? 'border-2 border-white bg-emerald-400 text-black text-sm'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 shadow-emerald-500/25 hover:brightness-110 glow-emerald'
                }`}
                aria-label="Pular Descanso"
              >
                <SkipForward className="w-4 h-4 fill-current shrink-0" />
                <span className="truncate">Pular</span>
              </button>

              <button
                type="button"
                onClick={() => handleAdjustRest(15)}
                className={`h-14 min-h-[56px] px-4 rounded-2xl text-xs font-black transition active:scale-95 flex items-center justify-center shrink-0 touch-manipulation ${
                  isOutdoorMode
                    ? 'border-2 border-white bg-black text-white'
                    : 'glass-card text-slate-200 hover:bg-white/[0.08]'
                }`}
                aria-label="Aumentar 15 segundos"
              >
                +15s
              </button>
            </div>

            {/* Item 17: Pergunta Rápida de RIR (Repetições na Reserva) */}
            <div className="w-full glass-card rounded-2xl p-3.5 sm:p-4 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-200 block">
                    Repetições na Reserva (RIR)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Quantas repetições ainda aguentaria antes da falha total?
                  </span>
                </div>
                {currentRir !== null && (
                  <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                    RIR {currentRir === 3 ? '3+' : currentRir}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { val: 0, label: '0 (Falha)' },
                  { val: 1, label: '1 rep' },
                  { val: 2, label: '2 reps' },
                  { val: 3, label: '3+ reps' },
                ].map(({ val, label }) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleSelectRir(val)}
                    className={`min-h-[48px] rounded-xl text-xs font-bold transition active:scale-95 flex items-center justify-center border ${
                      currentRir === val
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md font-black'
                        : 'bg-white/[0.04] text-slate-300 border-white/5 hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Intensity / Joint Comfort Feedback during Rest */}
            <div className="w-full glass-card rounded-2xl p-3.5 sm:p-4 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">Como sentiu a última série?</span>
                {lastSetFeedback && (
                  <span className="text-[10px] text-emerald-400 font-semibold">Registrado</span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setLastSetFeedback('facil')}
                  className={`min-h-[48px] rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'facil' ? 'bg-cyan-500 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-300 hover:text-white'
                  }`}
                >
                  Fácil
                </button>
                <button
                  type="button"
                  onClick={() => setLastSetFeedback('ideal')}
                  className={`min-h-[48px] rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'ideal' ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-300 hover:text-white'
                  }`}
                >
                  Ideal
                </button>
                <button
                  type="button"
                  onClick={() => setLastSetFeedback('dificil')}
                  className={`min-h-[48px] rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'dificil' ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-300 hover:text-white'
                  }`}
                >
                  Pesado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLastSetFeedback('dor');
                    setShowAdaptationModal(true);
                  }}
                  className={`min-h-[48px] rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'dor' ? 'bg-rose-500 text-white font-bold' : 'bg-white/[0.04] text-rose-300 hover:text-white'
                  }`}
                >
                  Dor / Falha
                </button>
              </div>

              {(lastSetFeedback === 'dificil' || lastSetFeedback === 'dor') && (
                <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Sentiu desconforto?
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAdaptationModal(true)}
                    className="min-h-[48px] px-3 rounded-xl bg-cyan-500/15 text-xs font-bold text-cyan-300 hover:underline"
                  >
                    Trocar por regressão
                  </button>
                </div>
              )}
            </div>

            {/* Up Next Card Preview */}
            {nextExerciseData && (
              <div className="w-full glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs border border-white/10 shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  {nextExerciseData.videoThumbnail ? (
                    <img
                      src={nextExerciseData.videoThumbnail}
                      alt={nextExerciseData.name}
                      className="w-11 h-11 rounded-xl object-cover bg-black/40 border border-white/10 shrink-0 shadow-md"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl overflow-hidden border border-white/10 shrink-0 shadow-md bg-slate-900/60">
                      <ExerciseMedia exercise={nextExerciseData} mode="card" className="w-full h-full" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="text-emerald-400 font-extrabold block text-[10px] uppercase tracking-widest">
                      A Seguir:
                    </span>
                    <span className="font-black text-slate-100 text-xs sm:text-sm truncate block">
                      {nextExerciseData.name}
                    </span>
                    <span className="text-slate-400 block text-[10px] sm:text-[11px] mt-0.5 font-medium truncate">
                      {nextIsSameExercise ? `Série ${setIndex + 2} de ${currentRoutineExercise.sets}` : 'Primeira série do próximo'}
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 glow-emerald shrink-0">
                  <Play className="w-4 h-4 fill-current" />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Workout Navigation Bar (Equal 56px height, 3-column grid; mirrored in Left-Hand Mode) */}
      <footer className="w-full shrink-0 glass-panel border-t border-white/10 backdrop-blur-2xl px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] box-border">
        <div className="grid grid-cols-3 gap-2 w-full max-w-md mx-auto">
          {/* Button 1: Anterior */}
          <button
            type="button"
            disabled={isFirstSetOfFirstExercise}
            onClick={handlePreviousStep}
            className={`h-14 min-h-[56px] rounded-2xl glass-card text-slate-200 text-xs sm:text-sm font-bold flex items-center justify-center gap-1 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/[0.08] active:scale-95 transition touch-manipulation ${
              leftHandMode ? 'order-3' : 'order-1'
            }`}
            aria-label="Série anterior"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Anterior</span>
          </button>

          {/* Button 2: Finalizar Treino (Destaque Principal) */}
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([30]);
              handleTriggerFinish();
            }}
            className="order-2 h-14 min-h-[56px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 hover:brightness-110 active:scale-95 transition glow-emerald touch-manipulation"
            aria-label="Finalizar Treino"
          >
            <span>Finalizar</span>
          </button>

          {/* Button 3: Próximo */}
          <button
            type="button"
            disabled={isLastSetOfLastExercise}
            onClick={handleNextStep}
            className={`h-14 min-h-[56px] rounded-2xl glass-card text-slate-200 text-xs sm:text-sm font-bold flex items-center justify-center gap-1 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/[0.08] active:scale-95 transition touch-manipulation ${
              leftHandMode ? 'order-1' : 'order-3'
            }`}
            aria-label="Próxima série"
          >
            <span>Próximo</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>

      {/* Slide-over Posture Drawer during Workout (com troca direta para regressão/adaptação) */}
      {showPostureDrawer && currentExerciseData && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setShowPostureDrawer(false)}
        >
          <div
            className="w-full max-w-xl max-h-[min(88dvh,calc(100dvh-2rem))] glass-panel border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm text-slate-100 flex items-center gap-2 tracking-tight">
                <HelpCircle className="w-4 h-4 text-emerald-400" />
                Guia de Postura: {currentExerciseData.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowPostureDrawer(false)}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="Fechar guia de postura"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
              <ExercisePostureVisual exercise={currentExerciseData} />
              <MuscleMap
                primaryMuscles={currentExerciseData.primaryMuscles}
                secondaryMuscles={currentExerciseData.secondaryMuscles}
                size="sm"
              />
              {((currentExerciseData.regressoes && currentExerciseData.regressoes.length > 0) ||
                (currentExerciseData.adaptacoes && Object.keys(currentExerciseData.adaptacoes).length > 0)) && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-2.5 text-xs">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Alternativas Mais Seguras (Trocar Agora)
                  </span>
                  <div className="space-y-2">
                    {[
                      ...(currentExerciseData.regressoes || []),
                      ...Object.values(currentExerciseData.adaptacoes || {}).flat(),
                    ]
                      .filter((id, idx, arr): id is string => Boolean(id) && arr.indexOf(id) === idx)
                      .slice(0, 4)
                      .map(altId => {
                        const target = getExerciseById(altId);
                        if (!target) return null;
                        return (
                          <div key={altId} className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-bold text-slate-100 block truncate">{target.name}</span>
                              <span className="text-[10px] text-slate-400">{target.difficulty} • {target.category}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                handleSwapCurrentExercise(target);
                                setShowPostureDrawer(false);
                              }}
                              className="min-h-[48px] px-3.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs shrink-0 active:scale-95"
                            >
                              Trocar por esta versão
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
              {currentExerciseData.reviewedBy && (
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                    ✓ Revisão Técnica Biomecânica
                  </span>
                  <p className="text-slate-200 font-bold">
                    {currentExerciseData.reviewedBy.name} • {currentExerciseData.reviewedBy.cref}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {currentExerciseData.reviewedBy.specialty}
                  </p>
                </div>
              )}
              {currentExerciseData.safetyCautions && currentExerciseData.safetyCautions.length > 0 && (
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Atenção & Proteção Articular
                  </span>
                  <ul className="list-disc list-inside text-[11px] text-rose-200/90 space-y-1">
                    {currentExerciseData.safetyCautions.map((caution, i) => (
                      <li key={i}>{caution}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="p-4 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] border-t border-white/10 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowPostureDrawer(false)}
                className="min-h-[48px] px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/25 glow-emerald"
              >
                Continuar Treino
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over In-Workout Adaptation & Regression Drawer */}
      {showAdaptationModal && currentExerciseData && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setShowAdaptationModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[min(85dvh,calc(100dvh-2rem))] glass-panel border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  Ajuste sem Interromper a Sessão
                </span>
                <h3 className="font-black text-sm text-slate-100">
                  Trocar: {currentExerciseData.name}
                </h3>
              </div>
              <button
                onClick={() => setShowAdaptationModal(false)}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="Fechar adaptações"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {/* Regressões Diretas */}
              {currentExerciseData.regressoes && currentExerciseData.regressoes.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
                    Regressão Direta (Carga Mais Leve):
                  </span>
                  {currentExerciseData.regressoes.map(regId => {
                    const target = getExerciseById(regId);
                    if (!target) return null;
                    return (
                      <div key={regId} className="glass-card p-3 rounded-2xl border border-white/10 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-slate-100">{target.name}</div>
                          <div className="text-[10px] text-slate-400">{target.difficulty} • {target.category}</div>
                        </div>
                        <button
                          onClick={() => handleSwapCurrentExercise(target)}
                          className="min-h-[48px] px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs shadow-md active:scale-95 shrink-0"
                        >
                          Trocar Agora
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Adaptações por Articulação */}
              {currentExerciseData.adaptacoes && Object.keys(currentExerciseData.adaptacoes).length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
                    Adaptações por Desconforto Articular:
                  </span>
                  {Object.entries(currentExerciseData.adaptacoes).map(([joint, altIds]) => (
                    <div key={joint} className="glass-card p-3 rounded-2xl border border-white/5 space-y-2">
                      <span className="text-[11px] font-bold text-amber-300 capitalize">
                        Para alívio no {joint}:
                      </span>
                      <div className="space-y-2 pl-2">
                        {altIds?.map(altId => {
                          const target = getExerciseById(altId);
                          if (!target) return null;
                          return (
                            <div key={altId} className="flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-200">{target.name}</span>
                              <button
                                onClick={() => handleSwapCurrentExercise(target)}
                                className="min-h-[48px] px-3 py-1 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs active:scale-95 shrink-0"
                              >
                                Usar esta versão
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 pb-[max(0.75rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))] border-t border-white/10 flex justify-end shrink-0">
              <button
                onClick={() => setShowAdaptationModal(false)}
                className="min-h-[48px] px-5 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white"
              >
                Manter Exercício Atual
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Quick Progression & Regression Ladder Drawer */}
      {showProgressionDrawer && currentExerciseData && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setShowProgressionDrawer(false)}
        >
          <div
            className="w-full max-w-lg max-h-[min(90dvh,calc(100dvh-2rem))] bg-slate-900 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <ArrowUpDown className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="font-black text-sm text-slate-100">
                    Escada de Progressões: {currentExerciseData.name}
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Orientações de alavanca para facilitar ou intensificar
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProgressionDrawer(false)}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <QuickProgressionReference
                exercise={currentExerciseData}
                onSelectExercise={ex => {
                  handleSwapCurrentExercise(ex);
                  setShowProgressionDrawer(false);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Dialog (com opção Pausar e Sair para não perder nada) */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-workout-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-full max-w-sm glass-panel border border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <h3 id="exit-workout-title" className="text-lg font-black text-slate-100 tracking-tight">
              Sair do Treino em Andamento?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              Suas séries concluídas estão salvas com segurança no aparelho. Escolha como deseja prosseguir:
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([30]);
                  setShowExitConfirm(false);
                  if (activeBackupSnapshotRef.current) {
                    saveActiveWorkoutBackup({
                      ...activeBackupSnapshotRef.current,
                      isWorkoutPaused: true,
                      timestamp: Date.now(),
                    });
                  }
                  onExitWorkout(true);
                }}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition active:scale-98 shadow-md"
              >
                Pausar e Sair (Retomar Depois)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  handleTriggerFinish();
                }}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs transition active:scale-98 glow-emerald"
              >
                Concluir e Salvar no Histórico
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  clearActiveWorkoutBackup();
                  onExitWorkout(false);
                }}
                className="w-full min-h-[48px] py-2.5 px-4 rounded-2xl bg-rose-500/10 text-rose-300 border border-rose-500/25 text-xs font-bold hover:bg-rose-500/20 transition active:scale-98"
              >
                Descartar Sessão e Sair
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full min-h-[48px] py-2 px-4 rounded-2xl text-slate-400 hover:text-white text-xs font-bold transition"
              >
                Continuar Treinando
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Espelho Biomecânico Local */}
      {showMirrorModal && (
        <BiomechanicMirrorModal
          onClose={() => setShowMirrorModal(false)}
          exerciseName={currentExerciseData?.name}
          postureCue={currentExerciseData?.executionSteps?.[0]?.description}
        />
      )}

      {/* Check-in Diário de Contexto */}
      {showCheckinModal && (
        <DailyContextCheckinModal
          routine={activeRoutine}
          onApplyContext={(newRoutine, _msg) => {
            setActiveRoutine(newRoutine);
            setShowCheckinModal(false);
          }}
          onClose={() => setShowCheckinModal(false)}
        />
      )}

      {/* Item 15: Rotina guiada de aquecimento articular pré-treino de 3min */}
      {showWarmupModal && (
        <WarmupChecklistModal
          routine={routine}
          onComplete={() => setShowWarmupModal(false)}
          onSkip={() => setShowWarmupModal(false)}
        />
      )}
    </div>
  );
};
