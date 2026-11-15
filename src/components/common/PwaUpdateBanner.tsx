import React from 'react';
import { usePwaUpdate } from '../../hooks/usePwaUpdate';
import { Sparkles, RefreshCw, X } from 'lucide-react';

export const PwaUpdateBanner: React.FC = () => {
  const { isUpdateAvailable, updateApp, dismissUpdate } = usePwaUpdate();

  if (!isUpdateAvailable) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 bg-slate-900/95 border border-emerald-500/40 backdrop-blur-xl p-4 rounded-3xl shadow-2xl shadow-emerald-500/20 animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
              Atualização Disponível
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Uma nova versão do CalistenFlow foi baixada e está pronta.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissUpdate}
          className="w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition shrink-0"
          aria-label="Dispensar aviso de atualização"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => updateApp()}
          className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-98 transition glow-emerald cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 stroke-[2.5]" />
          <span>Atualizar Agora</span>
        </button>
        <button
          type="button"
          onClick={dismissUpdate}
          className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs transition active:scale-98"
        >
          Depois
        </button>
      </div>
    </div>
  );
};
