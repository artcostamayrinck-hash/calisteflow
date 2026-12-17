import React, { useState } from 'react';
import type { BodyMeasurement } from '../../types';
import { deleteBodyMeasurement, saveBodyMeasurement, validateBodyMeasurement, BODY_LIMITS } from '../../utils/healthStorage';
import { Sheet, Field, inputClass, primaryButtonClass, secondaryButtonClass } from './Sheet';

interface MeasurementsSheetProps {
  measurements: BodyMeasurement[];
  onClose: () => void;
  onChanged: () => void;
}

type CircKey = 'waist' | 'chest' | 'hip' | 'armL' | 'armR' | 'thighL' | 'thighR' | 'calfL' | 'calfR';

const NUMERIC_FIELDS: Array<{ key: string; label: string; unit: string; min: number; max: number; circ?: CircKey }> = [
  { key: 'weightKg', label: 'Peso', unit: 'kg', min: 20, max: 400 },
  { key: 'heightCm', label: 'Altura', unit: 'cm', min: 80, max: 250 },
  { key: 'waist', label: 'Cintura', unit: 'cm', min: 10, max: 250, circ: 'waist' },
  { key: 'chest', label: 'Peito', unit: 'cm', min: 10, max: 250, circ: 'chest' },
  { key: 'hip', label: 'Quadril', unit: 'cm', min: 10, max: 250, circ: 'hip' },
  { key: 'armL', label: 'Braço esquerdo', unit: 'cm', min: 10, max: 250, circ: 'armL' },
  { key: 'armR', label: 'Braço direito', unit: 'cm', min: 10, max: 250, circ: 'armR' },
  { key: 'thighL', label: 'Coxa esquerda', unit: 'cm', min: 10, max: 250, circ: 'thighL' },
  { key: 'thighR', label: 'Coxa direita', unit: 'cm', min: 10, max: 250, circ: 'thighR' },
  { key: 'calfL', label: 'Panturrilha esquerda', unit: 'cm', min: 10, max: 250, circ: 'calfL' },
  { key: 'calfR', label: 'Panturrilha direita', unit: 'cm', min: 10, max: 250, circ: 'calfR' },
  { key: 'bodyFatPct', label: '% de gordura', unit: '%', min: BODY_LIMITS.bodyFatPct.min, max: BODY_LIMITS.bodyFatPct.max },
];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

function summary(m: BodyMeasurement): string {
  const parts: string[] = [];
  if (m.weightKg) parts.push(`${fmt(m.weightKg)} kg`);
  if (m.circumferencesCm?.waist) parts.push(`cintura ${fmt(m.circumferencesCm.waist)} cm`);
  if (m.bodyFatPct) parts.push(`${fmt(m.bodyFatPct)}% gordura`);
  const otherCirc = Object.entries(m.circumferencesCm ?? {}).filter(([k]) => k !== 'waist').length;
  if (otherCirc > 0) parts.push(`${otherCirc} circunf.`);
  return parts.join(' · ') || 'Medida registrada';
}

function dateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('pt-BR') : iso;
}

type SeriesKey = 'weightKg' | 'waist' | 'bodyFatPct';

function seriesValue(m: BodyMeasurement, key: SeriesKey): number | null {
  if (key === 'weightKg') return m.weightKg ?? null;
  if (key === 'bodyFatPct') return m.bodyFatPct ?? null;
  return m.circumferencesCm?.waist ?? null;
}

const MeasurementChart: React.FC<{ measurements: BodyMeasurement[]; series: SeriesKey }> = ({ measurements, series }) => {
  const points = measurements
    .map(m => ({ x: new Date(`${m.date}T00:00:00`).getTime(), y: seriesValue(m, series) }))
    .filter((p): p is { x: number; y: number } => Number.isFinite(p.x) && p.y !== null)
    .sort((a, b) => a.x - b.x);

  if (points.length < 2) {
    return <p className="text-[0.78125rem] text-[var(--cf-muted)] py-6 text-center">Sem dados no período.</p>;
  }

  const minX = points[0].x;
  const maxX = points[points.length - 1].x;
  const minY = Math.min(...points.map(p => p.y));
  const maxY = Math.max(...points.map(p => p.y));
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const project = (p: { x: number; y: number }) => ({
    x: 8 + ((p.x - minX) / spanX) * 284,
    y: 84 - ((p.y - minY) / spanY) * 64,
  });
  const coords = points.map(project);
  const first = points[0].y;
  const last = points[points.length - 1].y;
  const delta = Math.round((last - first) * 10) / 10;
  const label = series === 'weightKg' ? 'Peso' : series === 'waist' ? 'Cintura' : '% de gordura';
  const unit = series === 'weightKg' ? 'kg' : series === 'waist' ? 'cm' : '%';
  const resumo = `${label}: ${fmt(first)} para ${fmt(last)} ${unit}, ${delta >= 0 ? 'subiu' : 'caiu'} ${fmt(Math.abs(delta))}`;

  return (
    <figure className="m-0">
      <svg viewBox="0 0 300 96" className="w-full h-24" role="img" aria-label={resumo}>
        <polyline
          points={coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}
          fill="none" stroke="var(--cf-accent)" strokeWidth="2"
        />
        {coords.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r="3" fill="var(--cf-accent)" />)}
      </svg>
      <figcaption className="text-[0.75rem] text-[var(--cf-muted)] mt-1">
        {label}: {fmt(first)} → {fmt(last)} {unit} em {Math.max(1, Math.round((maxX - minX) / 86400000))} dias.
      </figcaption>
      <div className="sr-only" style={{ contain: 'strict' }}>
        <table>
          <caption>{label} por data</caption>
          <thead><tr><th>Data</th><th>Valor</th></tr></thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={i}><td>{new Date(p.x).toLocaleDateString('pt-BR')}</td><td>{fmt(p.y)} {unit}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
};

export const MeasurementsSheet: React.FC<MeasurementsSheetProps> = ({ measurements, onClose, onChanged }) => {
  const [view, setView] = useState<'list' | 'form'>(() => measurements.length === 0 ? 'form' : 'list');
  const [editing, setEditing] = useState<BodyMeasurement | null>(null);
  const [series, setSeries] = useState<SeriesKey>('weightKg');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>(() => {
    if (measurements.length > 0) return {};
    const next: Record<string, string> = { date: today() };
    NUMERIC_FIELDS.forEach(f => { next[f.key] = ''; });
    return next;
  });
  const [method, setMethod] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const openForm = (m: BodyMeasurement | null) => {
    setEditing(m);
    setErrors({});
    setSaveError(null);
    setSaved(false);
    setMethod(m?.bodyFatMethod ?? '');
    setNote(m?.note ?? '');
    const next: Record<string, string> = {};
    NUMERIC_FIELDS.forEach(f => {
      const value = f.circ ? m?.circumferencesCm?.[f.circ] : (m as unknown as Record<string, number | undefined>)?.[f.key];
      next[f.key] = value !== undefined && value !== null ? String(value) : '';
    });
    setFields({ date: m?.date ?? today(), ...next });
    setView('form');
  };

  const save = async () => {
    setErrors({});
    setSaveError(null);
    const nextErrors: Record<string, string> = {};
    const date = fields.date ?? '';
    const dateT = new Date(`${date}T00:00:00`).getTime();
    if (!date) nextErrors.date = 'Data é obrigatória.';
    else if (!Number.isFinite(dateT)) nextErrors.date = 'Data inválida.';
    else if (dateT > Date.now() + 86400000) nextErrors.date = 'Data não pode ser futura.';
    else if (new Date(dateT).getFullYear() < 2000) nextErrors.date = 'Data não pode ser antes de 2000.';

    const numeric: Record<string, number | undefined> = {};
    NUMERIC_FIELDS.forEach(f => {
      const raw = (fields[f.key] ?? '').trim();
      if (raw === '') return;
      const n = parseFloat(raw.replace(',', '.'));
      if (!Number.isFinite(n)) { nextErrors[f.key] = `${f.label}: informe um número.`; return; }
      if (n < f.min || n > f.max) {
        nextErrors[f.key] = `${f.label} deve ficar entre ${f.min} e ${f.max} ${f.unit}.`;
        return;
      }
      numeric[f.key] = n;
    });
    if (!method) delete numeric.bodyFatPct;
    if (numeric.bodyFatPct !== undefined && !method) nextErrors.bodyFatPct = 'Informe o método medido.';
    const hasValue = Object.keys(numeric).length > 0;
    if (!hasValue) nextErrors.geral = 'Preencha pelo menos uma medida.';

    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }

    const now = new Date().toISOString();
    const circ: Record<string, number> = {};
    NUMERIC_FIELDS.forEach(f => { const value = numeric[f.key]; if (f.circ && value !== undefined) circ[f.circ] = value; });
    const entity: BodyMeasurement = {
      id: editing?.id ?? `bm_${Date.now()}`,
      date,
      measuredAt: new Date(`${date}T12:00:00`).toISOString(),
      weightKg: numeric.weightKg,
      heightCm: numeric.heightCm,
      bodyFatPct: numeric.bodyFatPct,
      bodyFatMethod: numeric.bodyFatPct !== undefined ? method : undefined,
      circumferencesCm: Object.keys(circ).length > 0 ? circ : undefined,
      note: note.trim() ? note.trim().slice(0, 140) : undefined,
      source: 'manual',
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
      schemaVersion: 3,
    };
    const check = validateBodyMeasurement(entity);
    if (!check.valid) {
      setErrors({ geral: check.errors.join(' ') });
      return;
    }
    setSaving(true);
    const result = await saveBodyMeasurement(entity);
    setSaving(false);
    if (!result.ok) {
      setSaveError('Não foi possível salvar agora. Seus dados continuam aqui; tente de novo.');
      return;
    }
    onChanged();
    setSaved(true);
    setView('list');
  };

  const remove = async (id: string) => {
    const ok = await deleteBodyMeasurement(id);
    if (ok) { setConfirmId(null); onChanged(); }
  };

  const sortedByDate = [...measurements].sort((a, b) => new Date(b.measuredAt || b.date).getTime() - new Date(a.measuredAt || a.date).getTime());
  const latest = sortedByDate[0] ?? null;
  const lastKnownHeight = sortedByDate.find(m => typeof m.heightCm === 'number' && m.heightCm > 0)?.heightCm ?? null;
  const imc = latest?.weightKg && lastKnownHeight
    ? latest.weightKg / Math.pow(lastKnownHeight / 100, 2)
    : null;

  if (view === 'form') {
    return (
      <Sheet
        title={editing ? 'Editar medida' : 'Nova medida'}
        subtitle="Tudo opcional, menos a data e ao menos um valor."
        onClose={onClose}
        footer={<button type="button" data-action="save-measurement" className={primaryButtonClass} onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar medida'}</button>}
      >
        <button type="button" onClick={() => { if (measurements.length === 0) onClose(); else setView('list'); }} className="min-h-11 min-w-11 text-[0.8125rem] font-semibold text-[var(--cf-muted)] mb-2">Voltar</button>
        {errors.geral && <p className="mb-3 text-[0.78125rem] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{errors.geral}</p>}
        {saveError && (
          <div className="mb-3">
            <p className="text-[0.78125rem] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{saveError}</p>
            <button type="button" onClick={save} disabled={saving} className={`${secondaryButtonClass} min-h-11 mt-2`}>Tentar de novo</button>
          </div>
        )}
        <div className="space-y-3">
          <Field label="Data" error={errors.date}>
            <input type="date" className={inputClass} value={fields.date ?? ''} onChange={e => setFields(f => ({ ...f, date: e.target.value }))} />
          </Field>
          {NUMERIC_FIELDS.filter(f => f.key !== 'bodyFatPct').map(f => (
            <Field key={f.key} label={f.label} unit={f.unit} error={errors[f.key]}>
              <input
                type="text" inputMode="decimal"
                className={inputClass}
                value={fields[f.key] ?? ''}
                onChange={e => setFields(prev => ({ ...prev, [f.key]: e.target.value }))}
                placeholder="—"
              />
            </Field>
          ))}
          <Field label="Método de % de gordura" hint="Escolha o método para liberar o campo de % de gordura. O app não estima.">
            <select className={inputClass} value={method} onChange={e => {
              const next = e.target.value;
              setMethod(next);
              if (!next) setFields(f => ({ ...f, bodyFatPct: '' }));
            }}>
              <option value="">Não informado</option>
              <option value="bioimpedância">Bioimpedância</option>
              <option value="DEXA">DEXA</option>
              <option value="dobras">Dobras cutâneas</option>
              <option value="outro">Outro</option>
            </select>
          </Field>
          {method !== '' && (
            <Field label="% de gordura" unit="%" error={errors.bodyFatPct}>
              <input
                type="text" inputMode="decimal"
                className={inputClass}
                value={fields.bodyFatPct ?? ''}
                onChange={e => setFields(prev => ({ ...prev, bodyFatPct: e.target.value }))}
                placeholder="—"
              />
            </Field>
          )}
          <Field label="Observação" hint="Até 140 caracteres">
            <input type="text" maxLength={140} className={inputClass} value={note} onChange={e => setNote(e.target.value)} placeholder="opcional" />
          </Field>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Medidas corporais"
      subtitle="Registro manual. Nenhum valor é estimado."
      onClose={onClose}
      footer={<button type="button" data-action="open-measurement-form" className={primaryButtonClass} onClick={() => openForm(null)}>Registrar medida</button>}
    >
      <div className="grid grid-cols-3 gap-2 mb-4">
        {[
          ['Peso', latest?.weightKg ? `${fmt(latest.weightKg)} kg` : '—'],
          ['Altura', lastKnownHeight ? `${fmt(lastKnownHeight)} cm` : '—'],
          ['IMC', imc ? fmt(Math.round(imc * 10) / 10) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2 text-center">
            <p className="text-[0.75rem] text-[var(--cf-muted)]">{k}</p>
            <p className="cf-mono text-[0.9375rem] font-bold text-[var(--cf-text)] mt-0.5">{v}</p>
          </div>
        ))}
      </div>

      {saved && (
        <div role="status" className="mb-3 rounded-[11px] border border-[var(--cf-border)] bg-[var(--cf-green-bg)] px-3 py-2 text-[0.78125rem] font-semibold text-[var(--cf-accent)]">
          Medida salva
        </div>
      )}

      {measurements.length === 0 ? (
        <p className="text-[0.8125rem] text-[var(--cf-muted)] py-4 text-center">Nenhuma medida ainda. Comece pelo peso e pela cintura.</p>
      ) : (
        <>
          <div className="flex gap-1.5 bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-xl p-1 mb-3" role="tablist" aria-label="Série do gráfico">
            {([
              ['weightKg', 'Peso'], ['waist', 'Cintura'], ['bodyFatPct', '% gordura'],
            ] as Array<[SeriesKey, string]>).map(([id, label]) => (
              <button
                key={id} type="button" role="tab" aria-selected={series === id}
                onClick={() => setSeries(id)}
                className={`flex-1 min-h-11 rounded-[9px] text-[0.75rem] font-semibold cf-display ${series === id ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'text-[var(--cf-muted)]'}`}
              >{label}</button>
            ))}
          </div>
          <MeasurementChart measurements={measurements} series={series} />

          <div className="mt-4 border-t border-[var(--cf-border)]">
            {measurements.map(m => (
              <div key={m.id} className="py-2 border-b border-[var(--cf-border)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[0.8125rem] font-semibold text-[var(--cf-text)]">{dateLabel(m.date)}</p>
                    <p className="text-[0.75rem] text-[var(--cf-muted)]">{summary(m)}</p>
                    {m.bodyFatPct !== undefined && m.bodyFatMethod && (
                      <p className="text-[0.75rem] text-[var(--cf-muted)]">% gordura: {m.bodyFatMethod}</p>
                    )}
                    {m.note && <p className="text-[0.75rem] text-[var(--cf-muted)]">{m.note}</p>}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button type="button" onClick={() => openForm(m)} className="min-h-11 min-w-11 px-2 text-[0.75rem] font-semibold text-[var(--cf-accent)]">Editar</button>
                    <button type="button" onClick={() => setConfirmId(m.id)} className="min-h-11 min-w-11 px-2 text-[0.75rem] font-semibold text-[var(--cf-muted)]">Excluir</button>
                  </div>
                </div>
                {confirmId === m.id && (
                  <div className="mt-2 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2">
                    <p className="text-[0.75rem] text-[var(--cf-text)]">Apagar a medida de {dateLabel(m.date)}? Não dá para desfazer.</p>
                    <div className="flex gap-2 mt-2">
                      <button type="button" onClick={() => remove(m.id)} className={`${secondaryButtonClass} min-h-11`}>Apagar</button>
                      <button type="button" onClick={() => setConfirmId(null)} className={`${secondaryButtonClass} min-h-11`}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-3">Estimativa a partir dos seus registros no app. Medida não é diagnóstico.</p>
    </Sheet>
  );
};