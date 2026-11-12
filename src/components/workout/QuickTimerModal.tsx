import React, { useState, useEffect, useRef } from 'react';
import { Timer, Play, Pause, RotateCcw, X, Sun, AlertTriangle, Plus, Minus } from 'lucide-react';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface QuickTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TimerMode = 'countdown' | 'stopwatch';

const PRESET_SECONDS = [15, 30, 45, 60, 90, 120];

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const QuickTimerModal: React.FC<QuickTimerModalProps> = ({ isOpen, onClose }) => {
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [durationSeconds, setDurationSeconds] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [wakeLockUnsupported, setWakeLockUnsupported] = useState<boolean>(false);

  const targetTimestampRef = useRef<number | null>(null);
  const startTimestampRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useBodyScrollLock(isOpen, onClose);

  // Wake Lock enquanto o timer estiver ativo em primeiro plano
  useEffect(() => {
    if (!isOpen || !isRunning) {
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const acquire = async () => {
      if (!('wakeLock' in navigator)) {
        if (!cancelled) setWakeLockUnsupported(true);
        return;
      }
      try {
        const sentinel = await (navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, cb: () => void) => void }> };
        }).wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
        setWakeLockUnsupported(false);
        sentinel.addEventListener?.('release', () => {
          setWakeLockActive(false);
        });
      } catch {
        if (!cancelled) {
          setWakeLockActive(false);
          setWakeLockUnsupported(true);
        }
      }
    };

    acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isOpen && isRunning) {
        acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockActive(false);
    };
  }, [isOpen, isRunning]);

  // Loop de tempo baseado em timestamp real (tolerante a bloqueio/fundo de aba)
  useEffect(() => {
    if (!isOpen || !isRunning) return;

    const interval = window.setInterval(() => {
      if (mode === 'countdown' && targetTimestampRef.current !== null) {
        const remaining = Math.max(0, Math.ceil((targetTimestampRef.current - Date.now()) / 1000));
        setSecondsLeft((prev) => {
          if (remaining > 0 && remaining <= 3 && remaining !== prev) {
            soundManager.playCountdownBeep();
          }
          return remaining;
        });

        if (remaining <= 0) {
          targetTimestampRef.current = null;
          setIsRunning(false);
          soundManager.playSuccessChime();
          soundManager.triggerHaptic([80, 50, 120]);
        }
      } else if (mode === 'stopwatch' && startTimestampRef.current !== null) {
        const secs = Math.max(0, Math.floor((Date.now() - startTimestampRef.current) / 1000));
        setElapsedSeconds(secs);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [isOpen, isRunning, mode]);

  if (!isOpen) return null;

  const handleToggleRun = () => {
    soundManager.unlockAudio();
    soundManager.triggerHaptic([25]);

    if (isRunning) {
      setIsRunning(false);
      targetTimestampRef.current = null;
      startTimestampRef.current = null;
      return;
    }

    if (mode === 'countdown') {
      const base = secondsLeft > 0 ? secondsLeft : durationSeconds;
      if (secondsLeft <= 0) setSecondsLeft(durationSeconds);
      targetTimestampRef.current = Date.now() + base * 1000;
    } else {
      startTimestampRef.current = Date.now() - elapsedSeconds * 1000;
    }
    setIsRunning(true);
  };

  const handleReset = () => {
    soundManager.triggerHaptic([20]);
    setIsRunning(false);
    targetTimestampRef.current = null;
    startTimestampRef.current = null;
    if (mode === 'countdown') {
      setSecondsLeft(durationSeconds);
    } else {
      setElapsedSeconds(0);
    }
  };

  const handleSelectPreset = (sec: number) => {
    soundManager.triggerHaptic([15]);
    setIsRunning(false);
    targetTimestampRef.current = null;
    setMode('countdown');
    setDurationSeconds(sec);
    setSecondsLeft(sec);
  };

  const handleAdjustSeconds = (delta: number) => {
    soundManager.triggerHaptic([15]);
    setDurationSeconds((prev) => Math.max(5, prev + delta));
    setSecondsLeft((prev) => {
      const next = Math.max(5, prev + delta);
      if (isRunning && targetTimestampRef.current !== null) {
        targetTimestampRef.current = Date.now() + next * 1000;
      }
      return next;
    });
  };

  const displayedSeconds = mode === 'countdown' ? secondsLeft : elapsedSeconds;
  const progressPct =
    mode === 'countdown' && durationSeconds > 0
      ? Math.round(((durationSeconds - secondsLeft) / durationSeconds) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-timer-title"
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 id="quick-timer-title" className="text-base font-black tracking-tight">
                Timer Rápido
              </h2>
              <p className="text-xs text-slate-400">Isometria, descanso ou séries avulsas 100% offline</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Fechar timer rápido"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Modo */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950/70 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setIsRunning(false);
                setMode('countdown');
                setSecondsLeft(durationSeconds);
              }}
              className={`min-h-[48px] rounded-xl text-xs font-black transition ${
                mode === 'countdown'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Regressivo / Hold
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRunning(false);
                setMode('stopwatch');
              }}
              className={`min-h-[48px] rounded-xl text-xs font-black transition ${
                mode === 'stopwatch'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Cronômetro Livre
            </button>
          </div>

          {/* Visor Principal */}
          <div className="p-6 rounded-3xl bg-slate-950/80 border border-white/10 text-center space-y-3">
            <div className="font-mono text-6xl font-black tracking-tight text-emerald-400 tabular-nums">
              {formatTime(displayedSeconds)}
            </div>

            {mode === 'countdown' && (
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-center gap-2 min-h-[24px]">
              {wakeLockActive && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                  <Sun className="w-3 h-3" /> Tela mantida acesa
                </span>
              )}
              {wakeLockUnsupported && isRunning && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                  <AlertTriangle className="w-3 h-3" /> Navegador sem Wake Lock — ajuste o bloqueio de tela se precisar
                </span>
              )}
            </div>
          </div>

          {/* Presets e ajuste fino */}
          {mode === 'countdown' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {PRESET_SECONDS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleSelectPreset(sec)}
                    className={`min-h-[48px] rounded-xl font-mono text-xs font-bold border transition active:scale-95 ${
                      durationSeconds === sec
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleAdjustSeconds(-15)}
                  className="min-w-[48px] min-h-[48px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold flex items-center gap-1.5"
                >
                  <Minus className="w-4 h-4" /> 15s
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustSeconds(15)}
                  className="min-w-[48px] min-h-[48px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> 15s
                </button>
              </div>
            </div>
          )}

          {/* Controles Principais */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[52px] rounded-2xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-slate-200 font-bold text-sm flex items-center justify-center gap-2 transition active:scale-95"
            >
              <RotateCcw className="w-4 h-4" /> Zerar
            </button>
            <button
              type="button"
              onClick={handleToggleRun}
              className={`min-h-[52px] rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition active:scale-95 shadow-lg ${
                isRunning
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/20'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4 fill-current" /> Pausar
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" /> Iniciar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

