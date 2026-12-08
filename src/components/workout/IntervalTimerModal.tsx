import React, { useState, useEffect, useRef } from 'react';
import { getAppSettings, saveAppSettings } from '../../utils/appSettings';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { X, Play, Pause, RotateCcw, Clock } from 'lucide-react';

interface IntervalTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TimerPhase = 'prep' | 'work' | 'rest' | 'done';

export const IntervalTimerModal: React.FC<IntervalTimerModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(modalRef, isOpen);

  const initialSettings = getAppSettings();
  const [prepSec, setPrepSec] = useState<number>(initialSettings.intervalPrepSeconds || 10);
  const [workSec, setWorkSec] = useState<number>(initialSettings.intervalWorkSeconds || 40);
  const [restSec, setRestSec] = useState<number>(initialSettings.defaultRestSeconds || 60);
  const [totalRounds, setTotalRounds] = useState<number>(4);

  const [phase, setPhase] = useState<TimerPhase>('prep');
  const [round, setRound] = useState<number>(1);
  const [secondsLeft, setSecondsLeft] = useState<number>(initialSettings.intervalPrepSeconds || 10);
  const [running, setRunning] = useState<boolean>(false);

  const persistConfig = (prep: number, work: number, rest: number) => {
    const cur = getAppSettings();
    saveAppSettings({
      ...cur,
      intervalPrepSeconds: prep,
      intervalWorkSeconds: work,
      defaultRestSeconds: rest,
    });
  };

  useEffect(() => {
    if (!running || phase === 'done') return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 4 && prev > 1) soundManager.playCountdownBeep();
        if (prev > 1) return prev - 1;

        soundManager.triggerHaptic([45, 30, 45]);
        if (phase === 'prep') {
          setPhase('work');
          return workSec;
        }
        if (phase === 'work') {
          if (round >= totalRounds) {
            setPhase('done');
            setRunning(false);
            return 0;
          }
          setPhase('rest');
          return restSec;
        }
        setRound(r => r + 1);
        setPhase('work');
        return workSec;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, round, totalRounds, workSec, restSec]);

  if (!isOpen) return null;

  const resetTimer = (nextPrep = prepSec) => {
    setRunning(false);
    setPhase('prep');
    setRound(1);
    setSecondsLeft(nextPrep);
  };

  const phaseLabel =
    phase === 'prep'
      ? 'Preparação'
      : phase === 'work'
      ? `Série ${round}/${totalRounds} — Execução`
      : phase === 'rest'
      ? `Descanso antes da Série ${round + 1}`
      : 'Ciclo Concluído';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="interval-timer-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="light-scope w-full max-w-md glass-panel bg-slate-950 border border-white/15 rounded-3xl shadow-2xl p-5 space-y-5 outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-400" />
            <h2 id="interval-timer-title" className="text-base font-black text-white">
              Cronômetro Configurável
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cronômetro"
            className="tap-icon p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 text-center space-y-2">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400">{phaseLabel}</span>
          <div className="text-5xl font-mono font-black text-white">
            {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
            {String(secondsLeft % 60).padStart(2, '0')}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          {[
            { label: 'Preparação (s)', val: prepSec, min: 3, max: 30, set: (v: number) => { setPrepSec(v); persistConfig(v, workSec, restSec); if (!running) setSecondsLeft(v); } },
            { label: 'Execução (s)', val: workSec, min: 10, max: 180, set: (v: number) => { setWorkSec(v); persistConfig(prepSec, v, restSec); } },
            { label: 'Descanso (s)', val: restSec, min: 10, max: 240, set: (v: number) => { setRestSec(v); persistConfig(prepSec, workSec, v); } },
            { label: 'Séries / Ciclos', val: totalRounds, min: 1, max: 12, set: (v: number) => setTotalRounds(v) },
          ].map(cfg => (
            <label key={cfg.label} className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
              <span className="text-[11px] font-bold text-slate-400 block">{cfg.label}</span>
              <input
                type="number"
                min={cfg.min}
                max={cfg.max}
                value={cfg.val}
                onChange={e => cfg.set(Math.max(cfg.min, Math.min(cfg.max, Number(e.target.value) || cfg.min)))}
                className="tap-target w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono font-bold text-sm"
              />
            </label>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => resetTimer()}
            className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 min-h-[46px]"
          >
            <RotateCcw className="w-4 h-4" /> Zerar
          </button>
          <button
            type="button"
            onClick={() => {
              soundManager.unlockAudio();
              if (phase === 'done') resetTimer();
              setRunning(r => !r);
            }}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 min-h-[46px]"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            {running ? 'Pausar Cronômetro' : 'Iniciar Cronômetro'}
          </button>
        </div>
      </div>
    </div>
  );
};
