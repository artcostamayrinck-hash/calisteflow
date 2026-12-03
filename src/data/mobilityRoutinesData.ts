export type MobilityKind = 'mobilidade' | 'preparacao';

export type MobilityRegionId =
  | 'cervical'
  | 'ombros'
  | 'punhos'
  | 'toracica'
  | 'quadril'
  | 'joelhos'
  | 'tornozelos';

export interface MobilityStep {
  title: string;
  exerciseId: string; // ID existente para visualização anatômica no modelo universal
  durationSeconds: number;
  cue: string;
}

export interface MobilityRoutine {
  id: string;
  kind: MobilityKind;
  region: MobilityRegionId | 'cotovelos' | 'pernas';
  regionLabel: string;
  title: string;
  subtitle: string;
  durationMinutes: number; // 3 a 5 minutos
  recommendedBefore?: string;
  steps: MobilityStep[];
}

export interface PostureGuideItem {
  id: MobilityRegionId;
  region: string;
  idealAlignment: string;
  commonCompensation: string;
  practicalCue: string;
  recommendedExerciseId: string;
}

export const MOBILITY_REGION_LABELS: Record<MobilityRegionId, string> = {
  cervical: 'Cervical',
  ombros: 'Ombros',
  punhos: 'Punhos',
  toracica: 'Torácica',
  quadril: 'Quadril',
  joelhos: 'Joelhos',
  tornozelos: 'Tornozelos',
};

/**
 * Rotinas guiadas de Mobilidade (7 regiões) e Preparação Articular (pré-treino),
 * mantendo separação clara entre mobilidade, preparação articular e treino principal.
 */
export const MOBILITY_ROUTINES: MobilityRoutine[] = [
  // === MOBILIDADE POR REGIÃO (3–5 MIN) ===
  {
    id: 'mob-cervical-3m',
    kind: 'mobilidade',
    region: 'cervical',
    regionLabel: 'Mobilidade Cervical',
    title: 'Liberação Cervical & Pescoço Neutro',
    subtitle: 'Reduz tensão de trapézio superior e melhora alinhamento em apoios invertidos',
    durationMinutes: 3,
    steps: [
      {
        title: 'Inclinações Lentas e Queixo Recolhido (Chin Tuck)',
        exerciseId: 'alongamento-ombro-posterior',
        durationSeconds: 45,
        cue: 'Puxe suavemente o queixo para trás alongando a nuca sem projetar a cabeça.',
      },
      {
        title: 'Gato-Vaca com Foco Cervical Controlado',
        exerciseId: 'gato-vaca',
        durationSeconds: 60,
        cue: 'Acompanhe a coluna sem comprimir a parte posterior do pescoço ao olhar à frente.',
      },
      {
        title: 'Depressão Escapular na Parede (Wall Angels)',
        exerciseId: 'wall-angels',
        durationSeconds: 60,
        cue: 'Mantenha ombros afastados das orelhas e olhar horizontal relaxado.',
      },
    ],
  },
  {
    id: 'mob-ombros-4m',
    kind: 'mobilidade',
    region: 'ombros',
    regionLabel: 'Mobilidade de Ombros',
    title: 'Amplitude Glenoumeral & Escápulas',
    subtitle: 'Prepara manguito rotador e elevação acima da cabeça sem compensar lombar',
    durationMinutes: 4,
    steps: [
      {
        title: 'Circundução Progressiva de Ombros',
        exerciseId: 'circulos-ombro',
        durationSeconds: 60,
        cue: 'Desenhe círculos amplos mantendo as costelas firmes e sem encolher o trapézio.',
      },
      {
        title: 'Passagem de Ombro com Toalha',
        exerciseId: 'passagem-ombro-toalha',
        durationSeconds: 75,
        cue: 'Braços estendidos passando devagar por trás sem arquear a lombar.',
      },
      {
        title: 'Elevação em Y no Solo',
        exerciseId: 'elevacao-y-deitado',
        durationSeconds: 60,
        cue: 'Eleve os polegares para cima ativando o trapézio inferior.',
      },
    ],
  },
  {
    id: 'mob-punhos-3m',
    kind: 'mobilidade',
    region: 'punhos',
    regionLabel: 'Mobilidade de Punhos',
    title: 'Flexibilidade & Tolerância de Punhos',
    subtitle: 'Aumenta extensão de punho para pranchas, flexões, L-sit e handstand',
    durationMinutes: 3,
    steps: [
      {
        title: 'Círculos Articulares de Punho',
        exerciseId: 'circulos-punho',
        durationSeconds: 50,
        cue: 'Mantenha dedos entrelaçados e movimente os punhos em amplitude suave.',
      },
      {
        title: 'Balanços em Quatro Apoios (Wrist Rockers)',
        exerciseId: 'flexao-extensao-punho-chao',
        durationSeconds: 70,
        cue: 'Avance os ombros à frente da linha das mãos controlando a carga nos joelhos.',
      },
      {
        title: 'Empurrar com Dedos Espalmados (Fingertip Pulse)',
        exerciseId: 'flexao-extensao-punho-chao',
        durationSeconds: 50,
        cue: 'Pressione as pontas dos dedos contra o solo estabilizando o antebraço.',
      },
    ],
  },
  {
    id: 'mob-toracica-4m',
    kind: 'mobilidade',
    region: 'toracica',
    regionLabel: 'Mobilidade Torácica',
    title: 'Extensão & Rotação Torácica',
    subtitle: 'Desbloqueia a parte média das costas evitando sobrecarga nos ombros e lombar',
    durationMinutes: 4,
    steps: [
      {
        title: 'Rotação Torácica em Quatro Apoios',
        exerciseId: 'rotacao-toracica',
        durationSeconds: 75,
        cue: 'Gire o tronco acompanhando o cotovelo com o olhar, quadril estável.',
      },
      {
        title: 'Postura da Criança com Alcance Lateral',
        exerciseId: 'postura-crianca',
        durationSeconds: 60,
        cue: 'Respire profundo abrindo as laterais das costelas e dorsais.',
      },
      {
        title: 'Anjos na Parede (Wall Angels)',
        exerciseId: 'wall-angels',
        durationSeconds: 60,
        cue: 'Deslize antebraços mantendo torácica e lombar neutras contra a parede.',
      },
    ],
  },
  {
    id: 'mob-quadril-4m',
    kind: 'mobilidade',
    region: 'quadril',
    regionLabel: 'Mobilidade de Quadril',
    title: 'Rotação 90/90 & Abertura de Quadril',
    subtitle: 'Libera flexores e rotadores para agachamentos profundos e L-sit',
    durationMinutes: 4,
    steps: [
      {
        title: 'Transição de Quadril 90/90',
        exerciseId: 'rotacao-quadril-9090',
        durationSeconds: 75,
        cue: 'Alterne os joelhos de lado mantendo o tronco ereto sem arredondar a coluna.',
      },
      {
        title: 'Greatest Stretch (Passo Longo)',
        exerciseId: 'greatest-stretch',
        durationSeconds: 75,
        cue: 'Desça o quadril mantendo o joelho traseiro estendido e gire o peito.',
      },
      {
        title: 'Alongamento de Flexores do Quadril',
        exerciseId: 'alongamento-flexores-quadril',
        durationSeconds: 60,
        cue: 'Ative o glúteo da perna traseira para aprofundar sem hiperextender a lombar.',
      },
    ],
  },
  {
    id: 'mob-joelhos-3m',
    kind: 'mobilidade',
    region: 'joelhos',
    regionLabel: 'Mobilidade de Joelhos',
    title: 'Lubrificação & Controle Patelar',
    subtitle: 'Prepara flexão completa do joelho com alinhamento entre quadril e tornozelo',
    durationMinutes: 3,
    steps: [
      {
        title: 'Balanço Dinâmico Controlado',
        exerciseId: 'balanco-pernas-dinamico',
        durationSeconds: 50,
        cue: 'Movimento suave sem forçar travamentos.',
      },
      {
        title: 'Agachamento Profundo Assistido',
        exerciseId: 'agachamento-profundo-assistido',
        durationSeconds: 75,
        cue: 'Mantenha calcanhares no chão e joelhos alinhados sobre o segundo dedo do pé.',
      },
      {
        title: 'Ponte de Glúteo para Estabilidade',
        exerciseId: 'ativacao-gluteo-ponte',
        durationSeconds: 50,
        cue: 'Distribua o peso no tripé do pé sem deixar os joelhos caírem para dentro.',
      },
    ],
  },
  {
    id: 'mob-tornozelos-3m',
    kind: 'mobilidade',
    region: 'tornozelos',
    regionLabel: 'Mobilidade de Tornozelos',
    title: 'Dorsiflexão para Agachamentos',
    subtitle: 'Ganha amplitude anterior de tíbia para agachar profundo sem tirar calcanhar do chão',
    durationMinutes: 3,
    steps: [
      {
        title: 'Joelho à Parede (Knee-to-Wall)',
        exerciseId: 'mobilidade-tornozelo-parede',
        durationSeconds: 80,
        cue: 'Empurre o joelho para frente sem erguer o calcanhar nem colapsar o arco do pé.',
      },
      {
        title: 'Alongamento Alternado de Panturrilha',
        exerciseId: 'alongamento-panturrilha',
        durationSeconds: 60,
        cue: 'Alterne joelho estendido (gastrocnêmio) e levemente dobrado (sóleo).',
      },
      {
        title: 'Agachamento Base em Isometria',
        exerciseId: 'agachamento-profundo-assistido',
        durationSeconds: 45,
        cue: 'Explore o fundo do agachamento respirando devagar.',
      },
    ],
  },

  // === PREPARAÇÃO ARTICULAR PRÉ-TREINO (SEPARADA DE MOBILIDADE) ===
  {
    id: 'prep-punhos-flexoes',
    kind: 'preparacao',
    region: 'punhos',
    regionLabel: 'Punhos & Mãos',
    title: 'Preparação de Punhos Antes de Flexões',
    subtitle: 'Protocolo rápido pré-série para evitar desconforto carpal no apoio plano',
    durationMinutes: 3,
    recommendedBefore: 'Antes de flexões, pranchas, L-sit e parada de mãos',
    steps: [
      {
        title: 'Círculos Livres de Punho',
        exerciseId: 'circulos-punho',
        durationSeconds: 40,
        cue: 'Aqueça as articulações por 20s em cada sentido.',
      },
      {
        title: 'Transferência Suave de Peso no Solo',
        exerciseId: 'flexao-extensao-punho-chao',
        durationSeconds: 60,
        cue: 'Dedos abertos agarrando o chão ativamente ("mãos em garra").',
      },
      {
        title: 'Prancha Escapular com Cotovelos Firmes',
        exerciseId: 'flexao-escapular',
        durationSeconds: 45,
        cue: 'Distribua o apoio entre base da palma e nós dos dedos.',
      },
    ],
  },
  {
    id: 'prep-ombros-barras',
    kind: 'preparacao',
    region: 'ombros',
    regionLabel: 'Ombros & Escápulas',
    title: 'Preparação de Ombros Antes de Barras',
    subtitle: 'Ativa depressão escapular e manguito antes de barras fixas e remadas',
    durationMinutes: 4,
    recommendedBefore: 'Antes de barras fixas, chin-ups, remadas e front lever',
    steps: [
      {
        title: 'Círculos Escapulares e de Braço',
        exerciseId: 'circulos-ombro',
        durationSeconds: 50,
        cue: 'Mobilize os ombros em amplitude crescente sem dor.',
      },
      {
        title: 'Dead Hang com Ativação Progressiva',
        exerciseId: 'dead-hang',
        durationSeconds: 60,
        cue: 'Alterne 5s relaxado na barra com 5s puxando escápulas para baixo.',
      },
      {
        title: 'Retração Escapular na Barra',
        exerciseId: 'retracao-escapular-barra',
        durationSeconds: 60,
        cue: 'Braços retos; inicie o movimento pelas costas, não pelos bíceps.',
      },
    ],
  },
  {
    id: 'prep-cotovelos-empurrar',
    kind: 'preparacao',
    region: 'cotovelos',
    regionLabel: 'Cotovelos & Tríceps',
    title: 'Preparação de Cotovelos Antes de Empurrar',
    subtitle: 'Prepara tendão distal do tríceps e braquial para paralelas e flexões pesadas',
    durationMinutes: 3,
    recommendedBefore: 'Antes de paralelas (dips), flexões diamante, pike push-up e pseudo-planche',
    steps: [
      {
        title: 'Flexão e Extensão Suave em Apoio',
        exerciseId: 'circulos-punho',
        durationSeconds: 45,
        cue: 'Dobre e estenda antebraços com baixa resistência antes de aplicar carga.',
      },
      {
        title: 'Flexão Escapular em Apoio Alto',
        exerciseId: 'flexao-escapular',
        durationSeconds: 60,
        cue: 'Mantenha cotovelos travados de forma segura enquanto aquece serrátil.',
      },
      {
        title: 'Submáximas Inclinadas Controladas',
        exerciseId: 'flexao-inclinada',
        durationSeconds: 60,
        cue: '6 a 8 reps fáceis a 45° focando em trajetória fluida dos cotovelos.',
      },
    ],
  },
  {
    id: 'prep-quadril-joelhos-pernas',
    kind: 'preparacao',
    region: 'pernas',
    regionLabel: 'Quadril & Joelhos',
    title: 'Preparação de Quadril e Joelhos Antes de Pernas',
    subtitle: 'Ativa glúteos, dorsiflexão e alinhamento patelar antes de agachamentos e afundos',
    durationMinutes: 4,
    recommendedBefore: 'Antes de agachamentos, afundos, búlgaro e pistol squat',
    steps: [
      {
        title: 'Tornozelo na Parede',
        exerciseId: 'mobilidade-tornozelo-parede',
        durationSeconds: 60,
        cue: 'Garanta espaço de 8–10 cm entre dedo do pé e parede sem erguer o calcanhar.',
      },
      {
        title: 'Ponte de Glúteo Unilateral/Bilateral',
        exerciseId: 'ativacao-gluteo-ponte',
        durationSeconds: 60,
        cue: 'Acorde glúteo médio e máximo antes de carregar os joelhos.',
      },
      {
        title: 'Agachamento Assistido Lento',
        exerciseId: 'agachamento-profundo-assistido',
        durationSeconds: 60,
        cue: 'Desça em 3 segundos verificando joelhos alinhados com a ponta dos pés.',
      },
    ],
  },
];

/**
 * Guia educativo de biomecânica postural organizado pelos 7 segmentos corporais.
 * Conteúdo educativo de execução — sem alegação ou diagnóstico médico.
 */
export const POSTURE_BIOMECHANICS_GUIDE: PostureGuideItem[] = [
  {
    id: 'cervical',
    region: 'Postura Cervical',
    idealAlignment: 'Cabeça alinhada sobre a linha da coluna torácica, nuca longa e queixo levemente recolhido.',
    commonCompensation: 'Projetar o queixo à frente na flexão ou olhar para o teto comprimindo o pescoço na barra.',
    practicalCue: 'Mantenha uma distância imaginária de uma maçã entre queixo e esterno durante toda a série.',
    recommendedExerciseId: 'gato-vaca',
  },
  {
    id: 'ombros',
    region: 'Ombros & Escápulas',
    idealAlignment: 'Ombros afastados das orelhas (depressão) com controle de retração na puxada e protração no topo do empurrar.',
    commonCompensation: 'Ombros elevados junto ao pescoço ou projetados para frente no fundo de paralelas e flexões.',
    practicalCue: 'Pense em "encaixar os ombros nos bolsos de trás" antes de iniciar o esforço.',
    recommendedExerciseId: 'retracao-escapular-barra',
  },
  {
    id: 'toracica',
    region: 'Coluna & Região Torácica',
    idealAlignment: 'Curvaturas naturais preservadas, costelas conectadas ao abdômen (sem arqueamento lombar excessivo).',
    commonCompensation: 'Deixar a lombar ceder em banana na prancha, flexão ou acima da cabeça na parada de mãos.',
    practicalCue: 'Exale suavemente contraindo abdômen e glúteos para manter a coluna neutra como um bloco.',
    recommendedExerciseId: 'plank',
  },
  {
    id: 'quadril',
    region: 'Quadril & Pelve',
    idealAlignment: 'Pelve nivelada lateralmente com leve retroversão ativa (posterior pelvic tilt) em pranchas e handstand.',
    commonCompensation: 'Inclinação anterior pélvica (bumbum arrebitado em excesso) ou torção lateral nos movimentos unilaterais.',
    practicalCue: 'Aproxime levemente o osso púbico das costelas inferiores durante pranchas e suspensões.',
    recommendedExerciseId: 'hollowbody',
  },
  {
    id: 'joelhos',
    region: 'Joelhos',
    idealAlignment: 'Joelhos seguem exatamente a direção da ponta dos pés durante agachamentos e afundos.',
    commonCompensation: 'Valgo dinâmico (joelho entrando para dentro na subida ou fundo do agachamento).',
    practicalCue: 'Empurre o chão girando levemente os pés para fora sem desencostar o dedão do solo.',
    recommendedExerciseId: 'squat',
  },
  {
    id: 'punhos',
    region: 'Punhos',
    idealAlignment: 'Dedos bem abertos e base da mão firme sob os ombros, distribuindo carga entre palma e ponta dos dedos.',
    commonCompensation: 'Concentrar todo o peso no calcanhar da mão ou deixar os dedos levantarem sem contato ativo.',
    practicalCue: 'Em caso de rigidez inicial, use apoio neutro em barras paralelas ou aqueça em quatro apoios antes.',
    recommendedExerciseId: 'flexao-extensao-punho-chao',
  },
  {
    id: 'tornozelos',
    region: 'Tornozelos & Pés',
    idealAlignment: 'Tripé do pé estável (calcanhar, base do dedão e base do dedinho firmes no chão).',
    commonCompensation: 'Calcanhares subindo no início do agachamento ou arco plantar desabando para dentro.',
    practicalCue: 'Trabalhe dorsiflexão progressiva e desça mantendo os três pontos do pé em contato com o solo.',
    recommendedExerciseId: 'mobilidade-tornozelo-parede',
  },
];
