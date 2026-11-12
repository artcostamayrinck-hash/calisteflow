import type { WorkoutStats, WorkoutSession, PersonalRecord, MuscleGroup, WeeklyPlan } from '../types';
import type {
  UserSkillProgress,
  SkillProficiencyStatus,
  UserProgramEnrollment,
  TrainingGoal,
  PerformanceProfile,
  PerformanceReport,
} from '../types/progression';
import { SKILL_TREE_NODES } from '../data/skillsData';
import { STRUCTURED_PROGRAMS } from '../data/programsData';
import { INITIAL_TRAINING_GOALS } from '../data/trainingGoalsData';
import { getExerciseById } from '../data/exercisesData';
import { mirrorRawKeyToIDB } from './indexedDb';

const STORAGE_KEYS = {
  SKILLS_PROGRESS: 'calistheflow_skills_progress_v2',
  PROGRAMS_ENROLLMENTS: 'calistheflow_programs_enrollments_v1',
  TRAINING_GOALS: 'calistheflow_training_goals_v1',
};

function persistProgressionKey(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  localStorage.setItem(key, raw);
  mirrorRawKeyToIDB(key, raw);
}

// ==========================================
// 1. PROGRESSÃO TÉCNICA DE HABILIDADES
// ==========================================

export const getSkillProgressMap = (): Record<string, UserSkillProgress> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SKILLS_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    
    // Migração de status de jogos antigos ('locked' -> 'planejado', 'in_progress' -> 'em_desenvolvimento', 'mastered' -> 'dominado')
    const migrated: Record<string, UserSkillProgress> = {};
    for (const [id, item] of Object.entries(parsed as Record<string, any>)) {
      let status: SkillProficiencyStatus = 'em_desenvolvimento';
      if (item.status === 'mastered' || item.status === 'dominado') {
        status = 'dominado';
      } else if (item.status === 'locked' || item.status === 'planejado') {
        status = 'planejado';
      }
      migrated[id] = {
        skillId: id,
        status,
        currentStepIndex: item.currentStepIndex || 0,
        startedAt: item.startedAt,
        masteredAt: item.masteredAt,
        notes: item.notes,
        lastTrainedAt: item.lastTrainedAt,
      };
    }
    return migrated;
  } catch {
    return {};
  }
};

export const saveSkillProgress = (
  skillId: string,
  status: SkillProficiencyStatus,
  currentStepIndex: number = 0,
  notes?: string
): Record<string, UserSkillProgress> => {
  try {
    const current = getSkillProgressMap();
    const existing = current[skillId];

    const updated: UserSkillProgress = {
      skillId,
      status,
      currentStepIndex,
      startedAt: existing?.startedAt || (status !== 'planejado' ? new Date().toISOString() : undefined),
      masteredAt: status === 'dominado' ? existing?.masteredAt || new Date().toISOString() : undefined,
      notes: notes !== undefined ? notes : existing?.notes,
      lastTrainedAt: new Date().toISOString(),
    };

    current[skillId] = updated;
    persistProgressionKey(STORAGE_KEYS.SKILLS_PROGRESS, current);
    return current;
  } catch (err) {
    console.warn('[ProgressionStorage] Erro ao salvar progresso técnico:', err);
    return getSkillProgressMap();
  }
};

// ==========================================
// 2. PROGRAMAS ESTRUTURADOS DE TREINAMENTO
// ==========================================

export const getProgramEnrollments = (): UserProgramEnrollment[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRAMS_ENROLLMENTS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

export const getActiveProgram = (): UserProgramEnrollment | null => {
  const enrollments = getProgramEnrollments();
  return enrollments.find(e => e.status === 'active') || null;
};

export const enrollInProgram = (programId: string): UserProgramEnrollment => {
  const enrollments = getProgramEnrollments();
  // Pausa programas ativos anteriores
  const updated = enrollments.map(e => (e.status === 'active' ? { ...e, status: 'paused' as const } : e));

  const existingIndex = updated.findIndex(e => e.programId === programId);
  const newEnrollment: UserProgramEnrollment = {
    programId,
    status: 'active',
    enrolledAt: new Date().toISOString(),
    currentWeek: 1,
    completedSessionIds: [],
    sessionLogs: [],
  };

  if (existingIndex >= 0) {
    updated[existingIndex] = {
      ...updated[existingIndex],
      status: 'active',
      pausedAt: undefined,
    };
  } else {
    updated.push(newEnrollment);
  }

  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, updated);
  return existingIndex >= 0 ? updated[existingIndex] : newEnrollment;
};

export const completeProgramSession = (
  programId: string,
  sessionId: string,
  workoutSessionId?: string
): UserProgramEnrollment | null => {
  const enrollments = getProgramEnrollments();
  const index = enrollments.findIndex(e => e.programId === programId);
  if (index < 0) return null;

  const current = enrollments[index];
  const program = STRUCTURED_PROGRAMS.find(p => p.id === programId);
  if (!program) return current;

  const completedSessionIds = Array.from(new Set([...current.completedSessionIds, sessionId]));
  const sessionLogs = [
    ...current.sessionLogs,
    {
      sessionId,
      completedAt: new Date().toISOString(),
      workoutSessionId,
    },
  ];

  // Cálculo da semana atual
  const allSessionsCount = program.weeks.flatMap(w => w.sessions).length;
  const isCompleted = completedSessionIds.length >= allSessionsCount;

  const totalSessionsCompleted = completedSessionIds.length;
  const calculatedWeek = Math.min(
    program.durationWeeks,
    Math.floor(totalSessionsCompleted / program.sessionsPerWeek) + 1
  );

  const updatedEnrollment: UserProgramEnrollment = {
    ...current,
    completedSessionIds,
    sessionLogs,
    currentWeek: isCompleted ? program.durationWeeks : calculatedWeek,
    status: isCompleted ? 'completed' : 'active',
    completedAt: isCompleted ? new Date().toISOString() : undefined,
  };

  enrollments[index] = updatedEnrollment;
  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, enrollments);
  return updatedEnrollment;
};

export const pauseProgram = (programId: string): void => {
  const enrollments = getProgramEnrollments().map(e =>
    e.programId === programId ? { ...e, status: 'paused' as const, pausedAt: new Date().toISOString() } : e
  );
  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, enrollments);
};

export const resumeProgram = (programId: string): void => {
  const enrollments = getProgramEnrollments().map(e =>
    e.programId === programId ? { ...e, status: 'active' as const, pausedAt: undefined } : e
  );
  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, enrollments);
};

export const abandonProgram = (programId: string): void => {
  const enrollments = getProgramEnrollments().map(e =>
    e.programId === programId ? { ...e, status: 'abandoned' as const } : e
  );
  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, enrollments);
};

export const restartProgram = (programId: string): UserProgramEnrollment => {
  const enrollments = getProgramEnrollments().filter(e => e.programId !== programId);
  const newEnrollment: UserProgramEnrollment = {
    programId,
    status: 'active',
    enrolledAt: new Date().toISOString(),
    currentWeek: 1,
    completedSessionIds: [],
    sessionLogs: [],
  };
  enrollments.push(newEnrollment);
  persistProgressionKey(STORAGE_KEYS.PROGRAMS_ENROLLMENTS, enrollments);
  return newEnrollment;
};

// ==========================================
// 3. OBJETIVOS REAIS DE TREINAMENTO
// ==========================================

export const getTrainingGoals = (): TrainingGoal[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRAINING_GOALS);
    if (!raw) {
      // Inicializar com metas canônicas de calistenia se vazio
      localStorage.setItem(STORAGE_KEYS.TRAINING_GOALS, JSON.stringify(INITIAL_TRAINING_GOALS));
      return INITIAL_TRAINING_GOALS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_TRAINING_GOALS;
  }
};

export const saveTrainingGoal = (goal: Omit<TrainingGoal, 'id' | 'createdAt'> & { id?: string }): TrainingGoal => {
  const goals = getTrainingGoals();
  const isUpdate = Boolean(goal.id && goals.some(g => g.id === goal.id));

  let finalGoal: TrainingGoal;
  if (isUpdate) {
    finalGoal = {
      ...goals.find(g => g.id === goal.id)!,
      ...goal,
    };
    const updated = goals.map(g => (g.id === finalGoal.id ? finalGoal : g));
    persistProgressionKey(STORAGE_KEYS.TRAINING_GOALS, updated);
  } else {
    finalGoal = {
      ...goal,
      id: `goal_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
      completed: goal.completed || false,
    };
    const updated = [finalGoal, ...goals];
    persistProgressionKey(STORAGE_KEYS.TRAINING_GOALS, updated);
  }

  return finalGoal;
};

export const updateTrainingGoalProgress = (goalId: string, newValue: number): TrainingGoal | null => {
  const goals = getTrainingGoals();
  const index = goals.findIndex(g => g.id === goalId);
  if (index < 0) return null;

  const current = goals[index];
  const completed = newValue >= current.targetValue;
  const updated: TrainingGoal = {
    ...current,
    currentValue: newValue,
    completed,
    completedAt: completed ? (current.completedAt || new Date().toISOString()) : undefined,
  };

  goals[index] = updated;
  persistProgressionKey(STORAGE_KEYS.TRAINING_GOALS, goals);
  return updated;
};

export const toggleTrainingGoalCompleted = (goalId: string): TrainingGoal | null => {
  const goals = getTrainingGoals();
  const index = goals.findIndex(g => g.id === goalId);
  if (index < 0) return null;

  const current = goals[index];
  const nextCompleted = !current.completed;
  const updated: TrainingGoal = {
    ...current,
    completed: nextCompleted,
    completedAt: nextCompleted ? new Date().toISOString() : undefined,
  };

  goals[index] = updated;
  persistProgressionKey(STORAGE_KEYS.TRAINING_GOALS, goals);
  return updated;
};

export const deleteTrainingGoal = (goalId: string): void => {
  const goals = getTrainingGoals().filter(g => g.id !== goalId);
  persistProgressionKey(STORAGE_KEYS.TRAINING_GOALS, goals);
};

// ==========================================
// 4. PERFIL DE DESEMPENHO ATLÉTICO
// ==========================================

export const calculatePerformanceProfile = (
  history: WorkoutSession[],
  stats: WorkoutStats,
  prs: Record<string, PersonalRecord>
): PerformanceProfile => {
  const goals = getTrainingGoals();
  const activeProgram = getActiveProgram();
  const activeProgramData = activeProgram ? STRUCTURED_PROGRAMS.find(p => p.id === activeProgram.programId) : null;
  const skillsProgress = getSkillProgressMap();

  let totalSets = 0;
  let totalReps = 0;

  for (const session of history) {
    for (const ex of session.exercises || []) {
      totalSets += ex.sets?.length || 0;
      for (const set of ex.sets || []) {
        totalReps += set.completedReps || 0;
      }
    }
  }

  const activeGoals = goals.filter(g => !g.completed);
  const completedGoals = goals.filter(g => g.completed);
  const masteredSkills = Object.values(skillsProgress).filter(s => s.status === 'dominado');

  const consistencyPct = stats.currentStreakDays > 0
    ? Math.min(100, stats.currentStreakDays * 20)
    : stats.totalWorkouts > 0 ? 80 : 0;

  return {
    totalWorkouts: stats.totalWorkouts || history.length,
    totalTrainingMinutes: stats.totalMinutes || 0,
    totalSetsCompleted: totalSets,
    totalRepsCompleted: totalReps,
    totalPrsRecorded: Object.keys(prs).length,
    weeklyConsistencyPct: consistencyPct,
    activeGoalsCount: activeGoals.length,
    completedGoalsCount: completedGoals.length,
    masteredSkillsCount: masteredSkills.length,
    totalSkillsCount: SKILL_TREE_NODES.length,
    enrolledProgramTitle: activeProgramData?.title,
  };
};

// ==========================================
// 5. RELATÓRIOS DE DESEMPENHO FÍSICO
// ==========================================

export const generatePerformanceReport = (
  periodType: 'weekly' | 'monthly',
  history: WorkoutSession[],
  prs: Record<string, PersonalRecord>,
  weeklyPlan?: WeeklyPlan
): PerformanceReport => {
  const days = periodType === 'weekly' ? 7 : 30;
  const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
  const startDate = new Date(cutoffTime).toISOString();
  const endDate = new Date().toISOString();

  const periodSessions = history.filter(s => {
    if (!s.startTime) return false;
    return new Date(s.startTime).getTime() >= cutoffTime;
  });

  const completedCount = periodSessions.length;
  const totalMinutes = periodSessions.reduce((acc, s) => acc + Math.round((s.durationSeconds || 0) / 60), 0);

  const activeDaysCount = weeklyPlan?.days ? weeklyPlan.days.filter(d => d.isActive).length : 3;
  const targetPerWeek = activeDaysCount > 0 ? activeDaysCount : 3;
  const targetDays = periodType === 'weekly' ? targetPerWeek : targetPerWeek * 4;

  const adherencePct = targetDays > 0 ? Math.min(100, Math.round((completedCount / targetDays) * 100)) : 100;

  // PRs obtidos no período
  const prsList: { exerciseName: string; valueText: string; date: string }[] = [];
  for (const [id, pr] of Object.entries(prs)) {
    if (pr.achievedAt && new Date(pr.achievedAt).getTime() >= cutoffTime) {
      prsList.push({
        exerciseName: pr.exerciseName || id,
        valueText:
          pr.type === 'weight_kg'
            ? `${pr.value} kg`
            : pr.type === 'reps'
            ? `${pr.value} repetições`
            : `${pr.value}s sustentação`,
        date: pr.achievedAt,
      });
    }
  }

  // Volume de séries por grupamento muscular
  const muscleVolume: Record<MuscleGroup, number> = {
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

  for (const session of periodSessions) {
    for (const exSession of session.exercises || []) {
      const exData = getExerciseById(exSession.exerciseId);
      if (!exData || exData.fase === 'aquecimento' || exData.fase === 'alongamento') continue;
      const setsCount = exSession.sets?.length || 3;
      for (const m of exData.primaryMuscles || []) {
        muscleVolume[m] = (muscleVolume[m] || 0) + setsCount;
      }
      for (const m of exData.secondaryMuscles || []) {
        muscleVolume[m] = (muscleVolume[m] || 0) + Math.ceil(setsCount * 0.5);
      }
    }
  }

  const enrollments = getProgramEnrollments();
  const programSessionsCount = enrollments.reduce((acc, e) => {
    const recent = e.sessionLogs.filter(l => new Date(l.completedAt).getTime() >= cutoffTime);
    return acc + recent.length;
  }, 0);

  let summary = `Consistência de ${adherencePct}% com ${completedCount} sessões completadas no período.`;
  if (prsList.length > 0) {
    summary += ` ${prsList.length} novos recordes pessoais documentados.`;
  }
  if (completedCount >= targetDays) {
    summary += ' Meta de frequência atlética cumprida com sucesso.';
  } else {
    summary += ' Oportunidade de ajuste de consistência no próximo ciclo.';
  }

  return {
    periodType,
    startDate,
    endDate,
    completedWorkoutsCount: completedCount,
    totalTrainingMinutes: totalMinutes,
    targetFrequencyDays: targetDays,
    adherencePercentage: adherencePct,
    prsBrokenCount: prsList.length,
    prsList,
    technicalStepsAdvanced: 0,
    programsSessionsCompleted: programSessionsCount,
    muscleVolumeSummary: muscleVolume,
    analyticalSummary: summary,
  };
};
