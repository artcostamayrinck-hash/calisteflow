import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { BodyMeasurement, Goal, RecordEntry, WeeklyPlan, WellnessLog, WorkoutSession } from '../../types';
import { getBodyMeasurements, getRecordEntries, getWellnessLogs, getGoals } from '../../utils/healthStorage';
import { getPersonalExercise } from '../../data/personalExercises';
import { MeasurementsSheet } from './MeasurementsSheet';
import { MeasurementsChart } from './MeasurementsChart';
import { WeeklyVolumeChart } from './WeeklyVolumeChart';
import { RecoveryBlock } from './RecoveryBlock';
import { GoalsBlock } from './GoalsBlock';
import { secondaryButtonClass } from './Sheet';
import { ArrowDown, ArrowUp, Award, ChevronDown, ChevronUp, Minus } from 'lucide-react';

interface PhysiqueViewProps {
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  onGoHome?: () => void;
}

const DAY_MS = 86400000;

interface RecordGroup {
  key: string;
  exerciseId: string;
  exerciseName: string;
  type: RecordEntry['type'];
  unit: RecordEntry['unit'];
  current: RecordEntry;
  previous?: RecordEntry;
  delta?: number;
  entries: RecordEntry[];
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('pt-BR') : '-';
}

function formatNumber(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '-';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

function formatSigned(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '-';
  const text = formatNumber(Math.abs(n));
  return `${n > 0 ? '+' : n < 0 ? '-' : ''}${text}`;
}

function unitLabelFor(unit: RecordEntry['unit']): string {
  return unit === 'seconds' ? 's' : unit === 'kg' ? 'kg' : 'reps';
}

function timeOf(value: string): number {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

function isValidRecord(entry: RecordEntry): boolean {
  return (
    Boolean(entry) &&
    typeof entry === 'object' &&
    typeof entry.exerciseId === 'string' &&
    typeof entry.value === 'number' &&
    Number.isFinite(entry.value) &&
    entry.value > 0
  );
}

function buildRecordGroups(records: RecordEntry[]): RecordGroup[] {
  const map = new Map<string, RecordEntry[]>();
  records.forEach(entry => {
    // Registro invalido e tratado como ausente: nao entra em grupo, delta ou historico.
    if (!isValidRecord(entry)) return;
    if (!getPersonalExercise(entry.exerciseId)) return;
    const key = `${entry.exerciseId}:${entry.type}`;
    const list = map.get(key) ?? [];
    list.push(entry);
    map.set(key, list);
  });
  const groups: RecordGroup[] = [];
  map.forEach((list, key) => {
    const asc = [...list].sort((a, b) => timeOf(a.achievedAt) - timeOf(b.achievedAt));
    let currentIdx = asc.length - 1;
    for (let i = 0; i < asc.length; i += 1) {
      if (asc[i].value >= asc[currentIdx].value) currentIdx = i;
    }
    const current = asc[currentIdx];
    const previous = currentIdx > 0 ? asc[currentIdx - 1] : undefined;
    const delta = previous ? Math.round((current.value - previous.value) * 10) / 10 : undefined;
    groups.push({
      key,
      exerciseId: current.exerciseId,
      exerciseName: current.exerciseName || getPersonalExercise(current.exerciseId)?.name || current.exerciseId,
      type: current.type,
      unit: current.unit,
      current,
      previous,
      delta,
      entries: asc,
    });
  });
  groups.sort((a, b) => timeOf(b.current.achievedAt) - timeOf(a.current.achievedAt));
  return groups;
}

/** Compara o registro mais recente com o mais próximo de 30 dias antes dele. */
function deltaNear30Days(points: Array<{ t: number; value: number }>): { delta: number; days: number } | null {
  const sorted = points
    .filter(point => Number.isFinite(point.t) && Number.isFinite(point.value))
    .sort((a, b) => a.t - b.t);
  if (sorted.length < 2) return null;
  const latest = sorted[sorted.length - 1];
  const earlier = sorted.slice(0, -1);
  const target = latest.t - 30 * DAY_MS;
  let baseline = earlier[0];
  for (const point of earlier) {
    if (Math.abs(point.t - target) < Math.abs(baseline.t - target)) baseline = point;
  }
  const days = Math.round((latest.t - baseline.t) / DAY_MS);
  if (days < 1) return null;
  return { delta: Math.round((latest.value - baseline.value) * 10) / 10, days };
}

function DeltaIcon({ value }: { value: number }) {
  if (value > 0) return <ArrowUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (value < 0) return <ArrowDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  return <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
}

function daysSince(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : 0;
}

export const PhysiqueView: React.FC<PhysiqueViewProps> = ({ history, onGoHome }) => {
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [wellness, setWellness] = useState<WellnessLog[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [showAllRecords, setShowAllRecords] = useState(false);
  const [expandedRecord, setExpandedRecord] = useState<string | null>(null);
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

  // F8: cada recorde guarda a evolução (anterior -> atual) e o histórico completo do exercício.
  const recordGroups = useMemo(() => buildRecordGroups(records), [records]);
  const visibleRecords = showAllRecords ? recordGroups : recordGroups.slice(0, 3);

  const sortedByDate = useMemo(
    () => [...measurements].sort((a, b) => new Date(b.measuredAt || b.date).getTime() - new Date(a.measuredAt || a.date).getTime()),
    [measurements]
  );
  const latestWeight = sortedByDate.find(m => typeof m.weightKg === 'number' && Number.isFinite(m.weightKg))?.weightKg ?? null;
  const waistEntry = sortedByDate.find(m => m.circumferencesCm?.waist);
  const waist = waistEntry?.circumferencesCm?.waist ?? null;
  // A altura vale até ser atualizada: o IMC usa a última altura informada.
  const lastKnownHeight = sortedByDate.find(m => typeof m.heightCm === 'number' && m.heightCm > 0)?.heightCm ?? null;
  const imc = latestWeight && lastKnownHeight
    ? Math.round((latestWeight / Math.pow(lastKnownHeight / 100, 2)) * 10) / 10
    : null;
  const waistDays = waistEntry ? daysSince(waistEntry.measuredAt || waistEntry.date) : 0;

  // F7: deltas de peso e cintura em janela próxima de 30 dias (sem base = sem delta).
  const weightDelta = useMemo(() => deltaNear30Days(
    measurements
      .filter(m => typeof m.weightKg === 'number' && Number.isFinite(m.weightKg))
      .map(m => ({ t: timeOf(m.measuredAt || m.date), value: m.weightKg as number }))
  ), [measurements]);
  const waistDelta = useMemo(() => deltaNear30Days(
    measurements
      .filter(m => typeof m.circumferencesCm?.waist === 'number' && Number.isFinite(m.circumferencesCm?.waist))
      .map(m => ({ t: timeOf(m.measuredAt || m.date), value: m.circumferencesCm?.waist as number }))
  ), [measurements]);

  if (loading) {
    return (
      <section data-view="fisico" aria-busy="true" className="cf-body">
        <div className="h-7 w-40 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] mb-3 animate-pulse" aria-hidden="true" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-28 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface-2)] animate-pulse" aria-hidden="true" />)}
        </div>
        <span className="sr-only" role="status">Carregando seu físico.</span>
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
          {recordGroups.length === 0 ? (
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
                {visibleRecords.map(group => {
                  const unitLabel = unitLabelFor(group.unit);
                  const isExpanded = expandedRecord === group.key;
                  return (
                    <li key={group.key} data-record-key={group.key} className="py-2 border-t border-[var(--cf-border)] first:border-t-0 first:pt-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[0.8125rem] text-[var(--cf-text)] break-words">{group.exerciseName}</span>
                          <p data-record-evolution={group.key} className="text-[0.75rem] leading-snug text-[var(--cf-muted)] mt-0.5 break-words">
                            {group.previous && group.delta !== undefined ? (
                              <>
                                anterior <span className="cf-mono">{formatNumber(group.previous.value)}</span>
                                {' → '}atual <span className="cf-mono font-semibold text-[var(--cf-text)]">{formatNumber(group.current.value)}</span>
                                {' '}
                                <span className="font-semibold text-[var(--cf-accent)] inline-flex items-center gap-0.5 align-middle">
                                  <DeltaIcon value={group.delta} />({formatSigned(group.delta)} {unitLabel})
                                </span>
                              </>
                            ) : 'Primeiro recorde registrado'}
                          </p>
                        </div>
                        <span className="flex items-baseline gap-1.5 shrink-0">
                          <span className="text-[0.75rem] font-bold px-1.5 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]">PR</span>
                          <span className="cf-mono font-bold text-[var(--cf-text)]">
                            {group.current.value}
                            <span className="cf-body font-normal text-[0.75rem] text-[var(--cf-muted)] ml-1">
                              {unitLabel} · {shortDate(group.current.achievedAt)}
                            </span>
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        data-action="historico-recorde"
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? 'Ocultar' : 'Ver'} histórico de ${group.exerciseName}`}
                        onClick={() => setExpandedRecord(current => current === group.key ? null : group.key)}
                        className="min-h-11 mt-0.5 inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--cf-accent)]"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
                        {isExpanded ? 'Ocultar histórico' : 'Ver histórico'}
                      </button>
                      {isExpanded && (
                        <ol data-record-history={group.key} className="list-none p-0 m-0 border-t border-[var(--cf-border)]">
                          {[...group.entries].reverse().map((entry, index, reversed) => {
                            const older = reversed[index + 1];
                            const stepDelta = older ? Math.round((entry.value - older.value) * 10) / 10 : null;
                            return (
                              <li key={entry.id} className="flex items-baseline justify-between gap-2 py-1.5 text-[0.75rem] border-b border-[var(--cf-border)] last:border-b-0">
                                <span className="cf-mono font-semibold text-[var(--cf-text)]">{formatNumber(entry.value)} {unitLabel}</span>
                                <span className="text-[var(--cf-muted)]">
                                  {shortDate(entry.achievedAt)}{stepDelta === null ? ' · início' : ` · ${formatSigned(stepDelta)}`}
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </li>
                  );
                })}
              </ul>
              {recordGroups.length > 3 && (
                <button type="button" onClick={() => setShowAllRecords(value => !value)} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                  {showAllRecords ? 'Ver menos' : `Ver todos (${recordGroups.length})`}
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
            <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-2 text-center min-w-0">
              <p className="text-[0.75rem] text-[var(--cf-muted)]">Peso</p>
              <p className="cf-mono text-[0.875rem] font-bold text-[var(--cf-text)] mt-0.5">{latestWeight ? `${formatNumber(latestWeight)} kg` : '-'}</p>
              {weightDelta && (
                <p data-delta="peso" className="text-[0.6875rem] leading-tight font-semibold text-[var(--cf-text)] mt-0.5 flex items-center justify-center gap-0.5 flex-wrap">
                  <DeltaIcon value={weightDelta.delta} />
                  <span>{formatSigned(weightDelta.delta)} kg em {weightDelta.days}d</span>
                </p>
              )}
            </div>
            <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-2 text-center min-w-0">
              <p className="text-[0.75rem] text-[var(--cf-muted)]">Altura</p>
              <p className="cf-mono text-[0.875rem] font-bold text-[var(--cf-text)] mt-0.5">{lastKnownHeight ? `${formatNumber(lastKnownHeight)} cm` : '-'}</p>
            </div>
            <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-2 text-center min-w-0">
              <p className="text-[0.75rem] text-[var(--cf-muted)]">IMC</p>
              <p className="cf-mono text-[0.875rem] font-bold text-[var(--cf-text)] mt-0.5">{imc ? formatNumber(imc) : '-'}</p>
            </div>
          </div>
          <div className="text-[0.75rem] text-[var(--cf-muted)] mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span>{waist ? `Cintura ${formatNumber(waist)} cm · ${waistDays <= 0 ? 'hoje' : `${waistDays} ${waistDays === 1 ? 'dia' : 'dias'}`}` : 'Cintura não informada'}</span>
            {waist && waistDelta && (
              <span data-delta="cintura" className="inline-flex items-center gap-0.5 font-semibold text-[var(--cf-text)]">
                <DeltaIcon value={waistDelta.delta} />
                {formatSigned(waistDelta.delta)} cm em {waistDelta.days}d
              </span>
            )}
          </div>
          <button type="button" data-action="measurements" onClick={() => setMeasurementsOpen(true)} className={secondaryButtonClass}>Registrar medida</button>
        </div>
      </div>

      <div className="mt-4">
        <MeasurementsChart measurements={measurements} />
      </div>

      {/* F7: frequência/volume semanal */}
      <div className="mt-4">
        <WeeklyVolumeChart history={history} onGoHome={onGoHome} />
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
