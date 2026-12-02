import React, { useState, useEffect, useMemo } from 'react';
import type { Exercise } from '../../types';
import type { FigureStyle } from './figure/types';
import {
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Wind,
  ChevronDown,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { ExerciseFigure } from './figure/ExerciseFigure';
import { ReferenceFigure } from './figure/ReferenceFigure';
import { getAnimationDefForExercise } from './figure/poseDatabase';
import { getReferenceExerciseDef } from './figure/referenceEngine';

interface ExercisePostureVisualProps {
  exercise: Exercise;
  className?: string;
  embedded?: boolean;
  style?: FigureStyle;
}

const STYLE_OPTIONS: Array<{ id: FigureStyle; label: string }> = [
  { id: 'anatomical', label: 'Anatômico' },
  { id: 'mannequin', label: 'Manequim' },
  { id: 'outline', label: 'Contorno' },
];

export const ExercisePostureVisual: React.FC<ExercisePostureVisualProps> = ({
  exercise,
  className = '',
  embedded = false,
  style,
}) => {
  const [stepState, setStepState] = useState<{ exerciseId: string; index: number }>({
    exerciseId: exercise.id,
    index: 0,
  });
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.5>(1);
  const [loopVersion, setLoopVersion] = useState<number>(0);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [isMistakesOpen, setIsMistakesOpen] = useState<boolean>(false);
  const [isPoseComparisonOpen, setIsPoseComparisonOpen] = useState<boolean>(false);
  const [selectedStyle, setSelectedStyle] = useState<FigureStyle | undefined>(undefined);

  const localStyle = selectedStyle ?? style ?? 'anatomical';
  const currentStepIndex = stepState.exerciseId === exercise.id ? stepState.index : 0;

  // Auto-play steps loop synchronized with playback speed
  useEffect(() => {
    if (!isPlaying || exercise.executionSteps.length <= 1) return;

    const intervalMs = playbackRate === 0.5 ? 5600 : 2800;
    const timer = setInterval(() => {
      setStepState(prev => {
        const base = prev.exerciseId === exercise.id ? prev.index : 0;
        return {
          exerciseId: exercise.id,
          index: (base + 1) % exercise.executionSteps.length,
        };
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [isPlaying, playbackRate, exercise.id, exercise.executionSteps.length]);

  const animDef = useMemo(
    () => getAnimationDefForExercise(exercise.id, exercise.name),
    [exercise.id, exercise.name]
  );

  const refDef = useMemo(
    () => getReferenceExerciseDef(exercise.id),
    [exercise.id]
  );

  const isStaticExercise = exercise.type === 'isometric' || exercise.estatico === true;
  const cameraViewLabel =
    localStyle === 'anatomical'
      ? refDef.model === 'human_flag'
        ? 'Vista frontal'
        : 'Vista lateral'
      : animDef.view === 'front'
      ? 'Vista frontal'
      : 'Vista lateral';

  const safeStepIndex = Math.min(
    currentStepIndex,
    Math.max(0, exercise.executionSteps.length - 1)
  );
  const activeStep = exercise.executionSteps[safeStepIndex] || exercise.executionSteps[0];

  const stepProgress =
    exercise.executionSteps.length > 1
      ? safeStepIndex / (exercise.executionSteps.length - 1)
      : 1;

  const toEngineFrame = (progress: number) =>
    localStyle === 'anatomical' ? progress : progress * 0.5;

  const handleRestart = () => {
    setStepState({ exerciseId: exercise.id, index: 0 });
    setLoopVersion(prev => prev + 1);
    setIsPlaying(true);
  };

  const renderPoseFrame = (
    frame: number,
    frameClassName = 'w-full h-full',
    withMotionArrows = false
  ) => {
    if (localStyle !== 'anatomical') {
      return (
        <ExerciseFigure
          animationDef={animDef}
          isPaused
          staticFrame={frame}
          showControls={false}
          showGuides={showGuides}
          showMotionArrows={showGuides && withMotionArrows}
          className={frameClassName}
          style={localStyle}
        />
      );
    }

    return (
      <ReferenceFigure
        exerciseId={exercise.id}
        isPaused
        staticFrame={frame}
        showGuides={showGuides}
        showMotionArrows={showGuides && withMotionArrows}
        className={frameClassName}
      />
    );
  };

  const renderGraphicIllustration = () => {
    const figureKey = `${exercise.id}-${localStyle}-${loopVersion}`;
    const staticValue = !isPlaying ? toEngineFrame(stepProgress) : undefined;

    if (localStyle !== 'anatomical') {
      return (
        <ExerciseFigure
          key={figureKey}
          animationDef={animDef}
          isPaused={!isPlaying}
          playbackRate={playbackRate}
          staticFrame={staticValue}
          showControls={false}
          showGuides={showGuides}
          showMotionArrows={showGuides}
          className="w-full h-full"
          style={localStyle}
        />
      );
    }

    return (
      <ReferenceFigure
        key={figureKey}
        exerciseId={exercise.id}
        isPaused={!isPlaying}
        playbackRate={playbackRate}
        staticFrame={staticValue}
        showGuides={showGuides}
        showMotionArrows={showGuides}
        className="w-full h-full"
      />
    );
  };

  const containerClasses = embedded
    ? `w-full overflow-hidden ${className}`
    : `w-full bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-lg ${className}`;

  return (
    <div className={containerClasses}>
      {/* Visual Canvas Stage (Fixed 16:9 aspect-ratio, contain) */}
      <div className="relative w-full aspect-[16/9] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-2 overflow-hidden">
        {renderGraphicIllustration()}

        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 pointer-events-none">
          <span className="px-2 py-0.5 rounded-lg bg-slate-950/85 border border-slate-700/70 text-[10px] font-bold text-slate-200">
            {cameraViewLabel}
          </span>
          {playbackRate === 0.5 && (
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-[10px] font-mono font-bold text-amber-300">
              0.5x
            </span>
          )}
        </div>
      </div>

      {/* Playback, Speed, Repeat, Guides and Figure Style Controls */}
      <div className="px-3 py-2 bg-slate-950/80 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying(prev => !prev)}
            aria-pressed={!isPlaying}
            aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition active:scale-95"
          >
            {isPlaying ? (
              <Pause aria-hidden="true" className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Play aria-hidden="true" className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{isPlaying ? 'Pausar' : 'Reproduzir'}</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Repetir animação do início"
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition active:scale-95"
          >
            <RotateCcw aria-hidden="true" className="w-3.5 h-3.5 text-cyan-300" />
            <span>Repetir</span>
          </button>

          <button
            type="button"
            onClick={() => setPlaybackRate(prev => (prev === 1 ? 0.5 : 1))}
            aria-pressed={playbackRate === 0.5}
            aria-label={
              playbackRate === 0.5
                ? 'Voltar para velocidade normal 1.0x'
                : 'Reduzir velocidade para câmera lenta 0.5x'
            }
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold transition active:scale-95 ${
              playbackRate === 0.5
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
            }`}
          >
            {playbackRate === 0.5 ? '0.5x Lento' : '1.0x'}
          </button>

          <button
            type="button"
            onClick={() => setShowGuides(prev => !prev)}
            aria-pressed={showGuides}
            aria-label="Mostrar ou ocultar guias articulares e setas de movimento"
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition active:scale-95 ${
              showGuides
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
            }`}
          >
            <Eye aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Guias</span>
          </button>
        </div>

        <div
          className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 p-0.5 rounded-lg"
          role="group"
          aria-label="Modelo visual do boneco"
        >
          {STYLE_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedStyle(opt.id)}
              aria-pressed={localStyle === opt.id}
              className={`min-h-[32px] px-2 py-1 rounded-md text-[11px] font-bold transition ${
                localStyle === opt.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Start vs End/Peak Comparison Toggle */}
      <div className="px-3 py-2 bg-slate-950/50 border-t border-slate-800/70">
        <button
          type="button"
          onClick={() => setIsPoseComparisonOpen(open => !open)}
          aria-expanded={isPoseComparisonOpen}
          className="w-full min-h-[36px] flex items-center justify-between gap-2 text-xs font-bold text-cyan-300 hover:text-cyan-200 transition"
        >
          <span>
            {isPoseComparisonOpen
              ? 'Ocultar comparação de posições'
              : 'Comparar início e fim do movimento'}
          </span>
          <ArrowRight
            aria-hidden="true"
            className={`w-4 h-4 transition-transform ${isPoseComparisonOpen ? 'rotate-90' : ''}`}
          />
        </button>
        {isPoseComparisonOpen && (
          <div
            className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"
            role="region"
            aria-label="Comparação entre a posição inicial e o ápice do movimento"
          >
            <figure className="min-w-0 overflow-hidden rounded-xl border border-cyan-500/35 bg-slate-950">
              <div className="aspect-[4/3]">{renderPoseFrame(0, 'w-full h-full', true)}</div>
              <figcaption className="px-2 py-1.5 text-center text-[11px] font-bold text-cyan-200 bg-cyan-950/30 border-t border-cyan-500/20">
                1. Início
              </figcaption>
            </figure>
            <ArrowRight aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
            <figure className="min-w-0 overflow-hidden rounded-xl border border-emerald-500/35 bg-slate-950">
              <div className="aspect-[4/3]">
                {renderPoseFrame(toEngineFrame(1), 'w-full h-full', false)}
              </div>
              <figcaption className="px-2 py-1.5 text-center text-[11px] font-bold text-emerald-200 bg-emerald-950/30 border-t border-emerald-500/20">
                {isStaticExercise ? '2. Sustentação' : '2. Ápice / Fim'}
              </figcaption>
            </figure>
          </div>
        )}
      </div>

      {/* Dedicated Breathing Cue Row right below animation */}
      {exercise.breathingTip && (
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-950/70 border-t border-slate-800/80 text-[11px] text-slate-300">
          <Wind aria-hidden="true" className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="leading-snug">{exercise.breathingTip}</span>
        </div>
      )}

      {/* Compact Steps Indicator (Passo X de Y + segmented bars) */}
      {exercise.executionSteps && exercise.executionSteps.length > 0 && (
        <div className="px-3.5 py-2.5 bg-slate-950/50 border-t border-slate-800/70 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-300 shrink-0">
              Passo {safeStepIndex + 1} de {exercise.executionSteps.length}
            </span>
            <span className="text-[11px] font-semibold text-emerald-400 truncate max-w-[190px]">
              {activeStep.title}
            </span>
          </div>

          {/* Segmented clickable progress bars */}
          <div className="flex items-center gap-1.5 w-full">
            {exercise.executionSteps.map((step, idx) => (
              <button
                key={step.step}
                type="button"
                onClick={() => {
                  setStepState({ exerciseId: exercise.id, index: idx });
                  setIsPlaying(false);
                }}
                aria-label={`Passo ${step.step}: ${step.title}`}
                aria-pressed={safeStepIndex === idx}
                className={`h-2.5 flex-1 rounded-full transition-all cursor-pointer ${
                  safeStepIndex === idx
                    ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50'
                    : idx < safeStepIndex
                    ? 'bg-emerald-600/70 hover:bg-emerald-500'
                    : 'bg-white/10 hover:bg-white/20'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Current Step Description Card */}
      <div className="p-3 sm:p-4 space-y-2.5 border-t border-slate-800/60">
        <div
          className="flex items-start gap-2.5"
          aria-live={isPlaying ? 'off' : 'polite'}
        >
          <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">
            {activeStep.step}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-bold text-slate-100">{activeStep.title}</h4>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{activeStep.description}</p>
          </div>
        </div>

        {/* Common Mistakes to Avoid Accordion (collapsed by default) */}
        {exercise.commonMistakes && exercise.commonMistakes.length > 0 && (
          <div className="pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setIsMistakesOpen(!isMistakesOpen)}
              className="w-full min-h-[36px] flex items-center justify-between py-1 text-xs font-bold text-rose-400 hover:text-rose-300 transition"
              aria-expanded={isMistakesOpen}
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                Erros Críticos a Evitar ({exercise.commonMistakes.length})
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`w-3.5 h-3.5 transition-transform duration-200 ${isMistakesOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isMistakesOpen && (
              <div className="mt-2 space-y-2 animate-in fade-in duration-150">
                {exercise.commonMistakes.map((m, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-2.5 text-slate-300">
                      <div className="flex items-center gap-1.5 text-rose-300 font-bold">
                        <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                        <span>Evite</span>
                      </div>
                      <div className="mt-1">{m.mistake}</div>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5 text-slate-300">
                      <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                        <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                        <span>Prefira</span>
                      </div>
                      <div className="mt-1">{m.correction}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
