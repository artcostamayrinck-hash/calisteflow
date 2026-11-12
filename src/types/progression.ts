import type { ExerciseDifficulty, FitnessGoal, MuscleGroup } from './index';

// ==========================================
// 1. PROGRESSÃO TÉCNICA (HABILIDADES)
// ==========================================

export type SkillCategory =
  | 'flexoes'
  | 'barras'
  | 'paralelas'
  | 'core'
  | 'equilibrio'
  | 'forca'
  | 'estaticos'
  | 'explosivos';

export interface TechnicalPrerequisite {
  skillId?: string;
  name: string;
  benchmarkText: string;
  exerciseId?: string;
  requiredValue?: string;
}

export interface TechnicalProgressionStep {
  id: string;
  stepNumber: number;
  title: string;
  targetMetric: string; // Ex: "3 séries de 20s" ou "5 repetições controladas"
  exerciseId?: string;
  description: string;
  technicalCue?: string;
}

export interface AuxiliaryExerciseRef {
  exerciseId: string;
  title: string;
  purpose: string;
  recommendedVolume: string; // Ex: "3 séries de 8-12 reps"
}

export interface CommonMistakeRef {
  mistake: string;
  correction: string;
}

export interface TechnicalSkill {
  id: string;
  name: string;
  category: SkillCategory;
  difficulty: ExerciseDifficulty;
  description: string;
  exerciseId: string;
  prerequisites: TechnicalPrerequisite[];
  progressionSteps: TechnicalProgressionStep[];
  auxiliaryExercises: AuxiliaryExerciseRef[];
  evolutionCriteria: string;
  commonMistakes: CommonMistakeRef[];
  levelStage?: 'Fundamento' | 'Intermediário' | 'Avançado' | 'Master';
  tier?: 1 | 2 | 3 | 4;
  icon?: string;
}

export type SkillProficiencyStatus = 'em_desenvolvimento' | 'dominado' | 'planejado';

export interface UserSkillProgress {
  skillId: string;
  status: SkillProficiencyStatus;
  currentStepIndex: number;
  startedAt?: string;
  masteredAt?: string;
  notes?: string;
  lastTrainedAt?: string;
}

// Backwards-compatible aliases for legacy imports
export type SkillNode = TechnicalSkill;
export type SkillPrerequisite = TechnicalPrerequisite;
export type SkillProgressionStep = TechnicalProgressionStep;
export type SkillMasteryStatus = SkillProficiencyStatus | 'locked' | 'in_progress' | 'mastered';

// ==========================================
// 2. PROGRAMAS DE TREINAMENTO ESTRUTURADOS
// ==========================================

export interface ProgramExercisePrescription {
  exerciseId: string;
  sets: number;
  repsOrHold: string;
  restSeconds: number;
  notes?: string;
}

export interface ProgramSession {
  id: string;
  sessionNumber: number;
  dayLabel: string;
  title: string;
  focus: string;
  estimatedMinutes: number;
  exercises: ProgramExercisePrescription[];
}

export interface ProgramWeek {
  weekNumber: number;
  theme: string;
  weeklyGoals: string[];
  sessions: ProgramSession[];
}

export interface StructuredProgram {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: 'iniciante' | 'forca' | 'resistencia' | 'skill' | 'mobilidade';
  recommendedLevel: ExerciseDifficulty;
  durationWeeks: number;
  sessionsPerWeek: number;
  targetGoal: FitnessGoal;
  presentation: string;
  objective: string;
  completionCriteria: string[];
  bannerGradient?: string;
  icon?: string;
  weeks: ProgramWeek[];
}

export type ProgramEnrollmentStatus = 'active' | 'paused' | 'completed' | 'abandoned';

export interface UserProgramEnrollment {
  programId: string;
  status: ProgramEnrollmentStatus;
  enrolledAt: string;
  pausedAt?: string;
  completedAt?: string;
  currentWeek: number;
  completedSessionIds: string[];
  sessionLogs: {
    sessionId: string;
    completedAt: string;
    workoutSessionId?: string;
  }[];
}

// ==========================================
// 3. OBJETIVOS REAIS DE TREINAMENTO
// ==========================================

export type GoalCategory = 'repeticoes' | 'tempo_isometria' | 'habilidade' | 'frequencia';

export interface TrainingGoal {
  id: string;
  title: string;
  description: string;
  category: GoalCategory;
  targetValue: number;
  currentValue: number;
  unit: string; // 'reps' | 'seg' | 'dias' | 'etapas'
  targetDate?: string;
  exerciseId?: string;
  skillId?: string;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
  notes?: string;
}

// ==========================================
// 4. PERFIL DE DESEMPENHO ATLÉTICO
// ==========================================

export interface PerformanceProfile {
  totalWorkouts: number;
  totalTrainingMinutes: number;
  totalSetsCompleted: number;
  totalRepsCompleted: number;
  totalPrsRecorded: number;
  weeklyConsistencyPct: number;
  activeGoalsCount: number;
  completedGoalsCount: number;
  masteredSkillsCount: number;
  totalSkillsCount: number;
  enrolledProgramTitle?: string;
}

// ==========================================
// 5. RELATÓRIOS DE DESEMPENHO FÍSICO
// ==========================================

export interface PerformanceReport {
  periodType: 'weekly' | 'monthly';
  startDate: string;
  endDate: string;
  completedWorkoutsCount: number;
  totalTrainingMinutes: number;
  targetFrequencyDays: number;
  adherencePercentage: number;
  prsBrokenCount: number;
  prsList: { exerciseName: string; valueText: string; date: string }[];
  technicalStepsAdvanced: number;
  programsSessionsCompleted: number;
  muscleVolumeSummary: Record<MuscleGroup, number>; // Séries por grupo muscular
  analyticalSummary: string;
}
