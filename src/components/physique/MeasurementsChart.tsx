import React, { useMemo, useRef, useState } from 'react';
import type { BodyMeasurement } from '../../types';
import { LineChart } from 'lucide-react';

type Series = 'weight' | 'waist';
type Period = '90d' | '1y' | 'all';

const DAY_MS = 86400000;
/** Lacuna a partir de 14 dias sem registro vira trecho tracejado/hachurado. */
const GAP_MS = 14 * DAY_MS;

interface Point {
  t: number;
  value: number;
  label: string;
}

function formatValue(value: number, series: Series): string {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');
  return `${text} ${series === 'weight' ? 'kg' : 'cm'}`;
}

function shortDate(t: number): string {
  const d = new Date(t);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—';
}

export const MeasurementsChart: React.FC<{
  measurements: BodyMeasurement[];
}> = ({ measurements }) => {
  const [series, setSeries] = useState<Series>('weight');
  const [period, setPeriod] = useState<Period>('90d');
  const patternId = useRef(`hatch-${Math.random().toString(36).slice(2, 8)}`).current;

  const allPoints = useMemo<Point[]>(() => {
    return measurements
      .map(measurement => {
        const value = series === 'weight' ? measurement.weightKg : measurement.circumferencesCm?.waist;
        const time = new Date(measurement.measuredAt || measurement.date).getTime();
        if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isFinite(time)) return null;
        return { t: time, value, label: shortDate(time) };
      })
      .filter((point): point is Point => point !== null)
      .sort((a, b) => a.t - b.t);
  }, [measurements, series]);

  const points = useMemo(() => {
    if (period === 'all') return allPoints;
    const windowMs = (period === '90d' ? 90 : 365) * DAY_MS;
    const cutoff = Date.now() - windowMs;
    return allPoints.filter(point => point.t >= cutoff);
  }, [allPoints, period]);

  const W = 320;
  const H = 168;
  const LEFT = 50;
  const RIGHT = W - 10;
  const TOP = 14;
  const BOTTOM = H - 26;

  const summary = useMemo(() => {
    const name = series === 'weight' ? 'Peso' : 'Cintura';
    if (points.length === 0) return `${name}: nenhum registro no período.`;
    const values = points.map(point => point.value);
    const first = points[0];
    const last = points[points.length - 1];
    return `${name}: ${points.length} ${points.length === 1 ? 'registro' : 'registros'}, de ${shortDate(first.t)} a ${shortDate(last.t)}, maior ${formatValue(Math.max(...values), series)}, menor ${formatValue(Math.min(...values), series)}.`;
  }, [points, series]);

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map(point => point.value);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (max - min < 0.0001) { min -= 1; max += 1; }
    const first = points[0].t;
    const last = points[points.length - 1].t;
    const span = points.length === 1 ? 1 : Math.max(1, last - first);
    const x = (t: number) => LEFT + (points.length === 1 ? (RIGHT - LEFT) / 2 : ((t - first) / span) * (RIGHT - LEFT));
    const y = (value: number) => BOTTOM - ((value - min) / (max - min)) * (BOTTOM - TOP);
    return { min, max, x, y };
  }, [points]);

  const toggleClass = (active: boolean) =>
    `min-h-11 px-3 rounded-[10px] text-[0.75rem] font-semibold border ${active ? 'border-[var(--cf-accent)] text-[var(--cf-accent)] bg-[var(--cf-green-bg)]' : 'border-[var(--cf-border)] text-[var(--cf-muted)]'}`;

  return (
    <div data-block="grafico-medidas" className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
      <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)]">Peso e cintura</h2>
      <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Série do gráfico">
        <button type="button" onClick={() => setSeries('weight')} aria-pressed={series === 'weight'} className={toggleClass(series === 'weight')}>Peso</button>
        <button type="button" onClick={() => setSeries('waist')} aria-pressed={series === 'waist'} className={toggleClass(series === 'waist')}>Cintura</button>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-1.5" role="group" aria-label="Período do gráfico">
        {([['90d', '90 dias'], ['1y', '1 ano'], ['all', 'Tudo']] as Array<[Period, string]>).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setPeriod(id)} aria-pressed={period === id} className={toggleClass(period === id)}>{label}</button>
        ))}
      </div>

      {points.length === 0 ? (
        <div className="mt-3">
          <div aria-hidden="true" className="w-full h-[110px] rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] flex items-center justify-center" style={{ backgroundImage: `repeating-linear-gradient(135deg, transparent 0 6px, rgba(127,127,127,0.18) 6px 7px)` }}>
            <LineChart className="w-6 h-6 text-[var(--cf-muted)]" />
          </div>
          <p className="text-[0.78125rem] text-[var(--cf-muted)] mt-2">
            {allPoints.length === 0
              ? 'Sem medidas registradas. Use Registrar medida acima; leva menos de um minuto.'
              : 'Nenhum registro neste período.'}
          </p>
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={summary}
            className="w-full h-auto mt-2"
            style={{ aspectRatio: `${W} / ${H}` }}
          >
            <defs>
              <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(127,127,127,0.3)" strokeWidth="2" />
              </pattern>
            </defs>
            {[0.25, 0.5, 0.75].map(fraction => (
              <line key={fraction} x1={LEFT} x2={RIGHT} y1={TOP + fraction * (BOTTOM - TOP)} y2={TOP + fraction * (BOTTOM - TOP)} stroke="rgba(127,127,127,0.16)" strokeWidth="1" />
            ))}
            <line x1={LEFT} x2={LEFT} y1={TOP} y2={BOTTOM} stroke="rgba(127,127,127,0.2)" strokeWidth="1" />
            {geometry && points.slice(1).map((point, index) => {
              const prev = points[index];
              const x1 = geometry.x(prev.t);
              const y1 = geometry.y(prev.value);
              const x2 = geometry.x(point.t);
              const y2 = geometry.y(point.value);
              const isGap = point.t - prev.t > GAP_MS;
              return (
                <g key={`seg-${prev.t}-${point.t}`}>
                  {isGap && (
                    <rect x={x1} y={TOP} width={Math.max(0, x2 - x1)} height={BOTTOM - TOP} fill={`url(#${patternId})`} />
                  )}
                  <line
                    x1={x1} y1={y1} x2={x2} y2={y2}
                    stroke="var(--cf-accent)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={isGap ? '4 4' : undefined}
                  />
                </g>
              );
            })}
            {geometry && points.map(point => (
              <circle key={`${point.t}-${point.value}`} cx={geometry.x(point.t)} cy={geometry.y(point.value)} r="3.4" fill="var(--cf-accent)" stroke="var(--cf-surface)" strokeWidth="1.5" />
            ))}
            {geometry && (
              <>
                <text x={LEFT - 6} y={TOP + 4} fontSize="10" textAnchor="end" fill="var(--cf-muted)">{formatValue(geometry.max, series)}</text>
                <text x={LEFT - 6} y={BOTTOM + 4} fontSize="10" textAnchor="end" fill="var(--cf-muted)">{formatValue(geometry.min, series)}</text>
                <text x={geometry.x(points[0].t)} y={H - 6} fontSize="10" textAnchor={points.length === 1 ? 'middle' : 'start'} fill="var(--cf-muted)">{points[0].label}</text>
                {points.length > 1 && (
                  <text x={geometry.x(points[points.length - 1].t)} y={H - 6} fontSize="10" textAnchor="end" fill="var(--cf-muted)">{points[points.length - 1].label}</text>
                )}
              </>
            )}
          </svg>
          {points.length === 1 && <p className="text-[0.78125rem] text-[var(--cf-muted)] mt-1">Só um registro, ainda sem tendência.</p>}
          <div className="sr-only" style={{ contain: 'strict' }}>
            <table>
              <caption>{summary}</caption>
              <thead>
                <tr><th scope="col">Data</th><th scope="col">Valor</th></tr>
              </thead>
              <tbody>
                {points.map(point => (
                  <tr key={`row-${point.t}`}><td>{shortDate(point.t)}</td><td>{formatValue(point.value, series)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
