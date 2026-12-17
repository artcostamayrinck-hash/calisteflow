import { useMemo, useState } from 'react';
import type { WorkoutSession } from '../../types';
import { getAppSettings } from '../../utils/appSettings';
import { addDays, sessionTimestamp, startOfWeek } from '../../utils/weeklyInsights';
import { BarChart3 } from 'lucide-react';

type Metric = 'treinos' | 'volume';

interface WeekPoint {
  start: Date;
  count: number;
  reps: number;
  isCurrent: boolean;
}

function shortDay(date: Date): string {
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export const WeeklyVolumeChart: React.FC<{
  history: WorkoutSession[];
  onGoHome?: () => void;
}> = ({ history, onGoHome }) => {
  const [metric, setMetric] = useState<Metric>('treinos');
  const weekStartsOn = getAppSettings().weekStartsOn === 'sunday' ? 0 : 1;

  const weeks = useMemo<WeekPoint[]>(() => {
    const thisWeek = startOfWeek(new Date(), weekStartsOn);
    const timestamps = history
      .map(session => ({ session, t: sessionTimestamp(session) }))
      .filter((item): item is { session: WorkoutSession; t: number } => item.t !== null);
    return Array.from({ length: 8 }, (_, i) => {
      const start = addDays(thisWeek, (i - 7) * 7);
      const end = addDays(start, 7);
      const inWeek = timestamps.filter(item => item.t >= start.getTime() && item.t < end.getTime());
      return {
        start,
        count: inWeek.length,
        reps: inWeek.reduce((sum, item) => sum + (Number.isFinite(item.session.totalRepsCompleted) ? item.session.totalRepsCompleted : 0), 0),
        isCurrent: i === 7,
      };
    });
  }, [history, weekStartsOn]);

  const hasAnySession = weeks.some(week => week.count > 0);
  const values = weeks.map(week => metric === 'treinos' ? week.count : week.reps);
  const max = Math.max(...values, 1);
  const total = values.reduce((sum, value) => sum + value, 0);
  const summary = metric === 'treinos'
    ? `Treinos por semana nas últimas 8 semanas: ${weeks.map(week => `${shortDay(week.start)}: ${week.count}`).join('; ')}.`
    : `Repetições registradas por semana nas últimas 8 semanas: ${weeks.map(week => `${shortDay(week.start)}: ${week.reps}`).join('; ')}.`;

  const toggleClass = (active: boolean) =>
    `min-h-11 px-3 rounded-[var(--cf-radius-md)] text-[0.75rem] font-semibold border ${active ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-muted)]'}`;

  return (
    <div data-block="grafico-semanal" className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
      <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)]">Frequência e volume semanais</h2>
      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Últimas 8 semanas, contadas a partir do início de cada semana.</p>

      <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Medida do gráfico semanal">
        <button type="button" data-metric="treinos" onClick={() => setMetric('treinos')} aria-pressed={metric === 'treinos'} className={toggleClass(metric === 'treinos')}>Treinos</button>
        <button type="button" data-metric="volume" onClick={() => setMetric('volume')} aria-pressed={metric === 'volume'} className={toggleClass(metric === 'volume')}>Volume (reps)</button>
      </div>

      {!hasAnySession ? (
        <div data-empty="grafico-semanal" className="flex flex-col items-center text-center gap-2 py-4 mt-2">
          <BarChart3 className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
          <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] max-w-xs">Sem treinos registrados nas últimas 8 semanas.</p>
          {onGoHome && (
            <button type="button" onClick={onGoHome} className="min-h-11 px-4 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
              Ir para Hoje
            </button>
          )}
        </div>
      ) : (
        <>
          <div
            role="img"
            aria-label={summary}
            className="flex items-end justify-between gap-1.5 mt-3"
            data-metric-active={metric}
          >
            {weeks.map((week, index) => {
              const value = values[index];
              const pct = value > 0 ? Math.max(5, Math.round((value / max) * 100)) : 0;
              return (
                <div
                  key={week.start.getTime()}
                  data-week-bar={shortDay(week.start)}
                  data-value={value}
                  data-current-week={week.isCurrent ? 'true' : 'false'}
                  className="flex-1 min-w-0 flex flex-col items-center gap-1"
                >
                  <span className="text-[0.625rem] leading-none cf-mono text-[var(--cf-muted)] h-3">{value > 0 ? value : ''}</span>
                  <span className="h-20 w-2.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] flex items-end overflow-hidden" aria-hidden="true">
                    <span
                      className={`block w-full rounded-[var(--cf-radius-sm)] ${value > 0 ? 'bg-[var(--cf-accent)]' : 'bg-[var(--cf-track)]'}`}
                      style={{ height: value > 0 ? `${pct}%` : '2px' }}
                    />
                  </span>
                  <span className={`text-[0.625rem] leading-none cf-mono whitespace-nowrap ${week.isCurrent ? 'font-bold text-[var(--cf-text)]' : 'text-[var(--cf-muted)]'}`}>
                    {shortDay(week.start)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2">
            {metric === 'treinos'
              ? `${total} ${total === 1 ? 'treino' : 'treinos'} nas últimas 8 semanas.`
              : total > 0
                ? `${total} repetições registradas nas últimas 8 semanas.`
                : 'Nenhuma repetição registrada nas últimas 8 semanas (sessões isométricas entram só em Treinos).'}
          </p>
          <div className="sr-only" style={{ contain: 'strict' }}>
            <table>
              <caption>{summary}</caption>
              <thead>
                <tr><th scope="col">Semana de</th><th scope="col">Treinos</th><th scope="col">Repetições</th></tr>
              </thead>
              <tbody>
                {weeks.map(week => (
                  <tr key={week.start.getTime()}><td>{shortDay(week.start)}</td><td>{week.count}</td><td>{week.reps}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
