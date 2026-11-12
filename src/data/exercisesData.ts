import type { Exercise, MuscleGroup, MuscleDefinition, MovementPattern, ExercisePhase } from '../types';
import { CREF_REVIEWER_SPECIALIST } from './exercises/reviewer';
import { PUSH_HORIZONTAL_EXERCISES } from './exercises/pushHorizontal';
import { PUSH_VERTICAL_EXERCISES } from './exercises/pushVertical';
import { PULL_VERTICAL_EXERCISES } from './exercises/pullVertical';
import { PULL_HORIZONTAL_EXERCISES } from './exercises/pullHorizontal';
import { CORE_EXERCISES } from './exercises/core';
import { LEGS_EXERCISES } from './exercises/legs';
import { SKILL_EXERCISES } from './exercises/skills';
import { WARMUP_MOBILITY_EXERCISES } from './exercises/warmupMobility';
import { STRETCH_EXERCISES } from './exercises/stretches';

export { CREF_REVIEWER_SPECIALIST, BASE_EXERCISES, LEGACY_ALIASES };

/** Ordem canônica das 13 famílias biomecânicas (2.2) */
export const CANONICAL_MOVEMENT_PATTERNS: MovementPattern[] = [
  'empurrar-horizontal',
  'empurrar-vertical',
  'mergulhos',
  'puxar-vertical',
  'puxar-horizontal',
  'core-anterior',
  'core-lateral',
  'costas-baixa',
  'membros-inferiores-quadriceps',
  'membros-inferiores-posterior',
  'skills',
  'aquecimento',
  'alongamento',
];

export const MOVEMENT_PATTERN_LABELS: Record<MovementPattern, string> = {
  'empurrar-horizontal': 'Empurrar Horizontal',
  'empurrar-vertical': 'Empurrar Vertical',
  mergulhos: 'Mergulhos',
  'puxar-vertical': 'Puxar Vertical',
  'puxar-horizontal': 'Puxar Horizontal',
  'core-anterior': 'Core Anterior',
  'core-lateral': 'Core Lateral',
  'costas-baixa': 'Cadeia Posterior',
  'membros-inferiores-quadriceps': 'Membros Inferiores (Quadríceps)',
  'membros-inferiores-posterior': 'Membros Inferiores (Posterior/Panturrilhas)',
  skills: 'Skills de Ginástica',
  aquecimento: 'Aquecimento',
  alongamento: 'Descompressão/Alongamento',
};

/** Normaliza padrão motor legado ('agachamento-pernas') para uma das 13 famílias. */
export const normalizeMovementPattern = (pattern?: string | null): MovementPattern | undefined => {
  if (!pattern) return undefined;
  if (pattern === 'agachamento-pernas') return 'membros-inferiores-quadriceps';
  if ((CANONICAL_MOVEMENT_PATTERNS as string[]).includes(pattern)) {
    return pattern as MovementPattern;
  }
  return undefined;
};

const WEIGHTED_INELIGIBLE_RE = /palmas|salto|jump|pogo|chute|dedos|hidrante|extensao-quadril|toque-ombro|serrote|hollow|dead-bug|bird-dog|prancha|planche|lever|flag|handstand|l-sit|lsit|v-sit|vsit|crow|frog|elbow-lever|human/i;

/** Determina se o exercício aceita sobrecarga externa (mochila, cinto ou colete). */
export const isExerciseWeightedEligible = (ex: Exercise): boolean => {
  if (typeof ex.weightedEligible === 'boolean') return ex.weightedEligible;
  if (ex.fase !== 'treino') return false;
  if (ex.padrao === 'aquecimento' || ex.padrao === 'alongamento') return false;
  if (WEIGHTED_INELIGIBLE_RE.test(ex.id)) {
    return /prancha-tradicional|^plank$/.test(ex.id);
  }
  return (
    ex.padrao === 'empurrar-horizontal' ||
    ex.padrao === 'empurrar-vertical' ||
    ex.padrao === 'mergulhos' ||
    ex.padrao === 'puxar-vertical' ||
    ex.padrao === 'puxar-horizontal' ||
    ex.padrao === 'membros-inferiores-quadriceps' ||
    ex.padrao === 'membros-inferiores-posterior' ||
    ex.padrao === 'costas-baixa' ||
    ex.id.includes('barra')
  );
};

// Agrupamento de todas as cadeias por padrão motor (208 exercícios únicos)
const RAW_BASE_EXERCISES: Exercise[] = [
  ...PUSH_HORIZONTAL_EXERCISES,
  ...PUSH_VERTICAL_EXERCISES,
  ...PULL_VERTICAL_EXERCISES,
  ...PULL_HORIZONTAL_EXERCISES,
  ...CORE_EXERCISES,
  ...LEGS_EXERCISES,
  ...SKILL_EXERCISES,
  ...WARMUP_MOBILITY_EXERCISES,
  ...STRETCH_EXERCISES
];

const BASE_EXERCISES: Exercise[] = RAW_BASE_EXERCISES.map(ex => ({
  ...ex,
  weightedEligible: isExerciseWeightedEligible(ex),
}));

// Aliases para retrocompatibilidade com rotinas antigas (lookup apenas — sem duplicar o catálogo)
const LEGACY_ALIASES: Record<string, string> = {
  'spiderman-stretch': 'greatest-stretch',
  'spiderman_stretch': 'greatest-stretch',
  'prancha-antebracos': 'plank',
  'copenhagen-joelho-dobrado': 'copenhagen-plank-joelho',
  'copenhagen-perna-estendida': 'copenhagen-plank-pe',
  'hollow-joelhos': 'hollow-hold-tuck',
  'hollow-uma-perna': 'hollow-hold-uma-perna',
  'hollow-hold': 'hollowbody',
  'reverse-crunch': 'elevacao-joelhos-chao',
  'elevacao-pernas-deitado': 'elevacao-pernas-chao',
  'tesoura-pernas': 'flutter-kicks',
  'abdominal-crunch': 'crunch-solo',
  'abdominal-toque-calcanhar': 'heel-touch',
  'russian-twist-pes-no-chao': 'russian-twist',
  'mountain-climbers-cruzados': 'mountain-climber-cruzado',
  'elevacao-joelhos-pendurado': 'elevacao-joelhos-barra',
  'elevacao-pernas-pendurado': 'elevacao-pernas-barra',
  'roda-abdominal-negativa': 'ab-wheel-negativa',
  'roda-abdominal-parcial': 'ab-wheel-joelhos',
  'roda-abdominal-completa': 'ab-wheel-pe',
  'dragon-flag-tuck-avancado': 'dragon-flag-adv-tuck',
  'dragon-flag-completo': 'dragon-flag',
  'l-sit-pes-no-chao': 'lsit-pes-chao',
  'l-sit-joelhos': 'lsit-solo-tuck',
  'l-sit-uma-perna': 'lsit-solo-uma-perna',
  'l-sit-completo': 'lsit',
  'v-sit': 'vsit',
  diamond_pushup: 'diamondpushup',
  dips: 'dip',
  pike_pushup: 'pikepushup',
  australian_pullup: 'australianpullup',
  handstand_hold: 'handstand',
  hollow_body: 'hollowbody',
  front_lever: 'frontlever',
  pistol_squat: 'pistolsquat'
};

/** Catálogo canônico com exatamente 208 exercícios únicos. */
export const EXERCISES_DATABASE: Exercise[] = BASE_EXERCISES;

export const resolveExerciseId = (id: string): string => {
  if (!id) return id;
  return LEGACY_ALIASES[id] || id;
};

export const getExerciseById = (id: string): Exercise | undefined => {
  if (!id) return undefined;
  const resolved = resolveExerciseId(id);
  return EXERCISES_DATABASE.find(e => e.id === resolved) || EXERCISES_DATABASE.find(e => e.id === id);
};

const PHASE_ORDER_WEIGHT: Record<ExercisePhase, number> = {
  aquecimento: 0,
  treino: 1,
  alongamento: 2,
};

/** Ordena exercícios de uma rotina/dia preservando a ordem relativa dentro de cada fase (Aquecimento -> Treino -> Alongamento). */
export const sortRoutineExercisesByPhase = <T extends { exerciseId: string }>(items: T[]): T[] => {
  return items
    .map((item, idx) => {
      const ex = getExerciseById(item.exerciseId);
      const weight = ex ? (PHASE_ORDER_WEIGHT[ex.fase] ?? 1) : 1;
      return { item, idx, weight };
    })
    .sort((a, b) => (a.weight !== b.weight ? a.weight - b.weight : a.idx - b.idx))
    .map(entry => entry.item);
};

export const MUSCLE_DEFINITIONS: Record<MuscleGroup, MuscleDefinition> = {
  peito: {
    id: 'peito',
    name: 'Peitoral',
    category: 'superior',
    synonyms: ['peito', 'peitoral', 'peitoral maior', 'peitoral menor', 'chest'],
    views: ['frontal']
  },
  costas: {
    id: 'costas',
    name: 'Costas / Dorsais',
    category: 'superior',
    synonyms: ['costas', 'dorsal', 'dorsais', 'latissimo', 'trapezio', 'back'],
    views: ['posterior']
  },
  ombros: {
    id: 'ombros',
    name: 'Deltoides / Ombros',
    category: 'superior',
    synonyms: ['ombro', 'ombros', 'deltoide', 'deltoides', 'shoulders'],
    views: ['frontal', 'posterior']
  },
  triceps: {
    id: 'triceps',
    name: 'Tríceps',
    category: 'superior',
    synonyms: ['triceps', 'tríceps', 'triceps braquial'],
    views: ['posterior']
  },
  biceps: {
    id: 'biceps',
    name: 'Bíceps',
    category: 'superior',
    synonyms: ['biceps', 'bíceps', 'biceps braquial', 'braquial'],
    views: ['frontal']
  },
  abdomen: {
    id: 'abdomen',
    name: 'Abdômen / Core',
    category: 'tronco',
    synonyms: ['abdomen', 'abdômen', 'abdominal', 'core', 'reto abdominal', 'obliquos', 'oblíquos', 'transverso'],
    views: ['frontal']
  },
  lombar: {
    id: 'lombar',
    name: 'Lombar',
    category: 'tronco',
    synonyms: ['lombar', 'eretores da espinha', 'costas baixa', 'lower back', 'paravertebrais'],
    views: ['posterior']
  },
  quadriceps: {
    id: 'quadriceps',
    name: 'Quadríceps',
    category: 'inferior',
    synonyms: ['quadriceps', 'quadríceps', 'coxa anterior', 'reto femoral', 'quads'],
    views: ['frontal']
  },
  posteriores: {
    id: 'posteriores',
    name: 'Isquiotibiais',
    category: 'inferior',
    synonyms: ['posteriores', 'posterior de coxa', 'isquiotibiais', 'isquios', 'isquiossurais', 'hamstrings'],
    views: ['posterior']
  },
  gluteos: {
    id: 'gluteos',
    name: 'Glúteos',
    category: 'inferior',
    synonyms: ['gluteo', 'glúteo', 'gluteos', 'glúteos', 'gluteo maximo', 'gluteo medio'],
    views: ['posterior']
  },
  panturrilhas: {
    id: 'panturrilhas',
    name: 'Panturrilhas',
    category: 'inferior',
    synonyms: ['panturrilha', 'panturrilhas', 'gemeos', 'gêmeos', 'gastrocnemio', 'gastrocêmio', 'soleo', 'sóleo', 'calves'],
    views: ['frontal', 'posterior']
  },
  antebraco: {
    id: 'antebraco',
    name: 'Antebraços',
    category: 'superior',
    synonyms: ['antebraco', 'antebraço', 'antebracos', 'antebraços', 'punho', 'flexores de punho', 'forearms'],
    views: ['frontal', 'posterior']
  }
};

export const MUSCLE_LABELS: Record<string, string> = Object.fromEntries(
  Object.entries(MUSCLE_DEFINITIONS).map(([id, def]) => [id, def.name])
);
