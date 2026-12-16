import { useState, useEffect } from 'react';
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

  useEffect(() => {
    if (!isActive) {
      setCurrentPhase('down');
      setCurrentSecond(1);
      return;
    }

    const interval = setInterval(() => {
      soundManager.playCountdownBeep();

      setCurrentSecond(prevSec => {
        if (currentPhase === 'down') {
          if (prevSec >= tempo.down) {
            if (tempo.holdBottom > 0) {
              setCurrentPhase('hold-bottom');
              return 1;
            } else {
              setCurrentPhase('up');
              return 1;
            }
          }
          return prevSec + 1;
        }

        if (currentPhase === 'hold-bottom') {
          if (prevSec >= tempo.holdBottom) {
            setCurrentPhase('up');
            return 1;
          }
          return prevSec + 1;
        }

        if (currentPhase === 'up') {
          if (prevSec >= tempo.up) {
            if (tempo.holdTop > 0) {
              setCurrentPhase('hold-top');
              return 1;
            } else {
              setCurrentPhase('down');
              return 1;
            }
          }
          return prevSec + 1;
        }

        if (currentPhase === 'hold-top') {
          if (prevSec >= tempo.holdTop) {
            setCurrentPhase('down');
            return 1;
          }
          return prevSec + 1;
        }

        return 1;
      });

      if (onTempoTick) {
        onTempoTick(currentPhase, currentSecond);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, currentPhase, currentSecond, tempo, onTempoTick]);

  const getPhaseColor = () => {
    switch (currentPhase) {
      case 'down':
        return 'text-[var(--cf-accent)] border-[var(--cf-green-line)] bg-[var(--cf-green-bg)]';
      case 'hold-bottom':
        return 'text-[var(--cf-warn)] border-[var(--cf-warn)] bg-[var(--cf-warn-bg)]';
      case 'up':
        return 'text-[var(--cf-accent)] border-[var(--cf-green-line)] bg-[var(--cf-green-bg)]';
      case 'hold-top':
        return 'text-[var(--cf-text)] border-[var(--cf-border)] bg-[var(--cf-surface-2)]';
    }
  };

  const getPhaseName = () => {
    switch (currentPhase) {
      case 'down':
        return `Descida Excêntrica (${currentSecond}/${tempo.down}s)`;
      case 'hold-bottom':
        return `Pausa / Isometria Baixa (${currentSecond}/${tempo.holdBottom}s)`;
      case 'up':
        return `Subida Concêntrica (${currentSecond}/${tempo.up}s)`;
      case 'hold-top':
        return `Lockout no Topo (${currentSecond}/${tempo.holdTop}s)`;
    }
  };

  return (
    <div className="w-full bg-[var(--cf-surface-2)] rounded-[var(--cf-radius-md)] p-3 text-[0.75rem] box-border">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Activity className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--cf-accent)] animate-pulse' : 'text-[var(--cf-muted)]'}`} />
          <span className="font-semibold text-[var(--cf-text)] truncate">Cadência (TUT)</span>
          <span className="text-[0.75rem] px-1.5 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface)] text-[var(--cf-muted)] cf-mono shrink-0 tabular-nums">
            {tempo.down}-{tempo.holdBottom}-{tempo.up}-{tempo.holdTop}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            className="w-11 h-11 flex items-center justify-center rounded-[var(--cf-radius-md)] text-[var(--cf-muted)] hover:text-[var(--cf-text)]"
            title="Ajustar tempo"
            aria-label="Ajustar tempo"
          >
            {showConfig ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setIsActive(!isActive)}
            className={`min-h-11 px-3 py-1 rounded-[var(--cf-radius-md)] font-bold flex items-center gap-1 transition ${
              isActive
                ? 'bg-[var(--cf-warn)] text-[var(--cf-accent-ink)]'
                : 'bg-[var(--cf-surface)] text-[var(--cf-accent)] border border-[var(--cf-border)] hover:bg-[var(--cf-track)]'
            }`}
          >
            {isActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{isActive ? 'Pausar' : 'Ativar'}</span>
          </button>
        </div>
      </div>

      {/* Active Phase Bar */}
      {isActive && (
        <div className={`mt-2.5 p-2 rounded-[var(--cf-radius-md)] border text-center font-bold text-[0.75rem] transition-all ${getPhaseColor()}`}>
          {getPhaseName()}
        </div>
      )}

      {/* Cadence Settings Configuration */}
      {showConfig && (
        <div className="mt-3 pt-3 border-t border-[var(--cf-border)] grid grid-cols-4 gap-2 text-center text-[0.75rem]">
          <div>
            <label className="text-[var(--cf-muted)] block mb-0.5">Descida</label>
            <input
              type="number"
              min="1"
              max="10"
              value={tempo.down}
              onChange={e => setTempo({ ...tempo, down: Math.max(1, parseInt(e.target.value) || 1) })}
              className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] rounded-[var(--cf-radius-sm)] p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-[var(--cf-muted)] block mb-0.5">Pausa</label>
            <input
              type="number"
              min="0"
              max="5"
              value={tempo.holdBottom}
              onChange={e => setTempo({ ...tempo, holdBottom: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] rounded-[var(--cf-radius-sm)] p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-[var(--cf-muted)] block mb-0.5">Subida</label>
            <input
              type="number"
              min="1"
              max="5"
              value={tempo.up}
              onChange={e => setTempo({ ...tempo, up: Math.max(1, parseInt(e.target.value) || 1) })}
              className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] rounded-[var(--cf-radius-sm)] p-1 text-center font-bold"
            />
          </div>
          <div>
            <label className="text-[var(--cf-muted)] block mb-0.5">Topo</label>
            <input
              type="number"
              min="0"
              max="5"
              value={tempo.holdTop}
              onChange={e => setTempo({ ...tempo, holdTop: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] rounded-[var(--cf-radius-sm)] p-1 text-center font-bold"
            />
          </div>
        </div>
      )}
    </div>
  );
};
