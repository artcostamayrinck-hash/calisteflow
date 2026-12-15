/**
 * Base nova de exercícios do diretor (Fase 7, decisão 24).
 *
 * Fonte da lista e das fotos: reforma-projeto/exercicios-diretor/rotinas-diretor.md.
 * As imagens são WebP comprimidas no build e carregadas só quando exibidas.
 * Nada aqui usa poseDatabase, SVGs, herança, substitutos ou a biblioteca antiga.
 */

import ex001 from '../assets/exercises/ex-001.webp';
import ex002 from '../assets/exercises/ex-002.webp';
import ex003 from '../assets/exercises/ex-003.webp';
import ex004 from '../assets/exercises/ex-004.webp';
import ex005 from '../assets/exercises/ex-005.webp';
import ex006 from '../assets/exercises/ex-006.webp';
import ex007 from '../assets/exercises/ex-007.webp';
import ex008 from '../assets/exercises/ex-008.webp';
import ex009 from '../assets/exercises/ex-009.webp';
import ex010 from '../assets/exercises/ex-010.webp';
import ex011 from '../assets/exercises/ex-011.webp';
import ex012 from '../assets/exercises/ex-012.webp';
import ex013 from '../assets/exercises/ex-013.webp';
import ex014 from '../assets/exercises/ex-014.webp';
import ex015 from '../assets/exercises/ex-015.webp';
import ex016 from '../assets/exercises/ex-016.webp';
import ex017 from '../assets/exercises/ex-017.webp';
import ex018 from '../assets/exercises/ex-018.webp';
import ex019 from '../assets/exercises/ex-019.webp';
import ex020 from '../assets/exercises/ex-020.webp';
import ex023 from '../assets/exercises/ex-023.webp';
import ex026 from '../assets/exercises/ex-026.webp';
import ex029 from '../assets/exercises/ex-029.webp';
import ex030 from '../assets/exercises/ex-030.webp';
import ex031 from '../assets/exercises/ex-031.webp';
import ex032 from '../assets/exercises/ex-032.webp';
import ex033 from '../assets/exercises/ex-033.webp';
import ex034 from '../assets/exercises/ex-034.webp';
import ex035 from '../assets/exercises/ex-035.webp';

export type PersonalMuscleGroup =
  | 'peito'
  | 'costas'
  | 'ombros'
  | 'braços'
  | 'core'
  | 'pernas'
  | 'glúteos'
  | 'corpo inteiro';

export interface PersonalExercisePhoto {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface PersonalExercise {
  id: string;
  name: string;
  photo?: PersonalExercisePhoto;
  photoSecondary?: PersonalExercisePhoto;
  description: string;
  /** Alvo padrão aceito pelo exercício: repetições ou segundos. */
  measurement?: 'reps' | 'seconds';
  /** Verdadeiro quando a contagem é por lado (afundo, dead bug, bicicleta). */
  perSide?: boolean;
  muscleGroup?: PersonalMuscleGroup;
  equipment?: string;
  note?: string;
}

function photo(src: string, name: string): PersonalExercisePhoto {
  return { src, alt: name, width: 800, height: 600 };
}

/** Lista real do diretor, entregue em 12/12/2026. */
export const PERSONAL_EXERCISES: PersonalExercise[] = [
  {
    id: 'ex-001', name: 'Remada Invertida na Barra',
    photo: photo(ex001, 'Remada Invertida na Barra'),
    description: 'Deite sob a barra, segure com as mãos na largura dos ombros e puxe o peito até perto da barra, mantendo o corpo reto.',
    measurement: 'reps', muscleGroup: 'costas', equipment: 'barra',
  },
  {
    id: 'ex-002', name: 'Flexão Inclinada',
    photo: photo(ex002, 'Flexão Inclinada'),
    description: 'Apoie as mãos numa superfície elevada, desça o peito com o corpo reto e empurre até estender os cotovelos.',
    measurement: 'reps', muscleGroup: 'peito', equipment: 'superfície elevada',
  },
  {
    id: 'ex-003', name: 'Mergulho de Tríceps no Banco',
    photo: photo(ex003, 'Mergulho de Tríceps no Banco'),
    description: 'Mãos no banco atrás do corpo, dobre os cotovelos para descer e empurre até estender os braços.',
    measurement: 'reps', muscleGroup: 'braços', equipment: 'banco',
  },
  {
    id: 'ex-004', name: 'Barra Fixa Assistida',
    photo: photo(ex004, 'Barra Fixa Assistida'),
    description: 'Segure a barra e puxe o corpo para cima com apoio dos pés no chão, até o queixo chegar perto da barra.',
    measurement: 'reps', muscleGroup: 'costas', equipment: 'barra fixa',
    note: 'Assistência com os pés no chão; barra no batente da porta.',
  },
  {
    id: 'ex-005', name: 'Agachamento Livre',
    photo: photo(ex005, 'Agachamento Livre'),
    description: 'Pés na largura dos ombros, desça o quadril com o peito aberto e os joelhos alinhados, depois suba.',
    measurement: 'reps', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-006', name: 'Afundo',
    photo: photo(ex006, 'Afundo'),
    description: 'Dê um passo à frente, desça os dois joelhos e volte. Faça cada lado com controle.',
    measurement: 'reps', perSide: true, muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-007', name: 'Elevação Pélvica',
    photo: photo(ex007, 'Elevação Pélvica'),
    description: 'Deite de costas com os pés no chão, eleve o quadril contraindo os glúteos e desça sem soltar.',
    measurement: 'reps', muscleGroup: 'glúteos', equipment: 'chão',
  },
  {
    id: 'ex-008', name: 'Elevação de Panturrilha',
    photo: photo(ex008, 'Elevação de Panturrilha'),
    description: 'Em pé, suba nas pontas dos pés e desça devagar, mantendo o corpo ereto.',
    measurement: 'reps', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-009', name: 'Prancha Isométrica',
    photo: photo(ex009, 'Prancha Isométrica'),
    description: 'Apoie antebraços e pontas dos pés, mantenha o corpo reto e o abdômen firme durante o tempo.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-010', name: 'Dead Bug',
    photo: photo(ex010, 'Dead Bug'),
    description: 'Deite de costas com braços e pernas elevados, estenda braço e perna opostos sem tirar a lombar do chão.',
    measurement: 'reps', perSide: true, muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-011', name: 'Abdominal Supra',
    photo: photo(ex011, 'Abdominal Supra'),
    description: 'Deite de costas, eleve a parte alta do tronco com o abdômen e desça devagar.',
    measurement: 'reps', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-012', name: 'Abdominal Bicicleta',
    photo: photo(ex012, 'Abdominal Bicicleta'),
    description: 'Alterne cotovelo e joelho opostos com a lombar apoiada, num ritmo controlado.',
    measurement: 'reps', perSide: true, muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-013', name: 'Alongamento de Posteriores de Coxa em Pé',
    photo: photo(ex013, 'Alongamento de Posteriores de Coxa em Pé'),
    description: 'Em pé, estenda uma perna à frente com o pé apoiado e leve o quadril para trás até sentir o posterior alongar.',
    measurement: 'seconds', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-014', name: 'Alongamento de Quadríceps em Pé',
    photo: photo(ex014, 'Alongamento de Quadríceps em Pé'),
    description: 'Segure o pé atrás do corpo, mantenha os joelhos próximos e o quadril neutro. Faça cada perna.',
    measurement: 'seconds', perSide: true, muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-015', name: 'Alongamento das Costas e Lombar',
    photo: photo(ex015, 'Alongamento das Costas e Lombar'),
    description: 'Sente ou ajoelhe e alongue a coluna devagar, sem forçar a lombar, respirando fundo.',
    measurement: 'seconds', muscleGroup: 'costas', equipment: 'chão',
  },
  {
    id: 'ex-016', name: 'Alongamento de Peitoral e Ombros em Pé',
    photo: photo(ex016, 'Alongamento de Peitoral e Ombros em Pé'),
    description: 'Entrelace as mãos atrás do corpo, abra o peito e leve os ombros para trás sem arquear a lombar.',
    measurement: 'seconds', muscleGroup: 'peito', equipment: 'chão',
  },
  {
    id: 'ex-017', name: 'Alongamento Borboleta Sentado',
    photo: photo(ex017, 'Alongamento Borboleta Sentado'),
    description: 'Sentado, una as plantas dos pés, segure os tornozelos e incline o tronco devagar.',
    measurement: 'seconds', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-018', name: 'Alongamento Lateral Sentado',
    photo: photo(ex018, 'Alongamento Lateral Sentado'),
    description: 'Sentado, eleve um braço e incline o tronco para o lado oposto, mantendo o quadril apoiado.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-019', name: 'Alongamento de Adutores em Afundo Lateral',
    photo: photo(ex019, 'Alongamento de Adutores em Afundo Lateral'),
    description: 'Afaste as pernas, dobre um joelho e leve o peso para o lado, alongando a parte interna da outra perna. Faça cada lado.',
    measurement: 'seconds', perSide: true, muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-020', name: 'Agachamento Livre Lento (Mobilidade de Quadril)',
    photo: photo(ex020, 'Agachamento Livre Lento (Mobilidade de Quadril)'),
    description: 'Agache devagar, mantendo o tronco aberto e os joelhos alinhados, para preparar o quadril antes do treino.',
    measurement: 'reps', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-021', name: 'Balanços de Perna (Frente/Trás e Lados)',
    description: 'Segure na parede ou batente e balance a perna leve para frente/trás e para os lados, sem forçar.',
    measurement: 'reps', perSide: true, muscleGroup: 'pernas', equipment: 'parede ou batente',
  },
  {
    id: 'ex-022', name: 'Afundo Lateral Leve',
    description: 'Abra as pernas e transfira o peso para um lado com um afundo leve, preparando adutores e quadril.',
    measurement: 'reps', perSide: true, muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-023', name: 'Círculos com os Braços',
    photo: photo(ex023, 'Círculos com os Braços'),
    description: 'Faça círculos pequenos e médios com os braços, para frente e para trás, soltando ombros e escápulas.',
    measurement: 'reps', muscleGroup: 'ombros', equipment: 'chão',
  },
  {
    id: 'ex-024', name: 'Rotação de Punhos e Antebraços',
    description: 'Gire punhos e antebraços em cada sentido por 15 a 20 segundos e abra e feche as mãos com firmeza.',
    measurement: 'seconds', muscleGroup: 'braços', equipment: 'chão',
  },
  {
    id: 'ex-025', name: 'Remada ou Puxada Leve / Suspensão Curta',
    description: 'Faça uma série bem leve de remada/puxada com pés apoiados ou segure alguns segundos na barra, sem esforço máximo.',
    measurement: 'seconds', muscleGroup: 'costas', equipment: 'barra',
  },
  {
    id: 'ex-026', name: 'Gato e Vaca (Cat-Cow)',
    photo: photo(ex026, 'Gato e Vaca (Cat-Cow)'),
    description: 'Em quatro apoios, alterne arredondar e arquear a coluna devagar, acompanhando a respiração.',
    measurement: 'reps', muscleGroup: 'costas', equipment: 'chão',
  },
  {
    id: 'ex-027', name: 'Ativação Respiratória do Core',
    description: 'Deitado com joelhos flexionados, respire fundo e contraia o abdômen ao expirar, sem prender a respiração.',
    measurement: 'reps', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-028', name: 'Prancha Curta de Ativação',
    description: 'Fique na prancha por 15 a 20 segundos, com o corpo alinhado e o abdômen ativo.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-029', name: 'Flexão de Braços Tradicional',
    photo: photo(ex029, 'Flexão de Braços Tradicional'),
    description: 'No chão, apoie as mãos na largura dos ombros, mantenha o corpo reto e desça o peito até perto do chão antes de empurrar.',
    measurement: 'reps', muscleGroup: 'peito', equipment: 'chão',
  },
  {
    id: 'ex-030', name: 'Flexão Diamante',
    photo: photo(ex030, 'Flexão Diamante'),
    description: 'Junte as mãos formando um triângulo sob o peito, mantenha os cotovelos perto do tronco e desça com controle.',
    measurement: 'reps', muscleGroup: 'braços', equipment: 'chão',
  },
  {
    id: 'ex-031', name: 'Agachamento Búlgaro',
    photo: photo(ex031, 'Agachamento Búlgaro'),
    description: 'Apoie o peito do pé de trás numa cadeira baixa, desça o quadril com o tronco ereto e suba. Faça cada lado.',
    measurement: 'reps', perSide: true, muscleGroup: 'pernas', equipment: 'cadeira baixa',
  },
  {
    id: 'ex-032', name: 'Agachamento Sumô',
    photo: photo(ex032, 'Agachamento Sumô'),
    description: 'Afaste bem as pernas com os pés para fora, desça o quadril entre elas mantendo o tronco ereto e os joelhos alinhados.',
    measurement: 'reps', muscleGroup: 'pernas', equipment: 'chão',
  },
  {
    id: 'ex-033', name: 'Prancha Abre e Fecha',
    photo: photo(ex033, 'Prancha Abre e Fecha'),
    description: 'Na prancha alta com os pés juntos, abra e feche as pernas com um salto curto, mantendo o corpo reto e o abdômen firme.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-034', name: 'Prancha Sobe e Desce',
    photo: photo(ex034, 'Prancha Sobe e Desce'),
    description: 'Alterne entre a prancha nos antebraços e nas mãos estendidas, sem balançar o quadril e mantendo o corpo alinhado.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-035', name: 'Russian Twist (sem carga)',
    photo: photo(ex035, 'Russian Twist (sem carga)'),
    description: 'Sentado com os joelhos dobrados e o tronco levemente inclinado, gire o tronco de um lado para o outro com as mãos juntas.',
    measurement: 'seconds', muscleGroup: 'core', equipment: 'chão',
  },
  {
    id: 'ex-036', name: 'Polichinelo',
    description: 'Em pé, salte abrindo as pernas e levantando os braços acima da cabeça, e volte à posição inicial num ritmo constante.',
    measurement: 'reps', muscleGroup: 'corpo inteiro', equipment: 'chão',
  },
];

/** Placeholders rotulados, mantidos para a prova do estado de base vazia. */
export const PERSONAL_EXERCISE_PLACEHOLDERS: PersonalExercise[] = [
  { id: 'ph-001', name: 'Exercício de exemplo (placeholder)', description: 'A lista real já chegou; este item só aparece em prova de base vazia.', muscleGroup: 'peito' },
];

/** Manifesto estático opcional para fotos adicionadas sem mudar a lista. */
export const PERSONAL_PHOTO_MANIFEST: Record<string, PersonalExercisePhoto> = {};

export function getPersonalExercise(id: string): PersonalExercise | undefined {
  return PERSONAL_EXERCISES.find(exercise => exercise.id === id)
    ?? PERSONAL_EXERCISE_PLACEHOLDERS.find(exercise => exercise.id === id);
}

/** Base exibida na UI: real quando existe, placeholders rotulados quando vazia. */
export function getVisiblePersonalExercises(): PersonalExercise[] {
  return PERSONAL_EXERCISES.length > 0 ? PERSONAL_EXERCISES : PERSONAL_EXERCISE_PLACEHOLDERS;
}

export function hasRealPersonalExercises(): boolean {
  return PERSONAL_EXERCISES.length > 0;
}

export function personalExercisePhoto(exercise: PersonalExercise): PersonalExercisePhoto | undefined {
  return exercise.photo ?? PERSONAL_PHOTO_MANIFEST[exercise.id];
}

export const PERSONAL_MUSCLE_LABELS: Record<PersonalMuscleGroup, string> = {
  'peito': 'Peito',
  'costas': 'Costas',
  'ombros': 'Ombros',
  'braços': 'Braços',
  'core': 'Core',
  'pernas': 'Pernas',
  'glúteos': 'Glúteos',
  'corpo inteiro': 'Corpo inteiro',
};