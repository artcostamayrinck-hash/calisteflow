import type { Exercise } from '../types';
import { REFERENCE_POSES_DATA } from '../components/visuals/figure/referencePoseData';
import {
  getProjectedPoseJoints,
  getReferenceExerciseDef,
  type ReferenceExerciseDef,
} from '../components/visuals/figure/referenceEngine';
import { getMotorPatternId } from '../components/visuals/figure/motorPatterns';
import { MOTOR_PATTERN_MOTION } from '../components/visuals/figure/motorMotion';

export interface DemonstrationResolution {
  /** Exercício cujo motor visual será desenhado. */
  mediaExercise: Exercise;
  /** Exercício base quando a demo é herdada. */
  inheritedFrom: Exercise | null;
  /** Falso quando não há ficha/visual suficiente. */
  hasSpecific: boolean;
}

const DIFF_ORDER = ['Iniciante', 'Intermediário', 'Avançado', 'Elite'];
const SAMPLES = [0, 0.25, 0.5, 0.75, 1];
const JOINT_KEYS = ['S', 'W', 'E', 'H', 'K', 'A', 'T', 'hd', 'fc'] as const;

/** Quadro auditado = pose própria do exercício no catálogo visual. */
export function hasAuditedFrames(id: string): boolean {
  return Boolean(REFERENCE_POSES_DATA[id]);
}

/** Mesmo desenho em todos os quadros = mesma demonstração, mesmo com id diferente. */
export function sameDemonstrationVisual(aId: string, bId: string): boolean {
  if (aId === bId) return true;
  return sameDefVisual(getReferenceExerciseDef(aId), getReferenceExerciseDef(bId));
}

function sameDefVisual(a: ReferenceExerciseDef, b: ReferenceExerciseDef): boolean {
  try {
    for (const u of SAMPLES) {
      const ja = getProjectedPoseJoints(a, u, 'lateral');
      const jb = getProjectedPoseJoints(b, u, 'lateral');
      for (const key of JOINT_KEYS) {
        const pa = ja[key];
        const pb = jb[key];
        if (!pa || !pb) continue;
        if (Math.abs(pa.x - pb.x) > 0.5 || Math.abs(pa.y - pb.y) > 0.5) return false;
      }
      if (ja.far?.[0] !== jb.far?.[0] || ja.far?.[1] !== jb.far?.[1]) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function relatedIds(exercise: Exercise, all: Exercise[]): string[] {
  const direct = [
    ...(exercise.regressoes ?? []),
    ...(exercise.progressoes ?? []),
    ...(exercise.variacoes ?? []),
  ];
  const reverse = all
    .filter(other => other.id !== exercise.id
      && [...(other.regressoes ?? []), ...(other.progressoes ?? []), ...(other.variacoes ?? [])].includes(exercise.id))
    .map(other => other.id);
  return [...new Set([...direct, ...reverse])];
}

function canonicalBaseId(exercise: Exercise): string | null {
  try {
    const id = MOTOR_PATTERN_MOTION[getMotorPatternId(exercise)].exerciseId;
    return id === exercise.id ? null : id;
  } catch {
    return null;
  }
}

/**
 * Demo própria só com quadro auditado E desenho distinto do movimento base.
 * Sem quadro próprio, ou com quadro igual ao base, herda a demo do base com rótulo visível.
 */
export function resolveDemonstration(exercise: Exercise, all: Exercise[]): DemonstrationResolution {
  if (exercise.executionSteps.length === 0) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: false };
  }

  const ownFrames = hasAuditedFrames(exercise.id);
  const byId = new Map(all.map(item => [item.id, item]));
  const relatedAll = relatedIds(exercise, all)
    .map(id => byId.get(id))
    .filter((item): item is Exercise => Boolean(item && hasAuditedFrames(item.id)));
  const ownRank = DIFF_ORDER.indexOf(exercise.difficulty);
  const easier = relatedAll.filter(item => DIFF_ORDER.indexOf(item.difficulty) <= ownRank);
  const related = easier.length > 0 ? easier : relatedAll;

  const canonicalId = canonicalBaseId(exercise);
  const canonical = canonicalId ? byId.get(canonicalId) ?? null : null;

  const look = new Map(related.map(item => [item.id, sameDemonstrationVisual(exercise.id, item.id)]));
  const ranked = [...related].sort((a, b) => {
    const samePatternA = a.padrao === exercise.padrao ? 0 : 1;
    const samePatternB = b.padrao === exercise.padrao ? 0 : 1;
    if (samePatternA !== samePatternB) return samePatternA - samePatternB;
    const sameLookA = look.get(a.id) ? 0 : 1;
    const sameLookB = look.get(b.id) ? 0 : 1;
    if (sameLookA !== sameLookB) return sameLookA - sameLookB;
    return DIFF_ORDER.indexOf(a.difficulty) - DIFF_ORDER.indexOf(b.difficulty);
  });

  // Base que já desenha exatamente o mesmo movimento: herdar sem trocar a imagem.
  const lookalike = ranked.find(item => look.get(item.id))
    ?? (canonical && sameDemonstrationVisual(exercise.id, canonical.id) ? canonical : null);

  const base = lookalike
    ?? ranked[0]
    ?? (canonical && hasAuditedFrames(canonical.id) ? canonical : null)
    ?? null;

  if (!base) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: ownFrames };
  }

  if (ownFrames && !sameDemonstrationVisual(exercise.id, base.id)) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: true };
  }

  return { mediaExercise: base, inheritedFrom: base, hasSpecific: true };
}