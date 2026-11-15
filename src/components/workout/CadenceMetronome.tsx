import { useState, useEffect, useRef } from 'react';
import { soundManager } from '../../utils/audio';
import { Activity, Play, Pause, ChevronDown, ChevronUp } from 'lucide-react';

interface CadenceMetronomeProps {
  onTempoTick?: (phase: 'down' | 'hold-bottom' | 'up' | 'hold-top', count: number) => void;
}

export const CadenceMetronome = ({ onTempoTick }: CadenceMetronomeProps) => {
  const [isActive, setIsActive] = useState(false);
  const [tempo, setTempo] = useState<{ down: number; holdBottom: number; up: number; holdTop: number }>({
    down: 3,
    holdBottom: 1,
    up: 1,
    holdTop: 0,
  });
  const [showConfig, setShowConfig] = useState(false);
  const [currentPhase, setCurrentPhase] = useState<'down' | 'hold-bottom' | 'up' | 'hold-top'>('down');
  const [currentSecond, setCurrentSecond] = useState(1);

  const startedAtRef = useRef<number | null>(null);
  const lastElapsedSecRef = useRef<number>(-1);

  useEffect(() => {
    if (!isActive) {
      startedAtRef.current = null;
      lastElapsedSecRef.current = -1;
      setCurrentPhase('down');
      setCurrentSecond(1);
      return;
    }

    if (!startedAtRef.current) {
      startedAtRef.current = Date.now();
    }

    const totalCycle = Math.max(1, tempo.down + tempo.holdBottom + tempo.up + tempo.holdTop);

    const resolvePhaseAtSec = (secInCycle: number): { phase: 'down' | 'hold-bottom' | 'up' | 'hold-top'; second: number } => {
      if (secInCycle < tempo.down) {
        return { phase: 'down', second: secInCycle + 1 };
      }
      const afterDown = secInCycle - tempo.down;
      if (afterDown < tempo.holdBottom) {
        return { phase: 'hold-bottom', second: afterDown + 1 };
      }
      const afterHoldBottom = afterDown - tempo.holdBottom;
      if (afterHoldBottom < tempo.up) {
        return { phase: 'up', second: afterHoldBottom + 1 };
      }
      const afterUp = afterHoldBottom - tempo.up;
      return { phase: 'hold-top', second: afterUp + 1 };
    };

    const syncMetronome = () => {
      if (!startedAtRef.current) return;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
      const { phase, second } = resolvePhaseAtSec(elapsedSec % totalCycle);
      setCurrentPhase(phase);
      setCurrentSecond(second);

      if (elapsedSec !== lastElapsedSecRef.current) {
        lastElapsedSecRef.current = elapsedSec;
        if (elapsedSec > 0) {
          soundManager.playCadencePhaseBeep(phase);
        }
        if (onTempoTick) {
          onTempoTick(phase, second);
        }
      }
    };

    syncMetronome();
    const interval = setInterval(syncMetronome, 200);
    document.addEventListener('visibilitychange', syncMetronome);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', syncMetronome);
    };
  }, [isActive, tempo, onTempoTick]);

  const getPhaseColor = () => {
    switch (currentPhase) {
      case 'down':
        return 'text-sky-400 border-sky-500/40 bg-sky-500/10';
      case 'hold-bottom':
        return 'text-amber-400 border-amber-500/40 bg-amber-500/10';
      case 'up':
        return 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';
      case 'hold-top':
        return 'text-purple-400 border-purple-500/40 bg-purple-500/10';
    }
  };

  const getPhaseName = () => {
    switch (currentPhase) {
      case 'down':
        return `Descida Excêntrica ⬇️ (${currentSecond}/${tempo.down}s)`;
      case 'hold-bottom':
        return `Pausa / Isometria Baixa ⏸️ (${currentSecond}/${tempo.holdBottom}s)`;
      case 'up':
        return `Subida Concêntrica ⬆️ (${currentSecond}/${tempo.up}s)`;
      case 'hold-top':
        return `Lockout no Topo ⏸️ (${currentSecond}/${tempo.holdTop}s)`;
    }
  };

  return (
    <div className="w-full bg-slate-950/70 border border-slate-800 rounded-2xl p-3 text-xs box-border">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Activity className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
          <span className="font-semibold text-slate-200 truncate">Cadência (TUT)</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono shrink-0 tabular-nums">
            {tempo.down}-{tempo.holdBottom}-{tempo.up}-{tempo.holdTop}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/5 transition"
            title="Ajustar tempo"
            aria-label="Configurar cadência TUT"
          >
            {showConfig ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setIsActive(!isActive)}
            className={`min-h-[48px] px-3.5 rounded-2xl font-bold flex items-center gap-1.5 transition active:scale-95 ${
              isActive
                ? 'bg-amber-500 text-slate-950 font-black'
                : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
            }`}
          >
            {isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isActive ? 'Pausar' : 'Ativar'}</span>
          </button>
        </div>
      </div>

      {/* Visual Cadence Pacer (3-1-1 Ring & Phase Bar) */}
      {isActive && (
        <div className="mt-2.5 flex flex-col items-center justify-center gap-2 p-2.5 rounded-2xl bg-white/[0.02] border border-white/5">
          <div className="relative w-20 h-20 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90">
              <circle
                cx="50%"
                cy="50%"
                r="32"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="6"
                fill="none"
              />
              <circle
                cx="50%"
                cy="50%"
                r="32"
                stroke={
                  currentPhase === 'down'
                    ? '#38bdf8'
                    : currentPhase === 'hold-bottom'
                    ? '#fbbf24'
                    : currentPhase === 'up'
                    ? '#34d399'
                    : '#c084fc'
                }
                strokeWidth="6"
                strokeDasharray={2 * Math.PI * 32}
                strokeDashoffset={
                  2 * Math.PI * 32 -
                  (currentSecond /
                    (currentPhase === 'down'
                      ? tempo.down
                      : currentPhase === 'hold-bottom'
                      ? Math.max(1, tempo.holdBottom)
                      : currentPhase === 'up'
                      ? tempo.up
                      : Math.max(1, tempo.holdTop))) *
                    (2 * Math.PI * 32)
                }
                strokeLinecap="round"
                fill="none"
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-lg font-black text-white tabular-nums leading-none">
                {currentSecond}s
              </span>
              <span className="text-[9px] uppercase font-bold text-slate-400 mt-0.5">
                {currentPhase === 'down'
                  ? 'Descida'
                  : currentPhase === 'hold-bottom'
                  ? 'Pausa'
                  : currentPhase === 'up'
                  ? 'Subida'
                  : 'Topo'}
              </span>
            </div>
          </div>

          <div className={`w-full p-2 rounded-xl border text-center font-bold text-xs transition-all ${getPhaseColor()}`}>
            {getPhaseName()}
          </div>
        </div>
      )}

      {/* Cadence Settings Configuration */}
      {showConfig && (
        <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-4 gap-2 text-center text-[11px]">
          <div>
            <label className="text-slate-400 block mb-0.5">Descida</label>
            <input
              type="number"
              min="1"
              max="10"
              value={tempo.down}
              onChange={e => setTempo({ ...tempo, down: Math.max(1, parseInt(e.target.value) || 1) })}
              className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-0.5">Pausa</label>
            <input
              type="number"
              min="0"
              max="5"
              value={tempo.holdBottom}
              onChange={e => setTempo({ ...tempo, holdBottom: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-0.5">Subida</label>
            <input
              type="number"
              min="1"
              max="5"
              value={tempo.up}
              onChange={e => setTempo({ ...tempo, up: Math.max(1, parseInt(e.target.value) || 1) })}
              className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-0.5">Topo</label>
            <input
              type="number"
              min="0"
              max="5"
              value={tempo.holdTop}
              onChange={e => setTempo({ ...tempo, holdTop: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded p-1 text-center font-bold"
            />
          </div>
        </div>
      )}
    </div>
  );
};

