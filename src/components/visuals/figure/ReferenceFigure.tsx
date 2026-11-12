/**
 * Componente React ReferenceFigure — Renderizador do Protótipo Aprovado
 * - 30 FPS rígidos via requestAnimationFrame delta-tracking
 * - Pausa automática fora da tela (IntersectionObserver) e com aba oculta (visibilityState)
 * - Câmera lenta 0.5x
 * - Suporte a prefers-reduced-motion e configuração do app "Reproduzir animações"
 * - Saída SVG 400x300 idêntica ao protótipo aprovado
 */

import React, { useRef, useEffect, useState, useMemo, useId } from 'react';
import {
  getReferenceExerciseDef,
  drawReferenceSvg,
  computeReferenceFramedViewBox,
  calculateEffortU,
  type ReferenceExerciseDef,
} from './referenceEngine';
import type { FigureStyle, AvatarSettings } from './types';
import {
  prefersReducedMotion as checkReducedMotion,
  getAppSettings,
  getAvatarSettings,
  getEffectiveFigureStyle,
  SETTINGS_CHANGED_EVENT,
} from '../../../utils/appSettings';

export interface ReferenceFigureProps {
  exerciseId: string;
  isPaused?: boolean;
  playbackRate?: number; // 1.0 = normal, 0.5 = câmera lenta
  staticFrame?: number;  // 0 a 1 para travar em um frame específico (ex: u=0.5)
  style?: FigureStyle;
  displayContext?: 'thumbnail' | 'detail';
  avatarSettings?: Partial<AvatarSettings>;
  useFramedViewBox?: boolean;
  className?: string;
  onTogglePlay?: () => void;
}

export const ReferenceFigure: React.FC<ReferenceFigureProps> = ({
  exerciseId,
  isPaused = false,
  playbackRate = 1.0,
  staticFrame,
  style,
  displayContext = 'detail',
  avatarSettings,
  useFramedViewBox = true,
  className = '',
  onTogglePlay,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const uidSuffix = useId();
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [settingsTick, setSettingsTick] = useState<number>(0);

  // Escuta alterações de Ajustes (Animações, Tema, Alto Contraste Outdoor, Avatar)
  useEffect(() => {
    const onSettingsChanged = () => setSettingsTick(t => t + 1);
    window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
  }, []);

  // Obtém definição de dados do exercício e viewBox enquadrado (~70% da moldura)
  const exDef: ReferenceExerciseDef = useMemo(() => {
    return getReferenceExerciseDef(exerciseId);
  }, [exerciseId]);

  const framedViewBox = useMemo(() => {
    if (!useFramedViewBox) return '0 0 400 300';
    return computeReferenceFramedViewBox(exDef);
  }, [exDef, useFramedViewBox]);

  const { isReducedMotion, activeStyle, activeAvatar, lightMode, outdoorMode } = useMemo(() => {
    const settings = getAppSettings();
    const globalAvatar = getAvatarSettings();
    const mergedAvatar: AvatarSettings = {
      ...globalAvatar,
      ...(avatarSettings || {}),
    };
    const resolvedStyle =
      style ||
      avatarSettings?.preferredStyle ||
      getEffectiveFigureStyle(displayContext);
    const isOutdoor = Boolean(settings.outdoorMode || settings.theme === 'high-contrast');
    const isLight =
      settings.theme === 'light' ||
      (settings.theme === 'auto' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: light)').matches);

    return {
      isReducedMotion: checkReducedMotion() || settings.playAnimations === false,
      activeStyle: resolvedStyle,
      activeAvatar: mergedAvatar,
      lightMode: isLight && !isOutdoor,
      outdoorMode: isOutdoor,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsTick, style, avatarSettings, displayContext]);

  // Observador de visibilidade na tela
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      entries => {
        const [entry] = entries;
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Observador de aba visível / minimizada
  useEffect(() => {
    const handleVis = () => {
      setIsVisible(!document.hidden);
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, []);

  // Loop RAF limitado a 30 FPS
  const lastTimeRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const animIdRef = useRef<number>(0);

  const shouldAnimate = !isPaused && isVisible && !isReducedMotion && staticFrame === undefined;

  useEffect(() => {
    if (!shouldAnimate) return;

    lastTimeRef.current = performance.now();
    accumulatedMsRef.current = 0;
    const FRAME_BUDGET_MS = 1000 / 30; // 33.33ms = 30 FPS máximo

    const loop = (now: number) => {
      const delta = now - lastTimeRef.current;
      lastTimeRef.current = now;

      accumulatedMsRef.current += delta;

      if (accumulatedMsRef.current >= FRAME_BUDGET_MS) {
        const deltaSeconds = (accumulatedMsRef.current / 1000) * playbackRate;
        accumulatedMsRef.current = 0;
        setElapsedSeconds(prev => (prev + deltaSeconds) % exDef.durationSeconds!);
      }

      animIdRef.current = requestAnimationFrame(loop);
    };

    animIdRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animIdRef.current);
  }, [shouldAnimate, playbackRate, exDef.durationSeconds]);

  // Calcula o valor atual de u (0..1)
  const u = useMemo(() => {
    if (staticFrame !== undefined) {
      return Math.max(0, Math.min(1, staticFrame));
    }
    if (isReducedMotion) {
      return 0.5; // Pose estática no ápice do esforço
    }
    return calculateEffortU(elapsedSeconds, exDef.durationSeconds);
  }, [staticFrame, isReducedMotion, elapsedSeconds, exDef.durationSeconds]);

  // Gera o SVG a partir da pose cinemática única e do renderizador selecionado
  const innerSvgContent = useMemo(() => {
    return drawReferenceSvg(exDef, u, {
      style: activeStyle,
      avatar: activeAvatar,
      lightMode,
      outdoorMode,
      uidSuffix,
    });
  }, [exDef, u, activeStyle, activeAvatar, lightMode, outdoorMode, uidSuffix]);

  return (
    <div
      ref={containerRef}
      onClick={onTogglePlay}
      className={`relative w-full aspect-[4/3] overflow-hidden select-none ${className}`}
      style={{ touchAction: 'manipulation' }}
      title={onTogglePlay ? (isPaused ? 'Reproduzir animação' : 'Pausar animação') : undefined}
    >
      <svg
        viewBox={framedViewBox}
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Demonstração biomecânica: ${exDef.name}`}
        dangerouslySetInnerHTML={{ __html: innerSvgContent }}
      />
    </div>
  );
};
