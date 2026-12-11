import type { Exercise } from '../types';
import { REFERENCE_POSES_DATA } from '../components/visuals/figure/referencePoseData';
import { getAnimationDefForExercise } from '../components/visuals/figure/poseDatabase';
import type { ExerciseAnimationDef } from '../components/visuals/figure/types';

export interface DemonstrationResolution {
  /** Exercício cujo motor visual será desenhado. */
  mediaExercise: Exercise;
  /** Exercício base quando a demo é herdada. */
  inheritedFrom: Exercise | null;
  /** A demo é a do próprio exercício. */
  hasSpecific: boolean;
}

const DIFF_ORDER = ['Iniciante', 'Intermediário', 'Avançado', 'Elite'];
const SAMPLES = [0, 0.25, 0.5, 0.75, 1];

const defCache = new Map<string, ExerciseAnimationDef>();
const signatureCache = new Map<string, string>();
const referenceCache = new WeakMap<Exercise[], Map<string, number>>();

function defFor(exercise: Exercise): ExerciseAnimationDef {
  const cached = defCache.get(exercise.id);
  if (cached) return cached;
  const def = getAnimationDefForExercise(exercise.id, exercise.name);
  defCache.set(exercise.id, def);
  return def;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function renderSignature(exercise: Exercise): string {
  const cached = signatureCache.get(exercise.id);
  if (cached) return cached;
  const def = defFor(exercise);
  const signature = SAMPLES.map(t => {
    const pose = def.generatePose(t);
    const joints = Object.fromEntries(
      Object.entries(pose.joints)
        .filter(([, point]) => point && typeof point.x === 'number' && typeof point.y === 'number')
        .map(([key, point]) => [key, [round(point!.x), round(point!.y)]])
    );
    return JSON.stringify({
      view: pose.view,
      joints,
      prop: pose.prop ?? def.defaultProp ?? null,
      shadow: pose.shadow ? { rx: round(pose.shadow.rx ?? 0), ry: round(pose.shadow.ry ?? 0) } : null,
    });
  }).join('|');
  signatureCache.set(exercise.id, signature);
  return signature;
}

/** Chave do quadro auditado do exercício no catálogo de poses. */
function poseKey(id: string): string | null {
  const pose = REFERENCE_POSES_DATA[id];
  if (!pose) return null;
  return `${pose.model}|${JSON.stringify(pose.params ?? {})}`;
}

function referenceCount(all: Exercise[]): Map<string, number> {
  const cached = referenceCache.get(all);
  if (cached) return cached;
  const references = new Map<string, number>();
  for (const item of all) {
    for (const id of [...(item.regressoes ?? []), ...(item.progressoes ?? []), ...(item.variacoes ?? [])]) {
      references.set(id, (references.get(id) ?? 0) + 1);
    }
  }
  referenceCache.set(all, references);
  return references;
}

function moreFundamental(candidate: Exercise, reference: Exercise, all: Exercise[]): boolean {
  const references = referenceCount(all);
  const diff = (references.get(candidate.id) ?? 0) - (references.get(reference.id) ?? 0);
  return diff > 0 || (diff === 0 && candidate.id.localeCompare(reference.id) < 0);
}

function rankCandidates(candidates: Exercise[], exercise: Exercise): Exercise[] {
  return [...candidates].sort((a, b) => {
    const samePatternA = a.padrao === exercise.padrao ? 0 : 1;
    const samePatternB = b.padrao === exercise.padrao ? 0 : 1;
    if (samePatternA !== samePatternB) return samePatternA - samePatternB;
    const tokens = (item: Exercise) => new Set(item.name.toLowerCase().split(/[^a-zà-ú0-9]+/).filter(Boolean));
    const anchor = tokens(exercise);
    const shared = (item: Exercise) => [...tokens(item)].filter(token => anchor.has(token)).length;
    const sharedDiff = shared(b) - shared(a);
    if (sharedDiff !== 0) return sharedDiff;
    const diff = DIFF_ORDER.indexOf(a.difficulty) - DIFF_ORDER.indexOf(b.difficulty);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Movimento base vem SÓ da relação declarada nos dados, e precisa ter quadro auditado:
 * regressões citadas, quem declara o exercício como progressão/variação e, por fim,
 * progressões/variações citadas pelo próprio exercício.
 */
export function declaredBase(exercise: Exercise, all: Exercise[]): Exercise | null {
  const byId = new Map(all.map(item => [item.id, item]));
  const withPose = (ids: string[]) => ids
    .map(id => byId.get(id))
    .filter((item): item is Exercise => Boolean(item && item.id !== exercise.id && poseKey(item.id)));

  const direct = withPose(exercise.regressoes ?? []);
  const reverse = all.filter(other => other.id !== exercise.id && poseKey(other.id)
    && [...(other.progressoes ?? []), ...(other.variacoes ?? [])].includes(exercise.id));
  const forward = withPose([...(exercise.progressoes ?? []), ...(exercise.variacoes ?? [])]);
  const merged = [...new Map([...direct, ...reverse, ...forward].map(item => [item.id, item])).values()];
  if (merged.length === 0) return null;
  return rankCandidates(merged, exercise)[0];
}

/** Cópia exata declarada pelo exercício como progressão/variação sua, de quadro mais fundamental. */
function duplicateBase(exercise: Exercise, all: Exercise[]): Exercise | null {
  const key = poseKey(exercise.id);
  if (!key) return null;
  const byId = new Map(all.map(item => [item.id, item]));
  const signature = renderSignature(exercise);
  return [...new Set([...(exercise.progressoes ?? []), ...(exercise.variacoes ?? [])])]
    .map(id => byId.get(id))
    .filter((item): item is Exercise => Boolean(item
      && item.id !== exercise.id
      && poseKey(item.id) === key
      && renderSignature(item) === signature
      && moreFundamental(item, exercise, all)))
    .sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
}

/**
 * Quadro próprio auditado = demo própria, nunca herda.
 * Exceção honesta: cópia exata de quadro que o exercício declara como progressão/variação
 * herda esse quadro com rótulo. Sem quadro próprio, herda o base declarado com rótulo.
 * A herança sempre termina em quem desenha o próprio quadro: sem auto-herança e sem ciclo.
 */
export function resolveDemonstration(exercise: Exercise, all: Exercise[]): DemonstrationResolution {
  if (exercise.executionSteps.length === 0) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: false };
  }

  const own = { mediaExercise: exercise, inheritedFrom: null, hasSpecific: true };
  const key = poseKey(exercise.id);

  let target = key ? duplicateBase(exercise, all) : declaredBase(exercise, all);
  const seen = new Set([exercise.id]);
  while (target && !seen.has(target.id)) {
    seen.add(target.id);
    if (poseKey(target.id)) {
      const terminal = poseKey(target.id) ? duplicateBase(target, all) : null;
      if (!terminal || seen.has(terminal.id)) {
        return { mediaExercise: target, inheritedFrom: target, hasSpecific: true };
      }
      target = terminal;
      continue;
    }
    target = declaredBase(target, all);
  }

  return own;
}