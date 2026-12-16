import React, { useRef, useState } from 'react';
import { soundManager } from '../../utils/audio';
import {
  ShieldCheck,
  AlertTriangle,
  Heart,
  X,
  Home as HomeIcon,
  ClipboardCheck,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';

interface SafeExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SafetyTab = 'golden_rules' | 'home_improv' | 'cref_checklist';

export const SafeExecutionModal: React.FC<SafeExecutionModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SafetyTab>('golden_rules');
  const dialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(dialogRef, isOpen);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-xl animate-in fade-in duration-300"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="safe-execution-title"
        aria-describedby="safety-review-note"
        tabIndex={-1}
        className="w-full max-w-2xl bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] p-5 sm:p-7 flex flex-col space-y-4 max-h-[min(92dvh,calc(100dvh-2rem))] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--cf-border)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--cf-radius-lg)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] flex items-center justify-center text-[var(--cf-accent)] shrink-0 ">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--cf-accent)] block">
                Orientações gerais • revisão profissional pendente
              </span>
              <h2 id="safe-execution-title" className="text-lg sm:text-xl font-bold text-[var(--cf-text)] tracking-tight">
                Treinar com atenção
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onClose();
            }}
            className="tap-icon p-2 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] border border-[var(--cf-border)] transition active:scale-95"
            aria-label="Fechar guia de orientações"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector Pills */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[var(--cf-radius-lg)] bg-[var(--cf-bg)] border border-[var(--cf-border)] shrink-0">
          {[
            { id: 'golden_rules' as const, label: 'Regras', ariaLabel: 'Regras de Ouro', icon: Heart },
            { id: 'home_improv' as const, label: 'Casa', ariaLabel: 'Móveis e Casa', icon: HomeIcon },
            { id: 'cref_checklist' as const, label: 'Revisão', ariaLabel: 'Revisão profissional', icon: ClipboardCheck },
          ].map(t => {
            const isActive = activeTab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.ariaLabel}
                aria-pressed={isActive}
                onClick={() => {
                  soundManager.triggerHaptic([20]);
                  setActiveTab(t.id);
                }}
                className={`min-h-11 py-2 px-2 rounded-[var(--cf-radius-md)] text-xs font-bold leading-tight text-center transition flex flex-col items-center justify-center gap-1 active:scale-95 ${isActive
                    ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border border-[var(--cf-green-line)] '
                    : 'text-[var(--cf-muted)] hover:text-[var(--cf-text)]'
                  }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="break-words">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1 text-xs sm:text-sm text-[var(--cf-muted)]">
          <div
            id="safety-review-note"
            role="note"
            className="p-3 rounded-[var(--cf-radius-lg)] bg-[var(--cf-warn-bg)] border border-[var(--cf-warn)] text-[var(--cf-warn)] text-xs leading-relaxed"
          >
            Este material é informativo e ainda aguarda revisão profissional e conferência de fontes. Não substitui orientação individual.
          </div>

          {/* TAB 1: REGRAS DE OURO */}
          {activeTab === 'golden_rules' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-danger-bg)] border border-[var(--cf-danger)] text-[var(--cf-danger)] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[var(--cf-danger)] text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Sinais para pausar ou ajustar o treino</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="text-[var(--cf-accent)] font-bold shrink-0">Verde:</span>
                    <span><strong>Esforço muscular:</strong> uma sensação leve pode ocorrer, mas não confirma, por si só, que o exercício seja seguro.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-[var(--cf-warn)] font-bold shrink-0">Amarelo:</span>
                    <span><strong>Desconforto ou perda de controle:</strong> pause e ajuste a amplitude ou escolha uma variação mais simples.</span>
                  </div>
                  <div className="flex items-start gap-2 text-[var(--cf-danger)]">
                    <span className="text-[var(--cf-danger)] font-bold shrink-0">Vermelho:</span>
                    <span><strong>Dor aguda, tontura ou sintoma incomum:</strong> interrompa o treino e procure orientação qualificada conforme a gravidade.</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5">
                  <h4 className="font-bold text-[var(--cf-text)] flex items-center gap-1.5 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-[var(--cf-accent)]" />
                    Preparação gradual
                  </h4>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
                    Antes do treino, faça movimentos leves adequados à sessão e escolha uma amplitude confortável. Interrompa se surgir dor ou desconforto persistente.
                  </p>
                </div>

                <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5">
                  <h4 className="font-bold text-[var(--cf-text)] flex items-center gap-1.5 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-[var(--cf-accent)]" />
                    Respiração confortável
                  </h4>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
                    Mantenha uma respiração contínua e confortável durante o movimento; reduza o esforço se não conseguir respirar com controle.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TREINO EM CASA & MÓVEIS */}
          {activeTab === 'home_improv' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="p-3 rounded-[var(--cf-radius-lg)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)] text-xs">
                A calistenia caseira é extremamente acessível, mas requer atenção redobrada à estabilidade dos apoios para prevenir quedas.
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5">
                  <span className="font-bold text-[var(--cf-text)] text-xs flex items-center gap-2">
                    1. Cadeira para Dips e Búlgaros
                  </span>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
                    <strong>Regra:</strong> A cadeira DEVE estar encostada firmemente contra uma parede. NUNCA a utilize em piso liso ou com tapete solto. Teste se as pernas da cadeira suportam seu peso sem estalar antes de iniciar.
                  </p>
                </div>

                <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5">
                  <span className="font-bold text-[var(--cf-text)] text-xs flex items-center gap-2">
                    2. Porta Fechada com Toalha (Remada Australiana)
                  </span>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
                    <strong>Regra:</strong> A porta deve fechar na direção <em>oposta</em> à que você está puxando, para que a sua força feche a porta em vez de abri-la. Tranque a fechadura e avise as outras pessoas da casa para não tocarem na maçaneta.
                  </p>
                </div>

                <div className="p-3.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] space-y-1.5">
                  <span className="font-bold text-[var(--cf-text)] text-xs flex items-center gap-2">
                    3. Mesa de Jantar para Remada Invertida
                  </span>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
                    <strong>Regra:</strong> Só utilize mesas de madeira maciça ou metal de 4 pés pesadas. Teste colocando livros pesados na outra extremidade ou peça para alguém segurar a mesa enquanto você realiza o movimento embaixo dela.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: REVISÃO PROFISSIONAL */}
          {activeTab === 'cref_checklist' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="p-3 rounded-[var(--cf-radius-lg)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)] text-xs flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0 text-[var(--cf-accent)]" />
                <span>
                  A validação técnica e as fontes deste guia ainda não foram confirmadas.
                </span>
              </div>

              <div className="p-3 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[0.75rem] text-[var(--cf-muted)]">
                Não há profissional responsável ou endosso de conselho confirmado para este conteúdo. Os critérios técnicos foram removidos até que sejam revisados por profissional qualificado e acompanhados de fontes verificáveis.
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-[var(--cf-border)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onClose();
            }}
            className="min-h-[48px] px-6 py-2.5 rounded-[var(--cf-radius-lg)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-xs hover:brightness-110 active:scale-95 transition -emerald-500/25 "
          >
            Fechar guia
          </button>
        </div>
      </div>
    </div>
  );
};

