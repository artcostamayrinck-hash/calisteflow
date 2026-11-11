export interface DiagnosticLog {
  id: string;
  timestamp: string;
  level: 'error' | 'warn' | 'info';
  category: 'runtime' | 'storage' | 'navigation' | 'rendering' | 'offline';
  message: string;
  stack?: string;
  details?: Record<string, unknown>;
}

const STORAGE_KEY = 'calistheflow_diagnostics_v1';
const MAX_LOGS = 25;

export const getDiagnosticLogs = (): DiagnosticLog[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const logDiagnostic = (
  level: DiagnosticLog['level'],
  category: DiagnosticLog['category'],
  message: string,
  error?: unknown,
  details?: Record<string, unknown>
): void => {
  if (typeof window === 'undefined') return;
  try {
    const logs = getDiagnosticLogs();
    const entry: DiagnosticLog = {
      id: `diag_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      stack: error instanceof Error ? error.stack?.slice(0, 500) : undefined,
      details,
    };

    const updated = [entry, ...logs].slice(0, MAX_LOGS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Falha silenciosa para não interromper a aplicação caso o quota esteja esgotado
  }
};

export const clearDiagnosticLogs = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const exportDiagnosticsSummary = (): string => {
  const logs = getDiagnosticLogs();
  const summary = {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    totalLogsCount: logs.length,
    exportedAt: new Date().toISOString(),
    logs,
  };
  return JSON.stringify(summary, null, 2);
};

// Registrador global de exceções não capturadas
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    logDiagnostic('error', 'runtime', event.message || 'Erro não capturado', event.error);
  });

  window.addEventListener('unhandledrejection', (event) => {
    logDiagnostic('error', 'runtime', `Promise rejeitada: ${String(event.reason)}`, event.reason);
  });
}

