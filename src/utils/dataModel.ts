/** Versão do modelo de dados pessoal (Fase 7, decisão 24). */
export const PERSONAL_DATA_MODEL = 'personal-1';
export const DATA_MODEL_LOCAL_KEY = 'calistheflow_data_model_version';

export function getLocalDataModelVersion(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(DATA_MODEL_LOCAL_KEY);
  } catch {
    return null;
  }
}

export function isPersonalDataModel(): boolean {
  return getLocalDataModelVersion() === PERSONAL_DATA_MODEL;
}

export function setLocalDataModelVersion(version: string): void {
  try {
    localStorage.setItem(DATA_MODEL_LOCAL_KEY, version);
  } catch {
    // sem quota: o estado em memória continua válido nesta sessão
  }
}