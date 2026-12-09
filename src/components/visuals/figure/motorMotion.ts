/**
 * Quadros didaticos por padrao motor.
 * Reaproveita o motor SVG anatomico atual: cada quadro e o mesmo boneco
 * desenhado em uma fase do movimento, com uma seta do inicio ao fim.
 */
import type { MotorPatternId } from './motorPatterns';
import {
  drawReferenceSvg,
  getProjectedPoseJoints,
  getReferenceExerciseDef,
  type Vec2,
} from './referenceEngine';

export type TrackedJoint = 'S' | 'H' | 'hd' | 'A' | 'W';

export interface MotorPatternMotion {
  /** Exercicio canonico do padrao: define o desenho base. */
  exerciseId: string;
  /** 2 a 3 fases do movimento (u de 0 a 1). */
  frames: readonly number[];
  /** Articulacao que a seta acompanha. */
  track: TrackedJoint;
  arrowLabel: string;
}

export const MOTOR_PATTERN_MOTION: Record<MotorPatternId, MotorPatternMotion> = {
  'push-horizontal': { exerciseId: 'pushup', frames: [0.15, 0.5, 0.85], track: 'S', arrowLabel: 'desce e empurra' },
  'push-vertical': { exerciseId: 'pike-pushup-joelhos', frames: [0.15, 0.5, 0.85], track: 'S', arrowLabel: 'desce e empurra' },
  'pull-vertical': { exerciseId: 'pullup', frames: [0.2, 0.55, 0.85], track: 'H', arrowLabel: 'puxa para cima' },
  'pull-horizontal': { exerciseId: 'australianpullup', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'puxa o peito' },
  squat: { exerciseId: 'squat', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'desce e sobe' },
  hinge: { exerciseId: 'ponte-gluteo', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'quadril para tras' },
  'core-flexion': { exerciseId: 'crunch-solo', frames: [0.15, 0.5, 0.85], track: 'hd', arrowLabel: 'tronco sobe' },
  'core-plank': { exerciseId: 'plank', frames: [0.3, 0.5, 0.7], track: 'H', arrowLabel: 'segura firme' },
  'core-lever': { exerciseId: 'dragon-flag-negativa', frames: [0.2, 0.5, 0.8], track: 'A', arrowLabel: 'corpo estende' },
  mobility: { exerciseId: 'postura-crianca', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'amplia abertura' },
};

export interface MotorPatternArrow {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MotorPatternFrameSet {
  frames: string[];
  /** Setas de movimento real; null quando o padrao e isometrico. */
  arrow: MotorPatternArrow | null;
  /** Ponto do marcador estatico; so existe quando `arrow` e null. */
  staticMarker: Vec2 | null;
}

const cache = new Map<MotorPatternId, MotorPatternFrameSet>();

/** Comprimento minimo da seta em unidades do SVG, para continuar legivel nos card pequenos. */
export const MIN_ARROW_UNITS = 60;

/**
 * Piso de deslocamento real, em unidades do SVG. Abaixo dele o padrao e
 * isometrico ou quase (prancha 0,5 u, mobilidade 2,4 u): desenhar seta ali
 * mostraria movimento que nao existe. O minimo de MIN_ARROW_UNITS so vale
 * acima deste piso.
 */
export const ARROW_MOTION_FLOOR = 6;

function shorten(from: Vec2, to: Vec2, padStart = 14, padEnd = 10): MotorPatternArrow | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < ARROW_MOTION_FLOOR) return null;
  const ux = dx / len;
  const uy = dy / len;
  const usable = Math.max(MIN_ARROW_UNITS, len - padStart - padEnd);
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  return {
    x1: midX - (ux * usable) / 2,
    y1: midY - (uy * usable) / 2,
    x2: midX + (ux * usable) / 2,
    y2: midY + (uy * usable) / 2,
  };
}

/** Gera (e memoriza) os quadros SVG do padrao. */
export function getMotorPatternFrames(patternId: MotorPatternId): MotorPatternFrameSet {
  const cached = cache.get(patternId);
  if (cached) return cached;

  const motion = MOTOR_PATTERN_MOTION[patternId];
  const def = getReferenceExerciseDef(motion.exerciseId);
  const frames = motion.frames.map(u =>
    drawReferenceSvg(def, u, { camera: 'lateral', visualMode: 'normal' })
  );

  const start = getProjectedPoseJoints(def, motion.frames[0], 'lateral')[motion.track];
  const end = getProjectedPoseJoints(def, motion.frames[motion.frames.length - 1], 'lateral')[motion.track];

  const result: MotorPatternFrameSet = {
    frames,
    // Isometrico: seta mentiria. Marca o ponto fixo que a seta acompanharia.
    arrow: shorten(start, end),
    staticMarker: null,
  };
  if (!result.arrow) result.staticMarker = { x: start.x, y: start.y };
  cache.set(patternId, result);
  return result;
}

/** Assinatura numerica dos quadros, usada no teste de desenhos distintos. */
export function getMotorPatternSignature(patternId: MotorPatternId): string {
  const motion = MOTOR_PATTERN_MOTION[patternId];
  const def = getReferenceExerciseDef(motion.exerciseId);
  return motion.frames
    .map(u => {
      const p = getProjectedPoseJoints(def, u, 'lateral');
      return [p.S, p.E, p.W, p.H, p.K, p.A, p.hd]
        .map(j => `${Math.round(j.x)},${Math.round(j.y)}`)
        .join(';');
    })
    .join('|');
}

export function getArrowEndpoints(patternId: MotorPatternId): { start: Vec2; end: Vec2 } {
  const motion = MOTOR_PATTERN_MOTION[patternId];
  const def = getReferenceExerciseDef(motion.exerciseId);
  return {
    start: getProjectedPoseJoints(def, motion.frames[0], 'lateral')[motion.track],
    end: getProjectedPoseJoints(def, motion.frames[motion.frames.length - 1], 'lateral')[motion.track],
  };
}