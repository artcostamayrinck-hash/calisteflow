import type { Exercise, ExerciseDifficulty } from '../types';

export type SubstituteContext =
  | 'sem-equipamento'
  | 'sem-barra'
  | 'punho'
  | 'ombro'
  | 'cotovelo'
  | 'joelho'
  | 'lombar'
  | 'tornozelo'
  | 'quadril'
  | 'em-casa'
  | 'elastico'
  | 'sobrepeso';

const CONTEXT_LABELS: Record<string, string> = {
  'sem-equipamento': 'Sem equipamento',
  'sem-barra': 'Sem barra',
  punho: 'Desconforto no punho',
  ombro: 'Desconforto no ombro',
  cotovelo: 'Desconforto no cotovelo',
  joelho: 'Joelho',
  lombar: 'Lombar',
  tornozelo: 'Tornozelo',
  quadril: 'Quadril',
  'em-casa': 'Em casa',
  elastico: 'Com elástico',
  sobrepeso: 'Com sobrepeso',
};

const CONTEXT_ORDER: SubstituteContext[] = [
  'sem-equipamento',
  'sem-barra',
  'punho',
  'ombro',
  'cotovelo',
  'joelho',
  'lombar',
  'tornozelo',
  'quadril',
  'em-casa',
  'elastico',
  'sobrepeso',
];

const DIFFICULTY_ORDER: ExerciseDifficulty[] = ['Iniciante', 'Intermediário', 'Avançado', 'Elite'];

export function contextLabel(context: string): string {
  return CONTEXT_LABELS[context] ?? context.replace(/-/g, ' ');
}

export interface SubstituteMatch {
  exercise: Exercise;
  reason: string;
  difficultyDelta: 'mais fácil' | 'mesma' | 'mais difícil';
  explicitlyRegistered: boolean;
}

function hasEquipment(exercise: Exercise, equipment: string): boolean {
  return Boolean(exercise.equipamento?.includes(equipment as never));
}

function equipmentCompatible(_source: Exercise, candidate: Exercise, context: string): boolean {
  if (context === 'sem-barra') return !hasEquipment(candidate, 'barra');
  if (context === 'sem-equipamento') {
    return (candidate.equipamento ?? []).every(item => item === 'nenhum' || item === 'parede' || item === 'cadeira');
  }
  return true;
}

function difficultyDelta(source: Exercise, candidate: Exercise): 'mais fácil' | 'mesma' | 'mais difícil' {
  const a = DIFFICULTY_ORDER.indexOf(source.difficulty);
  const b = DIFFICULTY_ORDER.indexOf(candidate.difficulty);
  if (a === b) return 'mesma';
  return b < a ? 'mais fácil' : 'mais difícil';
}

function overlap(source: Exercise, candidate: Exercise): number {
  return source.primaryMuscles.filter(muscle => candidate.primaryMuscles.includes(muscle)).length;
}

/** Ranqueia substitutos honestos: adaptação registrada > padrão > músculos > dificuldade. Teto de 3. */
export function rankSubstitutes(context: string, source: Exercise, all: Exercise[]): SubstituteMatch[] {
  const explicitIds = source.adaptacoes?.[context] ?? [];
  const derivedContext = context === 'sem-barra'
    ? hasEquipment(source, 'barra')
    : context === 'sem-equipamento'
      ? (source.equipamento ?? []).some(item => item !== 'nenhum')
      : false;
  if (!CONTEXT_ORDER.includes(context as SubstituteContext) || (explicitIds.length === 0 && !derivedContext)) {
    return [];
  }
  const scored = all
    .filter(item => item.id !== source.id)
    .map(item => {
      const explicitIndex = explicitIds.indexOf(item.id);
      const explicit = explicitIndex >= 0;
      const samePattern = Boolean(source.padrao) && item.padrao === source.padrao;
      const sameEquipment = equipmentCompatible(source, item, context);
      const muscles = overlap(source, item);
      const diff = Math.abs(DIFFICULTY_ORDER.indexOf(item.difficulty) - DIFFICULTY_ORDER.indexOf(source.difficulty));
      const score = (explicit ? 100 - explicitIndex : 0)
        + (samePattern ? 20 : 0)
        + (sameEquipment ? 10 : 0)
        + muscles * 4
        - diff;
      return { item, explicit, samePattern, sameEquipment, muscles, score };
    })
    .filter(entry => entry.explicit || entry.samePattern || entry.muscles > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'pt-BR'));

  return scored.slice(0, 3).map(entry => {
    const reasons: string[] = [];
    if (entry.samePattern) reasons.push('mesmo padrão');
    if (context === 'sem-barra') reasons.push('sem barra');
    else if (context === 'sem-equipamento') reasons.push('sem equipamento');
    else if (entry.explicit) reasons.push('adaptação registrada');
    if (entry.muscles > 0 && reasons.length < 2) reasons.push('mesmos músculos');
    return {
      exercise: entry.item,
      reason: reasons.join(' · ') || 'opção próxima',
      difficultyDelta: difficultyDelta(source, entry.item),
      explicitlyRegistered: entry.explicit,
    };
  });
}

export interface SubstituteContextOption {
  context: SubstituteContext;
  matches: SubstituteMatch[];
}

/** Contextos que têm substituto real nos dados; nunca inventa contexto vazio. */
export function substituteContextsFor(source: Exercise, all: Exercise[]): SubstituteContextOption[] {
  const registered = Object.keys(source.adaptacoes ?? {});
  const derived: string[] = [];
  if (hasEquipment(source, 'barra')) derived.push('sem-barra');
  const candidates = [...new Set([...registered, ...derived])];
  return CONTEXT_ORDER
    .filter(context => candidates.includes(context))
    .map(context => ({ context, matches: rankSubstitutes(context, source, all) }))
    .filter(option => option.matches.length > 0);
}