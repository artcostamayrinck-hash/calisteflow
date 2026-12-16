import React, { useRef, useState } from 'react';
import { soundManager } from '../../utils/audio';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  HeartHandshake,
  Activity,
  Flame,
} from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';

interface HealthDisclaimerModalProps {
  isOpen: boolean;
  onAccept: () => void;
}

export const HealthDisclaimerModal: React.FC<HealthDisclaimerModalProps> = ({
  isOpen,
  onAccept,
}) => {
  const [hasAcknowledged, setHasAcknowledged] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(isOpen);
  useFocusTrap(dialogRef, isOpen);

  if (!isOpen) return null;

  const handleConfirm = () => {
    soundManager.triggerHaptic([30, 50]);
    onAccept();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-xl animate-in fade-in duration-300">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="health-disclaimer-title"
        aria-describedby="health-disclaimer-description"
        tabIndex={-1}
        className="w-full max-w-lg bg-[var(--cf-surface)] border border-[var(--cf-warn)] rounded-[var(--cf-radius-xl)] p-5 sm:p-7 flex flex-col space-y-4 max-h-[min(92dvh,calc(100dvh-2rem))] overflow-hidden"
      >
        {/* Header with Safety Shield */}
        <div className="flex items-center gap-3 pb-3 border-b border-[var(--cf-border)] shrink-0">
          <div className="w-11 h-11 rounded-[var(--cf-radius-lg)] bg-[var(--cf-warn-bg)] border border-[var(--cf-warn)] flex items-center justify-center text-[var(--cf-warn)] shrink-0 ">
            <ShieldAlert className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--cf-warn)] block">
              Compromisso de Segurança
            </span>
            <h2 id="health-disclaimer-title" className="text-lg sm:text-xl font-bold text-[var(--cf-text)] tracking-tight">
              Aviso Importante de Saúde
            </h2>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          {/* Core Disclaimer Message without Medical Promises */}
          <div id="health-disclaimer-description" className="space-y-3 text-xs sm:text-sm text-[var(--cf-muted)] leading-relaxed">
          <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-warn-bg)] border border-[var(--cf-warn)] text-[var(--cf-warn)]/90 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[var(--cf-warn)] shrink-0 mt-0.5" />
            <span>
              <strong>Sem promessas médicas:</strong> o CalisteFlow é uma ferramenta de apoio ao treinamento com peso corporal e <strong>não</strong> substitui avaliação médica ou orientação individual de profissional qualificado.
            </span>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[var(--cf-text)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--cf-accent)]" />
              A Regra de Ouro da Dor:
            </p>
            <ul className="space-y-1.5 pl-2 text-xs text-[var(--cf-muted)]">
              <li className="flex items-start gap-2">
                <span className="text-[var(--cf-accent)] font-bold">✓</span>
                <span>                <strong>Esforço muscular:</strong> uma sensação de esforço não confirma, por si só, que o exercício seja seguro.</span>
              </li>
              <li className="flex items-start gap-2 text-[var(--cf-danger)]">
                <span className="text-[var(--cf-danger)] font-bold">✕</span>
                <span><strong>DOR AGUDA, pontadas ou queimação articular:</strong> PARE O EXERCÍCIO IMEDIATAMENTE! Não tente &quot;treinar por cima da dor&quot;.</span>
              </li>
            </ul>
          </div>

          <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5 text-xs">
            <p className="font-bold text-[var(--cf-text)] flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-[var(--cf-accent)]" />
              Para a sua proteção:
            </p>
            <p className="text-[var(--cf-muted)] text-[0.75rem] leading-relaxed">
              Se você tem uma condição de saúde, lesão ou está gestante, converse com um profissional de saúde antes de iniciar.
            </p>
          </div>
        </div>

        {/* Checkbox Acknowledgment */}
        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setHasAcknowledged(!hasAcknowledged);
          }}
          role="checkbox"
          aria-checked={hasAcknowledged}
          className={`w-full p-3.5 rounded-[var(--cf-radius-lg)] border text-left transition flex items-center gap-3 active:scale-98 ${
            hasAcknowledged
              ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
              : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-muted)] hover:border-[var(--cf-border)]'
          }`}
        >
          <div
            className={`w-6 h-6 rounded-[var(--cf-radius-sm)] border flex items-center justify-center shrink-0 transition ${
              hasAcknowledged
                ? 'bg-[var(--cf-accent)] border-[var(--cf-green-line)] text-[var(--cf-accent-ink)]'
                : 'border-[var(--cf-border)] bg-[var(--cf-surface)]'
            }`}
          >
            {hasAcknowledged && <CheckCircle2 className="w-4 h-4 stroke-[3]" />}
          </div>
          <span className="text-xs font-semibold leading-tight">
            Li e compreendi que devo interromper o exercício se sentir dor aguda ou sintomas incomuns.
          </span>
        </button>
        </div>

        {/* Action Button */}
        <div className="pt-2 shrink-0">
          <button
            type="button"
            disabled={!hasAcknowledged}
            onClick={handleConfirm}
            className={`w-full min-h-[52px] py-3.5 px-6 rounded-[var(--cf-radius-lg)] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
              hasAcknowledged
                ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] hover:bg-[var(--cf-accent-strong)] active:scale-[0.98]'
                : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border border-[var(--cf-border)] cursor-not-allowed opacity-50'
            }`}
          >
            <Flame className="w-4 h-4 fill-current" />
            <span>Li e concordo</span>
          </button>
        </div>
      </div>
    </div>
  );
};

