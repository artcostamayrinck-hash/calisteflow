import React, { useState, useEffect } from 'react';
import { WifiOff, Wifi, X } from 'lucide-react';

export const OfflineIndicatorBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);
  const [showReconnected, setShowReconnected] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(false);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      setShowReconnected(false);
      setDismissed(false);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setShowReconnected(true);
      const timer = setTimeout(() => {
        setShowReconnected(false);
      }, 3500);
      return () => clearTimeout(timer);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (dismissed && isOffline) return null;

  if (isOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full bg-amber-500/15 border-b border-amber-500/30 px-3 py-1.5 flex items-center justify-between text-xs text-amber-300 font-medium z-40 backdrop-blur-md"
      >
        <div className="flex items-center gap-2 truncate">
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">Modo Offline Ativo — Treinos, rotinas e histórico 100% funcionais</span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1 hover:bg-white/10 rounded text-amber-400 cursor-pointer ml-2"
          aria-label="Dispensar aviso offline"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  if (showReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full bg-emerald-500/15 border-b border-emerald-500/30 px-3 py-1.5 flex items-center justify-center gap-2 text-xs text-emerald-300 font-bold z-40 backdrop-blur-md animate-fade-in"
      >
        <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>Conexão Restabelecida — Dados locais sincronizados</span>
      </div>
    );
  }

  return null;
};

