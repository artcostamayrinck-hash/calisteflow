import type {
  PostureActivityRecord,
  PostureReminderConfig,
  PerceivedRecoveryRecord,
  MuscleRecoveryStatus,
} from '../types/biomechanics';
import type { WorkoutSession, MuscleGroup } from '../types';
import { getExerciseById } from '../data/exercisesData';
import { mirrorRawKeyToIDB } from './indexedDb';

const POSTURE_LOGS_KEY = 'calisteflow_posture_history_v1';
const POSTURE_REMINDER_KEY = 'calisteflow_posture_reminder_v1';
const PERCEIVED_RECOVERY_KEY = 'calisteflow_perceived_recovery_v1';

function persistBiomechanicsKey(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  localStorage.setItem(key, raw);
  mirrorRawKeyToIDB(key, raw);
}

export const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  'peito',
  'costas',
  'ombros',
  'triceps',
  'biceps',
  'abdomen',
  'lombar',
  'quadriceps',
  'posteriores',
  'gluteos',
  'panturrilhas',
  'antebraco',
];

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * HISTÓRICO DE PAUSAS POSTURAIS
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function getPostureLogs(): PostureActivityRecord[] {
  try {
    const raw = localStorage.getItem(POSTURE_LOGS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function savePostureLog(log: Omit<PostureActivityRecord, 'id' | 'completedAt'> & { perceivedReliefScore: number }): PostureActivityRecord {
  const records = getPostureLogs();
  const newRecord: PostureActivityRecord = {
    ...log,
    id: `posture_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    completedAt: new Date().toISOString(),
  };

  const updated = [newRecord, ...records].slice(0, 50); // manter últimos 50 registros
  try {
    persistBiomechanicsKey(POSTURE_LOGS_KEY, updated);
  } catch (err) {
    console.warn('[BiomechanicsStorage] Erro ao salvar log de postura:', err);
  }
  return newRecord;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * CONFIGURAÇÃO DE LEMBRETES DE MOVIMENTO
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function getPostureReminderSettings(): PostureReminderConfig {
  try {
    const raw = localStorage.getItem(POSTURE_REMINDER_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return {
    enabled: false,
    intervalMinutes: 60,
    soundEnabled: true,
  };
}

export function savePostureReminderSettings(config: PostureReminderConfig): void {
  try {
    persistBiomechanicsKey(POSTURE_REMINDER_KEY, config);
  } catch (err) {
    console.warn('[BiomechanicsStorage] Erro ao salvar configurações de lembrete:', err);
  }
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * REGISTRO DE PERCEPÇÃO SUBJETIVA DE RECUPERAÇÃO (PSR 1-10)
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function getLatestPerceivedRecovery(): PerceivedRecoveryRecord | null {
  try {
    const raw = localStorage.getItem(PERCEIVED_RECOVERY_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function savePerceivedRecovery(record: Omit<PerceivedRecoveryRecord, 'timestamp'>): PerceivedRecoveryRecord {
  const fullRecord: PerceivedRecoveryRecord = {
    ...record,
    timestamp: new Date().toISOString(),
  };
  try {
    persistBiomechanicsKey(PERCEIVED_RECOVERY_KEY, fullRecord);
  } catch (err) {
    console.warn('[BiomechanicsStorage] Erro ao salvar percepção de recuperação:', err);
  }
  return fullRecord;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MOTOR DE CÁLCULO DE RECUPERAÇÃO MUSCULAR EDUCATIVA
 * ─────────────────────────────────────────────────────────────────────────────
 * Analisa o histórico das últimas 72 horas para mapear fadiga e regeneração tecidual.
 */
export interface MuscularRecoveryReport {
  recoveryStatuses: MuscleRecoveryStatus[];
  recommendedFocus: string;
  recentlyTrainedMuscles: MuscleGroup[];
  readyMuscles: MuscleGroup[];
  ethicalNote: string;
}

export function calculateMuscularRecoveryReport(history: WorkoutSession[]): MuscularRecoveryReport {
  const now = Date.now();
  const SEVENTY_TWO_HOURS_MS = 72 * 60 * 60 * 1000;

  // Filtrar treinos válidos completados nas últimas 72 horas
  const recentSessions = (history || []).filter(session => {
    if (!session.startTime) return false;
    const sessionTime = new Date(session.startTime).getTime();
    return now - sessionTime <= SEVENTY_TWO_HOURS_MS;
  });

  // Mapear volume (séries estimadas) e timestamp mais recente por grupamento muscular
  const muscleLastTrainedMs: Record<MuscleGroup, number | null> = {
    peito: null,
    costas: null,
    ombros: null,
    triceps: null,
    biceps: null,
    abdomen: null,
    lombar: null,
    quadriceps: null,
    posteriores: null,
    gluteos: null,
    panturrilhas: null,
    antebraco: null,
  };

  const muscleVolumeLast72h: Record<MuscleGroup, number> = {
    peito: 0,
    costas: 0,
    ombros: 0,
    triceps: 0,
    biceps: 0,
    abdomen: 0,
    lombar: 0,
    quadriceps: 0,
    posteriores: 0,
    gluteos: 0,
    panturrilhas: 0,
    antebraco: 0,
  };

  for (const session of recentSessions) {
    const sessionTime = new Date(session.startTime).getTime();

    // Extrair exercícios
    const exercisesInSession = session.exercises || [];
    for (const exSession of exercisesInSession) {
      const exerciseData = getExerciseById(exSession.exerciseId);
      if (!exerciseData) continue;

      const setsCompleted = exSession.sets?.length || 3;

      // Agonistas (peso total de 1.0 por série)
      for (const m of exerciseData.primaryMuscles || []) {
        muscleVolumeLast72h[m] += setsCompleted;
        if (!muscleLastTrainedMs[m] || sessionTime > muscleLastTrainedMs[m]!) {
          muscleLastTrainedMs[m] = sessionTime;
        }
      }

      // Sinergistas (peso de 0.5 por série)
      for (const m of exerciseData.secondaryMuscles || []) {
        muscleVolumeLast72h[m] += Math.ceil(setsCompleted * 0.5);
        if (!muscleLastTrainedMs[m] || sessionTime > muscleLastTrainedMs[m]!) {
          muscleLastTrainedMs[m] = sessionTime;
        }
      }
    }
  }

  const recentlyTrainedMuscles: MuscleGroup[] = [];
  const readyMuscles: MuscleGroup[] = [];

  const recoveryStatuses: MuscleRecoveryStatus[] = ALL_MUSCLE_GROUPS.map(muscle => {
    const lastTrained = muscleLastTrainedMs[muscle];
    const volume = muscleVolumeLast72h[muscle];

    if (!lastTrained) {
      readyMuscles.push(muscle);
      return {
        muscleGroup: muscle,
        hoursSinceLastTrained: null,
        volumeTrainedLast72h: 0,
        recoveryStage: 'totalmente_recuperado',
        recommendedIntervalHours: 48,
        suggestion: 'Músculo descansado e apto para estímulos intensos ou novos recordes pessoais.',
      };
    }

    const hoursElapsed = Math.max(0, Math.round((now - lastTrained) / (1000 * 60 * 60)));

    if (hoursElapsed < 24) {
      recentlyTrainedMuscles.push(muscle);
      return {
        muscleGroup: muscle,
        hoursSinceLastTrained: hoursElapsed,
        volumeTrainedLast72h: volume,
        recoveryStage: 'fadiga_recente',
        recommendedIntervalHours: 48,
        suggestion: `Estímulo recente há ${hoursElapsed}h. Priorize sono, hidratação e evite sobrecarga direta pesada hoje.`,
      };
    }

    if (hoursElapsed < 48) {
      return {
        muscleGroup: muscle,
        hoursSinceLastTrained: hoursElapsed,
        volumeTrainedLast72h: volume,
        recoveryStage: 'restauracao_ativa',
        recommendedIntervalHours: 48,
        suggestion: `Em regeneração ativa (${hoursElapsed}h). Apto para mobilidade ou estímulos técnicos de baixa intensidade.`,
      };
    }

    readyMuscles.push(muscle);
    return {
      muscleGroup: muscle,
      hoursSinceLastTrained: hoursElapsed,
      volumeTrainedLast72h: volume,
      recoveryStage: 'totalmente_recuperado',
      recommendedIntervalHours: 48,
      suggestion: `Descanso adequado de ${hoursElapsed}h. Fibras regeneradas e pronto para treino de sobrecarga.`,
    };
  });

  // Geração da sugestão inteligente para o próximo treino
  let recommendedFocus = 'Equilíbrio Geral: Você pode treinar qualquer grupamento ou seguir seu planejamento regular.';

  const trainedUpperPush = recentlyTrainedMuscles.some(m => ['peito', 'triceps', 'ombros'].includes(m));
  const trainedUpperPull = recentlyTrainedMuscles.some(m => ['costas', 'biceps'].includes(m));
  const trainedLegs = recentlyTrainedMuscles.some(m => ['quadriceps', 'posteriores', 'gluteos'].includes(m));

  if (trainedUpperPush && !trainedUpperPull && !trainedLegs) {
    recommendedFocus = 'Foco Sugerido: Treino de Puxar (Costas e Bíceps) ou Membros Inferiores (Pernas). Seus músculos de empurrar ainda estão se regenerando.';
  } else if (trainedUpperPull && !trainedUpperPush && !trainedLegs) {
    recommendedFocus = 'Foco Sugerido: Treino de Empurrar (Peitoral, Ombros e Tríceps) ou Membros Inferiores (Pernas).';
  } else if ((trainedUpperPush || trainedUpperPull) && !trainedLegs) {
    recommendedFocus = 'Foco Sugerido: Treino de Pernas & Core ou Sessão de Mobilidade Articular. Seus membros superiores tiveram alta demanda recente.';
  } else if (trainedLegs && (!trainedUpperPush || !trainedUpperPull)) {
    recommendedFocus = 'Foco Sugerido: Treino de Membros Superiores (Push/Pull) ou Core Isométrico.';
  } else if (recentlyTrainedMuscles.length > 5) {
    recommendedFocus = 'Foco Sugerido: Dia de Recuperação Ativa (Pausas Posturais, Prehab ou Mobilidade Suave).';
  }

  const ethicalNote =
    'Observação: Os cálculos de recuperação baseiam-se em modelos cinemáticos de intervalos gerais (24h a 48h). A recuperação real depende de sono, nutrição, estresse e percepção de esforço individual. A ausência de dor muscular tardia (DOMS) não garante recuperação neuromuscular completa.';

  return {
    recoveryStatuses,
    recommendedFocus,
    recentlyTrainedMuscles,
    readyMuscles,
    ethicalNote,
  };
}

