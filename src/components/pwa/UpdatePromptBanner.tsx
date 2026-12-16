import React, { useState, useEffect } from 'react';
import { soundManager } from '../../utils/audio';
import { pwaManager } from '../../utils/pwaManager';
import { RefreshCw, X } from 'lucide-react';

interface UpdatePromptBannerProps {
  isWorkoutActive?: boolean;
}

export const UpdatePromptBanner: React.FC<UpdatePromptBannerProps> = ({ isWorkoutActive = false }) => {
  const [hasUpdate, setHasUpdate] = useState(false);

  useEffect(() => {
    // Inscreve no gerenciador oficial do PWA para detectar worker em espera (waiting)
    const unsubscribe = pwaManager.onUpdateAvailable(() => {
      setHasUpdate(true);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hasUpdate) return;
    const timer = window.setTimeout(() => setHasUpdate(false), 20000);
    return () => window.clearTimeout(timer);
  }, [hasUpdate]);

  // REGRA DE OURO: Nunca exibir ou aplicar atualização enquanto o usuário está em um treino ativo
  const visible = hasUpdate && !isWorkoutActive;

  if (!visible) return null;

  const handleApplyUpdate = () => {
    soundManager.triggerHaptic([30, 50]);
    // Instruímos o worker via postMessage (skipWaiting) e ele recarrega no controllerchange
    pwaManager.applyUpdate();
  };

  return (
    <div className="update-prompt-banner sticky top-[68px] z-20 w-full max-w-4xl mx-auto px-3 sm:px-6">
      <div className="h-14 px-3 rounded-[var(--cf-radius-lg)] border border-[var(--cf-green-line)] bg-[var(--cf-surface)] shadow-[var(--cf-shadow-card)] flex items-center justify-between gap-2">
        <p className="text-[0.75rem] font-semibold text-[var(--cf-text)] truncate">Nova versão pronta</p>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={handleApplyUpdate}
            className="min-h-11 min-w-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-[0.75rem] flex items-center justify-center gap-1 active:scale-[0.98] transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>
          <button
            onClick={() => setHasUpdate(false)}
            className="min-h-11 min-w-11 rounded-[var(--cf-radius-md)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] flex items-center justify-center"
            aria-label="Ignorar atualização nesta sessão"
            title="Ignorar por enquanto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
