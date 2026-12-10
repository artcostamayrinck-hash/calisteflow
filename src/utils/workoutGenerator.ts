import type {
  Exercise,
  BodyFocus,
  EquipmentType,
  FitnessGoal,
  WeeklyDayPlan,
  WeeklyPlan,
  WorkoutBlock,
  PlannedExercise,
  ExerciseDifficulty,
  MuscleGroup,
  UserOnboardingProfile,
  JointLimitation,
  Routine,
  RoutineExercise,
  ExerciseCategory,
  WorkoutSession,
  UserTrainingPreferences,
} from '../types';
import { EXERCISES_DATABASE } from '../data/exercisesData';

// Muscle mapping to focus categories
export const FOCUS_LABELS: Record<BodyFocus, { label: string; emoji: string; color: string }> = {
  peito: { label: 'Peito', emoji: '🛡️', color: 'from-rose-500 to-red-600' },
  costas: { label: 'Costas', emoji: '🦅', color: 'from-sky-500 to-blue-600' },
  ombros: { label: 'Ombros', emoji: '⚔️', color: 'from-amber-500 to-orange-600' },
  triceps: { label: 'Tríceps', emoji: '⚡', color: 'from-yellow-400 to-amber-500' },
  biceps: { label: 'Bíceps', emoji: '💪', color: 'from-indigo-500 to-purple-600' },
  abdomen: { label: 'Abdômen', emoji: '🧱', color: 'from-emerald-500 to-teal-600' },
  lombar: { label: 'Lombar', emoji: '🪵', color: 'from-stone-500 to-neutral-600' },
  quadriceps: { label: 'Quadríceps', emoji: '🦵', color: 'from-teal-500 to-emerald-600' },
  posteriores: { label: 'Posteriores', emoji: '🐆', color: 'from-cyan-500 to-teal-600' },
  gluteos: { label: 'Glúteos', emoji: '🍑', color: 'from-pink-500 to-rose-600' },
  panturrilhas: { label: 'Panturrilha', emoji: '🦿', color: 'from-violet-500 to-purple-600' },
  antebraco: { label: 'Antebraço', emoji: '🔨', color: 'from-amber-600 to-yellow-600' },
  full_body: { label: 'Full Body', emoji: '🔥', color: 'from-orange-500 to-rose-600' },
  skills: { label: 'Skills', emoji: '🤸', color: 'from-purple-500 to-indigo-600' },
  mobilidade: { label: 'Mobilidade', emoji: '🧘', color: 'from-teal-400 to-cyan-500' },
  core: { label: 'Core', emoji: '🎯', color: 'from-emerald-400 to-green-600' },
};

export const WEEK_DAYS_NAMES = [
  { dayOfWeek: 1, shortName: 'SEG', dayName: 'Segunda-feira' },
  { dayOfWeek: 2, shortName: 'TER', dayName: 'Terça-feira' },
  { dayOfWeek: 3, shortName: 'QUA', dayName: 'Quarta-feira' },
  { dayOfWeek: 4, shortName: 'QUI', dayName: 'Quinta-feira' },
  { dayOfWeek: 5, shortName: 'SEX', dayName: 'Sexta-feira' },
  { dayOfWeek: 6, shortName: 'SÁB', dayName: 'Sábado' },
  { dayOfWeek: 0, shortName: 'DOM', dayName: 'Domingo' },
];

/**
 * Mapeamento exaustivo de contraindicações por articulação sensível
 * Não representa avaliação clínica nem substitui revisão profissional.
 */
export const JOINT_RISK_MAP: Record<JointLimitation, string[]> = {
  punho: [
    'planche_lean',
    'planche-lean',
    'handstand_hold',
    'handstand',
    'handstand-parede',
    'handstand-livre',
    'diamond_pushup',
    'diamondpushup',
    'flexao-pseudo-planche',
    'crow-pose',
    'crane-pose',
    'tuck-planche',
    'straddle-planche',
    'planche',
    'flexao-palmas',
    'hspu-completo-parede',
    'hspu-livre'
  ],
  ombro: [
    'dips',
    'dip',
    'dip-inclinado',
    'dip-argolas',
    'dip-com-carga',
    'handstand_hold',
    'handstand',
    'muscleup',
    'muscle-up-completo',
    'pike_pushup',
    'pikepushup',
    'pike-pushup-elevado',
    'hspu-negativa-parede',
    'hspu-parcial-parede',
    'hspu-completo-parede',
    'hspu-livre',
    'tuck-back-lever',
    'back-lever',
    'bandeira-humana-tuck',
    'bandeira-humana'
  ],
  joelho: [
    'pistol_squat',
    'pistolsquat',
    'pistol-squat-assistido',
    'pistol-squat-caixa',
    'shrimp-squat',
    'lunges',
    'afundo-bulgaro',
    'agachamento-salto',
    'cossack-squat',
    'nordic-curl',
    'nordic-curl-negativa'
  ],
  lombar: [
    'front_lever',
    'frontlever',
    'tuck-front-lever',
    'dragon-flag',
    'dragon-flag-tuck',
    'dragon-flag-negativa',
    'ab-wheel-pe',
    'ab-wheel-joelhos',
    'hspu-completo-parede'
  ],
};

/**
 * Filtra exercícios compatíveis com o equipamento do usuário, nível e limitações articulares
 */
export function filterExercises(
  exercises: Exercise[],
  userLevel: ExerciseDifficulty,
  equipments: EquipmentType[],
  limitations?: JointLimitation[]
): Exercise[] {
  const levelOrder: Record<ExerciseDifficulty, number> = {
    Iniciante: 1,
    Intermediário: 2,
    Avançado: 3,
    Elite: 4,
  };
  const userLevelNum = levelOrder[userLevel] || 2;

  // Coleta IDs contraindicados para as limitações informadas
  const riskyIds = new Set<string>();
  if (limitations && limitations.length > 0) {
    limitations.forEach(lim => {
      const risks = JOINT_RISK_MAP[lim];
      if (risks) risks.forEach(id => riskyIds.add(id));
    });
  }

  return exercises.filter(ex => {
    // 1. Elimina rigorosamente contraindicações articulares
    if (riskyIds.has(ex.id)) return false;

    // 2. Compatibilidade de nível (até o nível do usuário ou 1 acima para transição gradual)
    const exLevelNum = levelOrder[ex.difficulty] || 1;
    if (exLevelNum > userLevelNum + 1) return false;

    // 3. Verificação dinâmica de equipamento necessário
    const requiredEquip = ex.equipamento || ['nenhum'];
    const hasEquipment = requiredEquip.some(
      eq => eq === 'nenhum' || equipments.includes(eq)
    );
    return hasEquipment;
  });
}

/**
 * Gera os blocos do treino do dia (Aquecimento, Principal, Core e Alongamento)
 */
export function generateDayWorkout(params: {
  focuses: BodyFocus[];
  targetDurationMinutes: 15 | 20 | 30 | 45 | 60;
  goal: FitnessGoal;
  userLevel: ExerciseDifficulty;
  equipments: EquipmentType[];
  limitations?: JointLimitation[];
  existingBlocks?: WorkoutBlock[];
}): WorkoutBlock[] {
  const {
    focuses,
    targetDurationMinutes,
    goal,
    userLevel,
    equipments,
    limitations = [],
    existingBlocks = [],
  } = params;

  // Extrair exercícios travados pelo usuário
  const lockedExercises = existingBlocks.flatMap(b =>
    b.exercises.filter(e => e.locked)
  );
  const lockedIds = new Set(lockedExercises.map(e => e.exerciseId));

  // Volumes e metas
  const setsConfig = {
    15: { mainSets: 2, accSets: 2, mainExercisesCount: 2 },
    20: { mainSets: 3, accSets: 2, mainExercisesCount: 2 },
    30: { mainSets: 3, accSets: 3, mainExercisesCount: 3 },
    45: { mainSets: 4, accSets: 3, mainExercisesCount: 4 },
    60: { mainSets: 4, accSets: 4, mainExercisesCount: 5 },
  }[targetDurationMinutes] || { mainSets: 3, accSets: 2, mainExercisesCount: 2 };

  const goalConfig = {
    forca: { reps: 6, holdSeconds: 20, rest: 90 },
    hipertrofia: { reps: 10, holdSeconds: 30, rest: 60 },
    resistencia: { reps: 15, holdSeconds: 45, rest: 45 },
    skills: { reps: 5, holdSeconds: 15, rest: 120 },
    perda_gordura: { reps: 15, holdSeconds: 35, rest: 35 },
    condicionamento: { reps: 15, holdSeconds: 35, rest: 35 },
    mobilidade: { reps: 8, holdSeconds: 40, rest: 40 },
  }[goal] || { reps: 10, holdSeconds: 30, rest: 60 };

  const availableExercises = filterExercises(
    EXERCISES_DATABASE,
    userLevel,
    equipments,
    limitations
  );

  // Helper de correspondência de foco
  const isMatch = (ex: Exercise, focus: BodyFocus): boolean => {
    if (focus === 'full_body') return true;
    if (focus === 'skills') return ex.category === 'Skill' || ex.padrao === 'skills';
    if (focus === 'core' || focus === 'abdomen') {
      return (
        ex.category === 'Core' ||
        ex.padrao === 'core-anterior' ||
        ex.padrao === 'core-lateral' ||
        ex.primaryMuscles.includes('abdomen')
      );
    }
    if (focus === 'mobilidade') return ex.tipoExercicio === 'aquecimento' || ex.tipoExercicio === 'alongamento';
    return (
      ex.primaryMuscles.includes(focus as MuscleGroup) ||
      ex.secondaryMuscles.includes(focus as MuscleGroup)
    );
  };

  // Filtrar candidatos para bloco principal (excluindo aquecimentos e alongamentos puros)
  const mainCandidatesPool = availableExercises.filter(
    ex => (ex.fase === 'treino' || ex.fasesSecundarias?.includes('treino')) && ex.fase !== 'aquecimento' && ex.fase !== 'alongamento'
  );

  // Correspondência primária: o foco do dia precisa ser o músculo principal do exercício.
  // Sem isso, um dia de pernas era preenchido com core/ombros só porque apareciam como músculo secundário.
  const isPrimaryMatch = (ex: Exercise, focus: BodyFocus): boolean => {
    if (focus === 'full_body') return true;
    if (focus === 'skills') return ex.category === 'Skill' || ex.padrao === 'skills';
    if (focus === 'core' || focus === 'abdomen') {
      return ex.category === 'Core' || ex.primaryMuscles.includes('abdomen');
    }
    if (focus === 'mobilidade') return ex.tipoExercicio === 'aquecimento' || ex.tipoExercicio === 'alongamento';
    return ex.primaryMuscles.includes(focus as MuscleGroup);
  };

  const primaryMatches = mainCandidatesPool.filter(ex =>
    focuses.some(f => isPrimaryMatch(ex, f))
  );

  const matchingCandidates = primaryMatches.length >= 2
    ? primaryMatches
    : mainCandidatesPool.filter(ex => focuses.some(f => isMatch(ex, f)));

  const pool = matchingCandidates.length >= 2 ? matchingCandidates : mainCandidatesPool;

  const mainStrengthCandidates = pool.filter(
    e => e.type === 'reps' && !lockedIds.has(e.id)
  );
  const isometricCoreCandidates = pool.filter(
    e => (e.type === 'isometric' || e.category === 'Core') && !lockedIds.has(e.id)
  );

  // 1. BLOCO DE AQUECIMENTO & MOBILIDADE DINÂMICA
  const warmupPool = availableExercises.filter(
    e => e.fase === 'aquecimento' || e.fasesSecundarias?.includes('aquecimento') || e.tipoExercicio === 'aquecimento' || e.padrao === 'aquecimento'
  );
  const selectedWarmupEx = warmupPool.length > 0
    ? warmupPool.slice(0, 2)
    : [availableExercises.find(e => e.id === 'plank') || availableExercises[0]];

  const warmupExercises: PlannedExercise[] = selectedWarmupEx.map(ex => ({
    exerciseId: ex.id,
    sets: 2,
    targetHoldSeconds: ex.type === 'isometric' ? (ex.defaultHoldSeconds || 25) : undefined,
    targetReps: ex.type === 'reps' ? (ex.defaultReps || 12) : undefined,
    restSeconds: 30,
    notes: 'Aquecimento articular: execute com fluidez e controle respiratório.',
  }));

  // 2. BLOCO PRINCIPAL DE FORÇA & HIPERTROFIA
  const selectedMain: PlannedExercise[] = [];
  existingBlocks
    .find(b => b.type === 'main')
    ?.exercises.filter(e => e.locked)
    .forEach(e => selectedMain.push(e));

  const neededMain = Math.max(0, setsConfig.mainExercisesCount - selectedMain.length);
  const shuffledMain = [...mainStrengthCandidates].sort(() => 0.5 - Math.random());

  for (let i = 0; i < neededMain && i < shuffledMain.length; i++) {
    const ex = shuffledMain[i];
    selectedMain.push({
      exerciseId: ex.id,
      sets: setsConfig.mainSets,
      targetReps: ex.defaultReps || goalConfig.reps,
      restSeconds: ex.defaultRestSeconds || goalConfig.rest,
      notes: ex.breathingTip ? `Respiração: ${ex.breathingTip}` : undefined,
    });
  }

  // 3. BLOCO DE ISOMETRIA, ESTABILIDADE & CORE
  const selectedCore: PlannedExercise[] = [];
  existingBlocks
    .find(b => b.type === 'isometric_core')
    ?.exercises.filter(e => e.locked)
    .forEach(e => selectedCore.push(e));

  const neededCore = Math.max(0, 1 - selectedCore.length);
  const shuffledCore = [...isometricCoreCandidates].sort(() => 0.5 - Math.random());

  for (let i = 0; i < neededCore && i < shuffledCore.length; i++) {
    const ex = shuffledCore[i];
    selectedCore.push({
      exerciseId: ex.id,
      sets: setsConfig.accSets,
      targetHoldSeconds: ex.defaultHoldSeconds || goalConfig.holdSeconds,
      targetReps: ex.type === 'reps' ? (ex.defaultReps || 12) : undefined,
      restSeconds: 45,
      notes: 'Estabilização: mantenha retroversão pélvica e tensão uniforme.',
    });
  }

  // 4. BLOCO DE ALONGAMENTO & VOLTA À CALMA
  const cooldownPool = availableExercises.filter(
    e => e.fase === 'alongamento' || e.fasesSecundarias?.includes('alongamento') || e.tipoExercicio === 'alongamento' || e.padrao === 'alongamento'
  );
  const selectedCooldownEx = cooldownPool.length > 0
    ? cooldownPool.slice(0, 2)
    : [availableExercises.find(e => e.id === 'hollowbody') || availableExercises[0]];

  const cooldownExercises: PlannedExercise[] = selectedCooldownEx.map(ex => ({
    exerciseId: ex.id,
    sets: 1,
    targetHoldSeconds: ex.defaultHoldSeconds || 35,
    restSeconds: 20,
    notes: 'Volta à calma: respire profundamente e relaxe a musculatura trabalhada.',
  }));

  return [
    {
      id: `block-warmup-${Date.now()}`,
      title: 'Aquecimento & Mobilidade',
      type: 'warmup',
      exercises: warmupExercises,
    },
    {
      id: `block-main-${Date.now()}`,
      title: 'Bloco Principal de Força',
      type: 'main',
      exercises: selectedMain.length > 0 ? selectedMain : warmupExercises,
    },
    {
      id: `block-core-${Date.now()}`,
      title: 'Isometria & Estabilidade do Core',
      type: 'isometric_core',
      exercises: selectedCore.length > 0 ? selectedCore : [warmupExercises[0]],
    },
    {
      id: `block-cooldown-${Date.now()}`,
      title: 'Alongamento & Volta à Calma',
      type: 'cooldown',
      exercises: cooldownExercises,
    },
  ];
}

/**
 * Gera Presets de Planos Semanais
 */
export function createPresetWeeklyPlan(
  templateType: 'ppl' | 'upper_lower' | 'fullbody' | 'abc' | 'core_daily',
  userLevel: ExerciseDifficulty = 'Intermediário',
  equipments: EquipmentType[] = ['nenhum', 'barra', 'paralelas']
): WeeklyPlan {
  const baseDays: WeeklyDayPlan[] = WEEK_DAYS_NAMES.map(d => ({
    dayOfWeek: d.dayOfWeek,
    dayName: d.dayName,
    shortName: d.shortName,
    isActive: false,
    name: 'Descanso Ativo',
    focuses: [],
    targetDurationMinutes: 45,
    goal: 'hipertrofia',
    blocks: [],
  }));

  const configureDay = (
    dayNum: number,
    name: string,
    focuses: BodyFocus[],
    goal: FitnessGoal = 'hipertrofia'
  ) => {
    const day = baseDays.find(d => d.dayOfWeek === dayNum);
    if (!day) return;
    day.isActive = true;
    day.name = name;
    day.focuses = focuses;
    day.goal = goal;
    day.blocks = generateDayWorkout({
      focuses,
      targetDurationMinutes: 45,
      goal,
      userLevel,
      equipments,
    });
  };

  let title = 'Plano Semanal Personalizado';

  switch (templateType) {
    case 'ppl':
      title = 'Divisão Push / Pull / Legs (PPL)';
      configureDay(1, 'Push (Peito, Ombros e Tríceps)', ['peito', 'ombros', 'triceps']);
      configureDay(2, 'Pull (Costas, Bíceps e Antebraço)', ['costas', 'biceps', 'antebraco']);
      configureDay(4, 'Legs (Pernas e Glúteos)', ['quadriceps', 'gluteos', 'abdomen']);
      configureDay(5, 'Push & Core', ['peito', 'triceps', 'core']);
      break;

    case 'upper_lower':
      title = 'Divisão Upper / Lower (Membros Sup. e Inf.)';
      configureDay(1, 'Upper (Peito, Costas e Ombros)', ['peito', 'costas', 'ombros']);
      configureDay(2, 'Lower (Pernas e Core)', ['quadriceps', 'posteriores', 'gluteos', 'abdomen']);
      configureDay(4, 'Upper Força', ['costas', 'peito', 'triceps'], 'forca');
      configureDay(5, 'Lower Isometria & Core', ['quadriceps', 'core'], 'skills');
      break;

    case 'fullbody':
      title = 'Full Body 3x por Semana';
      configureDay(1, 'Full Body A (Foco Força)', ['full_body', 'peito', 'costas'], 'forca');
      configureDay(3, 'Full Body B (Foco Hipertrofia)', ['full_body', 'quadriceps', 'ombros'], 'hipertrofia');
      configureDay(5, 'Full Body C (Foco Isometria)', ['full_body', 'core', 'skills'], 'skills');
      break;

    case 'abc':
      title = 'Divisão ABC Calistenia';
      configureDay(1, 'Treino A: Empurrar (Push)', ['peito', 'triceps', 'ombros']);
      configureDay(2, 'Treino B: Puxar (Pull)', ['costas', 'biceps']);
      configureDay(3, 'Treino C: Pernas & Abdômen', ['quadriceps', 'gluteos', 'abdomen']);
      break;

    case 'core_daily':
      title = 'Core & Habilidades Diárias';
      configureDay(1, 'Core & Push', ['abdomen', 'peito']);
      configureDay(2, 'Core & Pull', ['abdomen', 'costas']);
      configureDay(3, 'Core & Legs', ['abdomen', 'quadriceps']);
      configureDay(4, 'Skills & Isometria', ['skills', 'core']);
      configureDay(5, 'Full Body Queima', ['full_body', 'abdomen']);
      break;
  }

  return {
    id: `plan-${Date.now()}`,
    version: 1,
    title,
    userLevel,
    equipments,
    days: baseDays,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Cria o plano customizado com base no perfil respondido no Onboarding
 */
export function createCustomWeeklyPlanFromProfile(
  profile: UserOnboardingProfile
): WeeklyPlan {
  const actualLevel: ExerciseDifficulty =
    profile.level === 'Nunca treinei' ? 'Iniciante' : profile.level;

  const baseDays: WeeklyDayPlan[] = WEEK_DAYS_NAMES.map(d => ({
    dayOfWeek: d.dayOfWeek,
    dayName: d.dayName,
    shortName: d.shortName,
    isActive: false,
    name: 'Descanso Ativo',
    focuses: [],
    targetDurationMinutes: profile.durationMinutes,
    goal: profile.goal,
    blocks: [],
  }));

  const selectedDays = profile.daysSelected.length > 0 ? profile.daysSelected : [1, 3, 5];

  const defaultDistributions: Record<number, { name: string; focuses: BodyFocus[] }[]> = {
    1: [{ name: 'Full Body Geral', focuses: ['full_body', 'core'] }],
    2: [
      { name: 'Membros Superiores (Upper)', focuses: ['peito', 'costas', 'ombros'] },
      { name: 'Membros Inferiores & Core (Lower)', focuses: ['quadriceps', 'gluteos', 'core'] },
    ],
    3: [
      { name: 'Push (Empurrar)', focuses: ['peito', 'ombros', 'triceps'] },
      { name: 'Pull (Puxar)', focuses: ['costas', 'biceps'] },
      { name: 'Legs & Core', focuses: ['quadriceps', 'gluteos', 'core'] },
    ],
    4: [
      { name: 'Push (Peito e Tríceps)', focuses: ['peito', 'triceps', 'ombros'] },
      { name: 'Pull (Costas e Bíceps)', focuses: ['costas', 'biceps', 'antebraco'] },
      { name: 'Legs (Pernas e Glúteos)', focuses: ['quadriceps', 'gluteos', 'posteriores'] },
      { name: 'Upper & Core', focuses: ['peito', 'costas', 'core'] },
    ],
    5: [
      { name: 'Push Força', focuses: ['peito', 'triceps'] },
      { name: 'Pull Força', focuses: ['costas', 'biceps'] },
      { name: 'Legs Completo', focuses: ['quadriceps', 'gluteos', 'posteriores'] },
      { name: 'Ombros & Skills', focuses: ['ombros', 'skills'] },
      { name: 'Core & Mobilidade', focuses: ['core', 'mobilidade'] },
    ],
    6: [
      { name: 'Push A', focuses: ['peito', 'triceps'] },
      { name: 'Pull A', focuses: ['costas', 'biceps'] },
      { name: 'Legs A', focuses: ['quadriceps', 'gluteos'] },
      { name: 'Push B', focuses: ['ombros', 'triceps'] },
      { name: 'Pull B', focuses: ['costas', 'antebraco'] },
      { name: 'Legs B & Core', focuses: ['posteriores', 'core'] },
    ],
    7: [
      { name: 'Push', focuses: ['peito', 'triceps'] },
      { name: 'Pull', focuses: ['costas', 'biceps'] },
      { name: 'Legs', focuses: ['quadriceps', 'gluteos'] },
      { name: 'Skills & Isometria', focuses: ['skills', 'core'] },
      { name: 'Upper Hipertrofia', focuses: ['peito', 'costas'] },
      { name: 'Lower & Core', focuses: ['quadriceps', 'core'] },
      { name: 'Mobilidade Ativa', focuses: ['mobilidade'] },
    ],
  };

  const distList = defaultDistributions[selectedDays.length] || defaultDistributions[3];

  selectedDays.forEach((dayNum, index) => {
    const day = baseDays.find(d => d.dayOfWeek === dayNum);
    if (!day) return;

    day.isActive = true;
    day.targetDurationMinutes = profile.durationMinutes;
    day.goal = profile.goal;

    let dayFocuses: BodyFocus[] = [];
    let dayName = '';

    if (profile.focusMode === 'custom' && profile.dayFocusMap && profile.dayFocusMap[dayNum]) {
      dayFocuses = profile.dayFocusMap[dayNum];
      dayName = `Treino Personalizado (${dayFocuses.slice(0, 2).join(', ')})`;
    } else {
      const dist = distList[index % distList.length];
      dayFocuses = dist.focuses;
      dayName = dist.name;
    }

    day.name = dayName;
    day.focuses = dayFocuses;
    day.blocks = generateDayWorkout({
      focuses: dayFocuses,
      targetDurationMinutes: profile.durationMinutes,
      goal: profile.goal,
      userLevel: actualLevel,
      equipments: profile.equipments,
      limitations: profile.limitations,
    });
  });

  return {
    id: `plan-${Date.now()}`,
    version: 1,
    title: `Plano CalisteFlow • ${profile.goal.toUpperCase()}`,
    userLevel: actualLevel,
    equipments: profile.equipments,
    days: baseDays,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Converte blocos de treino gerados para o modelo Routine compatível com WorkoutPlayer
 */
export function convertBlocksToRoutine(
  title: string,
  description: string,
  category: ExerciseCategory,
  difficulty: ExerciseDifficulty,
  estimatedMinutes: number,
  blocks: WorkoutBlock[]
): Routine {
  const exercises: RoutineExercise[] = blocks.flatMap(b =>
    b.exercises.map(pe => ({
      exerciseId: pe.exerciseId,
      sets: pe.sets,
      targetReps: pe.targetReps,
      targetHoldSeconds: pe.targetHoldSeconds,
      restSeconds: pe.restSeconds,
      notes: pe.notes,
    }))
  );

  return {
    id: `smart-${Date.now()}`,
    title,
    description,
    category,
    difficulty,
    estimatedMinutes,
    exercises,
    isCustom: true,
    safetyNotes: 'Treino gerado pelo motor biomecânico do CalisteFlow. Respeite seus limites articulares e de fadiga.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Gerador de Treinos Personalizados (Fase 2 - Seção 3)
 * Considera: Nível, Objetivo, Tempo, Equipamentos, Histórico Recente e Músculos Fadigados
 */
export function generateSmartCustomWorkout(params: {
  goal: FitnessGoal;
  userLevel: ExerciseDifficulty;
  durationMinutes: 15 | 20 | 30 | 45 | 60;
  equipments: EquipmentType[];
  limitations?: JointLimitation[];
  recentHistory?: WorkoutSession[];
  preferences?: UserTrainingPreferences;
  customFocuses?: BodyFocus[];
}): { routine: Routine; blocks: WorkoutBlock[]; recentFatiguedMuscles: MuscleGroup[] } {
  const {
    goal,
    userLevel,
    durationMinutes,
    equipments,
    limitations = [],
    recentHistory = [],
    preferences,
    customFocuses,
  } = params;

  // 1. Detectar músculos fadigados nas últimas 48h
  const fortyEightHoursMs = 48 * 60 * 60 * 1000;
  const now = Date.now();
  const recentMusclesSet = new Set<MuscleGroup>();

  recentHistory.forEach(session => {
    const sessionTime = new Date(session.endTime || session.startTime).getTime();
    if (now - sessionTime <= fortyEightHoursMs && session.musclesWorked) {
      session.musclesWorked.forEach(m => recentMusclesSet.add(m));
    }
  });

  const recentFatiguedMuscles = Array.from(recentMusclesSet);

  // 2. Determinar focos musculares ideais
  let selectedFocuses: BodyFocus[] = [];

  if (customFocuses && customFocuses.length > 0) {
    selectedFocuses = customFocuses;
  } else if (goal === 'skills') {
    selectedFocuses = ['skills', 'core'];
  } else if (goal === 'mobilidade') {
    selectedFocuses = ['mobilidade'];
  } else {
    // Escolha inteligente de foco evitando músculos em recuperação
    const pushMuscles: MuscleGroup[] = ['peito', 'triceps', 'ombros'];
    const pullMuscles: MuscleGroup[] = ['costas', 'biceps', 'antebraco'];
    const legMuscles: MuscleGroup[] = ['quadriceps', 'posteriores', 'gluteos', 'panturrilhas'];

    const pushFatigued = pushMuscles.some(m => recentMusclesSet.has(m));
    const pullFatigued = pullMuscles.some(m => recentMusclesSet.has(m));
    const legsFatigued = legMuscles.some(m => recentMusclesSet.has(m));

    if (preferences?.focusStyle === 'superiores') {
      selectedFocuses = pushFatigued && !pullFatigued ? ['costas', 'biceps'] : ['peito', 'ombros', 'triceps'];
    } else if (preferences?.focusStyle === 'inferiores') {
      selectedFocuses = ['quadriceps', 'gluteos', 'posteriores'];
    } else if (preferences?.focusStyle === 'skills_isometria') {
      selectedFocuses = ['skills', 'core'];
    } else {
      // Distribuição equilibrada rotativa
      if (pushFatigued && !pullFatigued) {
        selectedFocuses = ['costas', 'biceps', 'core'];
      } else if (pullFatigued && !legsFatigued) {
        selectedFocuses = ['quadriceps', 'gluteos', 'panturrilhas'];
      } else if (legsFatigued && !pushFatigued) {
        selectedFocuses = ['peito', 'ombros', 'triceps'];
      } else {
        selectedFocuses = ['full_body'];
      }
    }
  }

  // 3. Mapear meta para categoria de rotina
  const categoryMap: Record<FitnessGoal, ExerciseCategory> = {
    forca: 'Push',
    hipertrofia: selectedFocuses.includes('costas') || selectedFocuses.includes('biceps') ? 'Pull' : 'Full Body',
    resistencia: 'Full Body',
    skills: 'Skill',
    condicionamento: 'Full Body',
    perda_gordura: 'Full Body',
    mobilidade: 'Full Body',
  };

  const goalTitles: Record<FitnessGoal, string> = {
    forca: 'Força & Tensão Mecânica',
    hipertrofia: 'Hipertrofia Funcional',
    resistencia: 'Resistência Muscular',
    skills: 'Prática de Skills Calistênicas',
    condicionamento: 'Condicionamento Metabólico',
    perda_gordura: 'Circuito Queima & Agilidade',
    mobilidade: 'Mobilidade & Saúde Articular',
  };

  // 4. Gerar blocos
  // Ajustar durationMinutes caso 15m (usa config de 20m com repetições concisas)
  const effectiveMinutes: 20 | 30 | 45 | 60 = durationMinutes === 15 ? 20 : durationMinutes;
  const blocks = generateDayWorkout({
    focuses: selectedFocuses,
    targetDurationMinutes: effectiveMinutes,
    goal,
    userLevel,
    equipments,
    limitations,
  });

  // Se preferência indicar sem aquecimento ou alongamento, filtrar
  let filteredBlocks = blocks;
  if (preferences?.includeWarmup === false) {
    filteredBlocks = filteredBlocks.filter(b => b.type !== 'warmup');
  }
  if (preferences?.includeStretching === false) {
    filteredBlocks = filteredBlocks.filter(b => b.type !== 'cooldown');
  }

  // 5. Converter para rotina
  const title = `Treino Inteligente • ${goalTitles[goal] || 'Calistenia'}`;
  const description = `Rotina de ${durationMinutes} min personalizada para nível ${userLevel}. Foco: ${selectedFocuses.map(f => FOCUS_LABELS[f]?.label || f).join(', ')}.`;

  const routine = convertBlocksToRoutine(
    title,
    description,
    categoryMap[goal] || 'Full Body',
    userLevel,
    durationMinutes,
    filteredBlocks
  );

  return { routine, blocks: filteredBlocks, recentFatiguedMuscles };
}
