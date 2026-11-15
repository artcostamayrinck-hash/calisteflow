import type {
  Routine,
  WorkoutSession,
  WorkoutStats,
  WeeklyPlan,
  WeeklyDayPlan,
  RoutineExercise,
  UserOnboardingProfile,
  ActiveWorkoutBackup,
  UserJourneyProgress,
  PersonalRecord,
  StrengthAssessment,
  SkillStatus,
  AdaptiveProgressionSuggestion,
} from '../types';
import type { AvatarSettings } from '../components/visuals/figure/types';
import type { AppSettings } from './appSettings';
import {
  getAppSettings,
  saveAppSettings,
  getAvatarSettings,
  saveAvatarSettings,
  applyThemeAndOutdoorClasses,
} from './appSettings';
import type { DashboardModuleConfig } from './dashboardConfig';
import { getDashboardConfig, saveDashboardConfig } from './dashboardConfig';
import { DEFAULT_ROUTINES } from '../data/routinesData';
import { EXERCISES_DATABASE, getExerciseById } from '../data/exercisesData';
import { createPresetWeeklyPlan } from './workoutGenerator';
import { idbStorage, mirrorRawKeyToIDB, removeMirroredKeyFromIDB } from './indexedDb';

const STORAGE_KEYS = {
  ROUTINES: 'calistheflow_routines_v1',
  HISTORY: 'calistheflow_history_v1',
  SETTINGS: 'calistheflow_settings_v1',
  WEEKLY_PLAN: 'calistheflow_weekly_plan_v1',
  USER_PROFILE: 'calistheflow_user_profile_v1',
  ONBOARDING_DRAFT: 'calistheflow_onboarding_draft_v1',
  ACTIVE_WORKOUT_BACKUP: 'calistheflow_active_workout_backup_v1',
  JOURNEY_PROGRESS: 'calistheflow_journey_progress_v1',
  AUTO_BACKUPS: 'calistheflow_auto_backups_v1',
  LAST_BACKUP_EXPORT: 'calistheflow_last_backup_export_date_v1',
  SAFARI_BANNER_DISMISSED: 'calistheflow_safari_banner_dismissed_v1',
  FAVORITES: 'calistheflow_favorites_v1',
  RECENTS: 'calistheflow_recents_v1',
  PERSONAL_RECORDS: 'calistheflow_prs_v1',
  STRENGTH_ASSESSMENTS: 'calistheflow_strength_assessments_v1',
  SKILL_TREE_PROGRESS: 'calistheflow_skill_tree_progress_v1',
  ADAPTIVE_PROGRESSIONS: 'calistheflow_adaptive_progressions_v1',
  ADAPTIVE_DECISIONS: 'calistheflow_adaptive_progression_decisions_v1',
  PROGRESS_PHOTOS: 'calistheflow_progress_photos_v1',
};

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  localStorage.setItem(key, raw);
  mirrorRawKeyToIDB(key, raw);
}

export const getStoredRoutines = (): Routine[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ROUTINES);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.ROUTINES, JSON.stringify(DEFAULT_ROUTINES));
      return DEFAULT_ROUTINES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ROUTINES;
  } catch (error) {
    console.error('Failed to load routines from storage:', error);
    return DEFAULT_ROUTINES;
  }
};

export const saveRoutines = (routines: Routine[]): void => {
  try {
    writeStorageJson(STORAGE_KEYS.ROUTINES, routines);
    // Espelhamento atômico para store de rotinas do IndexedDB
    idbStorage.clear('routines')
      .then(() => idbStorage.putMany('routines', routines))
      .catch(() => {});
  } catch (error) {
    console.error('Failed to save routines to storage:', error);
  }
};

export const saveSingleRoutine = (routine: Routine): Routine[] => {
  const current = getStoredRoutines();
  const existingIdx = current.findIndex(r => r.id === routine.id);
  let updated: Routine[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = { ...routine, updatedAt: new Date().toISOString() };
  } else {
    updated = [
      ...current,
      {
        ...routine,
        isCustom: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
  }
  saveRoutines(updated);
  return updated;
};

export const deleteRoutineById = (id: string): Routine[] => {
  const current = getStoredRoutines();
  const filtered = current.filter(r => r.id !== id);
  saveRoutines(filtered);
  return filtered;
};

export const resetToDefaultRoutines = (): Routine[] => {
  saveRoutines(DEFAULT_ROUTINES);
  return DEFAULT_ROUTINES;
};

export const getWorkoutHistory = (): WorkoutSession[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error('Failed to load history from storage:', error);
    return [];
  }
};

export const saveWorkoutSession = (session: WorkoutSession): WorkoutSession[] => {
  try {
    const current = getWorkoutHistory();
    const updated = [session, ...current];
    writeStorageJson(STORAGE_KEYS.HISTORY, updated);
    // Persistência assíncrona robusta no IndexedDB
    idbStorage.put('sessions', session).catch(() => { });
    return updated;
  } catch (error) {
    console.error('Failed to save workout session to storage:', error);
    return getWorkoutHistory();
  }
};

export const deleteWorkoutSession = (sessionId: string): WorkoutSession[] => {
  try {
    const current = getWorkoutHistory();
    const updated = current.filter(s => s.id !== sessionId);
    writeStorageJson(STORAGE_KEYS.HISTORY, updated);
    // Exclui também do IndexedDB
    idbStorage.delete('sessions', sessionId).catch(() => { });
    return updated;
  } catch (error) {
    console.error('Failed to delete workout session:', error);
    return getWorkoutHistory();
  }
};

export interface IDBRestoreResult {
  restoredKeys: string[];
  history: WorkoutSession[] | null;
  routines: Routine[] | null;
  weeklyPlan: WeeklyPlan | null;
  disclaimerAccepted: boolean;
  onboardingDismissed: boolean;
}

/**
 * Restaura todo o estado (sessões, rotinas, plano semanal, PRs e configurações)
 * a partir do IndexedDB caso o navegador/Safari tenha purgado o localStorage.
 */
export const syncAllStateFromIndexedDB = async (): Promise<IDBRestoreResult> => {
  const restoredKeys: string[] = [];

  try {
    // 1. Reconciliar eventual data legada de backup
    const legacyBackupDate = localStorage.getItem('calistheflow_last_backup_date');
    if (legacyBackupDate && !localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_EXPORT)) {
      localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_EXPORT, legacyBackupDate);
      mirrorRawKeyToIDB(STORAGE_KEYS.LAST_BACKUP_EXPORT, legacyBackupDate);
    }

    // 2. Restaurar todas as chaves do kv_store ausentes no localStorage
    const kvRecords = await idbStorage.getAllKV();
    for (const rec of kvRecords) {
      if (!rec?.key || typeof rec.value !== 'string') continue;
      if (localStorage.getItem(rec.key) === null) {
        localStorage.setItem(rec.key, rec.value);
        restoredKeys.push(rec.key);
      }
    }

    // 3. Fallback garantido para store sessions
    const sessions = await idbStorage.getAll<WorkoutSession>('sessions');
    if (sessions && sessions.length > 0 && getWorkoutHistory().length === 0) {
      const sorted = [...sessions].sort(
        (a, b) => new Date(b.endTime || b.startTime).getTime() - new Date(a.endTime || a.startTime).getTime()
      );
      writeStorageJson(STORAGE_KEYS.HISTORY, sorted);
      if (!restoredKeys.includes(STORAGE_KEYS.HISTORY)) {
        restoredKeys.push(STORAGE_KEYS.HISTORY);
      }
    }

    // 4. Fallback garantido para store routines
    const idbRoutines = await idbStorage.getAll<Routine>('routines');
    if (idbRoutines && idbRoutines.length > 0 && !restoredKeys.includes(STORAGE_KEYS.ROUTINES)) {
      const hasCustomLocal = Boolean(localStorage.getItem(STORAGE_KEYS.ROUTINES));
      if (!hasCustomLocal) {
        localStorage.setItem(STORAGE_KEYS.ROUTINES, JSON.stringify(idbRoutines));
        restoredKeys.push(STORAGE_KEYS.ROUTINES);
      }
    }

    // 5. Reaplica tema/modo outdoor caso tenha sido restaurado
    if (restoredKeys.includes('calistheflow_app_settings_v1')) {
      const restoredSettings = getAppSettings();
      applyThemeAndOutdoorClasses(restoredSettings.theme, restoredSettings.outdoorMode);
    }

    if (restoredKeys.length > 0) {
      console.log(`[Storage] Recuperadas ${restoredKeys.length} chaves do IndexedDB:`, restoredKeys);
    }

    return {
      restoredKeys,
      history: restoredKeys.includes(STORAGE_KEYS.HISTORY) ? getWorkoutHistory() : null,
      routines: restoredKeys.includes(STORAGE_KEYS.ROUTINES) ? getStoredRoutines() : null,
      weeklyPlan: restoredKeys.includes(STORAGE_KEYS.WEEKLY_PLAN) ? getStoredWeeklyPlan() : null,
      disclaimerAccepted: Boolean(localStorage.getItem('calistheflow_health_disclaimer_accepted_v1')),
      onboardingDismissed: Boolean(localStorage.getItem('calistheflow_onboarding_dismissed')),
    };
  } catch (err) {
    console.warn('[Storage] Erro ao sincronizar estado completo do IndexedDB:', err);
    return {
      restoredKeys: [],
      history: null,
      routines: null,
      weeklyPlan: null,
      disclaimerAccepted: Boolean(localStorage.getItem('calistheflow_health_disclaimer_accepted_v1')),
      onboardingDismissed: Boolean(localStorage.getItem('calistheflow_onboarding_dismissed')),
    };
  }
};

/**
 * Compatibilidade retroativa: restaura sessões do IndexedDB.
 */
export const syncHistoryFromIndexedDB = async (): Promise<WorkoutSession[] | null> => {
  const result = await syncAllStateFromIndexedDB();
  return result.history;
};

const toLocalDateKey = (dateInput: Date | string): string => {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const getFrozenRestDates = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.JOURNEY_PROGRESS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<UserJourneyProgress>;
    return Array.isArray(parsed.frozenRestDates) ? parsed.frozenRestDates : [];
  } catch {
    return [];
  }
};

export const toggleFrozenRestDate = (dateStr: string = toLocalDateKey(new Date())): string[] => {
  const progress = getUserJourneyProgress();
  const current = new Set(progress.frozenRestDates || []);
  if (current.has(dateStr)) {
    current.delete(dateStr);
  } else {
    current.add(dateStr);
  }
  const nextList = Array.from(current).sort().slice(-90);
  saveUserJourneyProgress({
    ...progress,
    frozenRestDates: nextList,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('calistheflow:journey-changed'));
  }
  return nextList;
};

export const calculateStats = (
  history: WorkoutSession[],
  weeklyPlan?: WeeklyPlan
): WorkoutStats => {
  const frozenDates = getFrozenRestDates();
  const frozenDatesSet = new Set(frozenDates);

  if (!history || history.length === 0) {
    return {
      totalWorkouts: 0,
      totalMinutes: 0,
      totalSets: 0,
      currentStreakDays: 0,
      bestStreakDays: 0,
      frozenDaysCount: frozenDates.length,
      lastWorkoutDate: undefined,
    };
  }

  let totalDurationSec = 0;
  let totalSets = 0;

  history.forEach(session => {
    totalDurationSec += session.durationSeconds || 0;
    totalSets += session.totalSetsCompleted || 0;
  });

  // Calculate workout streak with flexible rest days & non-punitive freeze protection
  const workoutDatesSet = new Set(
    history.map(s => toLocalDateKey(s.endTime || s.startTime))
  );

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayStr = toLocalDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toLocalDateKey(yesterday);

  const hasTrainedOrFrozenRecently =
    workoutDatesSet.has(todayStr) ||
    workoutDatesSet.has(yesterdayStr) ||
    frozenDatesSet.has(todayStr) ||
    frozenDatesSet.has(yesterdayStr);

  let streak = 0;
  if (hasTrainedOrFrozenRecently) {
    let checkDate =
      workoutDatesSet.has(todayStr) || frozenDatesSet.has(todayStr)
        ? new Date(today)
        : new Date(yesterday);
    let consecutiveRestDaysGrace = 0;

    for (let dayCount = 0; dayCount < 365; dayCount++) {
      const dateStr = toLocalDateKey(checkDate);
      const dayOfWeek = checkDate.getDay();

      if (workoutDatesSet.has(dateStr)) {
        streak++;
        consecutiveRestDaysGrace = 0;
      } else if (frozenDatesSet.has(dateStr)) {
        // Non-punitive rest freeze pauses streak without resetting or inflating it
        consecutiveRestDaysGrace = 0;
      } else {
        const dayPlan = weeklyPlan?.days.find(d => d.dayOfWeek === dayOfWeek);
        const isScheduledRest = dayPlan ? !dayPlan.isActive : true;

        if (isScheduledRest && consecutiveRestDaysGrace < 2) {
          consecutiveRestDaysGrace++;
        } else {
          break;
        }
      }

      checkDate = new Date(checkDate);
      checkDate.setDate(checkDate.getDate() - 1);
    }
  }

  // Compute historical best streak without punishing scheduled rest or frozen days
  const sortedAscDates = Array.from(workoutDatesSet).sort();
  let bestStreak = streak;
  let runningStreak = 0;
  let prevWorkoutDate: Date | null = null;

  for (const dateStr of sortedAscDates) {
    const currDate = new Date(`${dateStr}T12:00:00`);
    if (!prevWorkoutDate) {
      runningStreak = 1;
    } else {
      const gapDays = Math.round((currDate.getTime() - prevWorkoutDate.getTime()) / 86400000);
      if (gapDays <= 1) {
        runningStreak += gapDays === 1 ? 1 : 0;
      } else {
        let gapGraceOk = true;
        let graceRestCount = 0;
        for (let step = 1; step < gapDays; step++) {
          const midDate = new Date(prevWorkoutDate);
          midDate.setDate(midDate.getDate() + step);
          const midStr = toLocalDateKey(midDate);
          if (frozenDatesSet.has(midStr)) {
            graceRestCount = 0;
            continue;
          }
          const midDow = midDate.getDay();
          const dayPlan = weeklyPlan?.days.find(d => d.dayOfWeek === midDow);
          const isScheduledRest = dayPlan ? !dayPlan.isActive : true;
          if (isScheduledRest && graceRestCount < 2) {
            graceRestCount++;
          } else {
            gapGraceOk = false;
            break;
          }
        }
        runningStreak = gapGraceOk ? runningStreak + 1 : 1;
      }
    }
    if (runningStreak > bestStreak) bestStreak = runningStreak;
    prevWorkoutDate = currDate;
  }

  const sortedDates = [...sortedAscDates].reverse();

  // Update PWA App Badge with current streak
  if (typeof navigator !== 'undefined' && 'setAppBadge' in navigator) {
    if (streak > 0) {
      navigator.setAppBadge(streak).catch(() => {});
    } else if ('clearAppBadge' in navigator) {
      navigator.clearAppBadge().catch(() => {});
    }
  }

  return {
    totalWorkouts: history.length,
    totalMinutes: Math.round(totalDurationSec / 60),
    totalSets,
    currentStreakDays: streak,
    bestStreakDays: bestStreak,
    frozenDaysCount: frozenDates.length,
    lastWorkoutDate: sortedDates[0],
  };
};

export const getStoredWeeklyPlan = (): WeeklyPlan => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WEEKLY_PLAN);
    if (!raw) {
      const defaultPlan = createPresetWeeklyPlan('ppl');
      localStorage.setItem(STORAGE_KEYS.WEEKLY_PLAN, JSON.stringify(defaultPlan));
      return defaultPlan;
    }
    const parsed = JSON.parse(raw);
    return parsed && parsed.days ? parsed : createPresetWeeklyPlan('ppl');
  } catch (error) {
    console.error('Failed to load weekly plan from storage:', error);
    return createPresetWeeklyPlan('ppl');
  }
};

export const saveWeeklyPlan = (plan: WeeklyPlan): void => {
  try {
    const updated = { ...plan, updatedAt: new Date().toISOString() };
    writeStorageJson(STORAGE_KEYS.WEEKLY_PLAN, updated);
  } catch (error) {
    console.error('Failed to save weekly plan:', error);
  }
};

/**
 * Converts a scheduled day plan into a runnable Routine entity for WorkoutPlayer
 */
export const convertDayPlanToRoutine = (day: WeeklyDayPlan): Routine => {
  const exercises: RoutineExercise[] = [];

  day.blocks.forEach(block => {
    block.exercises.forEach(pe => {
      exercises.push({
        exerciseId: pe.exerciseId,
        sets: pe.sets,
        targetReps: pe.targetReps,
        targetHoldSeconds: pe.targetHoldSeconds,
        ...(typeof pe.weightKg === 'number' ? { targetWeightKg: pe.weightKg } : {}),
        blockLabel: block.title,
        restSeconds: pe.restSeconds || 60,
        notes: pe.notes ? `[${block.title}] ${pe.notes}` : `[${block.title}]`,
      });
    });
  });

  return {
    id: `scheduled-day-${day.dayOfWeek}-${Date.now()}`,
    title: `${day.shortName}: ${day.name}`,
    description: `Treino planejado para ${day.dayName}. Focos: ${day.focuses.join(', ')}`,
    category: 'Full Body',
    difficulty: 'Intermediário',
    estimatedMinutes: day.targetDurationMinutes || 45,
    exercises: exercises.length > 0 ? exercises : [
      { exerciseId: 'pushup', sets: 3, targetReps: 10, restSeconds: 60 }
    ],
    isCustom: true,
  };
};

export interface OnboardingDraftState {
  step: number;
  profile: Partial<UserOnboardingProfile>;
}

export const getStoredUserProfile = (): UserOnboardingProfile | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Failed to load user profile from storage:', error);
    return null;
  }
};

export const saveUserProfile = (profile: UserOnboardingProfile): void => {
  try {
    writeStorageJson(STORAGE_KEYS.USER_PROFILE, profile);
  } catch (error) {
    console.error('Failed to save user profile:', error);
  }
};

export const getStoredOnboardingDraft = (): OnboardingDraftState | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ONBOARDING_DRAFT);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Failed to load onboarding draft:', error);
    return null;
  }
};

export const saveOnboardingDraft = (draft: OnboardingDraftState): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.ONBOARDING_DRAFT, JSON.stringify(draft));
  } catch (error) {
    console.error('Failed to save onboarding draft:', error);
  }
};

export const clearOnboardingDraft = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DRAFT);
  } catch (error) {
    console.error('Failed to clear onboarding draft:', error);
  }
};

// ================= G3: ACTIVE WORKOUT BACKUP & RESUMPTION =================
export const saveActiveWorkoutBackup = (backup: ActiveWorkoutBackup): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_WORKOUT_BACKUP, JSON.stringify(backup));
  } catch (error) {
    console.error('Failed to save active workout backup:', error);
  }
};

export const getActiveWorkoutBackup = (): ActiveWorkoutBackup | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_WORKOUT_BACKUP);
    if (!raw) return null;
    const parsed: ActiveWorkoutBackup = JSON.parse(raw);
    // Discard if older than 4 hours
    if (Date.now() - parsed.timestamp > 4 * 60 * 60 * 1000) {
      clearActiveWorkoutBackup();
      return null;
    }
    return parsed;
  } catch (error) {
    console.error('Failed to get active workout backup:', error);
    return null;
  }
};

export const clearActiveWorkoutBackup = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_WORKOUT_BACKUP);
  } catch (error) {
    console.error('Failed to clear active workout backup:', error);
  }
};

// ================= G2: GUIDED JOURNEY PROGRESS & RETENTION =================
export const getUserJourneyProgress = (): UserJourneyProgress => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.JOURNEY_PROGRESS);
    if (!raw) {
      return {
        day1Completed: false,
        day3Completed: false,
        day7Completed: false,
        dismissedMessages: [],
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      day1Completed: false,
      day3Completed: false,
      day7Completed: false,
      dismissedMessages: [],
    };
  }
};

export const saveUserJourneyProgress = (progress: UserJourneyProgress): void => {
  try {
    writeStorageJson(STORAGE_KEYS.JOURNEY_PROGRESS, progress);
  } catch (error) {
    console.error('Failed to save journey progress:', error);
  }
};

// ================= G3: AUTOMATED DATA BACKUPS BEFORE MIGRATIONS =================
export interface DataBackupRecord {
  id: string;
  timestamp: string;
  routinesCount: number;
  historyCount: number;
  weeklyPlanTitle: string;
  payload: {
    routines: Routine[];
    history: WorkoutSession[];
    weeklyPlan: WeeklyPlan;
    profile: UserOnboardingProfile | null;
  };
}

export const createAutomaticDataBackup = (): void => {
  try {
    const currentRoutines = getStoredRoutines();
    const currentHistory = getWorkoutHistory();
    const currentPlan = getStoredWeeklyPlan();
    const currentProfile = getStoredUserProfile();

    const backup: DataBackupRecord = {
      id: `backup-${Date.now()}`,
      timestamp: new Date().toISOString(),
      routinesCount: currentRoutines.length,
      historyCount: currentHistory.length,
      weeklyPlanTitle: currentPlan.title,
      payload: {
        routines: currentRoutines,
        history: currentHistory,
        weeklyPlan: currentPlan,
        profile: currentProfile,
      },
    };

    const raw = localStorage.getItem(STORAGE_KEYS.AUTO_BACKUPS);
    const existing: DataBackupRecord[] = raw ? JSON.parse(raw) : [];
    const updated = [backup, ...existing].slice(0, 3);
    writeStorageJson(STORAGE_KEYS.AUTO_BACKUPS, updated);
    idbStorage.put('backups', { key: backup.id, ...backup }).catch(() => {});
  } catch (error) {
    console.error('Failed to create automatic backup:', error);
  }
};

export const getAutomaticDataBackups = (): DataBackupRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTO_BACKUPS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const restoreDataBackup = (backupId: string): boolean => {
  try {
    const backups = getAutomaticDataBackups();
    const target = backups.find(b => b.id === backupId);
    if (!target) return false;

    saveRoutines(target.payload.routines);
    writeStorageJson(STORAGE_KEYS.HISTORY, target.payload.history);
    idbStorage.clear('sessions')
      .then(() => idbStorage.putMany('sessions', target.payload.history))
      .catch(() => {});
    saveWeeklyPlan(target.payload.weeklyPlan);
    if (target.payload.profile) {
      saveUserProfile(target.payload.profile);
    }
    return true;
  } catch (error) {
    console.error('Failed to restore backup:', error);
    return false;
  }
};

// ================= I1: SAFARI & PROACTIVE BACKUP HELPERS =================
export const getLastBackupExportDate = (): string | null => {
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_EXPORT) ||
      localStorage.getItem('calistheflow_last_backup_date')
    );
  } catch {
    return null;
  }
};

export const recordBackupExport = (): void => {
  try {
    const iso = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_EXPORT, iso);
    localStorage.removeItem('calistheflow_last_backup_date');
    mirrorRawKeyToIDB(STORAGE_KEYS.LAST_BACKUP_EXPORT, iso);
  } catch {
    // ignore
  }
};

export const isSafariBannerDismissed = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEYS.SAFARI_BANNER_DISMISSED) === 'true';
  } catch {
    return false;
  }
};

export const setSafariBannerDismissed = (dismissed: boolean): void => {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEYS.SAFARI_BANNER_DISMISSED, 'true');
      mirrorRawKeyToIDB(STORAGE_KEYS.SAFARI_BANNER_DISMISSED, 'true');
    } else {
      localStorage.removeItem(STORAGE_KEYS.SAFARI_BANNER_DISMISSED);
      removeMirroredKeyFromIDB(STORAGE_KEYS.SAFARI_BANNER_DISMISSED);
    }
  } catch {
    // ignore
  }
};

// (FullBackupBundle e rotinas de exportação/importação definidas ao final do arquivo)

// ================= D2: FAVORITES & RECENTS =================
export const getFavoriteExerciseIds = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const toggleFavoriteExercise = (exerciseId: string): string[] => {
  try {
    const current = getFavoriteExerciseIds();
    const exists = current.includes(exerciseId);
    const updated = exists ? current.filter(id => id !== exerciseId) : [...current, exerciseId];
    writeStorageJson(STORAGE_KEYS.FAVORITES, updated);
    return updated;
  } catch {
    return [];
  }
};

export const isFavoriteExercise = (exerciseId: string): boolean => {
  const current = getFavoriteExerciseIds();
  return current.includes(exerciseId);
};

export const getRecentExerciseIds = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const addRecentExercise = (exerciseId: string): string[] => {
  try {
    const current = getRecentExerciseIds().filter(id => id !== exerciseId);
    // Manter no máximo 20 exercícios recentes
    const updated = [exerciseId, ...current].slice(0, 20);
    writeStorageJson(STORAGE_KEYS.RECENTS, updated);
    return updated;
  } catch {
    return [];
  }
};

// ================= D11: PERSONAL RECORDS (PRs) =================
export const getPersonalRecords = (): Record<string, PersonalRecord> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PERSONAL_RECORDS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const checkAndRecordPR = (
  exerciseId: string,
  exerciseName: string,
  value: number,
  type: 'reps' | 'isometric_seconds' | 'weight_kg',
  sessionId?: string
): { isNewPR: boolean; record: PersonalRecord } => {
  const storageKey = type === 'weight_kg' ? `${exerciseId}__weight_kg` : exerciseId;
  try {
    const prs = getPersonalRecords();
    const existing = prs[storageKey];
    const isNew = !existing || value > existing.value;

    if (isNew && value > 0) {
      const record: PersonalRecord = {
        exerciseId,
        exerciseName,
        type,
        value,
        previousValue: existing?.value,
        achievedAt: new Date().toISOString(),
        sessionId,
      };
      prs[storageKey] = record;
      writeStorageJson(STORAGE_KEYS.PERSONAL_RECORDS, prs);
      return { isNewPR: true, record };
    }

    return {
      isNewPR: false,
      record: existing || {
        exerciseId,
        exerciseName,
        type,
        value,
        achievedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    console.error('Failed to update personal record:', err);
    return {
      isNewPR: false,
      record: {
        exerciseId,
        exerciseName,
        type,
        value,
        achievedAt: new Date().toISOString(),
      },
    };
  }
};

// ================= ADAPTIVE PROGRESSIONS (FASE 2 - SEÇÃO 8) =================
export const getAdaptiveProgressionDecisions = (): Record<string, { accepted?: boolean; dismissed?: boolean }> => {
  return readStorageJson<Record<string, { accepted?: boolean; dismissed?: boolean }>>(
    STORAGE_KEYS.ADAPTIVE_DECISIONS,
    {}
  );
};

export const saveAdaptiveProgressionDecision = (suggestionId: string, accepted: boolean): void => {
  try {
    const current = getAdaptiveProgressionDecisions();
    current[suggestionId] = {
      accepted,
      dismissed: !accepted,
    };
    writeStorageJson(STORAGE_KEYS.ADAPTIVE_DECISIONS, current);
  } catch (err) {
    console.error('Failed to save adaptive progression decision:', err);
  }
};

/**
 * Analisa o histórico de treinos e identifica oportunidades comprovadas de progressão adaptativa (6.3).
 * Respeita preferência autoProgressionEnabled, nunca altera rotinas sem clique do usuário e limita saltos a ~10-20%.
 */
export const computeAdaptiveProgressionSuggestions = (
  history: WorkoutSession[]
): AdaptiveProgressionSuggestion[] => {
  if (!history || history.length < 2) return [];
  if (typeof window !== 'undefined' && getAppSettings().autoProgressionEnabled === false) {
    return [];
  }

  const storedDecisions = getAdaptiveProgressionDecisions();
  const suggestions: AdaptiveProgressionSuggestion[] = [];

  // Mapear sessões recentes por exercício (incluindo carga externa e séries médias)
  const exerciseHistoryMap: Record<
    string,
    Array<{
      reps: number;
      avgSetReps: number;
      seconds: number;
      avgSetSeconds: number;
      maxWeightKg: number;
      completed: boolean;
      rpe?: number;
    }>
  > = {};

  const sorted = [...history].sort(
    (a, b) => new Date(a.endTime || a.startTime).getTime() - new Date(b.endTime || b.startTime).getTime()
  );

  sorted.forEach(session => {
    session.exercises.forEach(ex => {
      if (!exerciseHistoryMap[ex.exerciseId]) {
        exerciseHistoryMap[ex.exerciseId] = [];
      }
      const completedSets = ex.sets.filter(s => s.completed);
      const totalReps = completedSets.reduce((sum, s) => sum + (s.completedReps || 0), 0);
      const totalSec = completedSets.reduce((sum, s) => sum + (s.completedSeconds || 0), 0);
      const maxWeightKg = completedSets.reduce((max, s) => Math.max(max, s.weightKg || 0), 0);
      const avgSetReps = completedSets.length > 0 ? totalReps / completedSets.length : 0;
      const avgSetSeconds = completedSets.length > 0 ? totalSec / completedSets.length : 0;
      const allDone = ex.sets.length > 0 && ex.sets.every(s => s.completed);

      exerciseHistoryMap[ex.exerciseId].push({
        reps: totalReps,
        avgSetReps,
        seconds: totalSec,
        avgSetSeconds,
        maxWeightKg,
        completed: allDone,
        rpe: session.perceivedEffort,
      });
    });
  });

  Object.entries(exerciseHistoryMap).forEach(([exId, sessions]) => {
    if (sessions.length < 2) return;
    const exData = getExerciseById(exId) || EXERCISES_DATABASE.find(e => e.id === exId);
    if (!exData || exData.fase === 'aquecimento' || exData.fase === 'alongamento') return;

    const recent = sessions.slice(-3);
    const allSuccessful = recent.every(s => s.completed);
    const avgRpe = recent.reduce((sum, s) => sum + (s.rpe || 6), 0) / recent.length;
    if (!allSuccessful || avgRpe > 7.5) return;

    const isIso = exData.type === 'isometric';
    const avgVolume = Math.round(
      recent.reduce((sum, s) => sum + (isIso ? s.seconds : s.reps), 0) / recent.length
    );

    // 1. Sugestão de +carga (kg) quando já utiliza sobrecarga externa consistente (teto ~15%)
    const avgMaxWeight = recent.reduce((sum, s) => sum + s.maxWeightKg, 0) / recent.length;
    if (avgMaxWeight > 0) {
      const stepDelta = Math.max(1, Math.min(2.5, Math.round(avgMaxWeight * 0.15 * 2) / 2));
      const nextWeight = Number((avgMaxWeight + stepDelta).toFixed(1));
      const loadSugId = `load-${exId}-${stepDelta}`;
      const loadDecision = storedDecisions[loadSugId];
      if (!loadDecision?.dismissed) {
        suggestions.push({
          id: loadSugId,
          fromExerciseId: exData.id,
          fromExerciseName: exData.name,
          toExerciseId: exData.id,
          toExerciseName: `+${stepDelta} kg (${nextWeight} kg)`,
          suggestionType: 'add_load',
          deltaValue: stepDelta,
          triggerSummary: `${recent.length} sessões com ${avgMaxWeight} kg e RPE ${avgRpe.toFixed(1)}/10`,
          reason: `Você sustentou +${avgMaxWeight} kg em ${exData.name} por ${recent.length} sessões seguidas com RPE ≤ 7.5. Subir +${stepDelta} kg (~10-15%) mantém sobrecarga segura.`,
          metric: `Carga média ${avgMaxWeight} kg → ${nextWeight} kg`,
          suggestedAt: new Date().toISOString(),
          accepted: loadDecision?.accepted || false,
          dismissed: loadDecision?.dismissed || false,
        });
      }
    }

    // 2. Sugestão de +reps / +isometria (limite de 10-20% por ciclo)
    if (isIso) {
      const avgPerSetSec = Math.round(recent.reduce((sum, s) => sum + s.avgSetSeconds, 0) / recent.length);
      if (avgPerSetSec >= 10) {
        const deltaSec = Math.max(2, Math.min(10, Math.round(avgPerSetSec * 0.15)));
        const repSugId = `reps-${exId}-${deltaSec}s`;
        const repDecision = storedDecisions[repSugId];
        if (!repDecision?.dismissed) {
          suggestions.push({
            id: repSugId,
            fromExerciseId: exData.id,
            fromExerciseName: exData.name,
            toExerciseId: exData.id,
            toExerciseName: `+${deltaSec}s por série (${avgPerSetSec + deltaSec}s)`,
            suggestionType: 'add_reps',
            deltaValue: deltaSec,
            triggerSummary: `${recent.length} sessões completas de ${avgPerSetSec}s/série`,
            reason: `Estabilidade consistente em ${exData.name} (${avgPerSetSec}s por série). Acréscimo seguro de +${deltaSec}s (~15%) dentro do limite semanal.`,
            metric: `Média de ${avgPerSetSec}s/série (RPE ${avgRpe.toFixed(1)}/10)`,
            suggestedAt: new Date().toISOString(),
            accepted: repDecision?.accepted || false,
            dismissed: repDecision?.dismissed || false,
          });
        }
      }
    } else {
      const avgPerSetReps = Math.round(recent.reduce((sum, s) => sum + s.avgSetReps, 0) / recent.length);
      if (avgPerSetReps >= 4) {
        const deltaReps = Math.max(1, Math.min(3, Math.round(avgPerSetReps * 0.15)));
        const repSugId = `reps-${exId}-${deltaReps}`;
        const repDecision = storedDecisions[repSugId];
        if (!repDecision?.dismissed) {
          suggestions.push({
            id: repSugId,
            fromExerciseId: exData.id,
            fromExerciseName: exData.name,
            toExerciseId: exData.id,
            toExerciseName: `+${deltaReps} ${deltaReps === 1 ? 'rep' : 'reps'}/série (${avgPerSetReps + deltaReps})`,
            suggestionType: 'add_reps',
            deltaValue: deltaReps,
            triggerSummary: `${recent.length} sessões completas com ${avgPerSetReps} reps/série`,
            reason: `Consistência comprovada em ${exData.name} sem exaustão excessiva. Aumentar +${deltaReps} reps (~15%) respeita teto seguro semanal.`,
            metric: `Média de ${avgVolume} reps totais (RPE ${avgRpe.toFixed(1)}/10)`,
            suggestedAt: new Date().toISOString(),
            accepted: repDecision?.accepted || false,
            dismissed: repDecision?.dismissed || false,
          });
        }
      }
    }

    // 3. Sugestão de -descanso (-15s) para densidade quando descanso padrão > 60s e esforço controlado (RPE <= 6.5)
    if (exData.defaultRestSeconds >= 75 && avgRpe <= 6.5) {
      const restSugId = `rest-${exId}-minus15`;
      const restDecision = storedDecisions[restSugId];
      if (!restDecision?.dismissed) {
        suggestions.push({
          id: restSugId,
          fromExerciseId: exData.id,
          fromExerciseName: exData.name,
          toExerciseId: exData.id,
          toExerciseName: `-15s descanso entre séries`,
          suggestionType: 'reduce_rest',
          deltaValue: -15,
          triggerSummary: `${recent.length} sessões com RPE baixo (${avgRpe.toFixed(1)}/10)`,
          reason: `Recuperação sobrando entre séries em ${exData.name}. Reduzir 15s (piso mínimo 45s) eleva a densidade do treino sem trocar de movimento.`,
          metric: `RPE médio ${avgRpe.toFixed(1)}/10 • Densidade +15%`,
          suggestedAt: new Date().toISOString(),
          accepted: restDecision?.accepted || false,
          dismissed: restDecision?.dismissed || false,
        });
      }
    }

    // 4. Sugestão de próxima progressão biomecânica do catálogo
    if (exData.progressoes && exData.progressoes.length > 0) {
      const nextProgId = exData.progressoes[0];
      const nextExData = getExerciseById(nextProgId) || EXERCISES_DATABASE.find(e => e.id === nextProgId);
      if (nextExData) {
        const suggestionId = `prog-${exId}-${nextProgId}`;
        const decision = storedDecisions[suggestionId];
        if (!decision?.dismissed) {
          suggestions.push({
            id: suggestionId,
            fromExerciseId: exData.id,
            fromExerciseName: exData.name,
            toExerciseId: nextExData.id,
            toExerciseName: nextExData.name,
            suggestionType: 'next_exercise',
            triggerSummary: `${recent.length} sessões consecutivas completas (RPE ${avgRpe.toFixed(1)})`,
            reason: `Você completou ${recent.length} sessões consecutivas de ${exData.name} com esforço controlado. A progressão biomecânica recomendada é ${nextExData.name}.`,
            metric: isIso
              ? `Média de ${avgVolume}s sob tensão (RPE ${avgRpe.toFixed(1)}/10)`
              : `Média de ${avgVolume} repetições totais (RPE ${avgRpe.toFixed(1)}/10)`,
            suggestedAt: new Date().toISOString(),
            accepted: decision?.accepted || false,
            dismissed: decision?.dismissed || false,
          });
        }
      }
    }
  });

  return suggestions;
};

/**
 * Aplica uma sugestão aceita nas rotinas salvas e no plano semanal quando aprovada pelo usuário (6.3).
 */
export const applyAdaptiveProgressionToPlans = (
  suggestion: AdaptiveProgressionSuggestion
): { updatedRoutines: number; updatedPlanDays: number } => {
  const mode = suggestion.suggestionType || 'next_exercise';
  const targetMeta = getExerciseById(suggestion.toExerciseId);
  const delta = suggestion.deltaValue || 0;

  let updatedRoutines = 0;
  let updatedPlanDays = 0;

  const currentRoutines = getStoredRoutines();
  const nextRoutines = currentRoutines.map(routine => {
    let touched = false;
    const nextExercises = routine.exercises.map(re => {
      if (re.exerciseId !== suggestion.fromExerciseId) return re;
      touched = true;
      if (mode === 'next_exercise' && targetMeta) {
        return {
          ...re,
          exerciseId: targetMeta.id,
          targetReps: targetMeta.type === 'reps' ? (targetMeta.defaultReps || re.targetReps || 8) : undefined,
          targetHoldSeconds: targetMeta.type === 'isometric' ? (targetMeta.defaultHoldSeconds || re.targetHoldSeconds || 20) : undefined,
        };
      }
      if (mode === 'add_load') {
        const nextKg = Number(Math.min(300, (re.targetWeightKg || 0) + (delta || 1)).toFixed(1));
        return { ...re, targetWeightKg: nextKg };
      }
      if (mode === 'add_reps') {
        if (typeof re.targetHoldSeconds === 'number') {
          return { ...re, targetHoldSeconds: Math.min(300, re.targetHoldSeconds + (delta || 5)) };
        }
        return { ...re, targetReps: Math.min(100, (re.targetReps || 10) + (delta || 1)) };
      }
      if (mode === 'reduce_rest') {
        return { ...re, restSeconds: Math.max(45, (re.restSeconds || 60) + (delta || -15)) };
      }
      return re;
    });
    if (touched) {
      updatedRoutines++;
      return { ...routine, exercises: nextExercises, updatedAt: new Date().toISOString() };
    }
    return routine;
  });

  if (updatedRoutines > 0) {
    saveRoutines(nextRoutines);
  }

  const currentPlan = getStoredWeeklyPlan();
  const nextDays = currentPlan.days.map(day => {
    let dayTouched = false;
    const nextBlocks = day.blocks.map(block => ({
      ...block,
      exercises: block.exercises.map(pe => {
        if (pe.exerciseId !== suggestion.fromExerciseId) return pe;
        dayTouched = true;
        if (mode === 'next_exercise' && targetMeta) {
          return {
            ...pe,
            exerciseId: targetMeta.id,
            targetReps: targetMeta.type === 'reps' ? (targetMeta.defaultReps || pe.targetReps || 8) : undefined,
            targetHoldSeconds: targetMeta.type === 'isometric' ? (targetMeta.defaultHoldSeconds || pe.targetHoldSeconds || 20) : undefined,
          };
        }
        if (mode === 'add_load') {
          return { ...pe, weightKg: Number(Math.min(300, (pe.weightKg || 0) + (delta || 1)).toFixed(1)) };
        }
        if (mode === 'add_reps') {
          if (typeof pe.targetHoldSeconds === 'number') {
            return { ...pe, targetHoldSeconds: Math.min(300, pe.targetHoldSeconds + (delta || 5)) };
          }
          return { ...pe, targetReps: Math.min(100, (pe.targetReps || 10) + (delta || 1)) };
        }
        if (mode === 'reduce_rest') {
          return { ...pe, restSeconds: Math.max(45, (pe.restSeconds || 60) + (delta || -15)) };
        }
        return pe;
      }),
    }));
    if (dayTouched) {
      updatedPlanDays++;
      return { ...day, blocks: nextBlocks };
    }
    return day;
  });

  if (updatedPlanDays > 0) {
    saveWeeklyPlan({ ...currentPlan, days: nextDays });
  }

  if ((updatedRoutines > 0 || updatedPlanDays > 0) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('calistheflow:plans-changed'));
  }

  return { updatedRoutines, updatedPlanDays };
};

// ================= D13: STRENGTH ASSESSMENTS =================
export const getStrengthAssessments = (): StrengthAssessment[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STRENGTH_ASSESSMENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStrengthAssessment = (assessment: StrengthAssessment): StrengthAssessment[] => {
  try {
    const current = getStrengthAssessments();
    const updated = [assessment, ...current];
    writeStorageJson(STORAGE_KEYS.STRENGTH_ASSESSMENTS, updated);
    return updated;
  } catch {
    return [];
  }
};

// ================= D14: SKILL TREE PROGRESS =================
export const getSkillTreeProgress = (): Record<string, SkillStatus> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SKILL_TREE_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const saveSkillNodeStatus = (skillNodeId: string, status: SkillStatus): Record<string, SkillStatus> => {
  try {
    const current = getSkillTreeProgress();
    current[skillNodeId] = status;
    writeStorageJson(STORAGE_KEYS.SKILL_TREE_PROGRESS, current);
    return current;
  } catch {
    return {};
  }
};

// ================= I1 & PWA: FULL BACKUP & RESTORE ENGINE =================

export interface FullBackupBundle {
  version: string;
  schemaVersion?: number;
  appVersion?: string;
  exportedAt: string;
  routines: Routine[];
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  profile: UserOnboardingProfile | null;
  journeyProgress: UserJourneyProgress;
  personalRecords?: Record<string, PersonalRecord>;
  favorites?: string[];
  recents?: string[];
  strengthAssessments?: StrengthAssessment[];
  skillTreeProgress?: Record<string, SkillStatus>;
  skillsProgressV2?: Record<string, unknown>;
  programsEnrollments?: unknown[];
  trainingGoals?: unknown[];
  adaptiveDecisions?: Record<string, { accepted?: boolean; dismissed?: boolean }>;
  biomechanics?: {
    postureLogs?: unknown[];
    postureReminder?: unknown;
    perceivedRecovery?: unknown;
  };
  progressPhotos?: unknown[];
  onboardingDismissed?: boolean;
  healthDisclaimerAccepted?: boolean;
  settings?: AppSettings;
  avatarSettings?: AvatarSettings;
  dashboardConfig?: DashboardModuleConfig;
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  summary?: {
    historyCount: number;
    routinesCount: number;
    prsCount: number;
    goalsCount: number;
    skillsCount: number;
    photosCount: number;
    hasSettings: boolean;
    exportedAt?: string;
    version?: string;
    warnings?: string[];
  };
}

export interface BackupImportOptions {
  createSafetyBackup?: boolean;
  mode?: 'merge' | 'replace';
}

export const getStoredProgressPhotos = (): unknown[] => {
  const photos = readStorageJson<unknown[]>(STORAGE_KEYS.PROGRESS_PHOTOS, []);
  return Array.isArray(photos) ? photos : [];
};

export const generateFullBackupBundle = (options?: {
  includePhotos?: boolean;
  photosOverride?: unknown[];
}): FullBackupBundle => {
  const includePhotos = options?.includePhotos !== false;
  const photos = includePhotos
    ? options?.photosOverride ?? getStoredProgressPhotos()
    : undefined;

  return {
    version: '1.3.0',
    schemaVersion: 3,
    appVersion: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.3.0',
    exportedAt: new Date().toISOString(),
    routines: getStoredRoutines(),
    history: getWorkoutHistory(),
    weeklyPlan: getStoredWeeklyPlan(),
    profile: getStoredUserProfile(),
    journeyProgress: getUserJourneyProgress(),
    personalRecords: getPersonalRecords(),
    favorites: getFavoriteExerciseIds(),
    recents: getRecentExerciseIds(),
    strengthAssessments: getStrengthAssessments(),
    skillTreeProgress: getSkillTreeProgress(),
    skillsProgressV2: readStorageJson<Record<string, unknown> | undefined>('calistheflow_skills_progress_v2', undefined),
    programsEnrollments: readStorageJson<unknown[] | undefined>('calistheflow_programs_enrollments_v1', undefined),
    trainingGoals: readStorageJson<unknown[] | undefined>('calistheflow_training_goals_v1', undefined),
    adaptiveDecisions: getAdaptiveProgressionDecisions(),
    biomechanics: {
      postureLogs: readStorageJson<unknown[] | undefined>('calisteflow_posture_history_v1', undefined),
      postureReminder: readStorageJson<unknown>('calisteflow_posture_reminder_v1', undefined),
      perceivedRecovery: readStorageJson<unknown>('calisteflow_perceived_recovery_v1', undefined),
    },
    ...(includePhotos ? { progressPhotos: photos } : {}),
    onboardingDismissed: localStorage.getItem('calistheflow_onboarding_dismissed') === 'true',
    healthDisclaimerAccepted: localStorage.getItem('calistheflow_health_disclaimer_accepted_v1') === 'true',
    settings: getAppSettings(),
    avatarSettings: getAvatarSettings(),
    dashboardConfig: getDashboardConfig(),
  };
};

export const downloadFullBackupFile = (options?: {
  includePhotos?: boolean;
  photosOverride?: unknown[];
}): boolean => {
  try {
    const bundle = generateFullBackupBundle(options);
    const jsonPayload = JSON.stringify(bundle, null, 2);
    const dateStr = new Date().toISOString().split('T')[0];
    const fileName = `calisteflow-backup-${dateStr}.json`;

    const downloadAnchor = document.createElement('a');
    let objectUrl: string | null = null;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([jsonPayload], { type: 'application/json;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      downloadAnchor.setAttribute('href', objectUrl);
    } else {
      downloadAnchor.setAttribute('href', 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonPayload));
    }

    downloadAnchor.setAttribute('download', fileName);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
    }

    recordBackupExport();
    return true;
  } catch (err) {
    console.error('Failed to export backup file:', err);
    return false;
  }
};

/**
 * Valida a estrutura e integridade de um arquivo de backup JSON
 */
export const validateBackupBundle = (data: unknown): BackupValidationResult => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: 'Arquivo inválido: o formato não é um objeto JSON válido.' };
  }

  const obj = data as Partial<FullBackupBundle>;

  const hasCoreDomain = Boolean(
    obj.history || obj.routines || obj.weeklyPlan || obj.personalRecords || obj.trainingGoals
  );
  if (!hasCoreDomain) {
    return {
      valid: false,
      error: 'Arquivo não reconhecido: não foram encontrados dados de treino, rotinas ou planejamento do CalisteFlow.',
    };
  }

  if (obj.history !== undefined && !Array.isArray(obj.history)) {
    return { valid: false, error: 'Backup corrompido: o campo history deve ser uma lista de treinos.' };
  }
  if (obj.routines !== undefined && !Array.isArray(obj.routines)) {
    return { valid: false, error: 'Backup corrompido: o campo routines deve ser uma lista de rotinas.' };
  }

  const history = Array.isArray(obj.history) ? obj.history : [];
  const routines = Array.isArray(obj.routines) ? obj.routines : [];
  const prsCount = obj.personalRecords && typeof obj.personalRecords === 'object'
    ? Object.keys(obj.personalRecords).length
    : 0;
  const goalsCount = Array.isArray(obj.trainingGoals) ? obj.trainingGoals.length : 0;
  const skillsV2Count = obj.skillsProgressV2 && typeof obj.skillsProgressV2 === 'object'
    ? Object.keys(obj.skillsProgressV2).length
    : 0;
  const skillTreeCount = obj.skillTreeProgress && typeof obj.skillTreeProgress === 'object'
    ? Object.keys(obj.skillTreeProgress).length
    : 0;
  const skillsCount = Math.max(skillsV2Count, skillTreeCount);
  const photosCount = Array.isArray(obj.progressPhotos) ? obj.progressPhotos.length : 0;
  const warnings: string[] = [];

  if (history.length === 0) {
    warnings.push('Este backup não possui sessões de treino no histórico.');
  }

  return {
    valid: true,
    summary: {
      historyCount: history.length,
      routinesCount: routines.length,
      prsCount,
      goalsCount,
      skillsCount,
      photosCount,
      hasSettings: Boolean(obj.settings || obj.avatarSettings),
      exportedAt: obj.exportedAt,
      version: obj.version || '1.0.0',
      warnings,
    },
  };
};

/**
 * Importa um bundle completo de backup para o LocalStorage e IndexedDB.
 * Suporta modo 'merge' (padrão seguro com deduplicação) e 'replace' (substituição total).
 */
export const importFullBackupBundle = (
  bundle: FullBackupBundle,
  createSafetyBackupOrOptions: boolean | BackupImportOptions = true
): { success: boolean; message: string; summary?: { historyCount: number; routinesCount: number; prsCount: number } } => {
  try {
    const validation = validateBackupBundle(bundle);
    if (!validation.valid) {
      return { success: false, message: validation.error || 'Arquivo de backup inválido.' };
    }

    const options: BackupImportOptions =
      typeof createSafetyBackupOrOptions === 'boolean'
        ? { createSafetyBackup: createSafetyBackupOrOptions, mode: 'merge' }
        : createSafetyBackupOrOptions;

    const createSafetyBackup = options.createSafetyBackup !== false;
    const mode: 'merge' | 'replace' = options.mode === 'replace' ? 'replace' : 'merge';

    // Cria um backup de segurança prévio dos dados atuais antes de alterar o aparelho
    if (createSafetyBackup) {
      createAutomaticDataBackup();
    }

    // 1. Rotinas
    if (Array.isArray(bundle.routines)) {
      if (mode === 'replace') {
        saveRoutines(bundle.routines);
      } else if (bundle.routines.length > 0) {
        const current = getStoredRoutines();
        const currentIds = new Set(current.map(r => r.id));
        const currentTitles = new Set(current.map(r => r.title.toLowerCase().trim()));

        const newRoutines = bundle.routines.filter(
          r => r && r.id && !currentIds.has(r.id) && !currentTitles.has((r.title || '').toLowerCase().trim())
        );
        saveRoutines([...current, ...newRoutines]);
      }
    }

    // 2. Histórico de Treinos
    if (Array.isArray(bundle.history)) {
      let finalHistory: WorkoutSession[];
      if (mode === 'replace') {
        finalHistory = [...bundle.history].sort(
          (a, b) => new Date(b.endTime || b.startTime).getTime() - new Date(a.endTime || a.startTime).getTime()
        );
        writeStorageJson(STORAGE_KEYS.HISTORY, finalHistory);
        idbStorage.clear('sessions')
          .then(() => idbStorage.putMany('sessions', finalHistory))
          .catch(() => {});
      } else {
        const existing = getWorkoutHistory();
        const existingIds = new Set(existing.map(s => s.id));
        const existingStartTimes = new Set(existing.map(s => s.startTime));

        const newSessions = bundle.history.filter(
          s => s && s.id && !existingIds.has(s.id) && !existingStartTimes.has(s.startTime)
        );
        finalHistory = [...existing, ...newSessions].sort(
          (a, b) => new Date(b.endTime || b.startTime).getTime() - new Date(a.endTime || a.startTime).getTime()
        );
        writeStorageJson(STORAGE_KEYS.HISTORY, finalHistory);
        idbStorage.putMany('sessions', finalHistory).catch(() => {});
      }
    }

    // 3. Planejamento Semanal
    if (bundle.weeklyPlan && bundle.weeklyPlan.days) {
      saveWeeklyPlan(bundle.weeklyPlan);
    }

    // 4. Perfil do Usuário
    if (bundle.profile) {
      saveUserProfile(bundle.profile);
    }

    // 5. Progresso da Jornada
    if (bundle.journeyProgress) {
      saveUserJourneyProgress(bundle.journeyProgress);
    }

    // 6. Recordes Pessoais (PRs)
    if (bundle.personalRecords && typeof bundle.personalRecords === 'object') {
      if (mode === 'replace') {
        writeStorageJson(STORAGE_KEYS.PERSONAL_RECORDS, bundle.personalRecords);
      } else {
        const currentPRs = getPersonalRecords();
        const mergedPRs: Record<string, PersonalRecord> = { ...currentPRs };
        for (const [id, pr] of Object.entries(bundle.personalRecords)) {
          if (!mergedPRs[id] || pr.value > mergedPRs[id].value) {
            mergedPRs[id] = pr;
          }
        }
        writeStorageJson(STORAGE_KEYS.PERSONAL_RECORDS, mergedPRs);
      }
    }

    // 7. Favoritos e Recentes
    if (Array.isArray(bundle.favorites)) {
      const nextFavs =
        mode === 'replace'
          ? bundle.favorites
          : Array.from(new Set([...getFavoriteExerciseIds(), ...bundle.favorites]));
      writeStorageJson(STORAGE_KEYS.FAVORITES, nextFavs);
    }

    if (Array.isArray(bundle.recents)) {
      const nextRecents =
        mode === 'replace'
          ? bundle.recents.slice(0, 20)
          : Array.from(new Set([...bundle.recents, ...getRecentExerciseIds()])).slice(0, 20);
      writeStorageJson(STORAGE_KEYS.RECENTS, nextRecents);
    }

    // 9. Avaliações de Força
    if (Array.isArray(bundle.strengthAssessments)) {
      if (mode === 'replace') {
        writeStorageJson(STORAGE_KEYS.STRENGTH_ASSESSMENTS, bundle.strengthAssessments);
      } else {
        const existingAssessments = getStrengthAssessments();
        const existingIds = new Set(existingAssessments.map(a => a.id));
        const mergedAssessments = [
          ...bundle.strengthAssessments.filter(a => !existingIds.has(a.id)),
          ...existingAssessments,
        ];
        writeStorageJson(STORAGE_KEYS.STRENGTH_ASSESSMENTS, mergedAssessments);
      }
    }

    // 10. Progresso da Árvore de Habilidades & Progressão Fase 4
    if (bundle.skillTreeProgress && typeof bundle.skillTreeProgress === 'object') {
      const nextTree =
        mode === 'replace'
          ? bundle.skillTreeProgress
          : { ...getSkillTreeProgress(), ...bundle.skillTreeProgress };
      writeStorageJson(STORAGE_KEYS.SKILL_TREE_PROGRESS, nextTree);
    }
    if (bundle.skillsProgressV2 && typeof bundle.skillsProgressV2 === 'object') {
      const currentV2 = readStorageJson<Record<string, unknown>>('calistheflow_skills_progress_v2', {});
      writeStorageJson(
        'calistheflow_skills_progress_v2',
        mode === 'replace' ? bundle.skillsProgressV2 : { ...currentV2, ...bundle.skillsProgressV2 }
      );
    }
    if (Array.isArray(bundle.programsEnrollments)) {
      writeStorageJson('calistheflow_programs_enrollments_v1', bundle.programsEnrollments);
    }
    if (Array.isArray(bundle.trainingGoals)) {
      writeStorageJson('calistheflow_training_goals_v1', bundle.trainingGoals);
    }

    // 11. Decisões adaptativas, biomecânica e fotos opcionais
    if (bundle.adaptiveDecisions && typeof bundle.adaptiveDecisions === 'object') {
      const mergedDecisions =
        mode === 'replace'
          ? bundle.adaptiveDecisions
          : { ...getAdaptiveProgressionDecisions(), ...bundle.adaptiveDecisions };
      writeStorageJson(STORAGE_KEYS.ADAPTIVE_DECISIONS, mergedDecisions);
    }

    if (bundle.biomechanics && typeof bundle.biomechanics === 'object') {
      if (Array.isArray(bundle.biomechanics.postureLogs)) {
        writeStorageJson('calisteflow_posture_history_v1', bundle.biomechanics.postureLogs);
      }
      if (bundle.biomechanics.postureReminder) {
        writeStorageJson('calisteflow_posture_reminder_v1', bundle.biomechanics.postureReminder);
      }
      if (bundle.biomechanics.perceivedRecovery) {
        writeStorageJson('calisteflow_perceived_recovery_v1', bundle.biomechanics.perceivedRecovery);
      }
    }

    if (Array.isArray(bundle.progressPhotos)) {
      writeStorageJson(STORAGE_KEYS.PROGRESS_PHOTOS, bundle.progressPhotos);
    }

    if (bundle.onboardingDismissed) {
      localStorage.setItem('calistheflow_onboarding_dismissed', 'true');
      mirrorRawKeyToIDB('calistheflow_onboarding_dismissed', 'true');
    }
    if (bundle.healthDisclaimerAccepted) {
      localStorage.setItem('calistheflow_health_disclaimer_accepted_v1', 'true');
      mirrorRawKeyToIDB('calistheflow_health_disclaimer_accepted_v1', 'true');
    }

    // 12. Configurações do App, Avatar e Dashboard
    if (bundle.settings && typeof bundle.settings === 'object') {
      saveAppSettings(bundle.settings);
    }
    if (bundle.avatarSettings && typeof bundle.avatarSettings === 'object') {
      saveAvatarSettings(bundle.avatarSettings);
    }
    if (bundle.dashboardConfig && typeof bundle.dashboardConfig === 'object') {
      saveDashboardConfig(bundle.dashboardConfig);
    }

    recordBackupExport();

    return {
      success: true,
      message:
        mode === 'replace'
          ? 'Dados substituídos pelo backup com sucesso!'
          : 'Backup mesclado e restaurado com sucesso!',
      summary: {
        historyCount: bundle.history?.length || 0,
        routinesCount: bundle.routines?.length || 0,
        prsCount: bundle.personalRecords ? Object.keys(bundle.personalRecords).length : 0,
      },
    };
  } catch (err) {
    console.error('Falha ao importar backup:', err);
    return {
      success: false,
      message: `Erro ao restaurar dados: ${err instanceof Error ? err.message : 'desconhecido'}`,
    };
  }
};

/**
 * Lê e processa a string JSON crua de um arquivo enviado pelo usuário
 */
export const importBackupFromJSON = (
  jsonString: string,
  options?: BackupImportOptions
): { success: boolean; message: string; summary?: { historyCount: number; routinesCount: number; prsCount: number } } => {
  try {
    const parsed = JSON.parse(jsonString);
    return importFullBackupBundle(parsed, options ?? true);
  } catch (err) {
    return {
      success: false,
      message: `Falha ao interpretar arquivo JSON: ${err instanceof Error ? err.message : 'sintaxe inválida'}`,
    };
  }
};






