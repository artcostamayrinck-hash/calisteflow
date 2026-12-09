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
    <div role="alert" className="bg-rose-950/70 border-b border-rose-500/40 px-4 py-2.5">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2">
          <AlertTriangle aria-hidden="true" className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-100">
            <p className="font-bold">{latest.message}</p>
            <p className="text-rose-200/80 mt-0.5">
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
              className="flex-1 sm:flex-none min-h-11 px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-black text-xs transition active:scale-95 flex items-center justify-center gap-1.5"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
              Restaurar cópia
            </button>
          )}
          <button
            type="button"
            onClick={dismissStorageHealthWarnings}
            aria-label="Dispensar aviso de dados"
            className="tap-icon min-h-11 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-rose-100 font-semibold text-xs transition flex items-center justify-center"
          >
            <X aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}