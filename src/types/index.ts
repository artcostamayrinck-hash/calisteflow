export type MuscleGroup =
  | 'peito'
  | 'costas'
  | 'ombros'
  | 'triceps'
  | 'biceps'
  | 'abdomen'
  | 'lombar'
  | 'quadriceps'
  | 'posteriores'
  | 'gluteos'
  | 'panturrilhas'
  | 'antebraco';

export interface MuscleDefinition {
  id: MuscleGroup;
  name: string;
  category: 'superior' | 'tronco' | 'inferior';
  synonyms: string[];
  views: ('frontal' | 'posterior')[];
}

export type ExerciseDifficulty = 'Iniciante' | 'Intermediário' | 'Avançado' | 'Elite';

export type ExerciseCategory = 'Push' | 'Pull' | 'Legs' | 'Core' | 'Skill' | 'Full Body';

export type ExerciseType = 'reps' | 'isometric';

export interface ExercisePostureStep {
  step: number;
  title: string;
  description: string;
}

export interface ExerciseMistake {
  mistake: string;
  correction: string;
}

export interface ExerciseReviewer {
  name: string;
  cref: string;
  specialty: string;
  reviewDate: string;
  notes?: string;
}

export type MovementPattern =
  | 'empurrar-horizontal'
  | 'empurrar-vertical'
  | 'mergulhos'
  | 'puxar-vertical'
  | 'puxar-horizontal'
  | 'core-anterior'
  | 'core-lateral'
  | 'costas-baixa'
  | 'agachamento-pernas'
  | 'skills'
  | 'aquecimento'
  | 'alongamento';

export type ExerciseClassType = 'principal' | 'aquecimento' | 'alongamento' | 'skill';

export type ExercisePhase = 'aquecimento' | 'treino' | 'alongamento';

export interface ExerciseAdaptations {
  punho?: string[];
  ombro?: string[];
  cotovelo?: string[];
  joelho?: string[];
  lombar?: string[];
  tornozelo?: string[];
  quadril?: string[];
  'sem-equipamento'?: string[];
  'em-casa'?: string[];
  elastico?: string[];
  sobrepeso?: string[];
  [key: string]: string[] | undefined;
}

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  difficulty: ExerciseDifficulty;
  type: ExerciseType;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  defaultSets: number;
  defaultReps?: number;
  defaultHoldSeconds?: number;
  defaultRestSeconds: number;
  description: string;
  executionSteps: ExercisePostureStep[];
  commonMistakes: ExerciseMistake[];
  breathingTip: string;
  videoUrl?: string;
  videoThumbnail?: string;
  reviewedBy?: ExerciseReviewer | null;
  revisadoPor?: string | null;
  safetyCautions?: string[];
  padrao?: MovementPattern;
  fase: ExercisePhase;
  fasesSecundarias?: ExercisePhase[];
  equipamento?: EquipmentType[];
  tipoExercicio?: ExerciseClassType;
  estatico?: boolean;
  cadencia?: string;
  regressoes?: string[];
  progressoes?: string[];
  variacoes?: string[];
  adaptacoes?: ExerciseAdaptations;
  criterioAvanco?: string;
  sinonimos?: string[];
  animationType:
    | 'pushup'
    | 'pullup'
    | 'dip'
    | 'squat'
    | 'plank'
    | 'lsit'
    | 'pikepushup'
    | 'hollowbody'
    | 'muscleup'
    | 'handstand'
    | 'lunges'
    | 'australianpullup'
    | 'frontlever'
    | 'planche'
    | 'pistolsquat'
    | string;
}

/** Fase 7 I6: configuração do modo circuito (30 s esforço / 30 s descanso por padrão). */
export interface CircuitConfig {
  workSeconds: number;
  restSeconds: number;
  rounds: number;
}

export interface RoutineExercise {
  exerciseId: string;
  sets: number;
  targetReps?: number;
  targetHoldSeconds?: number;
  /** Fase 7 I4: faixa opcional de repetições (valor único continua válido). */
  repsMin?: number;
  repsMax?: number;
  /** Fase 7 I4: faixa opcional de segundos para isométricos. */
  secondsMin?: number;
  secondsMax?: number;
  restSeconds: number;
  notes?: string;
  /** Texto de alvo exibido quando o diretor define uma faixa (ex.: 10-15). */
  targetText?: string;
  /** Fase 7: etapa de aquecimento, sem recorde e fora do volume de treino. */
  isWarmup?: boolean;
}

export type RoutineTargetAudience =
  | 'geral'
  | 'iniciante_absoluto'
  | 'mulheres'
  | 'longevidade_40'
  | 'retorno_pausa'
  | 'casa_sem_equipamento';

export interface Routine {
  id: string;
  title: string;
  description: string;
  category: ExerciseCategory;
  difficulty: ExerciseDifficulty;
  estimatedMinutes: number;
  exercises: RoutineExercise[];
  /** Fase 7 I6: modo circuito opcional (esforço e descanso cronometrados, por voltas). */
  circuit?: CircuitConfig;
  targetAudience?: RoutineTargetAudience;
  safetyNotes?: string;
  isCustom?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkoutSetRecord {
  setNumber: number;
  completedReps?: number;
  completedSeconds?: number;
  weightKg?: number;
  /** Esforço percebido da série (1–10), opcional a partir do schema v3. */
  rpe?: number;
  /** Descanso real entre séries em segundos, opcional a partir do schema v3. */
  restSeconds?: number;
  completed: boolean;
}

export interface WorkoutExerciseRecord {
  exerciseId: string;
  exerciseName: string;
  /** Fase 7: contagem por lado visível no registro. */
  perSide?: boolean;
  /** Fase 7: aquecimento não entra como série de treino. */
  isWarmup?: boolean;
  sets: WorkoutSetRecord[];
  completed: boolean;
  /** Padrão motor congelado no dia (schema v3); derivado do nome antes disso. */
  pattern?: MovementPattern;
}

export interface WorkoutSession {
  id: string;
  routineId: string;
  routineTitle: string;
  /** Fase 7 I4: dia cuja rotina foi usada ao "treinar como outro dia"; ausente no fluxo normal. */
  sourceDay?: number;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  exercises: WorkoutExerciseRecord[];
  totalSetsCompleted: number;
  totalRepsCompleted: number;
  totalIsometricSeconds: number;
  perceivedEffort?: number; // 1 to 10
  userNotes?: string;
  musclesWorked: MuscleGroup[];
  jointPainFeedback?: ('nenhum' | 'punho' | 'ombro' | 'joelho' | 'lombar' | 'cotovelo')[];
  newPRs?: PersonalRecord[];
  /** Versão do esquema de dados que gravou a sessão (2 legado, 3 reforma). */
  schemaVersion?: 2 | 3;
  /** RPE percebido da sessão inteira (1–10), separado do esforço por série. */
  sessionRpe?: number;
  /** Cache descartável de leitura; nunca é fonte de verdade. */
  derived?: {
    volumeReps?: number;
    volumeSeconds?: number;
    workDensity?: number;
  };
}

export interface PersonalRecord {
  exerciseId: string;
  exerciseName: string;
  type: 'reps' | 'isometric_seconds';
  value: number;
  previousValue?: number;
  achievedAt: string;
  sessionId?: string;
}

export type AssessmentKind = 'strength' | 'mobility' | 'control';

/**
 * Avaliação registrada (schema v3). Protocolo fixo identifica a bateria e a
 * tabela de referência usada. `raw` guarda os valores crus medidos.
 */
export interface Assessment {
  id: string;
  date: string; // YYYY-MM-DD local
  kind: AssessmentKind;
  protocol: string;
  raw: Record<string, number>;
  /** Contexto do protocolo (ex.: sexo e idade para a tabela de mobilidade). */
  context?: { sex?: 'female' | 'male' | 'other'; age?: number };
  note?: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 3;
}

export interface BodyCircumferences {
  waist?: number;
  chest?: number;
  hip?: number;
  armL?: number;
  armR?: number;
  thighL?: number;
  thighR?: number;
  calfL?: number;
  calfR?: number;
}

/** Medida corporal informada manualmente. O app nunca estima composição. */
export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD local
  measuredAt: string; // ISO
  weightKg?: number;
  heightCm?: number;
  /** Só aceito quando o usuário informa o método medido. */
  bodyFatPct?: number;
  bodyFatMethod?: string;
  circumferencesCm?: BodyCircumferences;
  note?: string;
  source: 'manual';
  createdAt: string;
  updatedAt: string;
  schemaVersion: 3;
}

export type RecordEntryType = 'reps' | 'isometric_seconds' | 'reps_added_load';

/** Histórico de recordes, não apenas o PR atual. */
export interface RecordEntry {
  id: string;
  exerciseId: string;
  exerciseName: string;
  type: RecordEntryType;
  value: number;
  unit: 'reps' | 'seconds' | 'kg';
  loadKg?: number;
  achievedAt: string;
  sessionId?: string;
  source: 'session' | 'manual';
  createdAt: string;
  updatedAt: string;
  schemaVersion: 3;
}

/** Regiões de dor relatada no bem-estar. `nenhum` nunca é gravado. */
export type WellnessPainArea = 'punho' | 'ombro' | 'cotovelo' | 'joelho' | 'lombar' | 'tornozelo' | 'quadril';

/**
 * Registro diário de bem-estar (schema v3). Todo campo é opcional: ausência é
 * ausência, nunca vira "bem" nem "mal". `id` é estável por data para permitir
 * atualizar o mesmo dia sem duplicar.
 */
export interface WellnessLog {
  id: string;
  date: string; // YYYY-MM-DD local
  sleepHours?: number; // 0–24
  sleepQuality?: number; // 1 (ruim) a 5 (ótimo)
  fatigue?: number; // 1 (nenhuma) a 5 (extrema)
  soreness?: number; // 1 a 5 (dor muscular)
  recovery?: number; // 1 (péssima) a 5 (ótima)
  painAreas?: WellnessPainArea[];
  note?: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 3;
}

export type GoalKind = 'skill' | 'strength' | 'endurance' | 'body' | 'habit';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'abandoned';

/**
 * Critério objetivo de conclusão. Sempre avaliável por dados existentes;
 * nenhum percentual é inferido sem valor atual e baseline reais.
 */
export interface GoalCriteria {
  type: 'record' | 'assessment' | 'skill';
  /** type=record */
  exerciseId?: string;
  recordType?: RecordEntryType;
  /** type=assessment */
  assessmentKind?: AssessmentKind;
  protocol?: string;
  /** chave em Assessment.raw */
  metric?: string;
  /** type=skill */
  skillId?: string;
  comparator: 'gte' | 'lte';
  target: number;
  unit?: string;
}

/** Objetivo declarado pelo usuário (schema v3). Vários podem coexistir. */
export interface Goal {
  id: string;
  kind: GoalKind;
  title: string;
  target: number;
  baseline?: number;
  unit?: string;
  status: GoalStatus;
  criteria: GoalCriteria;
  /** Observação curta escrita pelo usuário. */
  note?: string;
  /** ISO real do momento em que foi concluída; ausente enquanto ativa. */
  achievedAt?: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: 3;
}

export interface StrengthAssessment {
  id: string;
  date: string;
  scores: {
    push: number; // 0 a 100
    pull: number;
    core: number;
    legs: number;
    dip: number;
  };
  rawValues: {
    pushups: number;
    pullups: number;
    plankSeconds: number;
    squats: number;
    dips: number;
  };
  overallScore: number;
  level: ExerciseDifficulty | 'Iniciante';
}

export type SkillStatus = 'locked' | 'in_progress' | 'mastered';

export interface SkillNode {
  id: string;
  title: string;
  level: string;
  description: string;
  exerciseId?: string;
  prerequisites: string[];
}

export interface WorkoutStats {
  totalWorkouts: number;
  totalMinutes: number;
  totalSets: number;
  currentStreakDays: number;
  lastWorkoutDate?: string;
}

export interface ActiveWorkoutBackup {
  routine: Routine;
  sourceDay?: number;
  exerciseIndex: number;
  setIndex: number;
  phase: 'exercise' | 'rest';
  totalElapsedSeconds: number;
  completedRecords: WorkoutExerciseRecord[];
  sessionStartTime: string;
  timestamp: number;
  restTargetTimestamp?: number | null;
  isometricSecondsLeft?: number;
  isWorkoutPaused?: boolean;
  currentWeightKg?: number;
  /** Fase 7 I6: estado salvo do modo circuito para retomar de onde parou. */
  circuit?: {
    round: number;
    exerciseIndex: number;
    phase: 'work' | 'rest';
    secondsLeft: number;
    paused: boolean;
    elapsedSeconds: number;
    records: WorkoutExerciseRecord[];
    sessionStartTime: string;
  };
}

export interface UserJourneyProgress {
  day1Completed: boolean;
  day3Completed: boolean;
  day7Completed: boolean;
  firstWorkoutDate?: string;
  dismissedMessages: string[];
}

// ================= WEEKLY PLANNER TYPES =================

export type BodyFocus =
  | MuscleGroup
  | 'full_body'
  | 'skills'
  | 'mobilidade'
  | 'core';

export type EquipmentType =
  | 'nenhum'
  | 'barra'
  | 'paralelas'
  | 'argolas'
  | 'elastico'
  | 'banco'
  | 'parede'
  | 'cadeira'
  | 'toalha';

export type FitnessGoal = 'forca' | 'hipertrofia' | 'resistencia' | 'skills' | 'perda_gordura' | 'condicionamento' | 'mobilidade';

export type JointLimitation = 'punho' | 'ombro' | 'joelho' | 'lombar';

export interface UserTrainingPreferences {
  focusStyle?: 'equilibrado' | 'superiores' | 'inferiores' | 'skills_isometria';
  preferredRestSeconds?: number;
  includeWarmup?: boolean;
  includeStretching?: boolean;
}

/** Fase 7 I4: lembrete local, desligado por padrão. */
export interface ReminderSettings {
  enabled: boolean;
  time: string; // HH:MM local
  days: number[]; // 0-6
  notifyEmptyDay: boolean;
}

export interface UserOnboardingProfile {
  goal: FitnessGoal;
  secondaryGoals?: FitnessGoal[];
  level: ExerciseDifficulty | 'Nunca treinei';
  pushupsCount?: number;
  pullupsCount?: number;
  equipments: EquipmentType[];
  daysSelected: number[]; // 0-6
  durationMinutes: 15 | 20 | 30 | 45 | 60;
  focusMode: 'auto' | 'custom';
  dayFocusMap?: Record<number, BodyFocus[]>;
  limitations: JointLimitation[];
  preferences?: UserTrainingPreferences;
  completedAt?: string;
  updatedAt?: string;
}

export interface AdaptiveProgressionSuggestion {
  id: string;
  fromExerciseId: string;
  fromExerciseName: string;
  toExerciseId: string;
  toExerciseName: string;
  reason: string;
  metric: string; // Ex: "12 reps x 3 sessões (RPE moderado)"
  suggestedAt: string;
  accepted?: boolean;
  dismissed?: boolean;
}

export type DiaryFeeling = 'otimo' | 'bom' | 'moderado' | 'cansado' | 'desconforto';

export interface TrainingDiaryEntry {
  id: string;
  date: string; // ISO YYYY-MM-DD ou ISO timestamp
  workoutSessionId?: string;
  workoutTitle?: string;
  /** Opcional: so existe quando o usuario escolheu uma sensacao. */
  feeling?: DiaryFeeling;
  observations: string;
  difficulties?: string;
  improvements?: string;
  personalGoals?: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkoutBlockType = 'warmup' | 'main' | 'isometric_core' | 'cooldown';

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  targetReps?: number;
  targetHoldSeconds?: number;
  restSeconds: number;
  notes?: string;
  weightKg?: number;
  locked?: boolean;
}

export interface WorkoutBlock {
  id: string;
  title: string;
  type: WorkoutBlockType;
  exercises: PlannedExercise[];
}

export interface WeeklyDayPlan {
  dayOfWeek: number; // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  /** Fase 7: vínculo declarado com a rotina; sem cópia de exercícios. */
  routineId?: string;
  /** Estado explícito do dia: treino, descanso ou nenhuma rotina atribuída. */
  state?: 'routine' | 'rest' | 'none';
  dayName: string;
  shortName: string;
  isActive: boolean; // Treino ativo ou descanso
  name: string; // Ex: "Push Intenso", "Pernas & Core"
  focuses: BodyFocus[];
  targetDurationMinutes: 15 | 20 | 30 | 45 | 60;
  goal: FitnessGoal;
  blocks: WorkoutBlock[];
  isCustomized?: boolean;
}

export interface WeeklyPlan {
  id: string;
  version: number;
  title: string;
  userLevel: ExerciseDifficulty;
  equipments: EquipmentType[];
  days: WeeklyDayPlan[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanValidationNotice {
  id: string;
  type: 'warning' | 'info' | 'error';
  message: string;
  affectedDays?: number[];
  affectedMuscles?: MuscleGroup[];
}

declare global {
  const __APP_VERSION__: string;
  const __BUILD_TIMESTAMP__: string;
}



