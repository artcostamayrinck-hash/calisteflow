import { useState, useEffect, useRef } from 'react';
import type { Routine, WorkoutSession, WorkoutExerciseRecord, ActiveWorkoutBackup } from '../../types';
import { getPersonalExercise, personalExercisePhoto } from '../../data/personalExercises';
import { PersonalExercisePhotoBlock } from '../exercises/PersonalExercisePhoto';
import { soundManager } from '../../utils/audio';
import { speechVoice } from '../../utils/speechVoice';
import { saveActiveWorkoutBackup, clearActiveWorkoutBackup } from '../../utils/storage';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  CIRCUIT_DEFAULTS, isValidCircuit, circuitAfterWork, circuitAfterRest,
  createCircuitRecords, recordCircuitWork, buildCircuitSession, type CircuitStep,
} from '../../utils/circuit';
import { Play, Pause, SkipForward, LogOut, Timer, Repeat, Volume2, VolumeX } from 'lucide-react';

interface CircuitPlayerProps {
  routine: Routine;
  sourceDay?: number;
  onFinishWorkout: (session: WorkoutSession) => void;
  onExitWorkout: () => void;
  initialBackup?: ActiveWorkoutBackup | null;
}

/** Fase 7 I6: player do modo circuito. Rotinas normais continuam no WorkoutPlayer. */
export const CircuitPlayer: React.FC<CircuitPlayerProps> = ({ routine, sourceDay, onFinishWorkout, onExitWorkout, initialBackup }) => {
  useBodyScrollLock(true);
  const circuit = routine.circuit && isValidCircuit(routine.circuit) ? routine.circuit : CIRCUIT_DEFAULTS;
  const exercises = routine.exercises;
  const total = exercises.length;
  const saved = initialBackup?.circuit;

  const [round, setRound] = useState(saved?.round ?? 0);
  const [exIndex, setExIndex] = useState(saved?.exerciseIndex ?? 0);
  const [phase, setPhase] = useState<'work' | 'rest'>(saved?.phase ?? 'work');
  const [secondsLeft, setSecondsLeft] = useState(saved?.secondsLeft ?? circuit.workSeconds);
  const [deadline, setDeadline] = useState<number | null>(saved?.paused ? null : Date.now() + (saved?.secondsLeft ?? circuit.workSeconds) * 1000);
  const [paused, setPaused] = useState(saved?.paused ?? false);
  const [elapsed, setElapsed] = useState(saved?.elapsedSeconds ?? 0);
  const [records, setRecords] = useState<WorkoutExerciseRecord[]>(() => saved?.records ?? createCircuitRecords(exercises, circuit.rounds));
  const [sessionStartTime] = useState(saved?.sessionStartTime ?? new Date().toISOString());
  const [showExit, setShowExit] = useState(false);
  const [soundOn, setSoundOn] = useState(() => soundManager.enabled);
  const [srAnnouncement, setSrAnnouncement] = useState(() => {
    const startRound = saved?.round ?? 0;
    const startIndex = saved?.exerciseIndex ?? 0;
    const startPhase = saved?.phase ?? 'work';
    if (startPhase === 'rest') return `Descanso de ${circuit.restSeconds} segundos.`;
    const name = getPersonalExercise(exercises[startIndex]?.exerciseId)?.name ?? 'exercício';
    return `Vai: ${name}. ${circuit.workSeconds} segundos. Volta ${startRound + 1} de ${circuit.rounds}.`;
  });
  const [flash, setFlash] = useState<string | null>(null);

  const handledDeadlineRef = useRef<number | null>(null);
  const lastBeepRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nextStep = (step: CircuitStep): CircuitStep | null => {
    if (step.phase === 'work') {
      const tr = circuitAfterWork(step, circuit, total);
      return tr.done ? null : tr.step;
    }
    const tr = circuitAfterRest(step, circuit, total);
    return tr.done ? null : tr.step;
  };
  const next = nextStep({ round, exerciseIndex: exIndex, phase });
  const nextName = next ? (getPersonalExercise(exercises[next.exerciseIndex]?.exerciseId)?.name ?? exercises[next.exerciseIndex]?.exerciseId ?? '') : '';
  const nextIsSameExercise = next ? next.round === round && next.exerciseIndex === exIndex : false;

  const announceSwitch = (step: CircuitStep) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    const label = step.phase === 'work'
      ? `Esforço: ${getPersonalExercise(exercises[step.exerciseIndex]?.exerciseId)?.name ?? ''}`
      : 'Descanso';
    setFlash(label);
    flashTimerRef.current = setTimeout(() => setFlash(null), 1600);
  };

  const finish = (finalRecords: WorkoutExerciseRecord[]) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    soundManager.playSuccessChime();
    soundManager.triggerHaptic([200, 100, 200]);
    clearActiveWorkoutBackup();
    onFinishWorkout(buildCircuitSession({
      routineId: routine.id,
      routineTitle: routine.title,
      sourceDay,
      circuit,
      startTime: sessionStartTime,
      endTime: new Date().toISOString(),
      durationSeconds: Math.max(elapsed, 1),
      records: finalRecords,
      exercises,
    }));
  };

  const applyStep = (step: CircuitStep) => {
    const secs = step.phase === 'work' ? circuit.workSeconds : circuit.restSeconds;
    setPhase(step.phase);
    setRound(step.round);
    setExIndex(step.exerciseIndex);
    setSecondsLeft(secs);
    setDeadline(Date.now() + secs * 1000);
    lastBeepRef.current = null;
    announceSwitch(step);
    setSrAnnouncement(step.phase === 'work'
      ? `Vai: ${getPersonalExercise(exercises[step.exerciseIndex]?.exerciseId)?.name ?? 'exercício'}. ${secs} segundos. Volta ${step.round + 1} de ${circuit.rounds}.`
      : `Descanso de ${secs} segundos.`);
    speechVoice.speak(step.phase === 'work'
      ? `Vai! ${getPersonalExercise(exercises[step.exerciseIndex]?.exerciseId)?.name ?? 'exercício'}`
      : `Descanso de ${secs} segundos`);
  };

  const handleWorkEnd = () => {
    const finalRecords = recordCircuitWork(records, exIndex, round, circuit.workSeconds);
    setRecords(finalRecords);
    const tr = circuitAfterWork({ round, exerciseIndex: exIndex, phase: 'work' }, circuit, total);
    if (tr.done) {
      finish(finalRecords);
      return;
    }
    soundManager.playSuccessChime();
    soundManager.triggerHaptic([200, 80, 200]);
    applyStep(tr.step);
  };

  const handleRestEnd = () => {
    const tr = circuitAfterRest({ round, exerciseIndex: exIndex, phase: 'rest' }, circuit, total);
    if (tr.done) {
      finish(records);
      return;
    }
    soundManager.playStartBeep();
    soundManager.triggerHaptic([120]);
    applyStep(tr.step);
  };

  // Cronômetro das fases (baseado em horário real, resiste a aba em segundo plano).
  useEffect(() => {
    if (paused || deadline === null || showExit) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        if (handledDeadlineRef.current === deadline) return;
        handledDeadlineRef.current = deadline;
        if (phase === 'work') handleWorkEnd();
        else handleRestEnd();
        return;
      }
      if (remaining <= 3 && lastBeepRef.current !== remaining) {
        lastBeepRef.current = remaining;
        soundManager.playCountdownBeep();
        soundManager.triggerHaptic([60]);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [deadline, paused, showExit, phase, round, exIndex, records]);

  // Tempo total da sessão.
  useEffect(() => {
    if (paused || showExit) return;
    const timer = setInterval(() => setElapsed(prev => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [paused, showExit]);

  // Backup para retomar se o app fechar no meio do circuito.
  useEffect(() => {
    if (finishedRef.current) return;
    saveActiveWorkoutBackup({
      routine,
      sourceDay,
      exerciseIndex: exIndex,
      setIndex: round,
      phase: phase === 'work' ? 'exercise' : 'rest',
      totalElapsedSeconds: elapsed,
      completedRecords: records,
      sessionStartTime,
      timestamp: Date.now(),
      restTargetTimestamp: null,
      isWorkoutPaused: paused,
      circuit: { round, exerciseIndex: exIndex, phase, secondsLeft, paused, elapsedSeconds: elapsed, records, sessionStartTime },
    });
  }, [round, exIndex, phase, secondsLeft, paused, elapsed, records, routine, sourceDay, sessionStartTime]);

  useEffect(() => () => { if (flashTimerRef.current) clearTimeout(flashTimerRef.current); }, []);

  const togglePause = () => {
    soundManager.triggerHaptic([25]);
    if (!paused) {
      if (deadline !== null) {
        setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
      }
      setDeadline(null);
      setPaused(true);
      setSrAnnouncement('Circuito pausado.');
    } else {
      setPaused(false);
      setDeadline(Date.now() + Math.max(1, secondsLeft) * 1000);
      lastBeepRef.current = null;
      setSrAnnouncement('Circuito retomado.');
    }
  };

  const skipRest = () => {
    soundManager.triggerHaptic([25]);
    if (phase !== 'rest') return;
    handledDeadlineRef.current = deadline;
    const tr = circuitAfterRest({ round, exerciseIndex: exIndex, phase: 'rest' }, circuit, total);
    if (tr.done) finish(records);
    else {
      soundManager.playStartBeep();
      applyStep(tr.step);
    }
  };

  const completedBlocks = records.reduce((sum, record) => sum + record.sets.filter(set => set.completed).length, 0);
  const totalBlocks = total * circuit.rounds;
  const isWork = phase === 'work';
  // No descanso o destaque é o próximo exercício; no esforço, o atual.
  const showNext = !isWork && next !== null && next.phase === 'work';
  const displayIndex = showNext && next ? next.exerciseIndex : exIndex;
  const displayItem = exercises[displayIndex];
  const displayPersonal = displayItem ? getPersonalExercise(displayItem.exerciseId) : undefined;
  const displayName = displayPersonal?.name ?? displayItem?.exerciseId ?? 'Descanso';
  const phaseSeconds = isWork ? circuit.workSeconds : circuit.restSeconds;
  const progressPercent = totalBlocks > 0 ? Math.min(100, Math.round((completedBlocks / totalBlocks) * 100)) : 0;
  const ringCircumference = 2 * Math.PI * 64;
  const ringOffset = ringCircumference - (Math.min(secondsLeft, phaseSeconds) / (phaseSeconds || 1)) * ringCircumference;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--cf-bg)] text-[var(--cf-text)] w-full h-[100dvh] max-h-[100dvh] overflow-hidden select-none box-border" data-circuit-phase={phase}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{srAnnouncement}</div>

      <header className="px-3 pt-[max(0.625rem,env(safe-area-inset-top,0.625rem))] pb-2.5 sm:px-4 sm:py-3 bg-[var(--cf-surface)] border-b border-[var(--cf-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="text-[0.75rem] uppercase tracking-[0.08em] font-semibold text-[var(--cf-accent)] flex items-center gap-1.5">
            <Repeat className="w-3.5 h-3.5" aria-hidden="true" /> Circuito
          </p>
          <h1 className="text-[0.9375rem] font-bold truncate text-[var(--cf-text)]">{routine.title}</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span data-circuit-round className="text-[0.75rem] font-semibold rounded-full px-2.5 py-1 bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)]">
            Volta {round + 1} de {circuit.rounds}
          </span>
          <button
            type="button"
            onClick={() => {
              const value = !soundOn;
              soundManager.enabled = value;
              setSoundOn(value);
              soundManager.triggerHaptic([20]);
            }}
            aria-label={soundOn ? 'Silenciar sons' : 'Ativar sons'}
            aria-pressed={!soundOn}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-surface-2)] text-[var(--cf-text)] hover:bg-[var(--cf-track)] px-2"
          >
            {soundOn ? <Volume2 className="w-4 h-4" aria-hidden="true" /> : <VolumeX className="w-4 h-4" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => { soundManager.triggerHaptic([20]); if (!paused) togglePause(); setShowExit(true); }} aria-label="Sair do circuito" className="min-h-11 px-2.5 flex items-center justify-center gap-1.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-surface-2)] text-[var(--cf-text)] hover:bg-[var(--cf-track)] text-[0.75rem] font-semibold">
            <LogOut className="w-4 h-4" aria-hidden="true" /> Sair
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col items-center gap-3">
        <div className="w-full h-1.5 rounded-full bg-[var(--cf-track)] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent} aria-label="Progresso do circuito">
          <div className="h-full bg-[var(--cf-accent)] transition-all" style={{ width: `${progressPercent}%` }} />
        </div>

        <div
          data-circuit-banner
          role="status"
          className={`w-full max-w-[440px] rounded-[var(--cf-radius-md)] px-3 py-2 text-center border transition-colors ${isWork ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]' : 'bg-[var(--cf-rest-bg)] border-[var(--cf-border)] text-[var(--cf-rest)]'} ${flash ? 'ring-2 ring-[var(--cf-green-line)]' : ''}`}
        >
          <p className="text-[1.125rem] leading-tight font-bold tracking-[0.08em] uppercase">{isWork ? 'Esforço' : 'Descanso'}</p>
          <p className="text-[0.75rem] mt-0.5" data-circuit-flash>{flash ?? (isWork ? `${phaseSeconds} s neste exercício` : 'Solte o corpo e respire')}</p>
        </div>

        <div className="relative w-[148px] h-[148px] shrink-0" role="timer" aria-label={`${secondsLeft} segundos de ${isWork ? 'esforço' : 'descanso'}`}>
          <svg viewBox="0 0 148 148" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="74" cy="74" r="64" fill="none" stroke="var(--cf-track)" strokeWidth="10" />
            <circle cx="74" cy="74" r="64" fill="none" stroke={isWork ? 'var(--cf-accent)' : 'var(--cf-green-line)'} strokeWidth="10" strokeLinecap="round" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span data-circuit-seconds className={`cf-mono text-[3rem] leading-none font-bold tabular-nums ${isWork ? 'text-[var(--cf-text)]' : 'text-[var(--cf-rest)]'}`}>{secondsLeft}</span>
            <span className="text-[0.75rem] uppercase tracking-[0.08em] text-[var(--cf-muted)] mt-1">segundos</span>
          </div>
        </div>

        <div className="text-center w-full max-w-[440px]">
          <p className="text-[0.75rem] uppercase tracking-[0.08em] text-[var(--cf-muted)] font-semibold">
            {showNext ? `A seguir · Exercício ${displayIndex + 1} de ${total}` : `Exercício ${displayIndex + 1} de ${total}`}
          </p>
          <h2 data-circuit-exercise className="text-[1.375rem] leading-tight font-bold mt-0.5 break-words text-[var(--cf-text)]">
            {displayName}
          </h2>
          {displayPersonal?.perSide && <p className="text-[0.75rem] text-[var(--cf-accent)] mt-0.5 font-semibold">cada lado</p>}
        </div>

        {displayItem && (
          <div className="w-full max-w-[320px] shrink-0">
            <PersonalExercisePhotoBlock exercise={displayPersonal ?? { id: displayItem.exerciseId, name: displayName, description: '' }} photo={personalExercisePhoto(displayPersonal ?? { id: displayItem.exerciseId, name: displayName, description: '' })} variant="large" />
          </div>
        )}

        {showNext && next ? (
          <p className="text-[0.8125rem] text-[var(--cf-text)] text-center">
            Depois do descanso: {displayName}
            {next.round !== round ? ` · volta ${next.round + 1}` : ''}
          </p>
        ) : next ? (
          <p className="text-[0.8125rem] text-[var(--cf-muted)] text-center">
            {next.phase === 'rest'
              ? `A seguir: descanso de ${circuit.restSeconds} s`
              : `A seguir: ${nextName}${nextIsSameExercise ? '' : next.round !== round ? ` · volta ${next.round + 1}` : ''}`}
          </p>
        ) : null}

        <div className="flex items-center gap-2 text-[0.75rem] text-[var(--cf-muted)]">
          <Timer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{circuit.workSeconds} s de esforço · {circuit.restSeconds} s de descanso · {circuit.rounds} volta(s)</span>
        </div>
      </main>

      <footer className="px-4 pb-[max(0.875rem,env(safe-area-inset-bottom,0.875rem))] pt-2 bg-[var(--cf-surface)] border-t border-[var(--cf-border)] flex gap-2 shrink-0">
        <button
          type="button"
          onClick={togglePause}
          aria-label={paused ? 'Retomar circuito' : 'Pausar circuito'}
          className="flex-1 min-h-[52px] rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] hover:bg-[var(--cf-accent-strong)] font-bold text-[0.875rem] flex items-center justify-center gap-2 active:scale-[0.98]"
        >
          {paused ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
          {paused ? 'Retomar' : 'Pausar'}
        </button>
        {phase === 'rest' && (
          <button
            type="button"
            onClick={skipRest}
            aria-label="Pular descanso"
            className="flex-1 min-h-[52px] rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-text)] hover:bg-[var(--cf-track)] font-bold text-[0.875rem] flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" /> Pular descanso
          </button>
        )}
      </footer>

      {paused && !showExit && (
        <div className="pointer-events-none absolute inset-0 bg-[var(--cf-overlay)] flex items-center justify-center p-4" role="status">
          <div className="rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-5 py-4 text-center shadow-[var(--cf-shadow-overlay)]">
            <p className="text-[1.125rem] font-bold text-[var(--cf-text)]">Circuito pausado</p>
            <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">O cronômetro está parado.</p>
          </div>
        </div>
      )}

      {showExit && (
        <div className="absolute inset-0 z-10 bg-[var(--cf-overlay)] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Sair do circuito">
          <div className="w-full max-w-[360px] rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 shadow-[var(--cf-shadow-overlay)]">
            <h2 className="text-[1.0625rem] font-bold text-[var(--cf-text)]">Sair do circuito?</h2>
            <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">O progresso desta sessão não será salvo no histórico.</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => { setShowExit(false); if (paused && deadline === null) { setPaused(false); setDeadline(Date.now() + Math.max(1, secondsLeft) * 1000); } }} className="flex-1 min-h-11 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-[0.8125rem]">Continuar</button>
              <button type="button" onClick={() => { finishedRef.current = true; clearActiveWorkoutBackup(); onExitWorkout(); }} aria-label="Sair e descartar" className="flex-1 min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-danger)] text-[var(--cf-danger)] font-bold text-[0.8125rem]">Sair</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
