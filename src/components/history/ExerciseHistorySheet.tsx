import { useMemo, useState } from 'react';
import { History as HistoryIcon } from 'lucide-react';
import type { RecordEntry, WorkoutSession } from '../../types';
import { compareExerciseSessions, detectExerciseStagnation, exercisePerformance, type ProgressionSuggestion } from '../../utils/trainingIntelligence';
import { Sheet, secondaryButtonClass } from '../physique/Sheet';

interface ExerciseHistorySheetProps {
  exerciseId: string;
  exerciseName: string;
  history: WorkoutSession[];
  records: RecordEntry[];
  suggestions?: ProgressionSuggestion[];
  onClose: () => void;
  onDecision?: (suggestionId: string, accepted: boolean) => void;
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—';
}

export const ExerciseHistorySheet = ({
  exerciseId,
  exerciseName,
  history,
  records,
  suggestions = [],
  onClose,
  onDecision,
}: ExerciseHistorySheetProps) => {
  const [showOptions, setShowOptions] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

  const sessions = useMemo(() => {
    return history
      .filter(session => session.exercises.some(ex => ex.exerciseId === exerciseId))
      .map(session => ({ session, at: new Date(session.endTime || session.startTime).getTime(), performance: exercisePerformance(session, exerciseId) }))
      .filter(item => Number.isFinite(item.at) && item.performance !== null)
      .sort((a, b) => b.at - a.at)
      .slice(0, 3);
  }, [history, exerciseId]);

  const stagnation = useMemo(() => detectExerciseStagnation(history, exerciseId), [history, exerciseId]);
  const comparison = useMemo(() => {
    if (sessions.length < 2) return null;
    return compareExerciseSessions(sessions[0].session, sessions[1].session, exerciseId);
  }, [sessions, exerciseId]);

  const exerciseRecords = useMemo(() => {
    const list = records
      .filter(record => record && record.exerciseId === exerciseId && typeof record.value === 'number' && Number.isFinite(record.value) && record.value > 0)
      .map(record => ({ record, at: new Date(record.achievedAt).getTime() }))
      .filter(item => Number.isFinite(item.at))
      .sort((a, b) => a.at - b.at);
    return list.map((item, index) => ({
      ...item,
      delta: index > 0 ? Math.round((item.record.value - list[index - 1].record.value) * 10) / 10 : null,
    })).reverse();
  }, [records, exerciseId]);

  const restAvg = (performance: NonNullable<typeof sessions[number]['performance']>): number | null => {
    const values = performance.sets.map(set => set.restSeconds).filter((value): value is number => value !== null);
    return values.length > 0 ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
  };

  const painLabel = (session: WorkoutSession): string => {
    const pain = (session.jointPainFeedback ?? []).filter(item => item !== 'nenhum');
    return pain.length > 0 ? pain.join(', ') : 'sem registro';
  };

  return (
    <Sheet title={`Histórico de ${exerciseName}`} subtitle={`${sessions.length} ${sessions.length === 1 ? 'sessão' : 'sessões'} no período`} onClose={onClose}>
      {sessions.length === 0 ? (
        <div data-empty="historico-exercicio" className="flex flex-col items-center text-center gap-2 py-4">
          <HistoryIcon className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
          <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] max-w-xs">
            Nenhuma sessão registrada ainda. O histórico aparece depois do primeiro treino.
          </p>
          <button type="button" onClick={onClose} className={secondaryButtonClass}>Voltar</button>
        </div>
      ) : sessions.length === 1 ? (
        <div data-empty="historico-exercicio" className="flex flex-col items-center text-center gap-2 py-4">
          <HistoryIcon className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
          <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] max-w-xs">
            Só uma sessão registrada. Compare quando houver a segunda.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto -mx-1 px-1 pb-2" role="region" aria-label={`Últimas sessões de ${exerciseName}`}>
            <table className={`cf-compare-table border-separate border-spacing-0 min-w-[320px] w-full text-[0.75rem]${showOlder ? ' cf-compare-show-older' : ''}`}>
              <caption className="sr-only">Últimas três sessões de {exerciseName}</caption>
              <thead>
                <tr>
                  <th className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2 min-w-[88px]">Sessão</th>
                  {sessions.map(item => (
                    <th key={item.session.id} className="text-left font-semibold text-[var(--cf-text)] p-2 min-w-[104px]">
                      {shortDate(item.session.endTime || item.session.startTime)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2">Volume</th>
                  {sessions.map(item => (
                    <td key={item.session.id} className="p-2 font-mono text-[var(--cf-text)]">
                      {item.performance ? `${item.performance.sets.length}× ${item.performance.reps > 0 ? `${item.performance.reps} reps` : `${item.performance.seconds}s`}` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2">RPE médio</th>
                  {sessions.map(item => (
                    <td key={item.session.id} className="p-2 font-mono text-[var(--cf-text)]">{item.performance && item.performance.setRpe !== null ? item.performance.setRpe : 'não registrado'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2">Descanso</th>
                  {sessions.map(item => (
                    <td key={item.session.id} className="p-2 font-mono text-[var(--cf-text)]">
                      {item.performance ? (restAvg(item.performance) === null ? 'não registrado' : `${restAvg(item.performance)} s`) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2">Dor</th>
                  {sessions.map(item => (
                    <td key={item.session.id} className="p-2 text-[var(--cf-muted)]">{painLabel(item.session)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="sticky left-0 bg-[var(--cf-bg)] text-left font-semibold text-[var(--cf-muted)] p-2">Δ anterior</th>
                  {sessions.map((item, index) => {
                    const next = sessions[index + 1];
                    if (!next || !item.performance || !next.performance) return <td key={item.session.id} className="p-2 text-[var(--cf-muted)]">base</td>;
                    const delta = item.performance.value - next.performance.value;
                    return <td key={item.session.id} className="p-2 font-mono text-[var(--cf-text)]">{delta > 0 ? `+${delta}` : delta === 0 ? '0' : delta}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {sessions.length >= 3 && (
            <button
              type="button"
              onClick={() => setShowOlder(v => !v)}
              aria-expanded={showOlder}
              className={`${secondaryButtonClass} cf-older-toggle min-h-11 mt-2`}
            >
              {showOlder ? 'Ocultar sessão anterior' : 'Ver sessão anterior'}
            </button>
          )}

          {comparison && (
            <div className="mt-3 rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
              <p className="text-[0.78125rem] font-semibold text-[var(--cf-text)]">Comparar com anterior</p>
              <p className="mt-1 text-[0.75rem] text-[var(--cf-muted)]">
                Reps: <b className="text-[var(--cf-text)]">{comparison.totals.currentReps}</b> vs {comparison.totals.previousReps} ({comparison.totals.deltaReps >= 0 ? '+' : ''}{comparison.totals.deltaReps}) ·
                RPE: {comparison.currentRpe ?? 'não registrado'} vs {comparison.previousRpe ?? 'não registrado'}
              </p>
            </div>
          )}
        </>
      )}

      {suggestions.length > 0 && (
        <div className="mt-3 rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
          <p className="text-[0.78125rem] font-semibold text-[var(--cf-text)]">Sugestão disponível</p>
          {suggestions.map(suggestion => (
            <div key={suggestion.id} className="mt-2">
              <p className="text-[0.78125rem] text-[var(--cf-text)]">{suggestion.fromExerciseName} → <b>{suggestion.toExerciseName}</b></p>
              <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">{suggestion.reason}</p>
              <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1">{suggestion.metric} · confiança {suggestion.confidence}</p>
              <div className="flex gap-2 mt-2">
                <button type="button" onClick={() => onDecision?.(suggestion.id, true)} className={`${secondaryButtonClass} min-h-11`}>Aceitar</button>
                <button type="button" onClick={() => onDecision?.(suggestion.id, false)} className={`${secondaryButtonClass} min-h-11`}>Agora não</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {stagnation.stagnated && (
        <div className="mt-3 rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
          <p className="text-[0.78125rem] font-semibold text-[var(--cf-text)]">
            {stagnation.trigger === 'semanas' ? 'Sem mudança em 3 semanas.' : `Sem mudança em ${stagnation.sessionCount} sessões.`}
          </p>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Pode ser hora de variar o estímulo.</p>
          <button type="button" onClick={() => setShowOptions(v => !v)} className={`${secondaryButtonClass} min-h-11 mt-2`}>
            {showOptions ? 'Ocultar opções' : 'Ver opções'}
          </button>
          {showOptions && (
            <ul className="mt-2 space-y-1 text-[0.75rem] text-[var(--cf-muted)] list-disc pl-4">
              <li>Aumentar 1 repetição ou alguns segundos.</li>
              <li>Trocar por uma variação mais fácil ou mais difícil.</li>
              <li>Manter por mais 2 semanas.</li>
            </ul>
          )}
        </div>
      )}

      <div className="mt-3">
        <p className="text-[0.78125rem] font-semibold text-[var(--cf-text)]">Recordes</p>
        {exerciseRecords.length === 0 ? (
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Nenhum recorde ainda. Seu primeiro recorde aparece aqui.</p>
        ) : (
          <div className="mt-1 border-t border-[var(--cf-border)]">
            {exerciseRecords.map(({ record, delta }) => (
              <div key={record.id} className="flex items-baseline justify-between gap-2 py-1.5 border-b border-[var(--cf-border)] text-[0.75rem]">
                <span className="font-mono font-semibold text-[var(--cf-text)]">{record.value} {record.unit}</span>
                <span className="text-[var(--cf-muted)]">{shortDate(record.achievedAt)} · {delta === null ? 'início' : `${delta >= 0 ? '+' : ''}${delta}`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
};