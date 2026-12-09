/**
 * Catalogo de padroes motores usado pelo boneco de referencia.
 * Independente do modelo legado: um exercicio pode manter o desenho atual,
 * mas a animacao escolhe o padrao por este classificador.
 */
import type { Exercise } from '../../../types';

export type MotorPatternId =
  | 'push-horizontal'
  | 'push-vertical'
  | 'pull-vertical'
  | 'pull-horizontal'
  | 'squat'
  | 'hinge'
  | 'core-flexion'
  | 'core-plank'
  | 'core-lever'
  | 'mobility';

export interface MotorPatternDef {
  id: MotorPatternId;
  label: string;
  hint: string;
}

export const MOTOR_PATTERNS: readonly MotorPatternDef[] = [
  { id: 'push-horizontal', label: 'Empurrar horizontal', hint: 'Empurra o chao ou a parede a frente do tronco.' },
  { id: 'push-vertical', label: 'Empurrar vertical', hint: 'Empurra para cima, acima da cabeca.' },
  { id: 'pull-vertical', label: 'Puxar vertical', hint: 'Puxa o corpo para cima, na barra.' },
  { id: 'pull-horizontal', label: 'Puxar horizontal', hint: 'Puxa o corpo na horizontal, em remadas.' },
  { id: 'squat', label: 'Agachar e pernas', hint: 'Dobra e estende joelhos e quadris em apoio.' },
  { id: 'hinge', label: 'Dobradica e posterior', hint: 'Dobra o quadril mantendo o tronco estavel.' },
  { id: 'core-flexion', label: 'Core: flexao de tronco', hint: 'Aproxima esterno e pelve.' },
  { id: 'core-plank', label: 'Core: prancha e isometria', hint: 'Mantem o tronco firme sem mover a coluna.' },
  { id: 'core-lever', label: 'Core: alavanca e skill', hint: 'Sustenta o corpo em alavancas e paradas.' },
  { id: 'mobility', label: 'Mobilidade e alongamento', hint: 'Amplia amplitude sem carga principal.' },
] as const;

export const MOTOR_PATTERN_COUNTS: Record<MotorPatternId, number> = {
  'push-horizontal': 20,
  'push-vertical': 24,
  'pull-vertical': 23,
  'pull-horizontal': 13,
  squat: 24,
  hinge: 16,
  'core-flexion': 27,
  'core-plank': 29,
  'core-lever': 40,
  mobility: 27,
};

/** Excecoes necessarias para o item cair no padrao motor real, nao no nome. */
const OVERRIDES: Record<string, MotorPatternId> = {
  'crow-pose': 'push-horizontal',
  'crane-pose': 'push-horizontal',
  'handstand-livre': 'push-vertical',
  'hspu-livre': 'push-vertical',
  'chute-parada-maos': 'push-vertical',
  'planche-lean': 'push-vertical',
  muscleup: 'pull-vertical',
  'muscle-up-transicao': 'pull-vertical',
  'skin-the-cat': 'pull-vertical',
  'back-lever': 'pull-vertical',
  'adv-tuck-back-lever': 'pull-vertical',
  'bird-dog': 'core-plank',
  'bird-dog-pausa': 'core-plank',
  superman: 'core-plank',
  'agachamento-profundo-assistido': 'squat',
  'mobilidade-tornozelo-parede': 'squat',
  'rotacao-quadril-9090': 'hinge',
  'ativacao-gluteo-ponte': 'hinge',
  'gato-vaca': 'hinge',
  'toes-to-bar': 'core-flexion',
};

const LEVER_RE = /(l[- ]?sit|v[- ]?sit|lever|planche|flag|dragon|ab[- ]?wheel|roda[- ]?abdominal|skin[- ]the[- ]cat|toes[- ]to[- ]bar|bar[- ]pullover)/i;
const PLANK_RE = /(prancha|plank|hollow|dead[- ]?bug|bird[- ]?dog|superman|copenhagen|pausa|isometric|isom[eé]tric)/i;

function splitCore(exercise: Exercise): MotorPatternId {
  const text = `${exercise.id} ${exercise.name}`;
  if (LEVER_RE.test(text)) return 'core-lever';
  if (exercise.type === 'isometric' || exercise.estatico || PLANK_RE.test(text)) return 'core-plank';
  return 'core-flexion';
}

/**
 * Classifica um exercicio do catalogo nos 10 padroes motores aprovados.
 * Deterministico: nao consulta estado do app.
 */
export function getMotorPatternId(exercise: Exercise): MotorPatternId {
  const override = OVERRIDES[exercise.id];
  if (override) return override;

  switch (exercise.padrao) {
    case 'empurrar-horizontal':
      return 'push-horizontal';
    case 'empurrar-vertical':
    case 'mergulhos':
      return 'push-vertical';
    case 'puxar-vertical':
      return 'pull-vertical';
    case 'puxar-horizontal':
      return 'pull-horizontal';
    case 'agachamento-pernas':
      return 'squat';
    case 'costas-baixa':
      return 'hinge';
    case 'core-anterior':
    case 'core-lateral':
      return splitCore(exercise);
    case 'skills':
      return splitCore(exercise);
    case 'aquecimento':
    case 'alongamento':
      return 'mobility';
    default:
      throw new Error(
        `Exercicio sem padrao motor reconhecido: ${exercise.id} (padrao: ${String(exercise.padrao)})`
      );
  }
}

export function getMotorPattern(id: MotorPatternId): MotorPatternDef {
  return MOTOR_PATTERNS.find(p => p.id === id) ?? MOTOR_PATTERNS[0];
}