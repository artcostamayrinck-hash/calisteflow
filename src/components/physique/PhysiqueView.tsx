import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { BodyMeasurement, Goal, RecordEntry, WeeklyPlan, WellnessLog, WorkoutSession } from '../../types';
import { getBodyMeasurements, getRecordEntries, getWellnessLogs, getGoals } from '../../utils/healthStorage';
import { getPersonalExercise } from '../../data/personalExercises';
import { MeasurementsSheet } from './MeasurementsSheet';
import { MeasurementsChart } from './MeasurementsChart';
import { RecoveryBlock } from './RecoveryBlock';
import { GoalsBlock } from './GoalsBlock';
import { secondaryButtonClass } from './Sheet';
import { Award } from 'lucide-react';

interface PhysiqueViewProps {
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('pt-BR') : '—';
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

function daysSince(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : 0;
}

export const PhysiqueView: React.FC<PhysiqueViewProps> = () => {
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [wellness, setWellness] = useState<WellnessLog[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [showAllRecords, setShowAllRecords] = useState(false);
  const [measurementsOpen, setMeasurementsOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [m, r, w, g] = await Promise.all([
      getBodyMeasurements(),
      getRecordEntries(),
      getWellnessLogs(),
      getGoals(),
    ]);
    setMeasurements(m);
    setRecords(r);
    setWellness(w);
    setGoals(g);
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const latestRecords = useMemo(() => {
    const best = new Map<string, RecordEntry>();
    records.forEach(entry => {
      if (!getPersonalExercise(entry.exerciseId)) return;
      const key = `${entry.exerciseId}:${entry.type}`;
      const current = best.get(key);
      if (!current || entry.value > current.value) best.set(key, entry);
    });
    return Array.from(best.values())
      .sort((a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime());
  }, [records]);

  const visibleRecords = showAllRecords ? latestRecords : latestRecords.slice(0, 3);

  const sortedByDate = useMemo(
    () => [...measurements].sort((a, b) => new Date(b.measuredAt || b.date).getTime() - new Date(a.measuredAt || a.date).getTime()),
    [measurements]
  );
  const latest = sortedByDate[0] ?? null;
  const waistEntry = sortedByDate.find(m => m.circumferencesCm?.waist);
  const waist = waistEntry?.circumferencesCm?.waist ?? null;
  // A altura vale até ser atualizada: o IMC usa a última altura informada.
  const lastKnownHeight = sortedByDate.find(m => typeof m.heightCm === 'number' && m.heightCm > 0)?.heightCm ?? null;
  const imc = latest?.weightKg && lastKnownHeight
    ? Math.round((latest.weightKg / Math.pow(lastKnownHeight / 100, 2)) * 10) / 10
    : null;
  const waistDays = waistEntry ? daysSince(waistEntry.measuredAt || waistEntry.date) : 0;

  if (loading) {
    return (
      <section data-view="fisico" aria-busy="true" className="cf-body">
        <div className="h-7 w-40 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] mb-3 animate-pulse" aria-hidden="true" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-28 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] animate-pulse" aria-hidden="true" />)}
        </div>
        <span className="sr-only" role="status">Carregando seu físico…</span>
      </section>
    );
  }

  return (
    <section data-view="fisico" className="cf-body">
      <h1 className="cf-display text-[1.5625rem] leading-tight font-bold tracking-tight text-[var(--cf-text)]">Meu físico</h1>
      <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] mb-4">Recordes, recuperação, metas e composição corporal.</p>

      <div data-layout="fisico-grid" className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {/* 1. Recordes */}
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4" data-block="recordes">
          <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)] mb-1">Recordes</h2>
          {latestRecords.length === 0 ? (
            <div data-empty="recordes" className="flex flex-col items-center text-center gap-2 py-4">
              <Award className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
              <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] max-w-xs">
                Nenhum recorde ainda. Recordes aparecem quando uma sessão supera a anterior.
              </p>
              <button type="button" data-action="recordes-registrar" onClick={() => setMeasurementsOpen(true)} className={secondaryButtonClass}>
                Registrar medida
              </button>
            </div>
          ) : (
            <>
              <ul className="list-none p-0 m-0">
                {visibleRecords.map(record => (
                  <li key={`${record.exerciseId}-${record.type}`} className="flex items-baseline justify-between gap-2 text-[0.8125rem] py-1.5 border-t border-[var(--cf-border)] first:border-t-0 first:pt-0">
                    <span className="text-[var(--cf-text)] break-words">{record.exerciseName}</span>
                    <span className="flex items-baseline gap-1.5 shrink-0">
                      <span className="text-[0.75rem] font-bold px-1.5 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]">PR</span>
                      <span className="cf-mono font-bold text-[var(--cf-text)]">
                        {record.value}
                        <span className="cf-body font-normal text-[0.75rem] text-[var(--cf-muted)] ml-1">
                          {record.type === 'reps' ? 'reps' : 's'} · {shortDate(record.achievedAt)}
                        </span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {latestRecords.length > 3 && (
                <button type="button" onClick={() => setShowAllRecords(value => !value)} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                  {showAllRecords ? 'Ver menos' : `Ver todos (${latestRecords.length})`}
                </button>
              )}
            </>
          )}
        </div>

        {/* 2. Recuperação */}
        <RecoveryBlock logs={wellness} loading={loading} onChanged={reload} />

        {/* 3. Metas */}
        <GoalsBlock goals={goals} records={records} onChanged={reload} />

        {/* 4. Composição corporal */}
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4" data-block="composicao">
          <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)]">Composição corporal</h2>
          <div className="grid grid-cols-3 gap-2 my-3">
            {[['Peso', latest?.weightKg ? `${formatNumber(latest.weightKg)} kg` : '—'], ['Altura', lastKnownHeight ? `${formatNumber(lastKnownHeight)} cm` : '—'], ['IMC', imc ? formatNumber(imc) : '—']].map(([k, v]) => (
              <div key={k} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-2 text-center">
                <p className="text-[0.75rem] text-[var(--cf-muted)]">{k}</p>
                <p className="cf-mono text-[0.875rem] font-bold text-[var(--cf-text)] mt-0.5">{v}</p>
              </div>
            ))}
          </div>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mb-2">
            {waist ? `Cintura ${formatNumber(waist)} cm · ${waistDays <= 0 ? 'hoje' : `${waistDays} ${waistDays === 1 ? 'dia' : 'dias'}`}` : 'Cintura não informada'}
          </p>
          <button type="button" data-action="measurements" onClick={() => setMeasurementsOpen(true)} className={secondaryButtonClass}>Registrar medida</button>
        </div>
      </div>

      <div className="mt-4">
        <MeasurementsChart measurements={measurements} />
      </div>

      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-3 px-1">
        Dados do seu aparelho. Nada é enviado para servidor.
      </p>

      {measurementsOpen && (
        <MeasurementsSheet measurements={measurements} onClose={() => setMeasurementsOpen(false)} onChanged={reload} />
      )}
    </section>
  );
};
