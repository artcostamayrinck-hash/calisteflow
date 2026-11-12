/**
 * Gerenciador de Múltiplos Perfis Locais & PIN Opcional (1.7)
 * Mantém histórico, fichas, recordes, plano semanal e ajustes completamente isolados por perfil
 * no mesmo aparelho, sem servidores e preservando 100% os dados já existentes no Perfil Principal.
 */

import type { Routine, WorkoutSession } from '../types';
import { DEFAULT_ROUTINES } from '../data/routinesData';
import { applyThemeAndOutdoorClasses } from './appSettings';
import { idbStorage, mirrorRawKeyToIDB } from './indexedDb';

export const PROFILES_REGISTRY_KEY = 'calistheflow_profiles_registry_v1';
export const PROFILE_VAULT_PREFIX = 'calistheflow_profile_vault_v1_';

/** Todas as chaves pertencentes a um perfil individual no aparelho */
export const PROFILE_SCOPED_KEYS = [
  'calistheflow_routines_v1',
  'calistheflow_history_v1',
  'calistheflow_settings_v1',
  'calistheflow_weekly_plan_v1',
  'calistheflow_user_profile_v1',
  'calistheflow_onboarding_draft_v1',
  'calistheflow_active_workout_backup_v1',
  'calistheflow_journey_progress_v1',
  'calistheflow_auto_backups_v1',
  'calistheflow_last_backup_export_date_v1',
  'calistheflow_safari_banner_dismissed_v1',
  'calistheflow_favorites_v1',
  'calistheflow_recents_v1',
  'calistheflow_prs_v1',
  'calistheflow_strength_assessments_v1',
  'calistheflow_skill_tree_progress_v1',
  'calistheflow_adaptive_progressions_v1',
  'calistheflow_adaptive_progression_decisions_v1',
  'calistheflow_skills_progress_v2',
  'calistheflow_programs_enrollments_v1',
  'calistheflow_training_goals_v1',
  'calistheflow_app_settings_v1',
  'calistheflow_avatar_settings_v1',
  'calistheflow_dashboard_modules_v1',
  'calistheflow_feature_flags_v1',
  'calisteflow_posture_history_v1',
  'calisteflow_posture_reminder_v1',
  'calisteflow_perceived_recovery_v1',
  'calisteflow_library_phase',
  'calistheflow_progress_photos_v1',
  'calistheflow_onboarding_dismissed',
  'calistheflow_health_disclaimer_accepted_v1',
  'calistheflow_funnel_events_v1',
  'calistheflow_diagnostics_v1',
] as const;

export type LocalProfileRole = 'pessoal' | 'aluno' | 'personal';

export interface LocalProfileMeta {
  id: string;
  name: string;
  role: LocalProfileRole;
  avatarEmoji: string;
  createdAt: string;
  updatedAt: string;
  pinHash?: string | null;
  pinSalt?: string | null;
}

export interface ProfilesRegistry {
  version: 1;
  activeProfileId: string;
  profiles: LocalProfileMeta[];
}

export interface ProfileVaultPayload {
  profileId: string;
  savedAt: string;
  data: Record<string, string>;
}

const DEFAULT_PROFILE_ID = 'default';

function createDefaultRegistry(): ProfilesRegistry {
  const now = new Date().toISOString();
  return {
    version: 1,
    activeProfileId: DEFAULT_PROFILE_ID,
    profiles: [
      {
        id: DEFAULT_PROFILE_ID,
        name: 'Perfil Principal',
        role: 'pessoal',
        avatarEmoji: '🤸',
        createdAt: now,
        updatedAt: now,
        pinHash: null,
        pinSalt: null,
      },
    ],
  };
}

export function validatePinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test((pin || '').trim());
}

/**
 * Gera hash local para PIN (SHA-256 via WebCrypto quando disponível + fallback offline determinístico).
 */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const normalized = `${salt}::calisteflow-pin::${pin.trim()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
      const bytes = Array.from(new Uint8Array(digest));
      return 'sha256:' + bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Fallback para ambientes HTTP sem WebCrypto
    }
  }

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyProfilePin(profile: LocalProfileMeta, pinAttempt?: string): Promise<boolean> {
  if (!profile.pinHash) return true;
  if (!pinAttempt || !validatePinFormat(pinAttempt)) return false;
  const computed = await hashPin(pinAttempt, profile.pinSalt || profile.id);
  return computed === profile.pinHash;
}

export function getProfilesRegistry(): ProfilesRegistry {
  if (typeof window === 'undefined') {
    return createDefaultRegistry();
  }
  try {
    const raw = localStorage.getItem(PROFILES_REGISTRY_KEY);
    if (!raw) {
      const initial = createDefaultRegistry();
      saveProfilesRegistry(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<ProfilesRegistry>;
    if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      const fallback = createDefaultRegistry();
      saveProfilesRegistry(fallback);
      return fallback;
    }
    const activeExists = parsed.profiles.some((p) => p.id === parsed.activeProfileId);
    return {
      version: 1,
      activeProfileId: activeExists && parsed.activeProfileId ? parsed.activeProfileId : parsed.profiles[0].id,
      profiles: parsed.profiles,
    };
  } catch {
    return createDefaultRegistry();
  }
}

export function saveProfilesRegistry(registry: ProfilesRegistry): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(registry);
    localStorage.setItem(PROFILES_REGISTRY_KEY, raw);
    mirrorRawKeyToIDB(PROFILES_REGISTRY_KEY, raw);
  } catch {
    // ignore storage quota errors
  }
}

export function getActiveProfile(): LocalProfileMeta {
  const reg = getProfilesRegistry();
  return reg.profiles.find((p) => p.id === reg.activeProfileId) || reg.profiles[0];
}

function captureScopedKeysFromLocalStorage(profileId: string): ProfileVaultPayload {
  const data: Record<string, string> = {};
  for (const key of PROFILE_SCOPED_KEYS) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) {
        data[key] = val;
      }
    } catch {
      // ignore
    }
  }
  return {
    profileId,
    savedAt: new Date().toISOString(),
    data,
  };
}

async function persistVault(vault: ProfileVaultPayload): Promise<void> {
  const vaultKey = `${PROFILE_VAULT_PREFIX}${vault.profileId}`;
  const raw = JSON.stringify(vault);
  // Salva sempre no IndexedDB (sem limite de 5 MB)
  await idbStorage.setKV(vaultKey, raw);
  // Espelho compacto no localStorage quando houver folga de cota
  if (raw.length < 350_000) {
    try {
      localStorage.setItem(vaultKey, raw);
    } catch {
      // Se localStorage estiver cheio (ex.: fotos), IndexedDB já garante persistência
    }
  }
}

async function loadVault(profileId: string): Promise<ProfileVaultPayload | null> {
  const vaultKey = `${PROFILE_VAULT_PREFIX}${profileId}`;
  try {
    const fromIdb = await idbStorage.getKV<string>(vaultKey);
    if (typeof fromIdb === 'string') {
      const parsed = JSON.parse(fromIdb) as ProfileVaultPayload;
      if (parsed && parsed.data && typeof parsed.data === 'object') return parsed;
    }
  } catch {
    // fallback para localStorage
  }

  try {
    const fromLs = localStorage.getItem(vaultKey);
    if (fromLs) {
      const parsed = JSON.parse(fromLs) as ProfileVaultPayload;
      if (parsed && parsed.data && typeof parsed.data === 'object') return parsed;
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Garante que o snapshot do perfil ativo fique salvo no seu cofre dedicado antes de sair/trocar.
 */
export async function syncCurrentProfileVault(): Promise<void> {
  if (typeof window === 'undefined') return;
  const active = getActiveProfile();
  const payload = captureScopedKeysFromLocalStorage(active.id);
  await persistVault(payload);
}

function clearActiveScopedStorage(): void {
  for (const key of PROFILE_SCOPED_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('calistheflow_inapp_reminder_dismissed_') || k === 'calistheflow_last_backup_date')) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

async function applyProfileDataToActiveStorage(data: Record<string, string>): Promise<void> {
  clearActiveScopedStorage();
  await idbStorage.clear('sessions');
  await idbStorage.clear('routines');

  // Remove chaves antigas do perfil anterior em kv_store mantendo registry e cofres intactos
  for (const key of PROFILE_SCOPED_KEYS) {
    if (data[key] === undefined) {
      await idbStorage.delete('kv_store', key);
    }
  }

  for (const [key, rawValue] of Object.entries(data)) {
    if (typeof rawValue !== 'string') continue;
    try {
      localStorage.setItem(key, rawValue);
    } catch {
      // ignore quota
    }
    await idbStorage.setKV(key, rawValue);
  }

  // Atualiza stores dedicadas do IndexedDB com os dados do novo perfil ativo
  try {
    if (data.calistheflow_history_v1) {
      const parsedSessions = JSON.parse(data.calistheflow_history_v1) as WorkoutSession[];
      if (Array.isArray(parsedSessions) && parsedSessions.length > 0) {
        await idbStorage.putMany('sessions', parsedSessions);
      }
    }
  } catch {
    // ignore
  }

  try {
    if (data.calistheflow_routines_v1) {
      const parsedRoutines = JSON.parse(data.calistheflow_routines_v1) as Routine[];
      if (Array.isArray(parsedRoutines) && parsedRoutines.length > 0) {
        await idbStorage.putMany('routines', parsedRoutines);
      }
    }
  } catch {
    // ignore
  }

  // Reaplica o tema do perfil ativado
  try {
    const rawSettings = data.calistheflow_app_settings_v1;
    if (rawSettings) {
      const parsedSettings = JSON.parse(rawSettings);
      applyThemeAndOutdoorClasses(parsedSettings.theme || 'dark', Boolean(parsedSettings.outdoorMode));
    } else {
      applyThemeAndOutdoorClasses('dark', false);
    }
  } catch {
    applyThemeAndOutdoorClasses('dark', false);
  }
}

function buildFreshProfileData(): Record<string, string> {
  let deviceDisclaimer = 'false';
  try {
    if (localStorage.getItem('calistheflow_health_disclaimer_accepted_v1') === 'true') {
      deviceDisclaimer = 'true';
    }
  } catch {
    // ignore
  }

  const freshData: Record<string, string> = {
    calistheflow_routines_v1: JSON.stringify(DEFAULT_ROUTINES),
    calistheflow_history_v1: JSON.stringify([]),
    calistheflow_prs_v1: JSON.stringify({}),
    calistheflow_onboarding_dismissed: 'true',
  };
  if (deviceDisclaimer === 'true') {
    freshData.calistheflow_health_disclaimer_accepted_v1 = 'true';
  }
  return freshData;
}

/**
 * Cria um novo perfil local isolado (com histórico, rotinas, recordes e ajustes independentes).
 */
export async function createLocalProfile(input: {
  name: string;
  role: LocalProfileRole;
  avatarEmoji?: string;
  pin?: string;
  switchToNew?: boolean;
}): Promise<{ success: boolean; profile?: LocalProfileMeta; error?: string }> {
  const trimmedName = (input.name || '').trim();
  if (trimmedName.length < 2) {
    return { success: false, error: 'Informe um nome com pelo menos 2 caracteres.' };
  }

  if (input.pin && input.pin.trim() !== '' && !validatePinFormat(input.pin)) {
    return { success: false, error: 'O PIN opcional deve ter de 4 a 6 dígitos numéricos.' };
  }

  const registry = getProfilesRegistry();
  const id = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  const pinSalt = `${id}-${Math.random().toString(36).slice(2, 8)}`;
  const pinHash = input.pin && input.pin.trim() ? await hashPin(input.pin.trim(), pinSalt) : null;

  const newProfile: LocalProfileMeta = {
    id,
    name: trimmedName.slice(0, 40),
    role: input.role,
    avatarEmoji: input.avatarEmoji || (input.role === 'personal' ? '📋' : input.role === 'aluno' ? '💪' : '🤸'),
    createdAt: now,
    updatedAt: now,
    pinHash,
    pinSalt: pinHash ? pinSalt : null,
  };

  // Salva o estado atual antes de criar e preparar o cofre do novo perfil
  await syncCurrentProfileVault();

  const freshVault: ProfileVaultPayload = {
    profileId: id,
    savedAt: now,
    data: buildFreshProfileData(),
  };
  await persistVault(freshVault);

  const nextRegistry: ProfilesRegistry = {
    ...registry,
    profiles: [...registry.profiles, newProfile],
  };
  saveProfilesRegistry(nextRegistry);

  if (input.switchToNew) {
    await switchActiveProfile(id, input.pin?.trim());
  }

  return { success: true, profile: newProfile };
}

/**
 * Troca rapidamente para outro perfil local, isolando 100% os dados em localStorage e IndexedDB.
 */
export async function switchActiveProfile(
  targetId: string,
  pinAttempt?: string
): Promise<{ success: boolean; error?: string; requiresPin?: boolean }> {
  const registry = getProfilesRegistry();
  const target = registry.profiles.find((p) => p.id === targetId);
  if (!target) {
    return { success: false, error: 'Perfil não encontrado.' };
  }

  if (target.id === registry.activeProfileId) {
    return { success: true };
  }

  if (target.pinHash) {
    const ok = await verifyProfilePin(target, pinAttempt);
    if (!ok) {
      return {
        success: false,
        requiresPin: true,
        error: pinAttempt ? 'PIN incorreto. Tente novamente.' : 'Este perfil é protegido por PIN.',
      };
    }
  }

  // 1. Persiste cofre do perfil atual
  await syncCurrentProfileVault();

  // 2. Carrega cofre do perfil destino (ou cria dados limpos caso ainda não exista)
  const targetVault = await loadVault(targetId);
  const nextData = targetVault ? targetVault.data : buildFreshProfileData();

  // 3. Aplica dados isolados no storage ativo e no IndexedDB
  await applyProfileDataToActiveStorage(nextData);

  // 4. Atualiza registro de perfil ativo
  const nextRegistry: ProfilesRegistry = {
    ...registry,
    activeProfileId: targetId,
    profiles: registry.profiles.map((p) =>
      p.id === targetId ? { ...p, updatedAt: new Date().toISOString() } : p
    ),
  };
  saveProfilesRegistry(nextRegistry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('calisteflow-profile-changed', { detail: { profileId: targetId } }));
  }

  return { success: true };
}

export function updateProfileMeta(
  profileId: string,
  updates: { name?: string; role?: LocalProfileRole; avatarEmoji?: string }
): { success: boolean; error?: string } {
  const registry = getProfilesRegistry();
  const existing = registry.profiles.find((p) => p.id === profileId);
  if (!existing) return { success: false, error: 'Perfil não encontrado.' };

  if (updates.name !== undefined && updates.name.trim().length < 2) {
    return { success: false, error: 'Nome deve ter pelo menos 2 caracteres.' };
  }

  const nextRegistry: ProfilesRegistry = {
    ...registry,
    profiles: registry.profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            ...(updates.name !== undefined ? { name: updates.name.trim().slice(0, 40) } : {}),
            ...(updates.role !== undefined ? { role: updates.role } : {}),
            ...(updates.avatarEmoji !== undefined ? { avatarEmoji: updates.avatarEmoji } : {}),
            updatedAt: new Date().toISOString(),
          }
        : p
    ),
  };
  saveProfilesRegistry(nextRegistry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('calisteflow-profile-changed', { detail: { profileId } }));
  }

  return { success: true };
}

export async function setOrRemoveProfilePin(
  profileId: string,
  options: { currentPin?: string; newPin: string | null }
): Promise<{ success: boolean; error?: string }> {
  const registry = getProfilesRegistry();
  const target = registry.profiles.find((p) => p.id === profileId);
  if (!target) return { success: false, error: 'Perfil não encontrado.' };

  if (target.pinHash) {
    const ok = await verifyProfilePin(target, options.currentPin);
    if (!ok) {
      return { success: false, error: 'PIN atual incorreto.' };
    }
  }

  let nextHash: string | null = null;
  let nextSalt: string | null = null;
  if (options.newPin !== null && options.newPin.trim() !== '') {
    if (!validatePinFormat(options.newPin)) {
      return { success: false, error: 'O PIN deve conter de 4 a 6 dígitos numéricos.' };
    }
    nextSalt = `${profileId}-${Math.random().toString(36).slice(2, 8)}`;
    nextHash = await hashPin(options.newPin.trim(), nextSalt);
  }

  const nextRegistry: ProfilesRegistry = {
    ...registry,
    profiles: registry.profiles.map((p) =>
      p.id === profileId
        ? { ...p, pinHash: nextHash, pinSalt: nextSalt, updatedAt: new Date().toISOString() }
        : p
    ),
  };
  saveProfilesRegistry(nextRegistry);
  return { success: true };
}

/**
 * Exclui um perfil local e seu cofre após validação de PIN (se configurado) e preservação de ao menos 1 perfil.
 */
export async function deleteLocalProfile(
  profileId: string,
  pinAttempt?: string
): Promise<{ success: boolean; error?: string }> {
  const registry = getProfilesRegistry();
  if (registry.profiles.length <= 1) {
    return { success: false, error: 'É necessário manter ao menos 1 perfil ativo no aparelho.' };
  }

  const target = registry.profiles.find((p) => p.id === profileId);
  if (!target) {
    return { success: false, error: 'Perfil não encontrado.' };
  }

  if (target.pinHash) {
    const ok = await verifyProfilePin(target, pinAttempt);
    if (!ok) {
      return { success: false, error: 'PIN incorreto para excluir este perfil.' };
    }
  }

  // Se estiver ativo, troca antes para outro perfil (sem exigir PIN do fallback caso não tenha)
  if (registry.activeProfileId === profileId) {
    const fallback = registry.profiles.find((p) => p.id !== profileId && !p.pinHash) ||
      registry.profiles.find((p) => p.id !== profileId);
    if (!fallback) {
      return { success: false, error: 'Nenhum perfil alternativo disponível.' };
    }
    if (fallback.pinHash) {
      return {
        success: false,
        error: 'Troque manualmente para outro perfil protegido por PIN antes de excluir o perfil atual.',
      };
    }
    await switchActiveProfile(fallback.id);
  }

  const updatedReg = getProfilesRegistry();
  const nextRegistry: ProfilesRegistry = {
    ...updatedReg,
    profiles: updatedReg.profiles.filter((p) => p.id !== profileId),
  };
  saveProfilesRegistry(nextRegistry);

  const vaultKey = `${PROFILE_VAULT_PREFIX}${profileId}`;
  try {
    localStorage.removeItem(vaultKey);
  } catch {
    // ignore
  }
  await idbStorage.delete('kv_store', vaultKey);

  return { success: true };
}

