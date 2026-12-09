import type { PoseJoints } from './referenceEngine';

export type JointName = 'shoulder' | 'elbow' | 'hip' | 'knee' | 'ankle';

export interface JointLimit {
  min: number;
  max: number;
}

/**
 * Faixa de angulo considerada normal para cada articulacao nos quadros didaticos.
 * O valor e o angulo interno entre os dois segmentos do membro, em graus:
 * 0 = membro dobrado sobre si, 180 = membro totalmente estendido.
 */
export const JOINT_LIMITS: Record<JointName, JointLimit> = {
  shoulder: { min: 5, max: 180 },
  elbow: { min: 20, max: 180 },
  hip: { min: 20, max: 180 },
  knee: { min: 20, max: 180 },
  ankle: { min: 30, max: 180 },
};

/** Pontos do esqueleto usados para medir cada articulacao: [proximal, distal, vertice]. */
export const JOINT_POINTS: Record<JointName, [keyof PoseJoints, keyof PoseJoints, keyof PoseJoints]> = {
  shoulder: ['H', 'E', 'S'],
  elbow: ['S', 'W', 'E'],
  hip: ['S', 'K', 'H'],
  knee: ['H', 'A', 'K'],
  ankle: ['K', 'T', 'A'],
};

export function jointAngle(pose: PoseJoints, joint: JointName): number | null {
  const [aKey, bKey, vertexKey] = JOINT_POINTS[joint];
  const a = pose[aKey] as { x: number; y: number } | undefined;
  const b = pose[bKey] as { x: number; y: number } | undefined;
  const vertex = pose[vertexKey] as { x: number; y: number } | undefined;
  if (!a || !b || !vertex) return null;

  const u = { x: a.x - vertex.x, y: a.y - vertex.y };
  const v = { x: b.x - vertex.x, y: b.y - vertex.y };
  const lu = Math.hypot(u.x, u.y) || 1;
  const lv = Math.hypot(v.x, v.y) || 1;
  const cos = Math.min(1, Math.max(-1, (u.x * v.x + u.y * v.y) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
}