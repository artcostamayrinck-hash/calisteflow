/**
 * App-level user preferences: left-hand mode, large text, reduced motion, sound, wake lock, theme.
 * Stored in localStorage, read synchronously to avoid flash on mount.
 */

import type { AvatarSettings, FigureStyle } from '../components/visuals/figure/types';
import { DEFAULT_AVATAR_SETTINGS } from '../components/visuals/figure/constants';

import { mirrorRawKeyToIDB } from './indexedDb';

export interface AppSettings {
  leftHandMode: boolean;
  largeText: boolean;
  reducedMotion: boolean; // user override; also checked against prefers-reduced-motion
  playAnimations: boolean; // Reproduzir animações ativas no app
  outdoorMode: boolean; // Modo de alto contraste para visibilidade sob luz solar direta
  defaultRestSeconds: number; // Tempo de descanso padrão configurável em segundos
  soundEnabled: boolean;
  soundVolume: number; // 0.0 to 1.0
  soundTimbre: 'padrao' | 'suave' | 'apito';
  vibrateEnabled: boolean;
  visualFlashEnabled: boolean;
  ttsVoiceURI: string;
  weightUnit: 'kg' | 'lb';
  weightStep: 0.5 | 1 | 2.5;
  wakeLockEnabled: boolean;
  mandatoryWarmupEnabled: boolean; // Aquecimento articular guiado pré-treino de 3min
  theme: 'dark' | 'light' | 'auto' | 'high-contrast';
  voiceEnabled: boolean;
  autoProgressionEnabled: boolean;
  avatar: AvatarSettings;
}

const KEY = 'calistheflow_app_settings_v1';
const AVATAR_KEY = 'calistheflow_avatar_settings_v1';

const DEFAULTS: AppSettings = {
  leftHandMode: false,
  largeText: false,
  reducedMotion: false,
  playAnimations: true,
  outdoorMode: false,
  defaultRestSeconds: 60,
  soundEnabled: true,
  soundVolume: 0.8,
  soundTimbre: 'padrao',
  vibrateEnabled: true,
  visualFlashEnabled: true,
  ttsVoiceURI: '',
  weightUnit: 'kg',
  weightStep: 1,
  wakeLockEnabled: true,
  mandatoryWarmupEnabled: true,
  theme: 'dark',
  voiceEnabled: false,
  autoProgressionEnabled: true,
  avatar: { ...DEFAULT_AVATAR_SETTINGS },
};

/** Aplica classes CSS de tema ('theme-light', 'theme-high-contrast') e modo outdoor ('mode-outdoor') no <html> */
export function applyThemeAndOutdoorClasses(theme: 'dark' | 'light' | 'auto' | 'high-contrast', outdoorMode: boolean): void {
  if (typeof document === 'undefined') return;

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
    applyThemeAndOutdoorClasses(initialTheme, initialOutdoor);

    // Listener para transições do sistema quando em modo 'auto'
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
        const current = getAppSettings();
        if (current.theme === 'auto') {
          applyThemeAndOutdoorClasses('auto', current.outdoorMode);
        }
      });
    }
  } catch (e) {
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

export const SETTINGS_CHANGED_EVENT = 'calisteflow-settings-changed';

export function emitSettingsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT));
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    const raw = JSON.stringify(settings);
    localStorage.setItem(KEY, raw);
    mirrorRawKeyToIDB(KEY, raw);
    applyThemeAndOutdoorClasses(settings.theme, settings.outdoorMode);
    emitSettingsChanged();
  } catch {
    // quota exceeded – silently ignore
  }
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
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_AVATAR_SETTINGS,
      ...parsed,
      thumbnailStyle: parsed.thumbnailStyle || parsed.preferredStyle || DEFAULT_AVATAR_SETTINGS.thumbnailStyle,
      detailStyle: parsed.detailStyle || parsed.preferredStyle || DEFAULT_AVATAR_SETTINGS.detailStyle,
    };
  } catch {
    return { ...DEFAULT_AVATAR_SETTINGS };
  }
}

/** Resolve estilo efetivo por contexto de tela (miniatura x detalhe) */
export function getEffectiveFigureStyle(
  context: 'thumbnail' | 'detail' = 'detail',
  override?: FigureStyle
): FigureStyle {
  if (override) return override;
  const av = getAvatarSettings();
  if (context === 'thumbnail') {
    return av.thumbnailStyle || av.preferredStyle || 'anatomical';
  }
  return av.detailStyle || av.preferredStyle || 'anatomical';
}

/** Salva as configurações do avatar do usuário */
export function saveAvatarSettings(avatar: AvatarSettings): void {
  try {
    const raw = JSON.stringify(avatar);
    localStorage.setItem(AVATAR_KEY, raw);
    mirrorRawKeyToIDB(AVATAR_KEY, raw);
    // Sincroniza com as appSettings globais
    const current = getAppSettings();
    saveAppSettings({ ...current, avatar });
  } catch {
    // quota exceeded
  }
}
