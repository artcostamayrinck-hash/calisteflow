import { useMemo, useState } from 'react';
import type { WorkoutSession } from '../../types';
import { getExerciseById } from '../../data/exercisesData';
import { getAppSettings } from '../../utils/appSettings';
import { TrendingUp, BarChart2, Calendar } from 'lucide-react';

type ChartMetric = 'reps' | 'weight_kg' | 'isometric_seconds';
type ChartGrouping = 'sessoes' | 'semanal' | 'mensal';

interface EvolutionChartsProps {
  history: WorkoutSession[];
}

interface DataPoint {
  key: string;
  label: string;
  value: number;
  dateStr: string;
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

export const EvolutionCharts = ({ history }: EvolutionChartsProps) => {
  const weightUnit = getAppSettings().weightUnit || 'kg';

  const exerciseOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; hasReps: boolean; hasIso: boolean; hasWeight: boolean }>();
    history.forEach(s => {
      s.exercises.forEach(ex => {
        const prev = map.get(ex.exerciseId) || {
          id: ex.exerciseId,
          name: getExerciseById(ex.exerciseId)?.name || ex.exerciseName,
          hasReps: false,
          hasIso: false,
          hasWeight: false,
        };
        ex.sets.forEach(st => {
          if (!st.completed) return;
          if ((st.completedReps || 0) > 0) prev.hasReps = true;
          if ((st.completedSeconds || 0) > 0) prev.hasIso = true;
          if ((st.weightKg || 0) > 0) prev.hasWeight = true;
        });
        map.set(ex.exerciseId, prev);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [history]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(() => exerciseOptions[0]?.id || '');
  const activeEx = exerciseOptions.find(e => e.id === selectedExerciseId) || exerciseOptions[0];

  const [metric, setMetric] = useState<ChartMetric>(() => {
    if (activeEx?.hasIso && !activeEx.hasReps) return 'isometric_seconds';
    return 'reps';
  });
  const [grouping, setGrouping] = useState<ChartGrouping>('sessoes');

  const resolvedMetric: ChartMetric = useMemo(() => {
    if (!activeEx) return metric;
    if (metric === 'reps' && !activeEx.hasReps && activeEx.hasIso) return 'isometric_seconds';
    if (metric === 'isometric_seconds' && !activeEx.hasIso && activeEx.hasReps) return 'reps';
    if (metric === 'weight_kg' && !activeEx.hasWeight) {
      return activeEx.hasIso && !activeEx.hasReps ? 'isometric_seconds' : 'reps';
    }
    return metric;
  }, [activeEx, metric]);

  const points: DataPoint[] = useMemo(() => {
    if (!activeEx) return [];

    const chronological = [...history].sort(
      (a, b) => new Date(a.endTime || a.startTime).getTime() - new Date(b.endTime || b.startTime).getTime()
    );

    const bucketMap = new Map<string, DataPoint>();

    chronological.forEach((session, idx) => {
      const match = session.exercises.find(e => e.exerciseId === activeEx.id);
      if (!match) return;

      let bestInSession = 0;
      match.sets.forEach(st => {
        if (!st.completed) return;
        const rawVal =
          resolvedMetric === 'reps'
            ? st.completedReps || 0
            : resolvedMetric === 'weight_kg'
              ? st.weightKg || 0
              : st.completedSeconds || 0;
        if (rawVal > bestInSession) bestInSession = rawVal;
      });

      if (bestInSession <= 0) return;

      const d = new Date(session.endTime || session.startTime);
      const displayVal =
        resolvedMetric === 'weight_kg' && weightUnit === 'lb'
          ? Number((bestInSession * 2.20462).toFixed(1))
          : bestInSession;

      let bucketKey = `${session.id}-${idx}`;
      let label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      if (grouping === 'semanal') {
        bucketKey = getIsoWeekKey(d);
        label = bucketKey.slice(5);
      } else if (grouping === 'mensal') {
        bucketKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        label = d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
      }

      const prev = bucketMap.get(bucketKey);
      if (!prev || displayVal > prev.value) {
        bucketMap.set(bucketKey, {
          key: bucketKey,
          label,
          value: displayVal,
          dateStr: d.toLocaleDateString('pt-BR'),
        });
      }
    });

    return Array.from(bucketMap.values()).slice(-16);
  }, [activeEx, history, resolvedMetric, grouping, weightUnit]);

  const unitLabel =
    resolvedMetric === 'reps'
      ? 'reps'
      : resolvedMetric === 'isometric_seconds'
        ? 's'
        : weightUnit;

  if (exerciseOptions.length === 0) {
    return null;
  }

  const maxVal = points.length > 0 ? Math.max(...points.map(p => p.value)) : 10;
  const minVal = points.length > 0 ? Math.min(...points.map(p => p.value)) : 0;
  const firstVal = points[0]?.value ?? 0;
  const latestVal = points[points.length - 1]?.value ?? 0;
  const delta = Number((latestVal - firstVal).toFixed(1));
  const deltaPct = firstVal > 0 ? Math.round((delta / firstVal) * 100) : 0;

  const svgW = 340;
  const svgH = 148;
  const padX = 24;
  const padY = 20;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((pt, i) => {
    const x =
      points.length === 1
        ? padX + plotW / 2
        : padX + (i / (points.length - 1)) * plotW;
    const norm = points.length === 1 ? 0.5 : (pt.value - minVal) / span;
    const y = padY + plotH - norm * plotH;
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="glass-card rounded-3xl border border-white/10 p-5 sm:p-6 shadow-2xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" /> Evolução por Exercício (Offline)
        </h3>
        <div className="flex items-center gap-1.5">
          {([
            { id: 'sessoes', label: 'Sessões' },
            { id: 'semanal', label: 'Semanal' },
            { id: 'mensal', label: 'Mensal' },
          ] as const).map(g => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGrouping(g.id)}
              className={`min-h-[48px] px-3 rounded-xl text-[11px] font-bold transition ${
                grouping === g.id
                  ? 'bg-emerald-500 text-slate-950 font-black'
                  : 'bg-white/[0.05] text-slate-300 hover:text-white'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Seletor de Exercício + Métrica */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <select
          aria-label="Escolher exercício para gráfico de evolução"
          value={activeEx?.id || ''}
          onChange={e => setSelectedExerciseId(e.target.value)}
          className="w-full min-h-[48px] px-3.5 py-2 rounded-2xl bg-slate-900 border border-white/15 text-xs font-bold text-slate-100 focus:outline-none focus:border-emerald-400"
        >
          {exerciseOptions.map(ex => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          {activeEx?.hasReps && (
            <button
              type="button"
              onClick={() => setMetric('reps')}
              className={`flex-1 min-h-[48px] px-3 rounded-xl text-[11px] font-bold border transition ${
                resolvedMetric === 'reps'
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                  : 'bg-white/[0.04] text-slate-300 border-white/10'
              }`}
            >
              Reps Máx.
            </button>
          )}
          {activeEx?.hasIso && (
            <button
              type="button"
              onClick={() => setMetric('isometric_seconds')}
              className={`flex-1 min-h-[48px] px-3 rounded-xl text-[11px] font-bold border transition ${
                resolvedMetric === 'isometric_seconds'
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                  : 'bg-white/[0.04] text-slate-300 border-white/10'
              }`}
            >
              Tempo (s)
            </button>
          )}
          {activeEx?.hasWeight && (
            <button
              type="button"
              onClick={() => setMetric('weight_kg')}
              className={`flex-1 min-h-[48px] px-3 rounded-xl text-[11px] font-bold border transition ${
                resolvedMetric === 'weight_kg'
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                  : 'bg-white/[0.04] text-slate-300 border-white/10'
              }`}
            >
              Carga ({weightUnit})
            </button>
          )}
        </div>
      </div>

      {points.length > 0 ? (
        <div className="space-y-3">
          {/* Gráfico SVG Responsivo Offline */}
          <div className="p-3 rounded-2xl bg-slate-950/75 border border-white/10">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-40 overflow-visible"
              role="img"
              aria-label={`Gráfico de evolução de ${activeEx?.name} em ${unitLabel}`}
            >
              <defs>
                <linearGradient id="evoChartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#34D399" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((frac, idx) => {
                const y = padY + plotH - frac * plotH;
                const val = Number((minVal + frac * span).toFixed(1));
                return (
                  <g key={idx}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={svgW - padX}
                      y2={y}
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padX - 4}
                      y={y + 3}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {coords.length > 1 && <path d={areaPath} fill="url(#evoChartFill)" />}
              {coords.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {coords.map((c, idx) => (
                <g key={c.key + idx}>
                  <circle cx={c.x} cy={c.y} r="4.5" fill="#0f172a" stroke="#34D399" strokeWidth="2.2" />
                  <text
                    x={c.x}
                    y={c.y - 8}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="9"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {c.value}
                  </text>
                  {(idx === 0 || idx === coords.length - 1 || coords.length <= 6) && (
                    <text
                      x={c.x}
                      y={svgH - 4}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="8.5"
                      fontFamily="monospace"
                    >
                      {c.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>

          {/* Resumo Numérico (nunca depende apenas de gráfico visual) */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5">
              <span className="text-[10px] text-slate-400 block">Início</span>
              <span className="text-sm font-black font-mono text-slate-200">
                {firstVal} {unitLabel}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5">
              <span className="text-[10px] text-slate-400 block">Atual</span>
              <span className="text-sm font-black font-mono text-emerald-300">
                {latestVal} {unitLabel}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5">
              <span className="text-[10px] text-slate-400 block">Variação</span>
              <span className={`text-sm font-black font-mono ${delta >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {delta > 0 ? `+${delta}` : delta} {unitLabel} {firstVal > 0 ? `(${deltaPct >= 0 ? `+${deltaPct}` : deltaPct}%)` : ''}
              </span>
            </div>
          </div>

          {/* Tabela acessível para leitores de tela */}
          <div className="sr-only">
            <table>
              <caption>Histórico de evolução para {activeEx?.name}</caption>
              <thead>
                <tr>
                  <th>Período</th>
                  <th>Data</th>
                  <th>Melhor marca ({unitLabel})</th>
                </tr>
              </thead>
              <tbody>
                {points.map(pt => (
                  <tr key={pt.key}>
                    <td>{pt.label}</td>
                    <td>{pt.dateStr}</td>
                    <td>{pt.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 text-center space-y-1.5">
          <BarChart2 className="w-6 h-6 text-slate-500 mx-auto" />
          <p className="text-xs font-bold text-slate-300">
            Sem registros concluídos nesta métrica para {activeEx?.name}.
          </p>
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Conclua treinos com esta métrica para gerar a curva offline.
          </p>
        </div>
      )}
    </div>
  );
};

