/**
 * Componente Unificado <ExerciseMedia> para CalisteFlow
 * Gerencia a renderização em cards, modal de detalhes e tela de treino ativo.
 * Inclui poster estático, controles táteis de 48px, slow-motion e legenda textual dos músculos.
 */

import React, { useState, useMemo } from 'react';
import type { Exercise, MuscleGroup } from '../../../types';
import type { FigureStyle, AvatarSettings, CameraAngle, VisualMode } from './types';
import { MUSCLE_LABELS } from '../../../data/exercisesData';
import { getAnimationDefForExercise } from './poseDatabase';
import { ExerciseFigure } from './ExerciseFigure';
import { ReferenceFigure } from './ReferenceFigure';
import { FigureControlsBar } from './FigureControlsBar';
import { MuscleInspectorModal } from './MuscleInspectorModal';
import { MotorPatternFrames } from './MotorPatternFrames';
import { Maximize2, X, Activity } from 'lucide-react';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { getAvatarSettings } from '../../../utils/appSettings';

export interface ExerciseMediaProps {
  exercise: Exercise;
  mode?: 'card' | 'detail' | 'workout' | 'compact';
  isPaused?: boolean;
  className?: string;
  autoPlay?: boolean;
  onExpand?: () => void;
  style?: FigureStyle;
  avatarSettings?: Partial<AvatarSettings>;
}

export const ExerciseMedia: React.FC<ExerciseMediaProps> = ({
  exercise,
  mode = 'detail',
  isPaused = false,
  className = '',
  autoPlay = true,
  style,
  avatarSettings,
}) => {
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [userPaused, setUserPaused] = useState<boolean>(!autoPlay || isPaused);
  const [loopVersion, setLoopVersion] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedStyle, setSelectedStyle] = useState<FigureStyle | null>(null);
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('lateral');
  const [visualMode, setVisualMode] = useState<VisualMode>('muscular');
  const [manualFrame, setManualFrame] = useState<number | null>(null);
  const [liveProgress, setLiveProgress] = useState<number>(0);
  const [deviatePosture, setDeviatePosture] = useState<boolean>(false);
  const [inspectedMuscle, setInspectedMuscle] = useState<MuscleGroup | null>(null);

  useBodyScrollLock(isFullscreen, () => setIsFullscreen(false));

  const animDef = useMemo(() => {
    return getAnimationDefForExercise(exercise.id, exercise.name);
  }, [exercise.id, exercise.name]);

  // Resolução inteligente do estilo visual conforme contexto e preferências do usuário
  const activeStyle: FigureStyle = useMemo(() => {
    if (selectedStyle) return selectedStyle;
    if (style) return style;
    const globalAvatar = getAvatarSettings();
    if (globalAvatar.preferredStyle && globalAvatar.preferredStyle !== 'anatomical') {
      return globalAvatar.preferredStyle;
    }
    // Padrão canônico rigoroso: modelo anatômico único
    return 'anatomical';
  }, [selectedStyle, style]);

  const togglePlay = () => {
    setUserPaused(prev => {
      const next = !prev;
      if (!next) setManualFrame(null);
      return next;
    });
  };

  const handleRestart = () => {
    setManualFrame(null);
    setLoopVersion(prev => prev + 1);
    setUserPaused(false);
  };

  const handleScrub = (u: number) => {
    const clamped = Math.max(0, Math.min(1, u));
    setUserPaused(true);
    setManualFrame(clamped);
    setLiveProgress(clamped);
  };

  const handleStepFrame = (delta: number) => {
    const base = manualFrame ?? liveProgress;
    handleScrub(base + delta);
  };

  // Nomes amigáveis dos músculos para não depender apenas de cores
  const primaryNames = useMemo(() => {
    return exercise.primaryMuscles.map(m => MUSCLE_LABELS[m] || m).join(', ');
  }, [exercise.primaryMuscles]);

  const secondaryNames = useMemo(() => {
    return exercise.secondaryMuscles.map(m => MUSCLE_LABELS[m] || m).join(', ');
  }, [exercise.secondaryMuscles]);

  // Modo Miniatura / Card
  if (mode === 'card' || mode === 'compact') {
    return (
      <div
        className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-slate-950 border border-white/10 shrink-0 shadow-md ${className}`}
      >
        {activeStyle === 'anatomical' ? (
          <ReferenceFigure
            exerciseId={exercise.id}
            staticFrame={0.5} // Poster estático no ápice do movimento para economizar processamento na rolagem de lista
            className="w-full h-full object-cover"
          />
        ) : (
          <ExerciseFigure
            animationDef={animDef}
            staticFrame={0.45}
            showControls={false}
            className="w-full h-full object-cover"
            style={activeStyle}
            avatarSettings={avatarSettings}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <div className={`w-full flex flex-col items-center select-none ${className}`}>
        {/* Palco Principal de Animação com Controles */}
        <div className="relative w-full rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950">
          <div className="relative w-full">
            {activeStyle === 'anatomical' ? (
              <ReferenceFigure
                key={`${exercise.id}-${activeStyle}-${cameraAngle}-${loopVersion}`}
                exerciseId={exercise.id}
                isPaused={userPaused || manualFrame !== null}
                playbackRate={playbackRate}
                staticFrame={manualFrame ?? undefined}
                cameraAngle={cameraAngle}
                visualMode={visualMode}
                showGuides={visualMode === 'biomechanical'}
                showMotionArrows={visualMode === 'biomechanical'}
                selectedMuscle={inspectedMuscle}
                onSelectMuscle={m => {
                  setVisualMode('muscular');
                  setInspectedMuscle(m);
                }}
                deviatePosture={visualMode === 'biomechanical' && deviatePosture}
                onFrameChange={setLiveProgress}
                onTogglePlay={togglePlay}
                className="w-full h-auto aspect-[4/3] sm:aspect-[16/10]"
              />
            ) : (
              <ExerciseFigure
                key={`${exercise.id}-${activeStyle}-${loopVersion}`}
                animationDef={animDef}
                isPaused={userPaused || manualFrame !== null}
                playbackRate={playbackRate}
                staticFrame={manualFrame ?? undefined}
                showControls={false}
                showGuides={visualMode === 'biomechanical'}
                showMotionArrows={visualMode === 'biomechanical'}
                className="w-full h-auto aspect-[4/3] sm:aspect-[16/10]"
                style={activeStyle}
                avatarSettings={avatarSettings}
              />
            )}

            {/* Barra Flutuante Superior */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
              <span className="pointer-events-auto px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-950/80 backdrop-blur-md border border-white/10 text-emerald-400">
                {animDef.familyName}
              </span>

              <div className="pointer-events-auto flex items-center gap-1.5">
                {exercise.primaryMuscles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInspectedMuscle(exercise.primaryMuscles[0])}
                    className="h-[34px] px-2.5 flex items-center gap-1 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 backdrop-blur-md active:scale-95 transition"
                    title="Abrir inspetor anatômico"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Anatomia</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  className="w-9 h-9 min-w-[36px] flex items-center justify-center rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-white/10 text-slate-400 hover:text-white backdrop-blur-md active:scale-95 transition"
                  title="Expandir animação"
                  aria-label="Expandir animação"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <FigureControlsBar
            isPlaying={!userPaused && manualFrame === null}
            onTogglePlay={togglePlay}
            onRestart={handleRestart}
            playbackRate={playbackRate}
            onChangePlaybackRate={setPlaybackRate}
            progress={manualFrame ?? liveProgress}
            onScrub={handleScrub}
            onStepFrame={handleStepFrame}
            cameraAngle={cameraAngle}
            onChangeCamera={setCameraAngle}
            visualMode={visualMode}
            onChangeVisualMode={m => {
              setVisualMode(m);
              if (m !== 'biomechanical') setDeviatePosture(false);
            }}
            deviatePosture={deviatePosture}
            onToggleDeviatePosture={() => setDeviatePosture(prev => !prev)}
            compact={mode === 'workout'}
          />
        </div>

        {/* Quadros do padrao motor */}
        <div className="w-full mt-2.5 p-3 rounded-2xl glass-card border border-white/10">
          <MotorPatternFrames exercise={exercise} compact />
        </div>

        {/* Legenda Textual e Interativa dos Músculos (Verde Principal / Azul Secundário) */}
        <div className="w-full mt-3 p-3.5 rounded-2xl glass-card border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="flex items-center gap-1.5 font-bold text-slate-200">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
              Músculo Principal (Verde):
            </span>
            <button
              type="button"
              onClick={() => exercise.primaryMuscles[0] && setInspectedMuscle(exercise.primaryMuscles[0])}
              className="font-extrabold text-emerald-300 hover:underline text-right"
            >
              {primaryNames}
            </button>
          </div>

          {secondaryNames && (
            <div className="flex items-center justify-between text-xs pt-1 border-t border-white/5 gap-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-sm shadow-sky-400/50" />
                Secundário (Azul):
              </span>
              <button
                type="button"
                onClick={() => exercise.secondaryMuscles[0] && setInspectedMuscle(exercise.secondaryMuscles[0])}
                className="font-semibold text-sky-300 hover:underline text-right"
              >
                {secondaryNames}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Expandido para Inspeção Minuciosa */}
      {isFullscreen && (
        <div
          className="light-scope fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-2xl animate-in fade-in duration-200"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="w-full max-w-2xl glass-panel border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Cabeçalho */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                  {animDef.familyName} • Loop Biomecânico
                </span>
                <h3 className="text-base sm:text-lg font-black text-slate-100">{exercise.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] transition"
                aria-label="Fechar tela cheia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Corpo do Modal */}
            <div className="p-4 sm:p-6 flex flex-col items-center">
              {/* Barra de Seleção de Estilos no Modal */}
              <div className="w-full mb-3 flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                  Visualização:
                </span>
                <div className="flex items-center gap-1 bg-slate-900/90 border border-white/10 p-1 rounded-xl shrink-0">
                  {(
                    [
                      { id: 'anatomical', label: 'Anatômico' },
                      { id: 'mannequin', label: 'Manequim' },
                      { id: 'silhouette', label: 'Silhueta' },
                      { id: 'outline', label: 'Contorno' },
                    ] as { id: FigureStyle; label: string }[]
                  ).map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStyle(st.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        activeStyle === st.id
                          ? 'bg-emerald-500 text-slate-950 font-black shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950">
                {activeStyle === 'anatomical' ? (
                  <ReferenceFigure
                    key={`fs-${exercise.id}-${activeStyle}-${cameraAngle}-${loopVersion}`}
                    exerciseId={exercise.id}
                    isPaused={userPaused || manualFrame !== null}
                    playbackRate={playbackRate}
                    staticFrame={manualFrame ?? undefined}
                    cameraAngle={cameraAngle}
                    visualMode={visualMode}
                    showGuides={visualMode === 'biomechanical'}
                    showMotionArrows={visualMode === 'biomechanical'}
                    selectedMuscle={inspectedMuscle}
                    onSelectMuscle={m => {
                      setVisualMode('muscular');
                      setInspectedMuscle(m);
                    }}
                    deviatePosture={visualMode === 'biomechanical' && deviatePosture}
                    onFrameChange={setLiveProgress}
                    className="w-full h-auto"
                  />
                ) : (
                  <ExerciseFigure
                    key={`fs-${exercise.id}-${activeStyle}-${loopVersion}`}
                    animationDef={animDef}
                    isPaused={userPaused || manualFrame !== null}
                    playbackRate={playbackRate}
                    staticFrame={manualFrame ?? undefined}
                    showControls={false}
                    showGuides={visualMode === 'biomechanical'}
                    showMotionArrows={visualMode === 'biomechanical'}
                    className="w-full h-auto"
                    style={activeStyle}
                    avatarSettings={avatarSettings}
                  />
                )}
                <FigureControlsBar
                  isPlaying={!userPaused && manualFrame === null}
                  onTogglePlay={togglePlay}
                  onRestart={handleRestart}
                  playbackRate={playbackRate}
                  onChangePlaybackRate={setPlaybackRate}
                  progress={manualFrame ?? liveProgress}
                  onScrub={handleScrub}
                  onStepFrame={handleStepFrame}
                  cameraAngle={cameraAngle}
                  onChangeCamera={setCameraAngle}
                  visualMode={visualMode}
                  onChangeVisualMode={m => {
                    setVisualMode(m);
                    if (m !== 'biomechanical') setDeviatePosture(false);
                  }}
                  deviatePosture={deviatePosture}
                  onToggleDeviatePosture={() => setDeviatePosture(prev => !prev)}
                />
              </div>

              {/* Informações de Execução e Respiração */}
              {exercise.breathingTip && (
                <div className="w-full mt-4 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 text-xs text-slate-300">
                  <span className="text-emerald-400 font-bold block mb-1">Dica de Respiração:</span>
                  {exercise.breathingTip}
                </div>
              )}
            </div>

            {/* Rodapé */}
            <div className="p-4 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs hover:brightness-110 active:scale-95 transition"
              >
                Concluir Inspeção
              </button>
            </div>
          </div>
        </div>
      )}
      <MuscleInspectorModal
        muscle={inspectedMuscle}
        exercise={exercise}
        onSelectMuscle={setInspectedMuscle}
        onClose={() => setInspectedMuscle(null)}
      />
    </>
  );
};
