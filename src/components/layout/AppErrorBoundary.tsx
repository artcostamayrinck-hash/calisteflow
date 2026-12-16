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
      <div className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex items-center justify-center p-5">
        <div role="alert" className="w-full max-w-md bg-[var(--cf-surface)] border border-[var(--cf-danger)] rounded-[var(--cf-radius-xl)] p-6 shadow-[var(--cf-shadow-overlay)] space-y-4">
          <div className="flex items-center gap-2.5 text-[var(--cf-warn)]">
            <AlertTriangle aria-hidden="true" className="w-5 h-5 shrink-0" />
            <h1 className="text-[1rem] font-bold tracking-tight">
              {this.state.offlineLikely ? 'Sem conexão para abrir esta tela' : 'Algo falhou ao abrir o app'}
            </h1>
          </div>
          <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed">
            {this.state.offlineLikely
              ? 'Esta tela ainda não foi guardada para uso offline neste aparelho. Seus treinos e rotinas salvos continuam no aparelho.'
              : 'Seus dados continuam salvos no aparelho. Tente recarregar o aplicativo.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 w-full px-4 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-[0.75rem] flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <RotateCcw aria-hidden="true" className="w-4 h-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }
}