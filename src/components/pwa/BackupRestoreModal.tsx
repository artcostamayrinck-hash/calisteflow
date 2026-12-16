import React, { useState, useRef } from 'react';
import {
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
  FileJson,
  Database,
  History,
  ShieldCheck,
  RefreshCw,
  Clock,
} from 'lucide-react';
import {
  downloadFullBackupFile,
  validateBackupBundle,
  importBackupFromJSON,
  getWorkoutHistory,
  getStoredRoutines,
  getPersonalRecords,
  getAutomaticDataBackups,
  restoreDataBackup,
  type BackupValidationResult,
} from '../../utils/storage';
import { soundManager } from '../../utils/audio';

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataRestored?: () => void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  onClose,
  onDataRestored,
}) => {
  const [selectedFileContent, setSelectedFileContent] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<BackupValidationResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [pendingImportConfirm, setPendingImportConfirm] = useState<boolean>(false);
  const [pendingAutoBackupId, setPendingAutoBackupId] = useState<string | null>(null);
  const [autoBackups, setAutoBackups] = useState(getAutomaticDataBackups);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const currentHistory = getWorkoutHistory();
  const currentRoutines = getStoredRoutines();
  const currentPRs = getPersonalRecords();
  const prsCount = Object.keys(currentPRs).length;

  const handleExport = async () => {
    soundManager.triggerHaptic([30]);
    const success = await downloadFullBackupFile();
    if (success) {
      soundManager.playSuccessChime();
      setStatusMessage({
        type: 'success',
        text: 'Arquivo de backup exportado com sucesso! Salve-o em local seguro.',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Não foi possível gerar o arquivo de backup no seu navegador.',
      });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    soundManager.triggerHaptic([20]);
    setIsProcessing(true);
    setStatusMessage(null);

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const text = event.target?.result as string;
        setSelectedFileContent(text);
        const parsed = JSON.parse(text);
        const validation = validateBackupBundle(parsed);
        setValidationResult(validation);

        if (!validation.valid) {
          setStatusMessage({
            type: 'error',
            text: validation.error || 'O arquivo selecionado não contém uma estrutura de backup válida.',
          });
        }
      } catch (err) {
        setValidationResult({
          valid: false,
          error: `Falha ao ler o arquivo JSON: ${err instanceof Error ? err.message : 'Sintaxe inválida'}`,
        });
        setStatusMessage({
          type: 'error',
          text: 'O arquivo selecionado não é um arquivo JSON legível.',
        });
      } finally {
        setIsProcessing(false);
      }
    };

    reader.onerror = () => {
      setIsProcessing(false);
      setStatusMessage({
        type: 'error',
        text: 'Erro ao ler o arquivo do dispositivo.',
      });
    };

    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!selectedFileContent || !validationResult?.valid) return;

    soundManager.triggerHaptic([50]);
    setIsProcessing(true);
    setPendingImportConfirm(false);

    const result = await importBackupFromJSON(selectedFileContent);

    if (result.success) {
      soundManager.playSuccessChime();
      setStatusMessage({
        type: 'success',
        text: `Backup restaurado com sucesso! (${result.summary?.historyCount || 0} treinos, ${result.summary?.routinesCount || 0} rotinas, ${result.summary?.prsCount || 0} recordes).`,
      });
      setSelectedFileContent(null);
      setValidationResult(null);
      setAutoBackups(getAutomaticDataBackups());

      if (onDataRestored) {
        onDataRestored();
      }

      // Opcional: recarregar suavemente a aplicação após breve timeout
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } else {
      setStatusMessage({
        type: 'error',
        text: result.message,
      });
    }

    setIsProcessing(false);
  };

  const handleRestoreAutoBackup = (backupId: string) => {
    setPendingAutoBackupId(null);
    soundManager.triggerHaptic([40]);
    const ok = restoreDataBackup(backupId);
    if (ok) {
      soundManager.playSuccessChime();
      setStatusMessage({
        type: 'success',
        text: 'Ponto de restauração automático recuperado com sucesso!',
      });
      if (onDataRestored) onDataRestored();
      setTimeout(() => window.location.reload(), 1200);
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Falha ao restaurar ponto automático.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[min(90dvh,calc(100dvh-2rem))] bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] flex flex-col overflow-hidden text-[var(--cf-text)]"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-[var(--cf-border)] flex items-center justify-between shrink-0 bg-[var(--cf-surface)]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-[var(--cf-radius-lg)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] flex items-center justify-center text-[var(--cf-accent)]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Backup & Restauração</h2>
              <p className="text-xs text-[var(--cf-muted)]">
                Segurança offline e portabilidade total dos seus dados
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-[var(--cf-radius-md)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] transition"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo Rolável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Status Message */}
          {statusMessage && (
            <div
              className={`p-3.5 rounded-[var(--cf-radius-lg)] border flex items-start gap-2.5 text-xs animate-in fade-in duration-150 ${
                statusMessage.type === 'success'
                  ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
                  : statusMessage.type === 'error'
                  ? 'bg-[var(--cf-danger-bg)] border-[var(--cf-danger)] text-[var(--cf-danger)]'
                  : 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--cf-accent)] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[var(--cf-danger)] shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{statusMessage.text}</span>
            </div>
          )}

          {/* Resumo dos Dados Atuais no Aparelho */}
          <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--cf-muted)]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[var(--cf-accent)]" />
                Dados Salvos no Dispositivo
              </span>
              <span className="text-[0.75rem] text-[var(--cf-accent)] font-mono bg-[var(--cf-green-bg)] px-2 py-0.5 rounded-md border border-[var(--cf-green-line)]">
                100% Offline
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)]">
                <span className="text-lg font-bold text-[var(--cf-text)] font-mono">{currentHistory.length}</span>
                <span className="text-[0.75rem] text-[var(--cf-muted)] block">Treinos</span>
              </div>
              <div className="p-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)]">
                <span className="text-lg font-bold text-[var(--cf-text)] font-mono">{currentRoutines.length}</span>
                <span className="text-[0.75rem] text-[var(--cf-muted)] block">Rotinas</span>
              </div>
              <div className="p-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)]">
                <span className="text-lg font-bold text-[var(--cf-text)] font-mono">{prsCount}</span>
                <span className="text-[0.75rem] text-[var(--cf-muted)] block">Recordes</span>
              </div>
            </div>
          </div>

          {/* Seção 1: Exportar Backup Completo */}
          <div className="p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--cf-accent)] flex items-center gap-1.5">
                  <Download className="w-4 h-4" />
                  Exportar Backup Completo (JSON)
                </h3>
                <p className="text-xs text-[var(--cf-muted)] mt-1 leading-relaxed">
                  Baixe um arquivo seguro com todo o seu histórico, recordes pessoais, rotinas personalizadas e progresso na calistenia.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] hover:bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-xs flex items-center justify-center gap-2 transition active:scale-98"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Baixar Arquivo de Backup (.json)</span>
            </button>
          </div>

          {/* Seção 2: Importar e Restaurar Backup */}
          <div className="p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--cf-accent)] flex items-center gap-1.5">
                <Upload className="w-4 h-4" />
                Restaurar Backup de um Arquivo
              </h3>
              <p className="text-xs text-[var(--cf-muted)] mt-1 leading-relaxed">
                Envie um arquivo <code className="text-[var(--cf-accent)] bg-[var(--cf-bg)] px-1 py-0.5 rounded">.json</code> exportado anteriormente para transferir seus treinos para este aparelho.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] px-4 py-3 rounded-[var(--cf-radius-md)] border-2 border-dashed border-[var(--cf-border)] hover:border-[var(--cf-green-line)] bg-[var(--cf-surface-2)] hover:bg-[var(--cf-accent)]/5 text-[var(--cf-text)] text-xs font-bold flex items-center justify-center gap-2 transition active:scale-98"
            >
              <FileJson className="w-4 h-4 text-[var(--cf-accent)]" />
              <span>Selecionar Arquivo .json de Backup</span>
            </button>

            {/* Prévia do Backup Selecionado */}
            {validationResult?.valid && validationResult.summary && (
              <div className="p-3.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--cf-accent)]">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--cf-accent)]" />
                    Arquivo Válido Encontrado
                  </span>
                  <span className="text-[0.75rem] font-mono text-[var(--cf-muted)]">
                    {validationResult.summary.exportedAt
                      ? new Date(validationResult.summary.exportedAt).toLocaleDateString('pt-BR')
                      : 'Data recente'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-[var(--cf-surface)] p-2 rounded-[var(--cf-radius-sm)] border border-[var(--cf-green-line)]">
                    <div className="font-mono font-bold text-[var(--cf-accent)] text-sm">
                      {validationResult.summary.historyCount}
                    </div>
                    <div className="text-[0.75rem] text-[var(--cf-muted)]">Treinos</div>
                  </div>
                  <div className="bg-[var(--cf-surface)] p-2 rounded-[var(--cf-radius-sm)] border border-[var(--cf-green-line)]">
                    <div className="font-mono font-bold text-[var(--cf-accent)] text-sm">
                      {validationResult.summary.routinesCount}
                    </div>
                    <div className="text-[0.75rem] text-[var(--cf-muted)]">Rotinas</div>
                  </div>
                  <div className="bg-[var(--cf-surface)] p-2 rounded-[var(--cf-radius-sm)] border border-[var(--cf-green-line)]">
                    <div className="font-mono font-bold text-[var(--cf-accent)] text-sm">
                      {validationResult.summary.prsCount}
                    </div>
                    <div className="text-[0.75rem] text-[var(--cf-muted)]">Recordes</div>
                  </div>
                </div>

                {pendingImportConfirm ? (
                  <div className="mt-1 p-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-warn)] bg-[var(--cf-warn-bg)] space-y-2">
                    <p className="text-[0.75rem] text-[var(--cf-warn)]">A restauração substitui os dados atuais. Um backup de segurança é criado antes.</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={isProcessing}
                        className="flex-1 min-h-[44px] px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-warn)] text-[var(--cf-accent-ink)] font-bold text-xs"
                      >
                        Confirmar restauração
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingImportConfirm(false)}
                        className="flex-1 min-h-[44px] px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[var(--cf-text)] font-semibold text-xs"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPendingImportConfirm(true)}
                    disabled={isProcessing}
                    className="w-full min-h-[48px] py-2.5 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] hover:bg-[var(--cf-accent-strong)] text-[var(--cf-accent-ink)] font-bold text-xs flex items-center justify-center gap-2 transition active:scale-98 mt-1"
                  >
                    <RefreshCw className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} />
                    <span>Restaurar Todos os Dados Agora</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Seção 3: Pontos de Restauração Automáticos */}
          {autoBackups && autoBackups.length > 0 && (
            <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[var(--cf-muted)]">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[var(--cf-warn)]" />
                  Pontos de Restauração de Segurança
                </span>
                <span className="text-[0.75rem] text-[var(--cf-muted)]">Automáticos</span>
              </div>
              <div className="space-y-1.5">
                {autoBackups.map(b => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[var(--cf-text)] font-semibold text-[0.75rem]">
                        <Clock className="w-3 h-3 text-[var(--cf-muted)]" />
                        {new Date(b.timestamp).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      <div className="text-[0.75rem] text-[var(--cf-muted)]">
                        {b.historyCount} treinos • {b.routinesCount} rotinas
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingAutoBackupId(pendingAutoBackupId === b.id ? null : b.id)}
                      className="px-2.5 py-1.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] hover:bg-[var(--cf-track)] text-[var(--cf-text)] text-[0.75rem] font-bold active:scale-95 transition"
                    >
                      {pendingAutoBackupId === b.id ? 'Cancelar' : 'Restaurar'}
                    </button>
                    {pendingAutoBackupId === b.id && (
                      <button
                        type="button"
                        onClick={() => handleRestoreAutoBackup(b.id)}
                        className="px-2.5 py-1.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-warn)] text-[var(--cf-accent-ink)] text-[0.75rem] font-bold active:scale-95 transition"
                      >
                        Confirmar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

