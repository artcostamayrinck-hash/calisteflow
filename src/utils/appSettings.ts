/**
 * App-level user preferences: left-hand mode, large text, reduced motion, sound, wake lock, theme.
 * Stored in localStorage, read synchronously to avoid flash on mount.
 */

import type { AvatarSettings } from '../components/visuals/figure/types';
import { DEFAULT_AVATAR_SETTINGS } from '../components/visuals/figure/constants';

export interface AppSettings {
  userName: string;
  weightUnit: 'kg' | 'lb';
  intervalWorkSeconds: number;
  intervalPrepSeconds: number;
  leftHandMode: boolean;
  largeText: boolean;
  reducedMotion: boolean; // user override; also checked against prefers-reduced-motion
  playAnimations: boolean; // Reproduzir animações ativas no app
  outdoorMode: boolean; // Modo de alto contraste para visibilidade sob luz solar direta
  defaultRestSeconds: number; // Tempo de descanso padrão configurável em segundos
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  soundVolume: number; // 0.0 to 1.0
  soundTimbre: 'padrao' | 'suave' | 'apito';
  wakeLockEnabled: boolean;
  theme: 'dark' | 'light' | 'auto' | 'high-contrast';
  voiceEnabled: boolean;
  weekStartsOn: 'sunday' | 'monday';
  avatar: AvatarSettings;
  /** Dicas do dia já mostradas, para não repetir a mesma frase em 7 dias. */
  tipHistory?: Array<{ muscle: string; tip?: string; at: number }>;
}

const KEY = 'calistheflow_app_settings_v1';
const AVATAR_KEY = 'calistheflow_avatar_settings_v1';

const DEFAULTS: AppSettings = {
  userName: '',
  weightUnit: 'kg',
  intervalWorkSeconds: 40,
  intervalPrepSeconds: 10,
  leftHandMode: false,
  largeText: false,
  reducedMotion: false,
  playAnimations: true,
  outdoorMode: false,
  defaultRestSeconds: 60,
  soundEnabled: true,
  hapticsEnabled: true,
  soundVolume: 0.8,
  soundTimbre: 'padrao',
  wakeLockEnabled: true,
  theme: 'dark',
  voiceEnabled: false,
  weekStartsOn: 'monday',
  avatar: { ...DEFAULT_AVATAR_SETTINGS },
};

/** Aplica classes CSS de tema ('theme-light', 'theme-high-contrast'), modo outdoor ('mode-outdoor') e texto grande ('cf-large-text') no <html> */
export function applyThemeAndOutdoorClasses(
  theme: 'dark' | 'light' | 'auto' | 'high-contrast',
  outdoorMode: boolean,
  largeText = false
): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('cf-large-text', largeText);

  const isHighContrast = theme === 'high-contrast' || outdoorMode;
  const isLight =
    theme === 'light' ||
    (theme === 'auto' &&
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches);

  if (isHighContrast) {
    document.documentElement.classList.add('theme-high-contrast', 'mode-outdoor');
    document.documentElement.classList.remove('theme-light');
  } else if (isLight) {
    document.documentElement.classList.add('theme-light');
    document.documentElement.classList.remove('theme-high-contrast', 'mode-outdoor');
  } else {
    document.documentElement.classList.remove('theme-light', 'theme-high-contrast', 'mode-outdoor');
  }
}

// Inicialização imediata de tema
if (typeof window !== 'undefined') {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    const initialTheme = saved?.theme || DEFAULTS.theme;
    const initialOutdoor = Boolean(saved?.outdoorMode);
    applyThemeAndOutdoorClasses(initialTheme, initialOutdoor, Boolean(saved?.largeText));

    // Listener para transições do sistema quando em modo 'auto'
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
        const current = getAppSettings();
        if (current.theme === 'auto') {
          applyThemeAndOutdoorClasses('auto', current.outdoorMode, current.largeText);
        }
      });
    }
  } catch {
    // ignore
  }
}

export function getAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
    applyThemeAndOutdoorClasses(settings.theme, settings.outdoorMode, settings.largeText);
  } catch {
    // quota exceeded – silently ignore
  }
}

/** Formata carga armazenada em kg na unidade preferida do usuário. */
export function formatWeightValue(weightKg: number, unit: 'kg' | 'lb' = 'kg'): string {
  if (!weightKg || weightKg <= 0) return '';
  if (unit === 'lb') {
    return `${Math.round(weightKg * 2.20462)} lb`;
  }
  return `${Number.isInteger(weightKg) ? weightKg : weightKg.toFixed(1)} kg`;
}

/** Returns true if animations should be suppressed (OS preference OR user override). */
export function prefersReducedMotion(): boolean {
  const settings = getAppSettings();
  if (settings.reducedMotion || settings.playAnimations === false) return true;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/** Obtém as configurações do avatar do usuário */
export function getAvatarSettings(): AvatarSettings {
  try {
    const raw = localStorage.getItem(AVATAR_KEY);
    if (!raw) return { ...DEFAULT_AVATAR_SETTINGS };
    return { ...DEFAULT_AVATAR_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_AVATAR_SETTINGS };
  }
}

/** Salva as configurações do avatar do usuário */
export function saveAvatarSettings(avatar: AvatarSettings): void {
  try {
    localStorage.setItem(AVATAR_KEY, JSON.stringify(avatar));
    // Sincroniza com as appSettings globais
    const current = getAppSettings();
    saveAppSettings({ ...current, avatar });
  } catch {
    // quota exceeded
  }
}
