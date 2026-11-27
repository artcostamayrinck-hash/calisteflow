import React from 'react';
import { soundManager } from '../../utils/audio';
import {
  ShieldCheck,
  Lock,
  EyeOff,
  Database,
  FileDown,
  X,
} from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { downloadFullBackupFile } from '../../utils/storage';

interface PrivacyLgpdModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyLgpdModal: React.FC<PrivacyLgpdModalProps> = ({
  isOpen,
  onClose,
}) => {
  useBodyScrollLock(isOpen, onClose);

  if (!isOpen) return null;

  const handleExport = () => {
    soundManager.triggerHaptic([20]);
    downloadFullBackupFile();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-lgpd-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-200"
    >
      <div className="w-full max-w-lg glass-panel border border-emerald-500/30 rounded-3xl shadow-2xl p-5 sm:p-7 flex flex-col space-y-4 max-h-[min(92dvh,calc(100dvh-2rem))] overflow-hidden bg-slate-900/95 text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                Privacidade &amp; LGPD (Lei nº 13.709/2018)
              </span>
              <h2 id="privacy-lgpd-title" className="text-lg font-black text-slate-100 tracking-tight">
                Privacidade 100% Local
              </h2>
            </div>
          </div>
          <button
            onClick={() => {
              soundManager.triggerHaptic([15]);
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-200 text-xs flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white block font-semibold mb-0.5">Seus dados pertencem a você</strong>
              O CalisteFlow é um aplicativo offline-first. Não possuímos servidores centrais de coleta de dados pessoais, telemetria invasiva ou cookies de rastreamento.
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-2.5">
              <Database className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-200 text-xs">Armazenamento Exclusivo no Dispositivo</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Todas as suas rotinas, registros de PRs, volume semanal e histórico de treinos ficam gravados localmente no seu navegador através de IndexedDB e LocalStorage.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <EyeOff className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-200 text-xs">Câmera e Espelho Biomecânico Sem Gravação</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Ao usar a câmera no Espelho Biomecânico, o processamento da imagem é puramente local em tempo real no seu processador/GPU. Nenhum fotograma é gravado, armazenado ou enviado pela rede.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-200 text-xs">Direitos do Titular (Art. 18 LGPD)</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Você tem o direito inalienável de portabilidade e exclusão: exporte seu backup JSON completo a qualquer momento ou limpe o banco local nas configurações do aplicativo.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-2 shrink-0">
          <button
            onClick={handleExport}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 border border-white/10 transition-colors"
          >
            <FileDown className="w-4 h-4 text-emerald-400" />
            Exportar Meus Dados (JSON)
          </button>
          <button
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onClose();
            }}
            className="py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-lg shadow-emerald-900/30"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
