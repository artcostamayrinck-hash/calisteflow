import React, { useState, useEffect } from 'react';
import { isIOS, isStandalone, requestPersistentStorage } from '../../utils/platform';
import {
  isSafariBannerDismissed,
  setSafariBannerDismissed,
  downloadFullBackupFile,
  getLastBackupExportDate,
} from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { ShieldAlert, Download, X, Share, PlusSquare, HardDrive } from 'lucide-react';

interface StorageRobustnessBannerProps {
  workoutCount: number;
}

export const StorageRobustnessBanner: React.FC<StorageRobustnessBannerProps> = ({ workoutCount }) => {
  const [showSafariAlert, setShowSafariAlert] = useState<boolean>(false);
  const [showBackupReminder, setShowBackupReminder] = useState<boolean>(false);
  const [showIosInstallGuide, setShowIosInstallGuide] = useState<boolean>(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean>(true);

  useEffect(() => {
    // 1. Request persistent storage automatically on mobile
    requestPersistentStorage().then(persisted => {
      setStoragePersisted(persisted);
    });

    // 2. Safari Inactivity Warning (iOS WebKit 7-day storage purge policy)
    // Only shows if running on iOS inside Safari tab (not standalone) and not previously dismissed
    if (isIOS() && !isStandalone() && !isSafariBannerDismissed()) {
      setShowSafariAlert(true);
    }

    // 3. Proactive Backup Reminder
    // If user has recorded workouts and hasn't exported a backup in 14+ days
    const lastBackupStr = getLastBackupExportDate();
    if (workoutCount >= 3) {
      if (!lastBackupStr) {
        setShowBackupReminder(true);
      } else {
        const lastBackupTime = new Date(lastBackupStr).getTime();
        const daysSinceLastBackup = (Date.now() - lastBackupTime) / (1000 * 60 * 60 * 24);
        if (daysSinceLastBackup >= 14) {
          setShowBackupReminder(true);
        }
      }
    }
  }, [workoutCount]);

  const handleDismissSafari = () => {
    soundManager.triggerHaptic([20]);
    setSafariBannerDismissed(true);
    setShowSafariAlert(false);
  };

  const handleDownloadBackup = () => {
    soundManager.triggerHaptic([40]);
    void downloadFullBackupFile();
    setShowBackupReminder(false);
  };

  if (!showSafariAlert && !showBackupReminder && !showIosInstallGuide) {
    return null;
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-4 pt-3 pb-1 space-y-2">
      {/* iOS Safari 7-day eviction warning */}
      {showSafariAlert && (
        <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] border border-[var(--cf-warn)] bg-[var(--cf-warn-bg)] text-[var(--cf-text)] animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-[var(--cf-radius-md)] bg-[var(--cf-warn-bg)] text-[var(--cf-warn)] flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--cf-warn)]">
                    Aviso do Safari iOS
                  </span>
                  {!storagePersisted && (
                    <span className="text-[0.75rem] px-1.5 py-0.2 rounded bg-[var(--cf-warn-bg)] text-[var(--cf-warn)] border border-[var(--cf-warn)] font-semibold">
                      Armazenamento transitório
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--cf-muted)] leading-relaxed">
                  No Safari do iPhone, dados de sites na aba podem ser limpos pela Apple após 7 dias de inatividade.
                  Para guardar seus dados com segurança perpétua, adicione à <strong className="text-[var(--cf-text)]">Tela de Início</strong> ou faça backups regulares.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <button
                    onClick={() => setShowIosInstallGuide(prev => !prev)}
                    className="min-h-11 text-xs font-bold text-[var(--cf-warn)] hover:text-[var(--cf-warn)] bg-[var(--cf-warn-bg)] hover:bg-[var(--cf-warn-bg)] px-3 py-1 rounded-[var(--cf-radius-md)] transition flex items-center gap-1.5"
                  >
                    <PlusSquare className="w-3.5 h-3.5" />
                    <span>Como Adicionar à Tela de Início</span>
                  </button>
                  <button
                    onClick={handleDownloadBackup}
                    className="min-h-11 text-xs font-bold text-[var(--cf-muted)] hover:text-[var(--cf-text)] bg-[var(--cf-surface-2)] hover:bg-[var(--cf-surface-2)] px-3 py-1 rounded-[var(--cf-radius-md)] transition flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--cf-accent)]" />
                    <span>Baixar Backup</span>
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={handleDismissSafari}
              className="min-h-11 min-w-11 flex items-center justify-center rounded-[var(--cf-radius-sm)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] shrink-0"
              title="Entendi e fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Illustrated Safari Install Drawer */}
          {showIosInstallGuide && (
            <div className="mt-3 pt-3 border-t border-[var(--cf-warn)] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[var(--cf-muted)] animate-in fade-in duration-200">
              <div className="flex items-center gap-2 bg-[var(--cf-bg)] p-2.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)]">
                <div className="w-7 h-7 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] flex items-center justify-center shrink-0">
                  <Share className="w-3.5 h-3.5 text-[var(--cf-accent)]" />
                </div>
                <div>
                  <strong className="block text-[var(--cf-text)] text-[0.75rem]">Passo 1</strong>
                  <span>Toque em Compartilhar no rodapé do Safari</span>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-[var(--cf-bg)] p-2.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)]">
                <div className="w-7 h-7 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] flex items-center justify-center shrink-0">
                  <PlusSquare className="w-3.5 h-3.5 text-[var(--cf-accent)]" />
                </div>
                <div>
                  <strong className="block text-[var(--cf-text)] text-[0.75rem]">Passo 2</strong>
                  <span>Selecione "Adicionar à Tela de Início"</span>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-[var(--cf-bg)] p-2.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)]">
                <div className="w-7 h-7 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] flex items-center justify-center shrink-0">
                  <HardDrive className="w-3.5 h-3.5 text-[var(--cf-accent)]" />
                </div>
                <div>
                  <strong className="block text-[var(--cf-text)] text-[0.75rem]">Passo 3</strong>
                  <span>Pronto! O app terá armazenamento isolado e durável</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Routine periodic backup reminder */}
      {showBackupReminder && !showSafariAlert && (
        <div className="p-3 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] border border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] flex items-center justify-between gap-3 animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[var(--cf-radius-sm)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)] flex items-center justify-center shrink-0">
              <HardDrive className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--cf-text)]">
                Seus treinos são preciosos! Que tal salvar uma cópia de segurança?
              </p>
              <span className="text-xs text-[var(--cf-muted)]">
                {workoutCount} treinos registrados no dispositivo
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadBackup}
              className="min-h-11 px-3 py-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] hover:bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-xs flex items-center gap-1.5 transition active:scale-95 "
            >
              <Download className="w-3 h-3" />
              <span>Salvar Backup</span>
            </button>
            <button
              onClick={() => setShowBackupReminder(false)}
              className="min-h-11 min-w-11 flex items-center justify-center rounded-[var(--cf-radius-sm)] text-[var(--cf-muted)] hover:text-[var(--cf-text)]"
              title="Lembrar mais tarde"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

