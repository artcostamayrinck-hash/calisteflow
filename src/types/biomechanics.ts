import type { MuscleGroup, ExerciseDifficulty } from './index';

export type BodyRegion = 'superior' | 'tronco' | 'inferior';

export interface AnatomicalMuscle {
  id: string;
  name: string;
  latinName: string;
  group: MuscleGroup;
  region: BodyRegion;
  location: string;
  origin: string;
  insertion: string;
  primaryAction: string;
  secondaryAction?: string;
  jointMovements: string[];
  agonistExerciseIds: string[];
  synergistExerciseIds: string[];
  stabilizerExerciseIds: string[];
  views: ('frontal' | 'posterior')[];
}

export interface ArticularMovementJointDetail {
  joint: string;
  actionDescription: string;
  calisthenicsExample: string;
  romDegrees?: string;
}

export interface ArticularMovement {
  id: string;
  name: string;
  latinTerm: string;
  description: string;
  planeAndAxis: string;
  oppositeMovementId?: string;
  joints: ArticularMovementJointDetail[];
  calisthenicsHighlights: string[];
}

export interface PostureRoutineStep {
  stepNumber: number;
  title: string;
  durationSeconds: number;
  instructions: string;
  biomechanicalCue: string;
  targetJoint: string;
}

export interface PostureRoutine {
  id: string;
  title: string;
  targetArea: string;
  targetJoints: string[];
  estimatedMinutes: number;
  description: string;
  routineType: 'descompressao' | 'mobilidade' | 'alinhamento' | 'pausa_ativa';
  steps: PostureRoutineStep[];
  breathingGuideline: string;
  ethicalDisclaimer: string;
}

export interface PostureActivityRecord {
  id: string;
  routineId: string;
  routineTitle: string;
  completedAt: string;
  durationSeconds: number;
  perceivedReliefScore: number; // 1 to 5
}

export interface PostureReminderConfig {
  enabled: boolean;
  intervalMinutes: number; // e.g. 45, 60, 90, 120
  lastNotifiedAt?: string;
  soundEnabled: boolean;
}

export interface PrehabStep {
  stepNumber: number;
  title: string;
  durationSeconds?: number;
  targetReps?: number;
  instructions: string;
  safetyCaution: string;
  jointFocus: string;
}

export interface PrehabRoutine {
  id: string;
  title: string;
  joint: 'punho' | 'cotovelo' | 'ombro' | 'quadril' | 'joelho' | 'tornozelo';
  targetMovementPatterns: string[];
  suggestedForExercisePatterns: string[];
  durationMinutes: number;
  description: string;
  steps: PrehabStep[];
  ethicalNote: string;
}

export type MobilityGoal = 'mobilidade_ativa' | 'controle_articular_cars' | 'alongamento_dinamico' | 'descompressao';

export interface MobilityExerciseItem {
  id: string;
  name: string;
  joint: 'ombros' | 'coluna' | 'quadril' | 'joelhos' | 'tornozelos' | 'punhos';
  region: BodyRegion;
  goal: MobilityGoal;
  difficulty: ExerciseDifficulty;
  durationCategory: 'rapido' | 'medio' | 'completo';
  prescribedDose: string;
  description: string;
  instructions: string[];
  biomechanicalCue: string;
  contraindications: string[];
  animationType: string;
  relatedExerciseIds?: string[];
}

export type MuscleRecoveryStage = 'fadiga_recente' | 'restauracao_ativa' | 'totalmente_recuperado';

export interface MuscleRecoveryStatus {
  muscleGroup: MuscleGroup;
  hoursSinceLastTrained: number | null;
  volumeTrainedLast72h: number; // sets sum
  recoveryStage: MuscleRecoveryStage;
  recommendedIntervalHours: number;
  suggestion: string;
}

export interface PerceivedRecoveryRecord {
  timestamp: string;
  overallScore: number; // 1-10
  sleepQuality?: 'baixo' | 'moderado' | 'otimo';
  sorenessLevel?: 'nenhuma' | 'leve' | 'moderada' | 'alta';
  notes?: string;
}

export type BiomechanicsHubTab =
  | 'muscle_map'
  | 'articular_movements'
  | 'posture_breaks'
  | 'prehab'
  | 'mobility_library'
  | 'recovery';
