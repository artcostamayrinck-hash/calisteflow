import React, { useMemo, useState } from 'react';
import type { Routine } from '../../types';
import { getExerciseById } from '../../data/exercisesData';
import { encodeSharedRoutine, exportSharedRoutineJSON } from '../../utils/routineShareCodec';
import { QrCodeSvg } from '../common/QrCodeSvg';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { soundManager } from '../../utils/audio';
import {
  X,
  Share2,
  Printer,
  Copy,
  Check,
  QrCode,
  ShieldAlert,
  FileText,
  Link2,
  FileJson,
} from 'lucide-react';

interface RoutineShareModalProps {
  routine: Routine;
  onClose: () => void;
}

export const RoutineShareModal: React.FC<RoutineShareModalProps> = ({ routine, onClose }) => {
  useBodyScrollLock(true, onClose);

  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const sharedPayload = useMemo(() => encodeSharedRoutine(routine), [routine]);
  const supportsWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyWithFallback = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback abaixo via textarea temporário
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  };

  // Gera texto estruturado para envio no WhatsApp ou anotações
  const generateShareText = () => {
    const lines = [
      `🤸 CalisteFlow - ${routine.title}`,
      `⏱️ Duração estimada: ${routine.estimatedMinutes} min | Nível: ${routine.difficulty}`,
      `📋 Exercícios:`,
      ...routine.exercises.map((e, i) => {
        const name = getExerciseById(e.exerciseId)?.name || e.exerciseId;
        const target = e.targetReps ? `${e.targetReps} reps` : `${e.targetHoldSeconds}s isometria`;
        return `${i + 1}. ${name} - ${e.sets} séries x ${target} (descanso: ${e.restSeconds}s)`;
      }),
      '',
      `⚠️ Segurança: Pare se houver dor aguda articular. Não substitui acompanhamento de profissional (CREF).`,
      `Importar ficha offline no CalisteFlow: ${sharedPayload.url}`,
    ];
    return lines.join('\n');
  };

  const handleCopyText = async () => {
    soundManager.triggerHaptic([30]);
    const ok = await copyWithFallback(generateShareText());
    if (ok) {
      setCopiedText(true);
      setShareFeedback('Texto da ficha copiado.');
      setTimeout(() => setCopiedText(false), 2500);
    } else {
      setShareFeedback('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  const handleCopyLink = async () => {
    soundManager.triggerHaptic([30]);
    const ok = await copyWithFallback(sharedPayload.url);
    if (ok) {
      setCopiedLink(true);
      setShareFeedback('Link offline copiado.');
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      setShareFeedback('Use o QR Code ou baixe o arquivo .JSON abaixo.');
    }
  };

  const handleNativeShare = async () => {
    if (!supportsWebShare) return;
    soundManager.triggerHaptic([30]);
    try {
      await navigator.share({
        title: `CalisteFlow • ${routine.title}`,
        text: generateShareText(),
        url: sharedPayload.url,
      });
      setShareFeedback('Ficha compartilhada!');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        await handleCopyText();
      }
    }
  };

  const handleExportJson = () => {
    soundManager.triggerHaptic([25]);
    exportSharedRoutineJSON(routine);
  };

  const handlePrintPdf = () => {
    soundManager.triggerHaptic([30]);
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-routine-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-lg glass-panel border border-white/10 rounded-3xl shadow-2xl flex flex-col max-h-[min(94dvh,calc(100dvh-2rem))] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Share2 className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 id="share-routine-title" className="text-sm sm:text-base font-black text-slate-100">
                Compartilhar ou Exportar Ficha
              </h2>
              <p className="text-[11px] text-slate-400">
                {routine.title} • {routine.estimatedMinutes} min
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar compartilhamento"
            className="min-w-[48px] min-h-[48px] w-12 h-12 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {supportsWebShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-98 transition no-print"
            >
              <Share2 className="w-4 h-4 stroke-[2.5]" />
              Compartilhar com Apps do Celular
            </button>
          )}
          {shareFeedback && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 font-semibold text-center no-print">
              {shareFeedback}
            </div>
          )}
          {/* Ações Rápidas */}
          <div className="grid grid-cols-2 gap-2.5 no-print">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[48px] p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-emerald-500/40 hover:bg-emerald-500/10 flex flex-col items-center gap-2 transition active:scale-98"
            >
              <Printer className="w-5 h-5 text-emerald-400" />
              <div className="text-center">
                <span className="text-xs font-bold text-slate-200 block">Salvar PDF / Imprimir</span>
                <span className="text-[10px] text-slate-300">Folha de treino limpa A4</span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="min-h-[48px] p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-cyan-500/40 hover:bg-cyan-500/10 flex flex-col items-center gap-2 transition active:scale-98"
            >
              {copiedText ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Copy className="w-5 h-5 text-cyan-400" />
              )}
              <div className="text-center">
                <span className="text-xs font-bold text-slate-200 block">
                  {copiedText ? 'Copiado!' : 'Copiar Texto'}
                </span>
                <span className="text-[10px] text-slate-300">Para WhatsApp e notas</span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[48px] p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-purple-500/40 hover:bg-purple-500/10 flex flex-col items-center gap-2 transition active:scale-98"
            >
              {copiedLink ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Link2 className="w-5 h-5 text-purple-300" />
              )}
              <div className="text-center">
                <span className="text-xs font-bold text-slate-200 block">
                  {copiedLink ? 'Link Copiado!' : 'Copiar Link Offline'}
                </span>
                <span className="text-[10px] text-slate-300">Abre prévia antes de importar</span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[48px] p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-teal-500/40 hover:bg-teal-500/10 flex flex-col items-center gap-2 transition active:scale-98"
            >
              <FileJson className="w-5 h-5 text-teal-300" />
              <div className="text-center">
                <span className="text-xs font-bold text-slate-200 block">Baixar Ficha .JSON</span>
                <span className="text-[10px] text-slate-300">Backup / arquivo sem limite</span>
              </div>
            </button>
          </div>

          {/* Toggle QR Code Real Escaneável */}
          <div className="p-3.5 rounded-2xl glass-card border border-white/10 space-y-3 no-print">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-purple-300" />
                <span className="text-xs font-bold text-slate-200">QR Code Escaneável (Offline)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQr(prev => !prev)}
                className="min-h-[48px] px-3 text-xs text-purple-300 font-bold hover:underline flex items-center"
              >
                {showQr ? 'Ocultar' : 'Exibir QR Code'}
              </button>
            </div>

            {showQr && (
              <div className="flex flex-col items-center justify-center space-y-2 animate-in fade-in">
                <QrCodeSvg
                  value={sharedPayload.url}
                  sizePx={192}
                  label={`QR Code da ficha ${routine.title} para importar no CalisteFlow`}
                />
                <span className="text-[11px] font-semibold text-slate-300 text-center">
                  Escaneie com a câmera de outro celular para abrir esta ficha com prévia.
                </span>
              </div>
            )}
          </div>

          {/* Pré-visualização da Ficha de Treino */}
          <div className="print-sheet p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>Lista de Exercícios da Ficha</span>
            </div>

            <div className="space-y-2">
              {routine.exercises.map((ex, i) => {
                const name = getExerciseById(ex.exerciseId)?.name || ex.exerciseId;
                return (
                  <div
                    key={ex.exerciseId + i}
                    className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-200">
                        {i + 1}. {name}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        Descanso entre séries: {ex.restSeconds}s
                      </span>
                    </div>
                    <span className="font-mono font-bold text-emerald-400">
                      {ex.sets} x {ex.targetReps ? `${ex.targetReps} reps` : `${ex.targetHoldSeconds}s`}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Aviso de Dor Aguda */}
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-[10px] text-amber-200/90 leading-relaxed">
                <strong>Aviso:</strong> Pare se houver dor aguda. Ajuste repetições para manter a forma estrita.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
