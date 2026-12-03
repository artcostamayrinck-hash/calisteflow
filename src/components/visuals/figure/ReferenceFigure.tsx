/**
 * Componente React ReferenceFigure — Renderizador do Protótipo Aprovado
 * - 30 FPS rígidos via requestAnimationFrame delta-tracking
 * - Pausa automática fora da tela (IntersectionObserver) e com aba oculta (visibilityState)
 * - Câmera lenta 0.5x
 * - Suporte a prefers-reduced-motion e configuração do app "Reproduzir animações"
 * - Saída SVG 400x300 idêntica ao protótipo aprovado
 */

import React, { useRef, useEffect, useState, useMemo } from 'react';
import type { MuscleGroup } from '../../../types';
import type { CameraAngle, VisualMode, Point2D } from './types';
import {
  getReferenceExerciseDef,
  getProjectedPoseJoints,
  drawReferenceSvg,
  calculateEffortU,
  type ReferenceExerciseDef,
} from './referenceEngine';
import { getExerciseById } from '../../../data/exercisesData';
import { computeLiveBiomechanicalTelemetry } from './biomechanicsEngine';
import { resolveCanonicalMuscleGroup } from './muscleAnatomyData';
import { prefersReducedMotion as checkReducedMotion, getAppSettings } from '../../../utils/appSettings';
import { FigureGuidesOverlay } from './figureGuides';
import { fromReferenceJoints } from './figureGuideUtils';

export interface ReferenceFigureProps {
  exerciseId: string;
  isPaused?: boolean;
  playbackRate?: number; // 1.0 = normal, 0.5 = câmera lenta
  staticFrame?: number;  // 0 a 1 para travar em um frame específico (ex: u=0.5)
  className?: string;
  onTogglePlay?: () => void;
  showGuides?: boolean;
  showMotionArrows?: boolean;
  cameraAngle?: CameraAngle;
  visualMode?: VisualMode;
  selectedMuscle?: MuscleGroup | null;
  onSelectMuscle?: (muscle: MuscleGroup) => void;
  deviatePosture?: boolean;
  onFrameChange?: (u: number) => void;
}

export const ReferenceFigure: React.FC<ReferenceFigureProps> = ({
  exerciseId,
  isPaused = false,
  playbackRate = 1.0,
  staticFrame,
  className = '',
  onTogglePlay,
  showGuides = false,
  showMotionArrows = false,
  cameraAngle = 'lateral',
  visualMode = 'muscular',
  selectedMuscle = null,
  onSelectMuscle,
  deviatePosture = false,
  onFrameChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Obtém definição cinemática e catálogo do exercício (músculos primários/secundários)
  const exDef: ReferenceExerciseDef = useMemo(() => {
    return getReferenceExerciseDef(exerciseId);
  }, [exerciseId]);

  const exerciseMeta = useMemo(() => getExerciseById(exerciseId), [exerciseId]);

  // Checagem de animações desativadas (sistema ou preferência do usuário)
  const isReducedMotion = useMemo(() => {
    const settings = getAppSettings();
    return checkReducedMotion() || settings.playAnimations === false;
  }, []);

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

  useEffect(() => {
    onFrameChange?.(u);
  }, [u, onFrameChange]);

  const effectiveShowGuides = showGuides || visualMode === 'biomechanical';
  const effectiveShowAngles = visualMode === 'biomechanical';

  // Gera o SVG anatômico unificado para a câmera e modo ativos
  const innerSvgContent = useMemo(() => {
    return drawReferenceSvg(exDef, u, {
      camera: cameraAngle,
      visualMode,
      primaryMuscles: exerciseMeta?.primaryMuscles,
      secondaryMuscles: exerciseMeta?.secondaryMuscles,
      selectedMuscle,
      interactiveMuscles: Boolean(onSelectMuscle),
      deviatePosture,
    });
  }, [
    exDef,
    u,
    cameraAngle,
    visualMode,
    exerciseMeta?.primaryMuscles,
    exerciseMeta?.secondaryMuscles,
    selectedMuscle,
    onSelectMuscle,
    deviatePosture,
  ]);

  // Trajetórias curvas ao longo de todo o ciclo no modo Biomecânico
  const trajectories = useMemo(() => {
    if (!effectiveShowAngles) return [];
    const sampleUs = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    const frames = sampleUs.map(su => getProjectedPoseJoints(exDef, su, cameraAngle, deviatePosture));
    const keys: Array<'S' | 'W' | 'H' | 'A'> = ['S', 'W', 'H', 'A'];
    const lines: Point2D[][] = [];
    for (const k of keys) {
      const pts = frames.map(fr => fr[k]);
      const span = Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
      if (span >= 12) lines.push(pts);
    }
    return lines.slice(0, 2);
  }, [effectiveShowAngles, exDef, cameraAngle, deviatePosture]);

  const telemetry = useMemo(() => {
    if (!effectiveShowAngles) return null;
    return computeLiveBiomechanicalTelemetry(exerciseId, u, cameraAngle, deviatePosture);
  }, [effectiveShowAngles, exerciseId, u, cameraAngle, deviatePosture]);

  const guidePoses = useMemo(() => {
    if (!effectiveShowGuides && !showMotionArrows) return null;
    return {
      current: fromReferenceJoints(getProjectedPoseJoints(exDef, u, cameraAngle, deviatePosture)),
      start: showMotionArrows
        ? fromReferenceJoints(getProjectedPoseJoints(exDef, 0, cameraAngle, deviatePosture))
        : undefined,
      peak: showMotionArrows
        ? fromReferenceJoints(getProjectedPoseJoints(exDef, 1, cameraAngle, deviatePosture))
        : undefined,
    };
  }, [effectiveShowGuides, showMotionArrows, exDef, u, cameraAngle, deviatePosture]);

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (onSelectMuscle) {
      const targetEl = (e.target as Element | null)?.closest?.('[data-muscle]');
      const rawMuscle = targetEl?.getAttribute('data-muscle');
      const canonical = rawMuscle ? resolveCanonicalMuscleGroup(rawMuscle) : null;
      if (canonical) {
        e.stopPropagation();
        onSelectMuscle(canonical);
        return;
      }
    }
    onTogglePlay?.();
  };

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      className={`relative w-full aspect-[4/3] overflow-hidden select-none ${className}`}
      style={{ touchAction: 'manipulation' }}
      title={onTogglePlay ? (isPaused ? 'Reproduzir animação' : 'Pausar animação') : undefined}
    >
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Ilustração anatômica de ${exDef.name} em vista ${cameraAngle}`}
      >
        <g dangerouslySetInnerHTML={{ __html: innerSvgContent }} />
        {guidePoses && (
          <FigureGuidesOverlay
            current={guidePoses.current}
            start={guidePoses.start}
            peak={guidePoses.peak}
            showJoints={effectiveShowGuides}
            showMotionArrows={showMotionArrows || effectiveShowAngles}
            showAngles={effectiveShowAngles}
            angles={telemetry?.angles}
            flagJoints={telemetry?.flagJoints}
            trajectories={trajectories}
            alignmentStatus={telemetry?.alignmentStatus}
            alignmentMessage={telemetry?.alignmentMessage}
          />
        )}
      </svg>
    </div>
  );
};
