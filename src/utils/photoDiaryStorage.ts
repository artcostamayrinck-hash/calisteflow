/**
 * Diário Fotográfico Privado Local (6.2)
 * Armazena fotos comprimidas no IndexedDB (store 'photos', isolado por perfil) com Fallback/Metadados locais,
 * bloqueio opcional por PIN (hash SHA-256 local), exportação e exclusão total com confirmação.
 */

import { idbStorage } from './indexedDb';
import { getActiveProfile } from './profileManager';

export type PhotoAngle = 'frente' | 'perfil' | 'costas';

export interface ProgressPhotoEntry {
  id: string;
  profileId: string;
  date: string; // YYYY-MM-DD
  angle: PhotoAngle;
  note?: string;
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
}

const PHOTO_META_LS_KEY = 'calistheflow_progress_photos_v1';
const PHOTO_PIN_LS_KEY = 'calistheflow_photo_diary_pin_v1';

export const PHOTO_ANGLE_LABELS: Record<PhotoAngle, string> = {
  frente: 'Frente',
  perfil: 'Perfil',
  costas: 'Costas',
};

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-secure test contexts
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

export function getPhotoDiaryPinConfig(): { enabled: boolean; hash?: string } {
  try {
    const raw = localStorage.getItem(PHOTO_PIN_LS_KEY);
    if (!raw) return { enabled: false };
    const parsed = JSON.parse(raw) as { enabled?: boolean; hash?: string };
    return {
      enabled: Boolean(parsed.enabled && parsed.hash),
      hash: parsed.hash,
    };
  } catch {
    return { enabled: false };
  }
}

export async function setPhotoDiaryPin(pin: string): Promise<void> {
  const clean = pin.trim();
  const profileId = getActiveProfile().id;
  const hash = await sha256Hex(`calisteflow-diary:${profileId}:${clean}`);
  localStorage.setItem(PHOTO_PIN_LS_KEY, JSON.stringify({ enabled: true, hash }));
}

export function clearPhotoDiaryPin(): void {
  try {
    localStorage.removeItem(PHOTO_PIN_LS_KEY);
  } catch {
    // ignore
  }
}

export async function verifyPhotoDiaryPin(pin: string): Promise<boolean> {
  const cfg = getPhotoDiaryPinConfig();
  if (!cfg.enabled || !cfg.hash) return true;
  const profileId = getActiveProfile().id;
  const candidate = await sha256Hex(`calisteflow-diary:${profileId}:${pin.trim()}`);
  return candidate === cfg.hash;
}

/**
 * Redimensiona e comprime imagem no cliente (máx 960px, JPEG 0.78) antes de salvar localmente.
 */
export async function compressPhotoFile(
  file: File,
  maxDimension = 960,
  quality = 0.78
): Promise<{ dataUrl: string; width: number; height: number; bytes: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = objectUrl;
    });

    const ratio = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || maxDimension) * ratio));
    const targetH = Math.max(1, Math.round((img.height || maxDimension) * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D indisponível para comprimir foto localmente.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bytes = Math.round((dataUrl.length * 3) / 4);
    return { dataUrl, width: targetW, height: targetH, bytes };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function syncCompactIndexToLocalStorage(entries: ProgressPhotoEntry[]): void {
  try {
    // Mantém resumo leve em localStorage apenas se couber confortavelmente (< 1.5 MB)
    const serialized = JSON.stringify(entries);
    if (serialized.length < 1_500_000) {
      localStorage.setItem(PHOTO_META_LS_KEY, serialized);
    } else {
      const compactMeta = entries.map(e => ({
        ...e,
        dataUrl: '',
      }));
      localStorage.setItem(PHOTO_META_LS_KEY, JSON.stringify(compactMeta));
    }
  } catch {
    // QuotaExceededError silencioso no espelho localStorage; IndexedDB é a fonte principal
  }
}

export async function listProfilePhotos(): Promise<ProgressPhotoEntry[]> {
  const profileId = getActiveProfile().id;
  try {
    const allIdb = await idbStorage.getAll<ProgressPhotoEntry>('photos');
    const filtered = allIdb
      .filter(p => p && (p.profileId === profileId || (!p.profileId && profileId === 'default')))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (filtered.length > 0) {
      return filtered;
    }
  } catch {
    // fallback para localStorage se IDB falhar
  }

  try {
    const raw = localStorage.getItem(PHOTO_META_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ProgressPhotoEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(p => p && p.dataUrl && (p.profileId === profileId || (!p.profileId && profileId === 'default')))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return [];
  }
}

export async function getAllPhotosForBackup(): Promise<ProgressPhotoEntry[]> {
  try {
    const idbPhotos = await idbStorage.getAll<ProgressPhotoEntry>('photos');
    if (idbPhotos.length > 0) return idbPhotos;
  } catch {
    // fallback
  }
  try {
    const raw = localStorage.getItem(PHOTO_META_LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as ProgressPhotoEntry[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveProgressPhoto(
  input: Omit<ProgressPhotoEntry, 'id' | 'profileId' | 'createdAt'>
): Promise<{ success: boolean; entry?: ProgressPhotoEntry; error?: string }> {
  const profileId = getActiveProfile().id;
  const entry: ProgressPhotoEntry = {
    ...input,
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    profileId,
    createdAt: new Date().toISOString(),
  };

  const status = await idbStorage.putWithStatus('photos', entry);
  if (status === 'quota_exceeded') {
    return {
      success: false,
      error: 'Espaço local esgotado (QuotaExceededError). Exporte ou remova fotos antigas para continuar salvando.',
    };
  }
  if (status === 'error') {
    // Tenta salvar direto em localStorage como plano B se IndexedDB estiver bloqueado (ex.: aba privada restrita)
    try {
      const current = await listProfilePhotos();
      const next = [entry, ...current];
      localStorage.setItem(PHOTO_META_LS_KEY, JSON.stringify(next));
      return { success: true, entry };
    } catch {
      return {
        success: false,
        error: 'Não foi possível salvar a foto neste aparelho (armazenamento cheio ou bloqueado).',
      };
    }
  }

  const allProfile = await listProfilePhotos();
  syncCompactIndexToLocalStorage(allProfile);
  return { success: true, entry };
}

export async function restorePhotosToIDB(photos: ProgressPhotoEntry[], mode: 'merge' | 'replace'): Promise<number> {
  if (!Array.isArray(photos)) return 0;
  if (mode === 'replace') {
    await idbStorage.clear('photos');
  }
  let count = 0;
  for (const photo of photos) {
    if (!photo || !photo.id || !photo.dataUrl) continue;
    const ok = await idbStorage.put('photos', {
      ...photo,
      profileId: photo.profileId || getActiveProfile().id,
    });
    if (ok) count++;
  }
  const all = await listProfilePhotos();
  syncCompactIndexToLocalStorage(all);
  return count;
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  await idbStorage.delete('photos', id);
  const allProfile = await listProfilePhotos();
  syncCompactIndexToLocalStorage(allProfile);
}

export async function deleteAllProfilePhotos(): Promise<void> {
  const profileId = getActiveProfile().id;
  const allIdb = await idbStorage.getAll<ProgressPhotoEntry>('photos');
  for (const photo of allIdb) {
    if (photo.profileId === profileId || (!photo.profileId && profileId === 'default')) {
      await idbStorage.delete('photos', photo.id);
    }
  }
  try {
    localStorage.setItem(PHOTO_META_LS_KEY, JSON.stringify([]));
  } catch {
    // ignore
  }
}

