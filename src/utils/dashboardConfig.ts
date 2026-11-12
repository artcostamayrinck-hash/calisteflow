import { mirrorRawKeyToIDB } from './indexedDb';

export interface DashboardModuleConfig {
  resumeBanner: boolean;
  weekSummary: boolean;
  recommendedWorkout: boolean;
  activeProgram: boolean;
  weeklyGoals: boolean;
  recentAchievements: boolean;
  quickAccess: boolean;
  postureMobility: boolean;
}

export const DEFAULT_DASHBOARD_CONFIG: DashboardModuleConfig = {
  resumeBanner: true,
  weekSummary: true,
  recommendedWorkout: true,
  activeProgram: true,
  weeklyGoals: true,
  recentAchievements: true,
  quickAccess: true,
  postureMobility: true,
};

const STORAGE_KEY = 'calistheflow_dashboard_modules_v1';

export function getDashboardConfig(): DashboardModuleConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_DASHBOARD_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DASHBOARD_CONFIG };
    return { ...DEFAULT_DASHBOARD_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_DASHBOARD_CONFIG };
  }
}

export function saveDashboardConfig(config: DashboardModuleConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(config);
    localStorage.setItem(STORAGE_KEY, raw);
    mirrorRawKeyToIDB(STORAGE_KEY, raw);
  } catch {
    // ignore
  }
}

