import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  offlineLikely: boolean;
}

/**
 * Fallback legível para falhas de renderização, principalmente quando um chunk
 * sob demanda não pôde ser baixado offline. Os dados locais continuam intactos.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false, offlineLikely: false };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    const offlineLikely = /dynamically imported|Failed to fetch|Loading chunk|Importing a module script failed/i.test(message);
    return { hasError: true, offlineLikely };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[App] Falha de renderização:', error instanceof Error ? error.stack : error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="light-scope min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-5">
        <div role="alert" className="w-full max-w-md glass-panel border border-white/10 rounded-3xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-2.5 text-amber-300">
            <AlertTriangle aria-hidden="true" className="w-5 h-5 shrink-0" />
            <h1 className="text-base font-black tracking-tight">
              {this.state.offlineLikely ? 'Sem conexão para abrir esta tela' : 'Algo falhou ao abrir o app'}
            </h1>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {this.state.offlineLikely
              ? 'Esta tela ainda não foi guardada para uso offline neste aparelho. Seus treinos e rotinas salvos continuam no aparelho.'
              : 'Seus dados continuam salvos no aparelho. Tente recarregar o aplicativo.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 w-full px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <RotateCcw aria-hidden="true" className="w-4 h-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }
}