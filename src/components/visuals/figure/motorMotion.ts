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
  'push-vertical': { exerciseId: 'pike-pushup-joelhos', frames: [0.15, 0.5, 0.85], track: 'S', arrowLabel: 'empurra para cima' },
  'pull-vertical': { exerciseId: 'pullup', frames: [0.2, 0.55, 0.85], track: 'H', arrowLabel: 'puxa para cima' },
  'pull-horizontal': { exerciseId: 'australianpullup', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'puxa o peito' },
  squat: { exerciseId: 'squat', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'desce e sobe' },
  hinge: { exerciseId: 'ponte-gluteo', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'quadril para tras' },
  'core-flexion': { exerciseId: 'crunch-solo', frames: [0.15, 0.5, 0.85], track: 'hd', arrowLabel: 'tronco sobe' },
  'core-plank': { exerciseId: 'plank', frames: [0.3, 0.5, 0.7], track: 'H', arrowLabel: 'segura firme' },
  'core-lever': { exerciseId: 'dragon-flag-negativa', frames: [0.2, 0.5, 0.8], track: 'A', arrowLabel: 'corpo estende' },
  mobility: { exerciseId: 'postura-crianca', frames: [0.15, 0.5, 0.85], track: 'H', arrowLabel: 'amplia abertura' },
};

export interface MotorPatternFrameSet {
  frames: string[];
  arrow: { x1: number; y1: number; x2: number; y2: number };
}

const cache = new Map<MotorPatternId, MotorPatternFrameSet>();

function shorten(from: Vec2, to: Vec2, padStart = 14, padEnd = 10) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  if (len < 30) {
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const dxu = len < 1 ? 0 : ux;
    const dyu = len < 1 ? -1 : uy;
    return {
      x1: mid.x - dxu * 10,
      y1: mid.y - dyu * 10,
      x2: mid.x + dxu * 10,
      y2: mid.y + dyu * 10,
    };
  }
  return {
    x1: from.x + ux * padStart,
    y1: from.y + uy * padStart,
    x2: to.x - ux * padEnd,
    y2: to.y - uy * padEnd,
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

  const result = { frames, arrow: shorten(start, end) };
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