import type { Exercise } from '../types';
import { REFERENCE_POSES_DATA } from '../components/visuals/figure/referencePoseData';
import { drawReferenceSvg, getReferenceExerciseDef } from '../components/visuals/figure/referenceEngine';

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

const signatureCache = new Map<string, string>();
const referenceCache = new WeakMap<Exercise[], Map<string, number>>();

/**
 * Assinatura do desenho REAL: usa o mesmo motor que a ficha desenha
 * (getReferenceExerciseDef -> drawReferenceSvg), não o poseDatabase.
 * Compara só a geometria (d, posições, dimensões), ignorando cores de músculo.
 */
function renderSignature(id: string): string {
  const cached = signatureCache.get(id);
  if (cached !== undefined) return cached;
  const ex = getReferenceExerciseDef(id);
  const geometry = SAMPLES.map(u => {
    const svg = drawReferenceSvg(ex, u);
    const tags = svg.match(/<(?:path|rect|circle|ellipse|line|polygon|polyline)\b[^>]*>/g) ?? [];
    return tags.map(tag => {
      const attrs = (tag.match(/\b(?:d|cx|cy|r|rx|ry|x1|y1|x2|y2|x|y|width|height|points)="[^"]*"/g) ?? [])
        .join(';')
        .replace(/url\(#[^)]*\)/g, 'url(#id)');
      return attrs;
    }).join('||');
  }).join('|');
  signatureCache.set(id, geometry);
  return geometry;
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
 * Movimento base vem SÓ da relação declarada nos dados. Prioriza uma CÓPIA EXATA:
 * candidato relacionado cujo desenho renderizado é idêntico ao do exercício e que é
 * mais fundamental. Sem cópia exata, usa a ordem: regressões citadas; quem declara o
 * exercício como progressão/variação; progressões/variações citadas pelo próprio exercício.
 * Só entram candidatos com quadro auditado.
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

  // Cópia exata de quadro renderizado: é o base honesto mesmo que outro parente tenha nome parecido.
  const signature = renderSignature(exercise.id);
  const identical = merged.filter(item => renderSignature(item.id) === signature && moreFundamental(item, exercise, all));
  if (identical.length > 0) return rankCandidates(identical, exercise)[0];

  if (direct.length > 0) return rankCandidates(direct, exercise)[0];
  if (reverse.length > 0) return rankCandidates(reverse, exercise)[0];
  return rankCandidates(forward, exercise)[0];
}

/**
 * Sobe pela relação declarada até quem realmente desenha um quadro próprio distinto.
 * Só anda enquanto o candidato tem a MESMA geometria renderizada e é mais fundamental,
 * então termina sempre em um exercício desenhado como ele mesmo (sem ciclo).
 */
function terminalBase(base: Exercise, all: Exercise[]): Exercise {
  let current = base;
  const seen = new Set<string>();
  while (!seen.has(current.id)) {
    seen.add(current.id);
    const parent = declaredBase(current, all);
    if (!parent) break;
    if (renderSignature(current.id) !== renderSignature(parent.id)) break;
    if (!moreFundamental(parent, current, all)) break;
    current = parent;
  }
  return current;
}

/**
 * Demo própria = quadro próprio auditado E o renderer da ficha o desenha diferente do
 * movimento base declarado. Se tem quadro mas o renderer desenha igual ao base
 * (ex.: remada-argolas, cujo isRings não é implementado), herda o base COM rótulo.
 * Sem quadro próprio auditado, herda o base declarado com rótulo.
 */
export function resolveDemonstration(exercise: Exercise, all: Exercise[]): DemonstrationResolution {
  if (exercise.executionSteps.length === 0) {
    return { mediaExercise: exercise, inheritedFrom: null, hasSpecific: false };
  }

  const own: DemonstrationResolution = { mediaExercise: exercise, inheritedFrom: null, hasSpecific: true };
  const base = declaredBase(exercise, all);

  // Sem quadro próprio auditado: nunca é demo própria, herda o base declarado.
  if (!poseKey(exercise.id)) {
    if (!base) return own;
    const target = terminalBase(base, all);
    return { mediaExercise: target, inheritedFrom: target, hasSpecific: false };
  }

  // Tem quadro próprio: só é própria se o desenho renderizado difere do base.
  if (!base) return own;
  if (renderSignature(exercise.id) !== renderSignature(base.id)) return own;

  // Desenho idêntico ao base: decide quem é o mais fundamental para não criar ciclo.
  if (!moreFundamental(base, exercise, all)) return own;
  const target = terminalBase(base, all);
  return { mediaExercise: target, inheritedFrom: target, hasSpecific: false };
}