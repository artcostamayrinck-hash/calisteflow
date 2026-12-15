import { useEffect, useState, type ReactNode } from 'react';
import {
  buildMigrationBackup,
  createBrowserMigrationAdapter,
  runPersonalMigration,
  type LegacySnapshot,
} from '../../utils/personalMigration';
import { PERSONAL_DATA_MODEL } from '../../utils/dataModel';

type GateState = 'checking' | 'needs' | 'running' | 'error' | 'ready';

let initialCheck: Promise<{ state: 'ready' } | { state: 'needs'; snapshot: LegacySnapshot }> | null = null;

function checkOnce() {
  if (!initialCheck) {
    initialCheck = (async () => {
      const adapter = createBrowserMigrationAdapter();
      const version = await adapter.readVersion();
      if (version === PERSONAL_DATA_MODEL) {
        // Se um reload caiu entre o commit do IDB e a limpeza local, termina aqui.
        await adapter.cleanup?.();
        return { state: 'ready' as const };
      }
      const snapshot = await adapter.readSnapshot();
      const hasData = Object.values(snapshot.counts).some(value => value > 0);
      if (!hasData) {
        const outcome = await runPersonalMigration(adapter);
        if (outcome.status === 'empty' || outcome.status === 'already') return { state: 'ready' as const };
        throw new Error(outcome.status === 'error' ? outcome.error : 'migração não concluída');
      }
      return { state: 'needs' as const, snapshot };
    })();
  }
  return initialCheck;
}

function downloadBackup(snapshot: LegacySnapshot): boolean {
  try {
    const data = JSON.stringify(buildMigrationBackup(snapshot), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `calisteflow-backup-antes-da-reforma-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function PersonalMigrationGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>('checking');
  const [snapshot, setSnapshot] = useState<LegacySnapshot | null>(null);
  const [error, setError] = useState('');
  const [rollbackFailed, setRollbackFailed] = useState(false);

  const start = () => {
    setState('checking');
    setError('');
    setRollbackFailed(false);
    initialCheck = null;
    checkOnce()
      .then(result => {
        if (result.state === 'ready') setState('ready');
        else {
          setSnapshot(result.snapshot);
          setState('needs');
        }
      })
      .catch(err => {
        const message = String(err?.message || err);
        setError(message);
        setRollbackFailed(/rollback não concluiu/.test(message));
        setState('error');
      });
  };

  useEffect(() => { start(); }, []);

  const migrate = async (withDownload: boolean) => {
    if (!snapshot) return;
    if (withDownload && !downloadBackup(snapshot)) {
      setError('Não foi possível baixar o backup. Nada foi apagado.');
      setState('error');
      return;
    }
    setState('running');
    const outcome = await runPersonalMigration(createBrowserMigrationAdapter());
    if (outcome.status === 'migrated' || outcome.status === 'empty' || outcome.status === 'already') {
      setState('ready');
    } else {
      const failedRollback = outcome.status === 'error' && outcome.rollbackFailed === true;
      if (failedRollback) {
        // R1: nunca abrir o app como migrado com dado legado restante.
        try { await createBrowserMigrationAdapter().clearVersion?.(); } catch { /* segue para o aviso */ }
      }
      setError(outcome.status === 'error' ? outcome.error : 'migração não concluída');
      setRollbackFailed(failedRollback);
      setState('error');
    }
  };

  const retryRollback = async () => {
    if (!snapshot) { start(); return; }
    setState('running');
    setError('');
    try {
      const ok = await createBrowserMigrationAdapter().rollback(snapshot);
      if (ok) {
        initialCheck = null;
        start();
        return;
      }
    } catch { /* cai no aviso abaixo */ }
    setError('não foi possível restaurar os dados antigos');
    setRollbackFailed(true);
    setState('error');
  };

  if (state === 'ready') return <>{children}</>;

  return (
    <section data-view="migracao-pessoal" className="min-h-screen bg-[var(--cf-bg)] text-[var(--cf-text)] flex items-center justify-center p-4">
      <div className="w-full max-w-[520px] rounded-[18px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
        <h1 className="cf-display text-[1.25rem] font-bold">Preparar a base nova</h1>

        {(state === 'checking' || state === 'running') && (
          <p className="text-[0.875rem] text-[var(--cf-muted)] mt-2" role="status">
            {state === 'running' ? 'Apagando o histórico antigo...' : 'Conferindo os dados do aparelho...'}
          </p>
        )}

        {state === 'needs' && snapshot && (
          <>
            <p className="text-[0.875rem] mt-2">
              Esta é a única limpeza da reforma. O histórico antigo será apagado porque aponta para a biblioteca que sai do app.
            </p>
            <ul className="text-[0.875rem] mt-3 space-y-1 cf-mono">
              <li>Sessões: {snapshot.counts.sessions}</li>
              <li>Recordes: {snapshot.counts.records}</li>
              <li>Medidas: {snapshot.counts.measurements}</li>
              <li>Avaliações: {snapshot.counts.assessments}</li>
              <li>Metas: {snapshot.counts.goals}</li>
              <li>Rotinas: {snapshot.counts.routines}</li>
            </ul>
            <p className="text-[0.8125rem] mt-3">
              Preferências e registros de recuperação ficam. A ação é irreversível para o dado de treino.
            </p>
            <div className="flex flex-col gap-2 mt-4">
              <button
                type="button"
                onClick={() => migrate(true)}
                className="min-h-11 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold px-3"
              >
                Baixar backup e continuar
              </button>
              <button
                type="button"
                onClick={() => migrate(false)}
                className="min-h-11 rounded-[12px] border border-[var(--cf-border)] text-[0.875rem] font-semibold px-3"
              >
                Continuar e apagar
              </button>
            </div>
          </>
        )}

        {state === 'error' && (
          <>
            <p className="text-[0.875rem] mt-2">
              {rollbackFailed
                ? 'A limpeza falhou e não foi possível restaurar os dados antigos. Use o backup baixado antes de tentar de novo.'
                : 'Não foi possível preparar a base nova. Nada foi apagado.'}
            </p>
            {error && <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1 break-words">{error}</p>}
            <button
              type="button"
              onClick={() => { void (rollbackFailed ? retryRollback() : Promise.resolve(start())); }}
              className="min-h-11 mt-4 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold px-4"
            >
              {rollbackFailed ? 'Tentar restaurar os dados' : 'Tentar de novo'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}