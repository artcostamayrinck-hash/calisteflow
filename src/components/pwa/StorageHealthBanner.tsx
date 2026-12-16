import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import {
  STORAGE_WARNING_EVENT,
  dismissStorageHealthWarnings,
  getAutomaticDataBackups,
  getStorageHealthWarnings,
  restoreLatestAutomaticBackup,
  type StorageHealthWarning,
} from '../../utils/storage';

/**
 * Avisa quando um dado salvo estava corrompido ou não coube no aparelho.
 * Oferece a restauração do backup automático mais recente, quando existe.
 */
export function StorageHealthBanner() {
  const [warnings, setWarnings] = useState<StorageHealthWarning[]>(() => getStorageHealthWarnings());
  const [hasBackup, setHasBackup] = useState<boolean>(() => getAutomaticDataBackups().length > 0);

  useEffect(() => {
    const sync = () => {
      setWarnings(getStorageHealthWarnings());
      setHasBackup(getAutomaticDataBackups().length > 0);
    };
    sync();
    window.addEventListener(STORAGE_WARNING_EVENT, sync);
    return () => window.removeEventListener(STORAGE_WARNING_EVENT, sync);
  }, []);

  if (warnings.length === 0) return null;

  const latest = warnings[0];

  const handleRestore = () => {
    if (restoreLatestAutomaticBackup()) {
      window.location.reload();
    } else {
      dismissStorageHealthWarnings();
    }
  };

  return (
    <div role="alert" className="bg-[var(--cf-danger-bg)] border-b border-[var(--cf-danger)] px-4 py-2.5">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2">
          <AlertTriangle aria-hidden="true" className="w-4 h-4 text-[var(--cf-danger)] shrink-0 mt-0.5" />
          <div className="text-[0.75rem] text-[var(--cf-danger)]">
            <p className="font-semibold">{latest.message}</p>
            <p className="text-[var(--cf-text)] mt-0.5">
              {hasBackup
                ? 'Você pode restaurar a cópia automática mais recente.'
                : 'Importe um arquivo de backup na tela de Histórico para recuperar.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {hasBackup && (
            <button
              type="button"
              onClick={handleRestore}
              className="flex-1 sm:flex-none min-h-11 px-3.5 py-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger)] hover:opacity-90 text-[var(--cf-accent-ink)] font-bold text-[0.75rem] transition active:scale-[0.98] flex items-center justify-center gap-1.5"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
              Restaurar cópia
            </button>
          )}
          <button
            type="button"
            onClick={dismissStorageHealthWarnings}
            aria-label="Dispensar aviso de dados"
            className="tap-icon min-h-11 px-3 py-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] hover:bg-[var(--cf-track)] text-[var(--cf-danger)] font-semibold text-[0.75rem] transition flex items-center justify-center"
          >
            <X aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}