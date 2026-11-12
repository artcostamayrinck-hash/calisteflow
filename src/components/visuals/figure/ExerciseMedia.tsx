/**
 * Componente Unificado <ExerciseMedia> para CalisteFlow
 * Gerencia a renderização em cards, modal de detalhes e tela de treino ativo.
 * Inclui poster estático, controles táteis de 48px, slow-motion e legenda textual dos músculos.
 */

import React, { useState, useMemo, useEffect } from 'react';
import type { Exercise } from '../../../types';
import type { FigureStyle, AvatarSettings } from './types';
import { MUSCLE_LABELS } from '../../../data/exercisesData';
import { getAnimationDefForExercise } from './poseDatabase';
import { ReferenceFigure } from './ReferenceFigure';
import { Play, Pause, Maximize2, X } from 'lucide-react';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import {
  getEffectiveFigureStyle,
  SETTINGS_CHANGED_EVENT,
} from '../../../utils/appSettings';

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
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedStyle, setSelectedStyle] = useState<FigureStyle | null>(null);
  const [settingsTick, setSettingsTick] = useState<number>(0);

  useBodyScrollLock(isFullscreen, () => setIsFullscreen(false));

  useEffect(() => {
    const onSettingsChanged = () => setSettingsTick(t => t + 1);
    window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
  }, []);

  const animDef = useMemo(() => {
    return getAnimationDefForExercise(exercise.id, exercise.name);
  }, [exercise.id, exercise.name]);

  const displayContext: 'thumbnail' | 'detail' =
    mode === 'card' || mode === 'compact' ? 'thumbnail' : 'detail';

  // Resolução do estilo visual conforme contexto (miniatura x detalhe) e preferências do usuário
  const activeStyle: FigureStyle = useMemo(() => {
    if (selectedStyle) return selectedStyle;
    if (style) return style;
    return getEffectiveFigureStyle(displayContext);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStyle, style, displayContext, settingsTick]);

  const toggleSlowMo = () => {
    setPlaybackRate(prev => (prev === 1.0 ? 0.5 : 1.0));
  };

  const togglePlay = () => {
    setUserPaused(prev => !prev);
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
        <ReferenceFigure
          exerciseId={exercise.id}
          staticFrame={0.5}
          style={activeStyle}
          displayContext="thumbnail"
          avatarSettings={avatarSettings}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <>
      <div className={`w-full flex flex-col items-center select-none ${className}`}>
        {/* Palco Principal de Animação com Controles */}
        <div className="relative w-full rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950">
          <ReferenceFigure
            exerciseId={exercise.id}
            isPaused={userPaused}
            playbackRate={playbackRate}
            style={activeStyle}
            displayContext="detail"
            avatarSettings={avatarSettings}
            className="w-full h-auto aspect-[4/3] sm:aspect-[16/10]"
          />

          {/* Barra Flutuante Superior de Controles */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
            {/* Badge de Padrão Motor */}
            <span className="pointer-events-auto px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-950/85 backdrop-blur-md border border-white/15 text-emerald-300">
              {animDef.familyName}
            </span>

            {/* Ações de Controle (alvos táteis >= 48px) */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSlowMo}
                title="Alternar câmera lenta (0.5x)"
                aria-label="Alternar câmera lenta 0.5x"
                className={`min-w-[48px] min-h-[48px] px-2.5 rounded-xl text-xs font-mono font-bold transition flex items-center justify-center border backdrop-blur-md ${
                  playbackRate === 0.5
                    ? 'bg-amber-500/25 text-amber-200 border-amber-400/60 glow-amber'
                    : 'bg-slate-950/85 text-slate-200 hover:text-white border-white/15'
                }`}
              >
                {playbackRate === 0.5 ? '0.5x' : '1.0x'}
              </button>

              <button
                type="button"
                onClick={togglePlay}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-100 backdrop-blur-md active:scale-95 transition"
                aria-label={userPaused ? 'Reproduzir loop' : 'Pausar animação'}
                title={userPaused ? 'Reproduzir loop' : 'Pausar animação'}
              >
                {userPaused ? (
                  <Play className="w-4 h-4 fill-emerald-400 text-emerald-400" />
                ) : (
                  <Pause className="w-4 h-4 text-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-200 hover:text-white backdrop-blur-md active:scale-95 transition"
                title="Expandir animação"
                aria-label="Expandir animação"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Seletor Rápido de Estilos de Figura (mesma pose, trocando só o renderizador) */}
        <div className="w-full mt-2.5 flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-none px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
            Estilo:
          </span>
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 p-1 rounded-2xl shrink-0">
            {(
              [
                { id: 'anatomical', label: 'Anatômico' },
                { id: 'mannequin', label: 'Esqueleto' },
                { id: 'silhouette', label: 'Silhueta' },
                { id: 'outline', label: 'Mocap' },
              ] as { id: FigureStyle; label: string }[]
            ).map(st => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStyle(st.id)}
                className={`px-3 min-h-[48px] rounded-xl text-xs font-bold transition ${
                  activeStyle === st.id
                    ? 'bg-emerald-500 text-slate-950 font-black shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Legenda Textual Obrigatória dos Músculos (nunca depender só de cor) */}
        <div className="w-full mt-3 p-3.5 rounded-2xl glass-card border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="flex items-center gap-1.5 font-bold text-slate-200">
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[10px] font-black">
                ALVO
              </span>
              Músculo Principal:
            </span>
            <span className="font-extrabold text-emerald-400 text-right">{primaryNames}</span>
          </div>

          {secondaryNames && (
            <div className="flex items-center justify-between text-xs gap-2 pt-1.5 border-t border-white/5">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-cyan-500/20 border border-dashed border-cyan-400/60 text-cyan-300 text-[10px] font-black">
                  SIN.
                </span>
                Secundário (Sinergista):
              </span>
              <span className="font-semibold text-cyan-300 text-right">{secondaryNames}</span>
            </div>
          )}
        </div>
      </div>

      {/* Modal Expandido para Inspeção Minuciosa */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-2xl animate-in fade-in duration-200"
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
                className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.08] transition"
                aria-label="Fechar tela cheia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Corpo do Modal */}
            <div className="p-4 sm:p-6 flex flex-col items-center">
              <div className="w-full mb-3 flex items-center justify-between gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
                  Visualização:
                </span>
                <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 p-1 rounded-2xl shrink-0">
                  {(
                    [
                      { id: 'anatomical', label: 'Anatômico' },
                      { id: 'mannequin', label: 'Esqueleto' },
                      { id: 'silhouette', label: 'Silhueta' },
                      { id: 'outline', label: 'Mocap' },
                    ] as { id: FigureStyle; label: string }[]
                  ).map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStyle(st.id)}
                      className={`px-3 min-h-[48px] rounded-xl text-xs font-bold transition ${
                        activeStyle === st.id
                          ? 'bg-emerald-500 text-slate-950 font-black shadow'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
                <ReferenceFigure
                  exerciseId={exercise.id}
                  isPaused={userPaused}
                  playbackRate={playbackRate}
                  style={activeStyle}
                  displayContext="detail"
                  avatarSettings={avatarSettings}
                  className="w-full h-auto"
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
                className="px-6 min-h-[48px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs hover:brightness-110 active:scale-95 transition"
              >
                Concluir Inspeção
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
