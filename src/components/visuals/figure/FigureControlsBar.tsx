/**
 * Barra unificada de controles do modelo anatômico:
 * - Modos visuais (Normal, Muscular, Biomecânico)
 * - Câmera multi-ângulo (Frontal, Lateral, Posterior)
 * - Reprodução, reinício, velocidade (0.25x..1.5x) e controle quadro a quadro
 */

import React from 'react';
import type { CameraAngle, VisualMode } from './types';
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';

export interface FigureControlsBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  progress: number;
  onScrub: (u: number) => void;
  onStepFrame: (delta: number) => void;
  cameraAngle: CameraAngle;
  onChangeCamera: (angle: CameraAngle) => void;
  visualMode: VisualMode;
  onChangeVisualMode: (mode: VisualMode) => void;
  compact?: boolean;
  deviatePosture?: boolean;
  onToggleDeviatePosture?: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1.0, 1.5] as const;

const MODE_OPTIONS: Array<{ id: VisualMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'muscular', label: 'Muscular' },
  { id: 'biomechanical', label: 'Biomecânico' },
];

const CAMERA_OPTIONS: Array<{ id: CameraAngle; label: string }> = [
  { id: 'front', label: 'Frontal' },
  { id: 'lateral', label: 'Lateral' },
  { id: 'back', label: 'Posterior' },
];

function getPhaseBadge(u: number): string {
  if (u <= 0.15) return 'Setup';
  if (u >= 0.85) return 'Pico';
  if (u < 0.5) return 'Concêntrica';
  return 'Excêntrica / Controle';
}

export const FigureControlsBar: React.FC<FigureControlsBarProps> = ({
  isPlaying,
  onTogglePlay,
  onRestart,
  playbackRate,
  onChangePlaybackRate,
  progress,
  onScrub,
  onStepFrame,
  cameraAngle,
  onChangeCamera,
  visualMode,
  onChangeVisualMode,
  compact = false,
  deviatePosture = false,
  onToggleDeviatePosture,
}) => {
  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.findIndex(r => Math.abs(r - playbackRate) < 0.05);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    onChangePlaybackRate(next);
  };

  return (
    <div className="w-full bg-slate-950/85 border-t border-slate-800/80 px-2.5 sm:px-3 py-2 space-y-2">
      {/* Linha 1: Modo Visual e Perspectiva de Câmera */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-0.5 bg-slate-900/90 border border-white/10 p-0.5 rounded-xl max-w-full overflow-x-auto scrollbar-none"
          role="group"
          aria-label="Modo de visualização anatômica"
        >
          {MODE_OPTIONS.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeVisualMode(m.id)}
              aria-pressed={visualMode === m.id}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold transition whitespace-nowrap ${
                visualMode === m.id
                  ? m.id === 'biomechanical'
                    ? 'bg-cyan-400 text-slate-950 font-black'
                    : m.id === 'muscular'
                    ? 'bg-emerald-500 text-slate-950 font-black'
                    : 'bg-slate-200 text-slate-950 font-black'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div
          className="flex items-center gap-0.5 bg-slate-900/90 border border-white/10 p-0.5 rounded-xl max-w-full overflow-x-auto scrollbar-none"
          role="group"
          aria-label="Ângulo da câmera"
        >
          {CAMERA_OPTIONS.map(cam => (
            <button
              key={cam.id}
              type="button"
              onClick={() => onChangeCamera(cam.id)}
              aria-pressed={cameraAngle === cam.id}
              className={`min-h-[32px] px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold transition whitespace-nowrap ${
                cameraAngle === cam.id
                  ? 'bg-sky-400 text-slate-950 font-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>
      </div>

      {/* Linha 2: Play/Pausa, Reiniciar, Velocidade e Controle Quadro a Quadro */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-pressed={!isPlaying}
            aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-slate-200 flex items-center gap-1 transition active:scale-95"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Play className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
            )}
            {!compact && <span>{isPlaying ? 'Pausar' : 'Play'}</span>}
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Reiniciar movimento"
            title="Reiniciar movimento"
            className="tap-icon min-h-[36px] w-9 flex items-center justify-center rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-sky-300 transition active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`Velocidade de reprodução ${playbackRate}x`}
            title="Alterar velocidade (0.25x, 0.5x, 1.0x, 1.5x)"
            className={`tap-icon min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-mono font-bold transition active:scale-95 ${
              playbackRate !== 1.0
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
            }`}
          >
            {playbackRate}x
          </button>
        </div>

        {/* Quadro a quadro + barra de progresso */}
        <div className="flex-1 min-w-[170px] flex items-center gap-1.5 bg-slate-900/70 border border-white/10 rounded-xl px-2 py-1">
          <button
            type="button"
            onClick={() => onStepFrame(-0.1)}
            aria-label="Retroceder um quadro"
            title="Quadro anterior"
            className="tap-icon w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 transition shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={0}
            max={100}
            step={2}
            value={Math.round(progress * 100)}
            onChange={e => onScrub(Number(e.target.value) / 100)}
            aria-label="Linha do tempo do movimento"
            className="w-full accent-emerald-400 cursor-pointer h-1.5"
          />

          <button
            type="button"
            onClick={() => onStepFrame(0.1)}
            aria-label="Avançar um quadro"
            title="Próximo quadro"
            className="tap-icon w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 transition shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span className="text-[10px] font-mono font-bold text-slate-300 shrink-0 hidden sm:inline">
            {getPhaseBadge(progress)}
          </span>
        </div>

        {/* Simular desvio postural (quando no modo biomecânico e callback fornecido) */}
        {visualMode === 'biomechanical' && onToggleDeviatePosture && (
          <button
            type="button"
            onClick={onToggleDeviatePosture}
            aria-pressed={deviatePosture}
            title="Alternar entre postura correta e desvio comum"
            className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition active:scale-95 ${
              deviatePosture
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>{deviatePosture ? 'Com Desvio' : 'Simular Desvio'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
