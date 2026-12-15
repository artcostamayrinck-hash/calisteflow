import { useState, useEffect, useRef } from 'react';
import type { Routine, WorkoutSession, WorkoutExerciseRecord, MuscleGroup, ActiveWorkoutBackup, Exercise, PersonalRecord } from '../../types';
import { getPersonalExercise, personalExercisePhoto } from '../../data/personalExercises';
import { PersonalExercisePhotoBlock } from '../exercises/PersonalExercisePhoto';

/** Converte a base nova para o formato que o player já consome. */
function personalAsExercise(id: string): Exercise | undefined {
  const personal = getPersonalExercise(id);
  if (!personal) return undefined;
  return {
    id: personal.id,
    name: personal.name,
    category: 'Full Body',
    difficulty: 'Intermediário',
    type: 'reps',
    primaryMuscles: [],
    secondaryMuscles: [],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 60,
    description: personal.description,
    executionSteps: [],
    commonMistakes: [],
    breathingTip: '',
    fase: 'treino',
    animationType: 'pushup',
  };
}

function resolveExercise(id: string): Exercise | undefined {
  return personalAsExercise(id);
}
import { soundManager } from '../../utils/audio';
import { getAppSettings, saveAppSettings, formatWeightValue } from '../../utils/appSettings';
import { saveActiveWorkoutBackup, clearActiveWorkoutBackup, checkAndRecordPR } from '../../utils/storage';
import { applySetRpe, applySetRest } from '../../utils/trainingIntelligence';
import { speechVoice } from '../../utils/speechVoice';
import { CadenceMetronome } from './CadenceMetronome';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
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
  BellRing,
  Eye,
  EyeOff,
  MoreVertical,
  Dumbbell,
} from 'lucide-react';

interface WorkoutPlayerProps {
  routine: Routine;
  sourceDay?: number;
  onFinishWorkout: (session: WorkoutSession) => void;
  onExitWorkout: () => void;
  initialBackup?: ActiveWorkoutBackup | null;
}

export const WorkoutPlayer: React.FC<WorkoutPlayerProps> = ({
  routine,
  sourceDay,
  onFinishWorkout,
  onExitWorkout,
  initialBackup,
}) => {
  useBodyScrollLock(true);

  // Navigation & Step State (supports restoring from active backup)
  const [exerciseIndex, setExerciseIndex] = useState<number>(initialBackup?.exerciseIndex || 0);
  const [setIndex, setSetIndex] = useState<number>(initialBackup?.setIndex || 0);
  const [phase, setPhase] = useState<'exercise' | 'rest'>(initialBackup?.phase || 'exercise');

  // Timers & Pause timestamp tracking
  const [totalElapsedSeconds, setTotalElapsedSeconds] = useState<number>(initialBackup?.totalElapsedSeconds || 0);
  const [isWorkoutPaused, setIsWorkoutPaused] = useState<boolean>(initialBackup?.isWorkoutPaused || false);
  const [pausedAtTimestamp, setPausedAtTimestamp] = useState<number | null>(null);
  const [totalPausedDurationMs, setTotalPausedDurationMs] = useState<number>(0);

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
  const restStartedAtRef = useRef<number | null>(null);

  // Isometric Exercise Timer State (Timestamp-based)
  const [isometricTimerRunning, setIsometricTimerRunning] = useState<boolean>(false);
  const [isometricTargetTimestamp, setIsometricTargetTimestamp] = useState<number | null>(null);
  const [isometricSecondsLeft, setIsometricSecondsLeft] = useState<number>(initialBackup?.isometricSecondsLeft || 30);
  const [isometricInitialSeconds, setIsometricInitialSeconds] = useState<number>(initialBackup?.isometricSecondsLeft || 30);
  const [overrideExecutionType, setOverrideExecutionType] = useState<'reps' | 'isometric' | null>(null);

  // D3: Contagem preparatória de 5 segundos para isometria
  const [countdown5s, setCountdown5s] = useState<number | null>(null);

  // D5: Modo Foco (distraction-free) e Modo Outdoor (Alto Contraste para Luz Solar Direta)
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isOutdoorMode, setIsOutdoorMode] = useState<boolean>(() => getAppSettings().outdoorMode);

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));

  // Voice narration & audio coach state
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => getAppSettings().voiceEnabled);
  const [weightUnit] = useState<'kg' | 'lb'>(() => getAppSettings().weightUnit || 'kg');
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

  // Current set reps & load adjustment
  const [currentReps, setCurrentReps] = useState<number>(10);
  const [currentWeightKg, setCurrentWeightKg] = useState<number>(initialBackup?.currentWeightKg || 0);

  // Audio / Sound toggle
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Active routine state (fixa; sem adaptação durante o treino)
  const [activeRoutine] = useState<Routine>(routine);

  // Posture modal drawer
  const [showPostureDrawer, setShowPostureDrawer] = useState<boolean>(false);

  // Escada rápida de progressões e regressões

  // Adaptation / Regression drawer

  // Quick notice banner
  const [quickNotice, setQuickNotice] = useState<string | null>(null);

  // Anúncios curtos para leitores de tela (descanso e troca de exercício).
  const [srAnnouncement, setSrAnnouncement] = useState<string>('');

  // Unlocked progressions to recommend
  const [unlockedProgressions, setUnlockedProgressions] = useState<Array<{ from: string; to: string; toName: string }>>([]);

  // Set comfort / effort feedback
  const [lastSetFeedback, setLastSetFeedback] = useState<'facil' | 'ideal' | 'dificil' | 'dor' | null>(null);

  // Confirmação de encerramento
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  // Menu compacto do topo (Outdoor, Foco, Tela cheia)
  const [showHudMenu, setShowHudMenu] = useState<boolean>(false);

  // Completed records tracking (restores from backup if available)
  const [sessionStartTime] = useState<string>(initialBackup?.sessionStartTime || new Date().toISOString());
  const [completedRecords, setCompletedRecords] = useState<WorkoutExerciseRecord[]>(() => {
    if (initialBackup?.completedRecords && initialBackup.completedRecords.length > 0) {
      return initialBackup.completedRecords;
    }
    return routine.exercises.map(re => {
      const ex = resolveExercise(re.exerciseId);
      return {
        exerciseId: re.exerciseId,
        exerciseName: ex ? ex.name : re.exerciseId,
        perSide: getPersonalExercise(re.exerciseId)?.perSide === true,
        isWarmup: re.isWarmup === true,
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
  const warmupBlockItems = activeRoutine.exercises.filter(item => item.isWarmup);
  const warmupBlockPhoto = warmupBlockItems.length > 0
    ? personalExercisePhoto(getPersonalExercise(warmupBlockItems[0].exerciseId) ?? { id: '', name: '', description: '' })
    : undefined;
  const currentExerciseData = resolveExercise(currentRoutineExercise.exerciseId);
  const activeExecutionType = overrideExecutionType || ((currentRoutineExercise.targetHoldSeconds ?? 0) > 0 || currentExerciseData?.type === 'isometric' ? 'isometric' : 'reps');
  const isIsometric = activeExecutionType === 'isometric';

  // RPE da série concluída fica preso ao número real da série (não à próxima).
  const recordSetFeedback = (feedback: 'facil' | 'ideal' | 'dificil' | 'dor', rpe: number | null) => {
    setLastSetFeedback(feedback);
    if (rpe === null) return;
    setCompletedRecords(prev => applySetRpe(prev, exerciseIndex, setIndex, rpe));
    setSrAnnouncement(`RPE ${rpe} registrado`);
  };

  // Descanso real: do fim da série até o início da próxima, inclusive ao pular.
  const recordActualRest = () => {
    const startedAt = restStartedAtRef.current;
    if (startedAt === null) return;
    restStartedAtRef.current = null;
    const elapsed = Math.max(0, Math.min(restInitialSeconds, Math.round((Date.now() - startedAt) / 1000)));
    setCompletedRecords(prev => applySetRest(prev, exerciseIndex, setIndex, elapsed));
  };

  // Advance to next set or exercise after rest
  const advanceToNextSetOrExercise = () => {
    recordActualRest();
    setLastSetFeedback(null);
    setRestTargetTimestamp(null);
    setShowRestDoneAlert(false);
    setIsRestTimerRunning(true);
    setOverrideExecutionType(null);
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
    const isMainPhase = !currentRoutineExercise.isWarmup;
    if (isMainPhase && currentReps > 0 && currentExerciseData) {
      const { isNewPR, record } = checkAndRecordPR(
        currentExerciseData.id,
        currentExerciseData.name,
        currentReps,
        'reps'
      );
      if (isNewPR) {
        soundManager.playSuccessChime();
        setSessionPRs(prev => [...prev.filter(p => p.exerciseId !== currentExerciseData.id), record]);
        setQuickNotice(` Recorde pessoal: ${record.value} reps em ${currentExerciseData.name}!`);
        setTimeout(() => setQuickNotice(null), 5000);
      }
    }

    const isLastSet = setIndex >= currentRoutineExercise.sets - 1;
    const isLastExercise = exerciseIndex >= activeRoutine.exercises.length - 1;

    // Check advancement criterion celebration on completing exercise sets
    if (isLastSet && currentExerciseData?.progressoes && currentExerciseData.progressoes.length > 0) {
      const targetReps = currentRoutineExercise.targetReps || currentExerciseData.defaultReps || 10;
      if (currentReps >= targetReps) {
        const nextProgId = currentExerciseData.progressoes[0];
        const nextProgEx = resolveExercise(nextProgId);
        if (nextProgEx) {
          setUnlockedProgressions(prev => {
            if (prev.some(p => p.to === nextProgId)) return prev;
            return [...prev, { from: currentExerciseData.name, to: nextProgId, toName: nextProgEx.name }];
          });
          setQuickNotice(` Meta atingida em ${currentExerciseData.name}! Próxima progressão sugerida: ${nextProgEx.name}`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    if (isLastSet && isLastExercise) {
      soundManager.playSuccessChime();
      handleTriggerFinish();
      return;
    }

    const restTime = currentRoutineExercise.restSeconds ?? 60;
    if (restTime <= 0) {
      // Sem descanso: vai direto para a próxima série, sem tela de cronômetro.
      restStartedAtRef.current = Date.now();
      advanceToNextSetOrExercise();
      return;
    }
    setLastSetFeedback(null);
    restStartedAtRef.current = Date.now();
    setRestInitialSeconds(restTime);
    setRestSecondsLeft(restTime);
    setRestTargetTimestamp(Date.now() + restTime * 1000);
    setPhase('rest');
    setSrAnnouncement(`Descanso de ${restTime} segundos iniciado.`);
    soundManager.playCountdownBeep();
    const nextExercise = (setIndex < currentRoutineExercise.sets - 1)
      ? currentExerciseData?.name
      : (activeRoutine.exercises[exerciseIndex + 1] ? (resolveExercise(activeRoutine.exercises[exerciseIndex + 1].exerciseId)?.name || 'próximo exercício') : undefined);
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
    const isMainPhase = !currentRoutineExercise.isWarmup;
    if (isMainPhase && currentExerciseData && completedSec > 0) {
      const { isNewPR, record } = checkAndRecordPR(
        currentExerciseData.id,
        currentExerciseData.name,
        completedSec,
        'isometric_seconds'
      );
      if (isNewPR) {
        soundManager.playSuccessChime();
        setSessionPRs(prev => [...prev.filter(p => p.exerciseId !== currentExerciseData.id), record]);
        setQuickNotice(` Recorde de isometria: ${record.value}s em ${currentExerciseData.name}!`);
        setTimeout(() => setQuickNotice(null), 5000);
      }
    }

    const isLastSet = setIndex >= currentRoutineExercise.sets - 1;
    const isLastExercise = exerciseIndex >= activeRoutine.exercises.length - 1;

    // Check advancement criterion for isometric
    if (isLastSet && currentExerciseData?.progressoes && currentExerciseData.progressoes.length > 0) {
      const targetSec = currentRoutineExercise.targetHoldSeconds || currentExerciseData.defaultHoldSeconds || 20;
      if (completedSec >= targetSec) {
        const nextProgId = currentExerciseData.progressoes[0];
        const nextProgEx = resolveExercise(nextProgId);
        if (nextProgEx) {
          setUnlockedProgressions(prev => {
            if (prev.some(p => p.to === nextProgId)) return prev;
            return [...prev, { from: currentExerciseData.name, to: nextProgId, toName: nextProgEx.name }];
          });
          setQuickNotice(` Meta atingida em ${currentExerciseData.name}! Próxima progressão: ${nextProgEx.name}`);
          setTimeout(() => setQuickNotice(null), 5000);
        }
      }
    }

    if (isLastSet && isLastExercise) {
      soundManager.playSuccessChime();
      handleTriggerFinish();
      return;
    }

    const restTime = currentRoutineExercise.restSeconds ?? 60;
    if (restTime <= 0) {
      // Sem descanso: vai direto para a próxima série, sem tela de cronômetro.
      restStartedAtRef.current = Date.now();
      advanceToNextSetOrExercise();
      return;
    }
    setLastSetFeedback(null);
    restStartedAtRef.current = Date.now();
    setRestInitialSeconds(restTime);
    setRestSecondsLeft(restTime);
    setRestTargetTimestamp(Date.now() + restTime * 1000);
    setPhase('rest');
    setSrAnnouncement(`Descanso de ${restTime} segundos iniciado.`);
    soundManager.playCountdownBeep();
    const nextExercise = (setIndex < currentRoutineExercise.sets - 1)
      ? currentExerciseData?.name
      : (activeRoutine.exercises[exerciseIndex + 1] ? (resolveExercise(activeRoutine.exercises[exerciseIndex + 1].exerciseId)?.name || 'próximo exercício') : undefined);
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

  // Request Screen Wake Lock with re-acquisition on visibilitychange & lock-screen catchup
  useEffect(() => {
    let wakeLock: any = null;
    const requestLock = async () => {
      const settings = getAppSettings();
      if (!settings.wakeLockEnabled) return;
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        try {
          wakeLock = await (navigator as any).wakeLock?.request('screen');
        } catch {
          // Ignore
        }
      }
    };

    requestLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestLock();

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
      } else if (document.visibilityState === 'hidden') {
        // App going to background: take snapshot immediately for bulletproof recovery
        saveActiveWorkoutBackup({
          routine,
          sourceDay,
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
          currentWeightKg,
        });
      }
    };

    const handleBeforeUnload = () => {
      saveActiveWorkoutBackup({
        routine,
        sourceDay,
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
        currentWeightKg,
      });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      wakeLock?.release?.().catch(() => {});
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
    routine,
    sourceDay,
    exerciseIndex,
    setIndex,
    totalElapsedSeconds,
    completedRecords,
    isometricSecondsLeft,
    currentWeightKg,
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

  // Overall Workout Elapsed Timer (Interval tick + state tracker)
  useEffect(() => {
    if (isWorkoutPaused) return;
    const interval = setInterval(() => {
      setTotalElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isWorkoutPaused]);

  // Active workout snapshot for crash/tab-close recovery
  useEffect(() => {
    saveActiveWorkoutBackup({
      routine,
      sourceDay,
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
      currentWeightKg,
    });
  }, [
    routine,
    sourceDay,
    exerciseIndex,
    setIndex,
    phase,
    isWorkoutPaused,
    completedRecords,
    sessionStartTime,
    restTargetTimestamp,
    isometricSecondsLeft,
    currentWeightKg,
  ]);

  const lastRestAlertSecondRef = useRef<number | null>(null);
  const lastIsoAlertSecondRef = useRef<number | null>(null);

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
        speechVoice.speak('Descanso concluído! Prepare-se para a próxima série.');
        setSrAnnouncement('Descanso concluído. Prepare-se para a próxima série.');
        setRestTargetTimestamp(null);
        setShowRestDoneAlert(true);
        setIsRestTimerRunning(false);
        lastRestAlertSecondRef.current = null;
        return;
      }

      if (remaining <= 3 && remaining > 0 && lastRestAlertSecondRef.current !== remaining) {
        lastRestAlertSecondRef.current = remaining;
        soundManager.playCountdownBeep();
        soundManager.triggerHaptic([70]);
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
        setSrAnnouncement(
          `Exercício ${exerciseIndex + 1} de ${activeRoutine.exercises.length}: ${currentExerciseData.name}. Série ${setIndex + 1} de ${currentRoutineExercise.sets}.`
        );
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
      return;
    }

    const checkIsometricTime = () => {
      const remaining = Math.max(0, Math.ceil((isometricTargetTimestamp - Date.now()) / 1000));
      setIsometricSecondsLeft(remaining);

      if (remaining <= 0) {
        soundManager.playSuccessChime();
        soundManager.triggerHaptic([200, 100, 200, 100, 400]);
        speechVoice.speak('Série isométrica concluída!');
        setIsometricTimerRunning(false);
        setIsometricTargetTimestamp(null);
        lastIsoAlertSecondRef.current = null;
        handleCompleteIsometricSet();
        return;
      }

      if (remaining <= 3 && remaining > 0 && lastIsoAlertSecondRef.current !== remaining) {
        lastIsoAlertSecondRef.current = remaining;
        soundManager.playCountdownBeep();
        soundManager.triggerHaptic([70]);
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
      const next = Math.max(0, Math.min(300, prev + deltaSeconds));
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

  const handleTriggerFinish = () => {
    let totalSetsDone = 0;
    let totalRepsDone = 0;
    let totalIsoSecDone = 0;

    completedRecords.forEach(ex => {
      const isWarmupOrStretch = ex.isWarmup === true;
      ex.sets.forEach(s => {
        if (s.completed) {
          // Aquecimento não conta no volume de séries ou repetições de sobrecarga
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
          const ex = resolveExercise(re.exerciseId);
          return ex ? [...ex.primaryMuscles, ...ex.secondaryMuscles] : [];
        })
      )
    ) as MuscleGroup[];

    const progressionSummary = unlockedProgressions.length > 0
      ? ` Progressões recomendadas com base nas metas atingidas hoje: ${unlockedProgressions.map(p => `${p.from}  ${p.toName}`).join(' | ')}`
      : undefined;

    const session: WorkoutSession = {
      id: `workout-${Date.now()}`,
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      sourceDay: sourceDay ?? initialBackup?.sourceDay,
      startTime: sessionStartTime,
      endTime: new Date().toISOString(),
      durationSeconds: totalElapsedSeconds,
      exercises: completedRecords.filter(record => record.isWarmup !== true),
      totalSetsCompleted: totalSetsDone || 1,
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
    soundManager.enabled = !soundEnabled;
    setSoundEnabled(!soundEnabled);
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
    : resolveExercise(routine.exercises[exerciseIndex + 1]?.exerciseId ?? '');
  const nextPersonal = nextExerciseData ? getPersonalExercise(nextExerciseData.id) : undefined;
  const nextPersonalPhoto = nextPersonal ? personalExercisePhoto(nextPersonal) : undefined;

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
      className={`light-scope player-surface fixed inset-0 z-50 flex flex-col justify-between h-[100dvh] max-h-[100dvh] w-full overflow-hidden select-none box-border ${
        isOutdoorMode
          ? 'bg-black text-white'
          : 'bg-[#060913] text-slate-100'
      }`}
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      {/* Top HUD Bar */}
      <header
        className={`px-3 pt-[max(0.625rem,env(safe-area-inset-top,0.625rem))] pb-2.5 sm:px-4 sm:py-3 border-b flex items-center justify-between gap-2 shrink-0 w-full min-w-0 ${
          isOutdoorMode
            ? 'bg-black border-white/20'
            : 'glass-panel border-white/[0.08] backdrop-blur-2xl'
        }`}
      >
        {/* Workout elapsed timer & Pause */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={toggleWorkoutPause}
            className={`w-11 h-11 rounded-2xl border transition active:scale-95 flex items-center justify-center shrink-0 ${
              isWorkoutPaused
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 glow-amber'
                : isOutdoorMode
                ? 'bg-black text-white border-2 border-white'
                : 'glass-card text-slate-300 hover:text-white border-white/10'
            }`}
            title={isWorkoutPaused ? 'Retomar treino' : 'Pausar treino'}
            aria-label={isWorkoutPaused ? 'Retomar treino' : 'Pausar treino'}
          >
            {isWorkoutPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 sm:gap-1.5 text-xs font-mono font-bold text-emerald-400">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="tracking-wider tabular-nums inline-block min-w-[38px] sm:min-w-[42px]">{formatMmSs(totalElapsedSeconds)}</span>
              {getAppSettings().wakeLockEnabled && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[0.75rem] uppercase font-sans px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30 shrink-0" title="Tela ativa (Wake Lock ligado)">
                  <Sun className="w-2.5 h-2.5 text-emerald-400" />
                  Tela Ativa
                </span>
              )}
              {isWorkoutPaused && (
                <span className="text-[0.75rem] uppercase font-sans px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 shrink-0">
                  Pausado
                </span>
              )}
            </div>
            <div className={`text-[0.75rem] font-semibold truncate block w-full max-w-full ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
              {routine.title}
            </div>
          </div>
        </div>

        {/* Right HUD Controls: Sound, Exit e menu compacto (Outdoor, Foco, Tela cheia) */}
        <div className="flex items-center gap-1.5 shrink-0 relative">
          <button
            type="button"
            onClick={toggleSound}
            className={`w-11 h-11 rounded-2xl border transition active:scale-95 flex items-center justify-center shrink-0 ${
              soundEnabled
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 glow-emerald'
                : 'glass-card text-slate-500 border-white/5'
            }`}
            title={soundEnabled ? 'Silenciar bipes' : 'Ativar bipes de áudio'}
            aria-label={soundEnabled ? 'Silenciar bipes' : 'Ativar bipes de áudio'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="w-11 h-11 rounded-2xl glass-card text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 border border-white/10 transition active:scale-95 flex items-center justify-center shrink-0"
            title="Encerrar ou Sair do Treino"
            aria-label="Encerrar ou Sair do Treino"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowHudMenu(prev => !prev)}
            aria-label="Mais opções do treino"
            aria-expanded={showHudMenu}
            className="w-11 h-11 rounded-2xl glass-card text-slate-400 hover:text-white border border-white/10 transition active:scale-95 flex items-center justify-center shrink-0"
            title="Mais opções"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {showHudMenu && (
            <div role="menu" aria-label="Mais opções do treino" className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-1.5 flex flex-col gap-1 shadow-2xl">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  soundManager.triggerHaptic([30]);
                  setIsOutdoorMode(prev => {
                    const next = !prev;
                    const set = getAppSettings();
                    saveAppSettings({ ...set, outdoorMode: next });
                    return next;
                  });
                  setShowHudMenu(false);
                }}
                aria-label={isOutdoorMode ? 'Desativar Modo Outdoor' : 'Ativar Modo Outdoor'}
                className="min-h-11 px-3 rounded-xl text-left text-[0.8125rem] font-semibold text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] flex items-center gap-2"
              >
                <Sun className={`w-4 h-4 ${isOutdoorMode ? 'text-amber-400' : 'text-slate-400'}`} aria-hidden="true" />
                {isOutdoorMode ? 'Desligar Modo Outdoor' : 'Modo Outdoor (sol)'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  soundManager.triggerHaptic([25]);
                  setIsFocusMode(prev => !prev);
                  setShowHudMenu(false);
                }}
                aria-label={isFocusMode ? 'Sair do Modo Foco' : 'Ativar Modo Foco'}
                className="min-h-11 px-3 rounded-xl text-left text-[0.8125rem] font-semibold text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] flex items-center gap-2"
              >
                {isFocusMode ? <EyeOff className="w-4 h-4 text-purple-300" aria-hidden="true" /> : <Eye className="w-4 h-4 text-slate-400" aria-hidden="true" />}
                {isFocusMode ? 'Sair do Modo Foco' : 'Modo Foco (tela limpa)'}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { void toggleFullscreen(); setShowHudMenu(false); }}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="min-h-11 px-3 rounded-xl text-left text-[0.8125rem] font-semibold text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] flex items-center gap-2"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4 text-slate-400" aria-hidden="true" /> : <Maximize2 className="w-4 h-4 text-slate-400" aria-hidden="true" />}
                {isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              </button>
            </div>
          )}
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

      {/* Audio Coach Hands-Free Bar */}
      <div className="w-full px-3 py-1.5 bg-slate-950/70 border-b border-white/5 flex items-center justify-between text-xs shrink-0 select-none">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = speechVoice.toggleVoice();
              setVoiceEnabled(next);
            }}
            className={`flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl text-[0.75rem] font-bold transition active:scale-95 ${
              voiceEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-white/5 text-slate-400 border border-white/5 hover:text-slate-200'
            }`}
            title="Ativar ou desativar narração por voz (Audio Coach)"
            aria-label="Ativar ou desativar narração por voz"
          >
            <BellRing className={`w-3.5 h-3.5 ${voiceEnabled ? 'text-emerald-400 animate-pulse' : ''}`} />
            <span>{voiceEnabled ? 'Voz: Ativa' : 'Voz: Desligada'}</span>
          </button>

          {voiceEnabled && (
            <button
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([20]);
                speechVoice.repeatLastSpeech();
              }}
              className="flex items-center gap-1 min-h-11 px-2 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-[0.75rem] font-semibold border border-white/5 active:scale-95"
              title="Repetir última instrução falada"
              aria-label="Repetir última instrução falada"
            >
              <RotateCcw className="w-3 h-3 text-cyan-400" />
              <span className="hidden sm:inline">Repetir</span>
            </button>
          )}
        </div>

        {voiceEnabled && (
          <div className="flex items-center gap-1">
            <span className="text-[0.75rem] text-slate-400 mr-1 hidden sm:inline">Velocidade:</span>
            {[0.8, 1.0, 1.2].map(speed => (
              <button
                key={speed}
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([15]);
                  speechVoice.setSpeed(speed);
                  setSpeechSpeed(speed);
                }}
                className={`min-w-11 min-h-11 px-1.5 py-0.5 rounded-lg text-[0.75rem] font-bold font-mono transition ${
                  Math.abs(speechSpeed - speed) < 0.05
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
                title={`Velocidade de narração ${speed}x`}
              >
                {speed}x
              </button>
            ))}
          </div>
        )}
      </div>

      {/* D3: Overlay de Contagem Preparatória de 5 Segundos para Isometria */}
      {countdown5s !== null && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 backdrop-blur-md animate-in fade-in duration-200 p-6 text-center">
          <p className="text-xs sm:text-sm font-bold uppercase tracking-widest text-amber-300 mb-2">
            Prepare a postura...
          </p>
          <div className="w-32 h-32 rounded-full border-4 border-amber-400/40 flex items-center justify-center bg-amber-500/15 shadow-2xl glow-amber animate-pulse mb-6">
            <span className="font-mono text-6xl font-bold text-amber-300">
              {countdown5s}
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-xs mb-6 font-semibold">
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
        {isFocusMode ? (
          /* ================= D5: MODO FOCO (DISTRACTION-FREE) ================= */
          <div className="w-full flex-1 flex flex-col justify-between py-4 space-y-6 animate-in fade-in duration-200">
            {/* Header Foco */}
            <div className="text-center space-y-1">
              <span className="text-[0.75rem] font-bold uppercase tracking-widest text-purple-400 bg-purple-500/15 border border-purple-500/30 px-3 py-1 rounded-full inline-block">
                Modo Foco • Série {setIndex + 1} de {currentRoutineExercise.sets}
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-2">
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
                  <div className="font-mono text-7xl sm:text-8xl font-bold text-cyan-400 tracking-wider">
                    {restSecondsLeft}s
                  </div>
                  <div className="flex items-center gap-2 justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => handleAdjustRest(30)}
                      className="min-h-11 px-4 py-2 rounded-2xl glass-card border border-white/10 text-xs font-bold text-slate-200 active:scale-95"
                    >
                      +30 s
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipRest}
                      className="min-h-11 px-5 py-2.5 rounded-2xl bg-cyan-500 text-slate-950 font-bold text-xs active:scale-95"
                    >
                      Pular descanso
                    </button>
                  </div>
                </div>
              ) : isIsometric ? (
                <div className="text-center space-y-3">
                  <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                    Isometria Contínua
                  </span>
                  <div className="font-mono text-7xl sm:text-8xl font-bold text-emerald-400 tracking-wider">
                    {isometricSecondsLeft}s
                  </div>
                  <div className="flex items-center gap-3 justify-center pt-2">
                    <button
                      type="button"
                      onClick={toggleIsometricTimer}
                      className={`min-h-[56px] px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 ${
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
                      className="min-h-[56px] px-6 rounded-2xl bg-white/15 border border-white/20 text-white font-bold text-sm active:scale-95"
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
                      className="w-16 h-16 rounded-3xl glass-card border border-white/10 text-white flex items-center justify-center active:scale-90 text-2xl font-bold"
                    >
                      <Minus className="w-8 h-8" />
                    </button>
                    <span className="font-mono text-7xl sm:text-8xl font-bold text-emerald-400 tracking-wider">
                      {currentReps}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setCurrentReps(prev => prev + 1);
                      }}
                      className="w-16 h-16 rounded-3xl glass-card border border-white/10 text-white flex items-center justify-center active:scale-90 text-2xl font-bold"
                    >
                      <Plus className="w-8 h-8" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteRepsSet}
                    className="w-full min-h-[64px] py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-base flex items-center justify-center gap-2 shadow-2xl active:scale-98 glow-emerald"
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
                  <span className="px-2 py-0.5 rounded-lg text-[0.75rem] font-bold uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                    Exercício {exerciseIndex + 1} de {routine.exercises.length}
                  </span>
                  {(() => {
                    const isWarmupPhase = currentRoutineExercise.isWarmup === true;
                    const phaseLabel = isWarmupPhase ? 'Aquecimento' : 'Treino Principal';
                    const phaseClass = isWarmupPhase ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
                    return (
                      <span className={`px-2 py-0.5 rounded-lg text-[0.75rem] font-bold uppercase tracking-wider ${phaseClass}`}>
                        {phaseLabel}
                      </span>
                    );
                  })()}
                  <span className="px-2 py-0.5 rounded-lg text-[0.75rem] font-semibold bg-white/[0.06] text-slate-300 border border-white/[0.08]">
                    {currentExerciseData?.difficulty}
                  </span>
                </div>
                <h2 className="text-[1.0625rem] sm:text-xl leading-tight font-bold text-slate-100 tracking-tight break-words">
                  {currentExerciseData ? currentExerciseData.name : currentRoutineExercise.exerciseId}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] font-bold text-slate-400 mt-0.5" aria-label="Série, repetições e descanso">
                  <span>Série {setIndex + 1}/{currentRoutineExercise.sets}</span>
                  <span aria-hidden="true">•</span>
                  <span>{isIsometric ? `${currentRoutineExercise.targetHoldSeconds || 30}s` : `${currentRoutineExercise.targetReps || currentExerciseData?.defaultReps || 10} reps`}</span>
                  {getPersonalExercise(currentRoutineExercise.exerciseId)?.perSide && (
                    <span className="text-amber-300/90">· cada lado</span>
                  )}
                  <span aria-hidden="true">•</span>
                  <span>Descanso {currentRoutineExercise.restSeconds ?? 60}s</span>
                </div>
                {currentRoutineExercise.isWarmup && warmupBlockItems.length > 0 && (
                  <details data-warmup-block className="mt-2 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 py-1">
                    <summary className="min-h-11 flex items-center cursor-pointer text-[0.75rem] font-bold text-[var(--cf-muted)]">
                      Aquecimento · {warmupBlockItems.length} itens · ver lista
                    </summary>
                    <div className="flex items-start gap-2 pb-2">
                      {warmupBlockPhoto && <img src={warmupBlockPhoto.src} alt="" width={warmupBlockPhoto.width} height={warmupBlockPhoto.height} className="cf-photo-soft w-16 rounded-[8px] aspect-[4/3] object-cover shrink-0" />}
                      <ul className="space-y-0.5 list-none p-0 m-0 min-w-0">
                        {warmupBlockItems.map(item => (
                          <li key={item.exerciseId} className="text-[0.75rem] text-[var(--cf-text)] break-words">
                            {getPersonalExercise(item.exerciseId)?.name ?? item.exerciseId} · {item.targetText ?? `${item.sets} x ${item.targetHoldSeconds ? `${item.targetHoldSeconds} s` : `${item.targetReps ?? 10}`}`}
                            {item.notes ? ` · ${item.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                )}
                {currentRoutineExercise.notes && (
                  <p className="text-[0.75rem] text-amber-300/90 mt-1 italic font-semibold whitespace-normal break-words">
                     {currentRoutineExercise.notes}
                  </p>
                )}
                {currentExerciseData?.safetyCautions && currentExerciseData.safetyCautions.length > 0 && (
                  <div className="flex items-start gap-1.5 text-[0.75rem] text-amber-300/90 bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20 mt-1.5 max-w-full">
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span className="whitespace-normal break-words">{currentExerciseData.safetyCautions[0]}</span>
                  </div>
                )}
              </div>

              {/* View Posture Guide */}
              <div className="flex items-center gap-1.5 shrink-0">
                {currentExerciseData && (
                  <button
                    type="button"
                    onClick={() => setShowPostureDrawer(true)}
                    className="px-2.5 py-2 rounded-xl glass-card text-emerald-300 hover:text-white hover:bg-white/[0.08] border border-white/10 text-xs font-bold flex items-center gap-1 transition active:scale-95 glow-emerald min-h-11 min-w-11"
                    title="Guia de postura biomecânica"
                  >
                    <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="hidden sm:inline">Postura</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Notice / Celebration Banner */}
            {quickNotice && (
              <div className="w-full bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-bold p-3 rounded-2xl shadow-xl flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-start gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="whitespace-normal break-words">{quickNotice}</span>
                </div>
                <button type="button" onClick={() => setQuickNotice(null)} className="min-w-11 min-h-11 flex items-center justify-center text-slate-400 hover:text-white shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Set Progression Pills */}
            <div className="flex items-center gap-1.5 flex-wrap justify-center w-full">
              {Array.from({ length: currentRoutineExercise.sets }).map((_, idx) => {
                const isCompleted = completedRecords[exerciseIndex]?.sets[idx]?.completed;
                const isCurrent = idx === setIndex;
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all tabular-nums ${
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
            <div className="flex items-center justify-between w-full max-w-sm px-1 text-xs">
              <span className={`text-[0.75rem] font-bold uppercase tracking-wider ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                Modo de Registro:
              </span>
              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([25]);
                  setOverrideExecutionType(isIsometric ? 'reps' : 'isometric');
                }}
                className={`px-3 min-h-11 rounded-xl text-xs font-bold transition active:scale-95 flex items-center gap-1.5 border ${
                  isOutdoorMode
                    ? isIsometric
                      ? 'border-2 border-emerald-400 bg-emerald-400 text-black font-bold'
                      : 'border-2 border-white bg-black text-white font-bold'
                    : isIsometric
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 glow-emerald font-bold'
                    : 'glass-card border-white/10 text-slate-300 hover:text-white font-bold'
                }`}
                title="Alternar entre contagem de repetições e sustentação isométrica em segundos"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isIsometric ? '⏱ Isometria (Segundos)' : ' Repetições'}</span>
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
                <div className="text-[0.75rem] uppercase font-bold tracking-widest text-slate-400 flex items-center gap-1.5">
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
                    <span className={`text-5xl sm:text-6xl font-bold font-mono tracking-tight tabular-nums ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}>
                      {isometricSecondsLeft}s
                    </span>
                    <span className="text-xs text-slate-400 font-semibold mt-1 tabular-nums">Meta: {isometricInitialSeconds}s</span>
                  </div>
                </div>

                {/* Steppers & Presets de Tempo de Isometria */}
                <div className="flex items-center justify-center gap-3 w-full max-w-xs">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => Math.max(5, prev - 5));
                      setIsometricSecondsLeft(prev => Math.max(5, prev - 5));
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-sm ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Diminuir 5 segundos da meta"
                  >
                    -5s
                  </button>

                  <div className="flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
                    {[10, 15, 20, 30, 45, 60].map(sec => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          soundManager.triggerHaptic([20]);
                          setIsometricInitialSeconds(sec);
                          setIsometricSecondsLeft(sec);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition active:scale-95 ${
                          isometricInitialSeconds === sec
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : isOutdoorMode
                            ? 'border border-white/40 text-white'
                            : 'bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setIsometricInitialSeconds(prev => prev + 5);
                      setIsometricSecondsLeft(prev => prev + 5);
                    }}
                    className={`w-12 h-12 min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center active:scale-90 transition font-bold text-sm ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white'
                        : 'glass-card border border-white/10 text-slate-200'
                    }`}
                    title="Aumentar 5 segundos da meta"
                  >
                    +5s
                  </button>
                </div>

                {/* Isometric Controls (min 56px touch targets) */}
                <div className="flex items-center gap-2.5 w-full max-w-xs justify-center">
                  <button
                    type="button"
                    onClick={toggleIsometricTimer}
                    className={`min-h-[56px] px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-95 flex-1 ${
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

                {/* Complete Isometric Set Button (Jumbo Touch Target: min 56px height) */}
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([40]);
                    handleCompleteIsometricSet();
                  }}
                  className={`w-full min-h-[56px] py-3.5 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition active:scale-98 ${
                    isOutdoorMode
                      ? 'border-2 border-emerald-400 bg-emerald-400 text-black font-bold text-base shadow-xl'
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
                <div className={`text-[0.75rem] uppercase font-bold tracking-widest text-center ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                  Repetições Concluídas nesta Série
                </div>

                {/* Large Reps Counter with Steppers (min 56px to 64px touch targets) */}
                <div className="flex items-center justify-center gap-5 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setCurrentReps(Math.max(1, currentReps - 1));
                    }}
                    className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] rounded-2xl flex items-center justify-center active:scale-90 transition shadow-lg shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white text-3xl font-bold'
                        : 'glass-card hover:bg-white/[0.1] border border-white/10 text-slate-100'
                    }`}
                    aria-label="Diminuir repetição"
                  >
                    <Minus className="w-7 h-7" />
                  </button>

                  <div className="flex flex-col items-center min-w-[90px]">
                    <span className={`text-6xl sm:text-7xl font-bold font-mono tracking-tight drop-shadow-md tabular-nums leading-none ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}>
                      {currentReps}
                    </span>
                    <span className="text-[0.75rem] text-slate-400 font-bold uppercase tracking-wider mt-1">repetições</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setCurrentReps(currentReps + 1);
                    }}
                    className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] rounded-2xl flex items-center justify-center active:scale-90 transition shadow-lg shrink-0 ${
                      isOutdoorMode
                        ? 'border-2 border-white bg-black text-white text-3xl font-bold'
                        : 'glass-card hover:bg-white/[0.1] border border-white/10 text-slate-100'
                    }`}
                    aria-label="Aumentar repetição"
                  >
                    <Plus className="w-7 h-7" />
                  </button>
                </div>

                {/* Optional Weight / Extra Load Selector */}
                <div className={`flex items-center justify-between w-full max-w-xs px-3.5 py-2 rounded-xl text-xs border ${
                  isOutdoorMode
                    ? 'bg-black border-white/30 text-white'
                    : 'bg-white/[0.04] border-white/5 text-slate-400'
                }`}>
                  <span className="font-bold text-[0.75rem]">Carga Extra:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([15]);
                        setCurrentWeightKg(prev => Math.max(0, prev - 2));
                      }}
                      className="w-11 h-11 rounded-lg glass-card text-slate-300 font-bold active:scale-90 flex items-center justify-center border border-white/5 text-[0.75rem]"
                      aria-label="Diminuir 2kg"
                    >
                      -2
                    </button>
                    <span className="font-mono font-bold text-xs text-emerald-400 min-w-14 text-center tabular-nums">
                      {currentWeightKg > 0 ? `+${formatWeightValue(currentWeightKg, weightUnit)}` : `0 ${weightUnit} (Livre)`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([15]);
                        setCurrentWeightKg(prev => prev + 2);
                      }}
                      className="w-11 h-11 rounded-lg glass-card text-slate-300 font-bold active:scale-90 flex items-center justify-center border border-white/5 text-[0.75rem]"
                      aria-label="Aumentar 2kg"
                    >
                      +2
                    </button>
                  </div>
                </div>

                {/* Cadence TUT Metronome */}
                <CadenceMetronome />
              </div>
            )}

            {/* Continuous Video / Biomechanical Illustration Loop (Scrolling underneath) */}
            {currentExerciseData && getPersonalExercise(currentRoutineExercise.exerciseId) && (
              currentRoutineExercise.isWarmup && warmupBlockPhoto ? (
                <img src={warmupBlockPhoto.src} alt={warmupBlockPhoto.alt} width={warmupBlockPhoto.width} height={warmupBlockPhoto.height} className="w-full rounded-[12px] object-cover aspect-[4/3]" />
              ) : (
                <PersonalExercisePhotoBlock
                  exercise={getPersonalExercise(currentRoutineExercise.exerciseId)!}
                  photo={personalExercisePhoto(getPersonalExercise(currentRoutineExercise.exerciseId)!)}
                />
              )
            )}
          </div>
        ) : (
          /* ================= PHASE 2: REST TIMER SCREEN ================= */
          <div className="w-full flex flex-col items-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
            {/* Alerta Visual de Descanso Concluído */}
            {showRestDoneAlert && (
              <div className="w-full p-4 rounded-3xl bg-emerald-500 text-slate-950 flex flex-col items-center justify-center space-y-2.5 animate-bounce shadow-2xl border-2 border-white">
                <div className="flex items-center gap-2 font-bold text-sm uppercase tracking-wider">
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
                  className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-slate-950 text-white font-bold text-sm active:scale-98 shadow-xl mt-1 flex items-center justify-center gap-2"
                >
                  <span>Iniciar Próxima Série Agora</span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" />
                </button>
              </div>
            )}

            <div className="text-center">
              <span className="px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 glow-emerald">
                Intervalo de Recuperação
              </span>
              <h3 className={`text-xl sm:text-2xl font-bold mt-2 tracking-tight ${isOutdoorMode ? 'text-white' : 'text-slate-100'}`}>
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
                  role="timer"
                  aria-label={`Descanso: ${restSecondsLeft} segundos restantes`}
                  className={`text-5xl sm:text-6xl font-bold font-mono tracking-tight tabular-nums transition-transform ${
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
              <span className={`text-[0.75rem] font-bold uppercase tracking-wider ${isOutdoorMode ? 'text-white' : 'text-slate-400'}`}>
                Ajustar Tempo de Descanso:
              </span>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {[30, 45, 60, 90, 120, 180].map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleSetRestDuration(sec)}
                    className={`min-h-11 px-3 rounded-xl text-xs font-bold transition active:scale-95 ${
                      restInitialSeconds === sec
                        ? 'bg-cyan-500 text-slate-950 shadow-md font-bold'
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

            {/* Rest Adjusters (-15s / Pause / +15s / Skip) with min 48px to 56px touch height */}
            <div className="flex items-center gap-2 w-full max-w-xs justify-center">
              <button
                type="button"
                onClick={() => handleAdjustRest(-15)}
                className={`h-12 min-h-[48px] px-3.5 rounded-2xl text-xs font-bold transition active:scale-95 flex items-center justify-center shrink-0 ${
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
                className={`h-12 min-h-[48px] px-3.5 rounded-2xl text-xs font-bold transition active:scale-95 flex items-center justify-center shrink-0 border ${
                  !isRestTimerRunning
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold shadow-md'
                    : isOutdoorMode
                    ? 'border-2 border-white bg-black text-white'
                    : 'glass-card text-slate-200 border-white/10 hover:text-white'
                }`}
                title={isRestTimerRunning ? 'Pausar descanso' : 'Retomar descanso'}
                aria-label={isRestTimerRunning ? 'Pausar descanso' : 'Retomar descanso'}
              >
                {isRestTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([40]);
                  handleSkipRest();
                }}
                className={`h-12 min-h-[48px] px-4 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xl transition active:scale-95 flex-1 truncate ${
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
                onClick={() => handleAdjustRest(30)}
                className={`h-12 min-h-[48px] px-3.5 rounded-2xl text-xs font-bold transition active:scale-95 flex items-center justify-center shrink-0 ${
                  isOutdoorMode
                    ? 'border-2 border-white bg-black text-white'
                    : 'glass-card text-slate-200 hover:bg-white/[0.08]'
                }`}
                aria-label="Aumentar 30 segundos"
              >
                +30s
              </button>
            </div>

            {/* Quick Intensity / Joint Comfort Feedback during Rest */}
            <div className="w-full glass-card rounded-2xl p-3.5 sm:p-4 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">Como sentiu a última série?</span>
                {lastSetFeedback && (
                  <span className="text-[0.75rem] text-emerald-400 font-semibold">Registrado</span>
                )}
              </div>
              <div className="rpe-grid grid gap-1.5">
                <button
                  type="button"
                  aria-pressed={lastSetFeedback === 'facil'}
                  onClick={() => recordSetFeedback('facil', 4)}
                  className={`min-h-11 rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'facil' ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-400 hover:text-white'
                  }`}
                >
                  Fácil 4
                </button>
                <button
                  type="button"
                  aria-pressed={lastSetFeedback === 'ideal'}
                  onClick={() => recordSetFeedback('ideal', 6)}
                  className={`min-h-11 rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'ideal' ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-400 hover:text-white'
                  }`}
                >
                  Ideal 6
                </button>
                <button
                  type="button"
                  aria-pressed={lastSetFeedback === 'dificil'}
                  onClick={() => recordSetFeedback('dificil', 8)}
                  className={`min-h-11 rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'dificil' ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/[0.04] text-slate-400 hover:text-white'
                  }`}
                >
                  Pesado 8
                </button>
                <button
                  type="button"
                  aria-pressed={lastSetFeedback === 'dor'}
                  onClick={() => {
                    recordSetFeedback('dor', null);
                  }}
                  className={`min-h-11 rounded-xl text-xs font-semibold transition ${
                    lastSetFeedback === 'dor' ? 'bg-rose-500 text-white font-bold' : 'bg-white/[0.04] text-rose-300 hover:text-white'
                  }`}
                >
                  Dor
                </button>
              </div>

              {lastSetFeedback === 'dificil' && (
                <div className="pt-2 border-t border-white/5">
                  <span className="text-[0.75rem] text-amber-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Série difícil registrada. Ajuste as próximas séries conforme a sensação.
                  </span>
                </div>
              )}
            </div>

            {/* Up Next Card Preview */}
            {nextExerciseData && (
              <div className="w-full glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs border border-white/10 shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  {nextPersonal && (nextPersonalPhoto ? (
                    <img
                      src={nextPersonalPhoto.src}
                      alt=""
                      width={nextPersonalPhoto.width}
                      height={nextPersonalPhoto.height}
                      className="w-12 h-12 rounded-[10px] object-cover border border-[var(--cf-border)] shrink-0"
                    />
                  ) : (
                    <span aria-hidden="true" className="w-12 h-12 rounded-[10px] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-center text-[var(--cf-muted)] shrink-0">
                      <Dumbbell className="w-5 h-5" />
                    </span>
                  ))}
                  <div className="min-w-0">
                    <span className="text-emerald-400 font-bold block text-[0.75rem] uppercase tracking-widest">
                      A Seguir:
                    </span>
                    <span className="font-bold text-slate-100 text-xs sm:text-sm truncate block">
                      {nextExerciseData.name}
                    </span>
                    <span className="text-slate-400 block text-[0.75rem] sm:text-[0.75rem] mt-0.5 font-semibold truncate">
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

      {/* Bottom Workout Navigation Bar: CTA principal fixo (Concluir série) + ações secundárias */}
      <footer className="w-full shrink-0 glass-panel border-t border-white/10 backdrop-blur-2xl px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] box-border">
        <div className="w-full max-w-md mx-auto flex flex-col gap-2">
          {phase === 'exercise' && isIsometric && !isFocusMode && (
            <button
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([40]);
                handleCompleteIsometricSet();
              }}
              className={`w-full min-h-[56px] py-3.5 px-5 rounded-2xl font-bold text-base tracking-wide flex items-center justify-center gap-2.5 shadow-xl transition active:scale-98 shrink-0 ${
                isOutdoorMode
                  ? 'border-2 border-white bg-emerald-400 text-black'
                  : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 shadow-emerald-500/25 hover:brightness-110 glow-emerald'
              }`}
            >
              <CheckCircle2 className="w-6 h-6 stroke-[3]" />
              <span>CONCLUIR SÉRIE ISOMÉTRICA ({isometricInitialSeconds - Math.max(0, isometricSecondsLeft) || isometricInitialSeconds}S)</span>
            </button>
          )}
          {phase === 'exercise' && !isIsometric && !isFocusMode && (
            <button
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([50]);
                handleCompleteRepsSet();
              }}
              className={`w-full min-h-[56px] py-3.5 px-5 rounded-2xl font-bold text-base tracking-wide flex items-center justify-center gap-2.5 shadow-xl transition active:scale-98 shrink-0 ${
                isOutdoorMode
                  ? 'border-2 border-white bg-emerald-400 text-black'
                  : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 shadow-emerald-500/25 hover:brightness-110 glow-emerald'
              }`}
            >
              <CheckCircle2 className="w-6 h-6 stroke-[3]" />
              <span>CONCLUIR SÉRIE ({currentReps} REPS)</span>
            </button>
          )}
          <div className="grid grid-cols-3 gap-2 w-full">
            <button
              type="button"
              disabled={isFirstSetOfFirstExercise}
              onClick={handlePreviousStep}
              className="h-12 rounded-2xl glass-card text-slate-200 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/[0.08] active:scale-95 transition"
              aria-label="Série anterior"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([30]);
                setShowExitConfirm(true);
              }}
              className="h-12 rounded-2xl glass-card border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/[0.08] active:scale-95 transition"
              aria-label="Finalizar Treino"
            >
              <span>Finalizar</span>
            </button>

            <button
              type="button"
              disabled={isLastSetOfLastExercise}
              onClick={handleNextStep}
              className="h-12 rounded-2xl glass-card text-slate-200 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/[0.08] active:scale-95 transition"
              aria-label="Próxima série"
            >
              <span>Próximo</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </footer>

      {/* Slide-over Posture Drawer during Workout */}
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
              <h3 className="font-bold text-sm text-slate-100 flex items-center gap-2 tracking-tight">
                <HelpCircle className="w-4 h-4 text-emerald-400" />
                Guia de Postura: {currentExerciseData.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowPostureDrawer(false)}
                aria-label="Fechar"
                className="min-w-11 min-h-11 rounded-full text-slate-400 hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
              {currentRoutineExercise.isWarmup && warmupBlockPhoto ? (
                <>
                  <img src={warmupBlockPhoto.src} alt={warmupBlockPhoto.alt} width={warmupBlockPhoto.width} height={warmupBlockPhoto.height} className="w-full rounded-[12px] object-cover aspect-[4/3]" />
                  <p className="text-[0.8125rem] text-[var(--cf-text)]">{getPersonalExercise(currentRoutineExercise.exerciseId)?.description}</p>
                </>
              ) : getPersonalExercise(currentRoutineExercise.exerciseId) ? (
                <>
                  <PersonalExercisePhotoBlock
                    exercise={getPersonalExercise(currentRoutineExercise.exerciseId)!}
                    photo={personalExercisePhoto(getPersonalExercise(currentRoutineExercise.exerciseId)!)}
                  />
                  <p className="text-[0.8125rem] text-[var(--cf-text)]">{getPersonalExercise(currentRoutineExercise.exerciseId)?.description}</p>
                </>
              ) : null}
            </div>
            <div className="p-4 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] border-t border-white/10 flex justify-end shrink-0">
              <button
                onClick={() => setShowPostureDrawer(false)}
                className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/25 glow-emerald"
              >
                Continuar Treino
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspetor Anatômico Muscular no Treino */}

      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md" onClick={() => setShowExitConfirm(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="exit-title" className="w-full max-w-sm rounded-2xl border border-[var(--cf-border)] bg-[var(--cf-bg)] p-4" onClick={e => e.stopPropagation()}>
            <h2 id="exit-title" className="cf-display text-[1rem] font-bold text-[var(--cf-text)]">Finalizar treino?</h2>
            <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">O que já foi feito fica no resumo antes de salvar.</p>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => { setShowExitConfirm(false); handleTriggerFinish(); }} className="min-h-11 rounded-xl bg-[var(--cf-accent)] text-[var(--cf-bg)] font-bold text-[0.8125rem]">
                Concluir e Salvar
              </button>
              <button type="button" onClick={() => setShowExitConfirm(false)} className="min-h-11 rounded-xl border border-[var(--cf-border)] text-[var(--cf-text)] font-semibold text-[0.8125rem]">
                Continuar treino
              </button>
              <button type="button" onClick={() => { setShowExitConfirm(false); onExitWorkout(); }} className="min-h-11 rounded-xl text-[var(--cf-muted)] text-[0.8125rem]">
                Sair sem salvar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
