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

  // Reserva a altura do banner no padding do conteúdo enquanto ele existe.
  useEffect(() => {
    const root = document.documentElement;
    if (visible) root.style.setProperty('--banner-space', '4rem');
    else root.style.removeProperty('--banner-space');
    return () => {
      root.style.removeProperty('--banner-space');
    };
  }, [visible]);

  if (!visible) return null;

  const handleApplyUpdate = () => {
    soundManager.triggerHaptic([30, 50]);
    // Instruímos o worker via postMessage (skipWaiting) e ele recarrega no controllerchange
    pwaManager.applyUpdate();
  };

  return (
    <div
      className="update-prompt-banner fixed left-3 right-20 sm:right-3 z-40 max-w-md mx-auto animate-in slide-in-from-bottom-4 duration-300"
      style={{ bottom: 'calc(var(--dock-top-offset, 6.5rem) + 0.5rem)' }}
    >
      <div className="h-14 px-3 rounded-2xl glass-panel border border-emerald-500/40 bg-slate-950/95 shadow-2xl flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-100 truncate">Nova versão pronta</p>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={handleApplyUpdate}
            className="min-h-11 min-w-11 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 active:scale-95 transition shadow"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>
          <button
            onClick={() => setHasUpdate(false)}
            className="min-h-11 min-w-11 rounded-xl text-slate-400 hover:text-white flex items-center justify-center"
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
