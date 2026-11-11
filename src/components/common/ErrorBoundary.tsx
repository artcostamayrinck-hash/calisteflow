import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { logDiagnostic } from '../../utils/telemetry';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'Erro inesperado' };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    logDiagnostic('error', 'rendering', error.message, error, {
      componentStack: errorInfo.componentStack?.slice(0, 300),
    });
  }

  handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[280px] p-6 flex flex-col items-center justify-center text-center bg-slate-900/60 rounded-3xl border border-red-500/20 m-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 mb-3">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white mb-1">
            {this.props.fallbackTitle || 'Algo não saiu como esperado'}
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mb-4">
            Seus dados e treinos salvos estão seguros localmente. Tente recarregar o módulo.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-md transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Recarregar Módulo</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
