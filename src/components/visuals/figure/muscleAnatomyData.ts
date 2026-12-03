/**
 * Metadados anatômicos e funcionais dos 12 grupos musculares do CalisteFlow.
 * Reutiliza MUSCLE_DEFINITIONS e EXERCISES_DATABASE para evitar duplicação.
 */

import type { MuscleGroup } from '../../../types';
import { MUSCLE_DEFINITIONS } from '../../../data/exercisesData';

export interface MuscleAnatomyInfo {
  id: MuscleGroup;
  label: string;
  technicalName: string;
  location: string;
  primaryFunction: string;
  synergists: MuscleGroup[];
  calisthenicsTip: string;
}

export const MUSCLE_ANATOMY_INFO: Record<MuscleGroup, MuscleAnatomyInfo> = {
  peito: {
    id: 'peito',
    label: MUSCLE_DEFINITIONS.peito.name,
    technicalName: 'Peitoral Maior e Peitoral Menor',
    location: 'Parede torácica anterior, entre o esterno/clavícula e o úmero.',
    primaryFunction: 'Adução horizontal e flexão do ombro ao empurrar o corpo.',
    synergists: ['ombros', 'triceps', 'abdomen'],
    calisthenicsTip: 'Mantenha cotovelos a ~45° do tronco para proteger o ombro nas flexões e paralelas.',
  },
  costas: {
    id: 'costas',
    label: MUSCLE_DEFINITIONS.costas.name,
    technicalName: 'Latíssimo do Dorso, Trapézio e Romboides',
    location: 'Região posterior ampla do tronco, da cintura escapular à coluna toracolombar.',
    primaryFunction: 'Adução e extensão do ombro, além de retração e depressão das escápulas.',
    synergists: ['biceps', 'ombros', 'antebraco', 'lombar'],
    calisthenicsTip: 'Inicie toda puxada deprimindo e encaixando as escápulas longe das orelhas.',
  },
  ombros: {
    id: 'ombros',
    label: MUSCLE_DEFINITIONS.ombros.name,
    technicalName: 'Deltoide (Anterior, Médio e Posterior) e Manguito Rotador',
    location: 'Envolve a articulação glenoumeral conectando clavícula, acrômio e úmero.',
    primaryFunction: 'Flexão, abdução, elevação acima da cabeça e estabilização do úmero.',
    synergists: ['peito', 'triceps', 'costas'],
    calisthenicsTip: 'Na parada de mãos e pranchas, empurre o chão ativamente (protração e elevação).',
  },
  biceps: {
    id: 'biceps',
    label: MUSCLE_DEFINITIONS.biceps.name,
    technicalName: 'Bíceps Braquial, Braquial e Braquiorradial',
    location: 'Compartimento anterior do braço, entre a escápula e o rádio no antebraço.',
    primaryFunction: 'Flexão do cotovelo e supinação do antebraço em puxadas e sustentações.',
    synergists: ['costas', 'antebraco'],
    calisthenicsTip: 'Controle a fase excêntrica ao estender os braços para proteger o tendão distal.',
  },
  triceps: {
    id: 'triceps',
    label: MUSCLE_DEFINITIONS.triceps.name,
    technicalName: 'Tríceps Braquial (Cabeças Longa, Lateral e Medial)',
    location: 'Compartimento posterior do braço, estendendo-se da escápula/úmero ao olécrano.',
    primaryFunction: 'Extensão completa do cotovelo em empurradas, mergulhos e travamento acima.',
    synergists: ['peito', 'ombros'],
    calisthenicsTip: 'Conclua o bloqueio no topo com controle, sem estalar a articulação do cotovelo.',
  },
  antebraco: {
    id: 'antebraco',
    label: MUSCLE_DEFINITIONS.antebraco.name,
    technicalName: 'Flexores e Extensores do Punho e Dedos',
    location: 'Segmento distal entre o cotovelo e o punho/mão.',
    primaryFunction: 'Estabilizar o punho no solo e gerar força de preensão em barras e argolas.',
    synergists: ['biceps', 'costas'],
    calisthenicsTip: 'Espalme os dedos no chão nas pranchas e aperte firme a barra na pegada.',
  },
  abdomen: {
    id: 'abdomen',
    label: MUSCLE_DEFINITIONS.abdomen.name,
    technicalName: 'Reto Abdominal, Oblíquos e Transverso do Abdômen',
    location: 'Parede abdominal anterior e lateral, das costelas inferiores até a pelve.',
    primaryFunction: 'Flexionar a coluna, resistir à hiperextensão e transferir força entre tronco e pernas.',
    synergists: ['lombar', 'gluteos', 'quadriceps'],
    calisthenicsTip: 'Mantenha leve retroversão pélvica ("hollow") em pranchas, flexões e skills.',
  },
  lombar: {
    id: 'lombar',
    label: MUSCLE_DEFINITIONS.lombar.name,
    technicalName: 'Eretores da Espinha, Multífidos e Quadrado Lombar',
    location: 'Região posterior baixa do tronco, ao longo das vértebras lombares.',
    primaryFunction: 'Estender a coluna vertebral e estabilizar a pelve em alavancas.',
    synergists: ['gluteos', 'abdomen', 'posteriores'],
    calisthenicsTip: 'Trabalhe em sinergia com glúteos e abdômen para evitar sobrecarga vertebral.',
  },
  gluteos: {
    id: 'gluteos',
    label: MUSCLE_DEFINITIONS.gluteos.name,
    technicalName: 'Glúteo Máximo, Médio e Mínimo',
    location: 'Região pélvica posterior e lateral, conectando sacro/ílio ao fêmur.',
    primaryFunction: 'Extensão e rotação externa do quadril, além de estabilidade lateral em apoio único.',
    synergists: ['posteriores', 'quadriceps', 'lombar'],
    calisthenicsTip: 'Contraia no topo das pontes e mantenha alinhado nos agachamentos unilaterais.',
  },
  quadriceps: {
    id: 'quadriceps',
    label: MUSCLE_DEFINITIONS.quadriceps.name,
    technicalName: 'Reto Femoral e Vastos (Lateral, Medial e Intermédio)',
    location: 'Face anterior da coxa, estendendo-se da pelve/fêmur até a patela e tíbia.',
    primaryFunction: 'Extensão potente do joelho e auxílio na flexão do quadril.',
    synergists: ['gluteos', 'panturrilhas'],
    calisthenicsTip: 'Alinhe os joelhos na mesma direção das pontas dos pés ao descer e subir.',
  },
  posteriores: {
    id: 'posteriores',
    label: MUSCLE_DEFINITIONS.posteriores.name,
    technicalName: 'Isquiotibiais (Bíceps Femoral, Semitendíneo e Semimembranáceo)',
    location: 'Face posterior da coxa, do ísquio até a região posterior do joelho.',
    primaryFunction: 'Flexão do joelho e extensão do quadril em pontes, stiffs e nordic curls.',
    synergists: ['gluteos', 'panturrilhas', 'lombar'],
    calisthenicsTip: 'Mantenha o quadril estável durante a descida excêntrica sem compensar na lombar.',
  },
  panturrilhas: {
    id: 'panturrilhas',
    label: MUSCLE_DEFINITIONS.panturrilhas.name,
    technicalName: 'Gastrocnêmio e Sóleo',
    location: 'Face posterior da perna entre a fossa poplítea (atrás do joelho) e o calcâneo.',
    primaryFunction: 'Flexão plantar do tornozelo, propulsão e estabilização da base de apoio.',
    synergists: ['quadriceps', 'posteriores'],
    calisthenicsTip: 'Desça o calcanhar com amplitude controlada e sustente 1s no pico da subida.',
  },
};

/**
 * Converte ids ou segmentos anatômicos para um dos 12 grupos canônicos do CalisteFlow.
 */
export function resolveCanonicalMuscleGroup(raw: string): MuscleGroup | null {
  const clean = raw.toLowerCase().trim();
  if (clean in MUSCLE_ANATOMY_INFO) return clean as MuscleGroup;
  for (const [id, def] of Object.entries(MUSCLE_DEFINITIONS)) {
    if (def.synonyms.some(s => clean.includes(s))) {
      return id as MuscleGroup;
    }
  }
  return null;
}
