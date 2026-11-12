import { useState, useEffect } from 'react';
import { mirrorRawKeyToIDB, removeMirroredKeyFromIDB } from './indexedDb';

export interface FeatureFlags {
  skillTree: boolean;             // Árvore de Habilidades & Hub de Gamificação
  structuredPrograms: boolean;    // Programas Estruturados Multi-Semanas
  smartWorkoutGenerator: boolean; // Gerador Inteligente de Treinos
  audioCoach: boolean;            // Audio Coach Mãos-Livres
  soundEffects: boolean;          // Efeitos Sonoros e Feedback Tátil
  experimentalPoseCamera: boolean;// Análise por Câmera Futura (Experimental)
  advancedBiometrics: boolean;    // Biometria e Sensores Experimentais
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  skillTree: true,
  structuredPrograms: true,
  smartWorkoutGenerator: true,
  audioCoach: true,
  soundEffects: true,
  experimentalPoseCamera: false, // Padrão desabilitado até maturidade
  advancedBiometrics: false,     // Padrão desabilitado
};

const STORAGE_KEY = 'calistheflow_feature_flags_v1';

export const getFeatureFlags = (): FeatureFlags => {
  if (typeof window === 'undefined') return DEFAULT_FEATURE_FLAGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FEATURE_FLAGS;
    return { ...DEFAULT_FEATURE_FLAGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FEATURE_FLAGS;
  }
};

export const isFeatureEnabled = (flag: keyof FeatureFlags): boolean => {
  return getFeatureFlags()[flag] ?? false;
};

export const setFeatureFlag = (flag: keyof FeatureFlags, enabled: boolean): FeatureFlags => {
  try {
    const current = getFeatureFlags();
    const updated = { ...current, [flag]: enabled };
    const raw = JSON.stringify(updated);
    localStorage.setItem(STORAGE_KEY, raw);
    mirrorRawKeyToIDB(STORAGE_KEY, raw);
    window.dispatchEvent(new CustomEvent('calisteflow-feature-flags-changed', { detail: updated }));
    return updated;
  } catch {
    return getFeatureFlags();
  }
};

export const resetFeatureFlags = (): FeatureFlags => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    removeMirroredKeyFromIDB(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('calisteflow-feature-flags-changed', { detail: DEFAULT_FEATURE_FLAGS }));
    return DEFAULT_FEATURE_FLAGS;
  } catch {
    return DEFAULT_FEATURE_FLAGS;
  }
};

/**
 * Hook reativo para consumir feature flags em componentes React
 */
export const useFeatureFlag = (flag: keyof FeatureFlags): boolean => {
  const [enabled, setEnabled] = useState<boolean>(() => isFeatureEnabled(flag));

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<FeatureFlags>;
      if (customEvent.detail && typeof customEvent.detail[flag] === 'boolean') {
        setEnabled(customEvent.detail[flag]);
      } else {
        setEnabled(isFeatureEnabled(flag));
      }
    };

    window.addEventListener('calisteflow-feature-flags-changed', handler);
    return () => window.removeEventListener('calisteflow-feature-flags-changed', handler);
  }, [flag]);

  return enabled;
};

