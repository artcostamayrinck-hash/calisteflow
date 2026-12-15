import React, { useMemo, useState } from 'react';
import { Minus, Plus, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { WellnessLog, WellnessPainArea } from '../../types';
import { saveWellnessLog } from '../../utils/healthStorage';
import { Sheet, Field, primaryButtonClass, secondaryButtonClass } from './Sheet';

const PAIN_AREAS: Array<{ id: WellnessPainArea; label: string }> = [
  { id: 'ombro', label: 'Ombro' },
  { id: 'punho', label: 'Punho' },
  { id: 'cotovelo', label: 'Cotovelo' },
  { id: 'joelho', label: 'Joelho' },
  { id: 'lombar', label: 'Lombar' },
  { id: 'quadril', label: 'Quadril' },
  { id: 'tornozelo', label: 'Tornozelo' },
];
const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function scaleLabel(value: number, low: string, high: string): string {
  if (value <= 2) return low;
  if (value >= 4) return high;
  return 'média';
}

const ScaleButtons: React.FC<{
  label: string;
  value: number | null;
  low: string;
  high: string;
  onChange: (value: number) => void;
}> = ({ label, value, low, high, onChange }) => (
  <Field label={label} unit={value === null ? 'não informado' : `${value} de 5, ${scaleLabel(value, low, high)}`}>
    <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map(n => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          aria-label={`${label} ${n} de 5, ${scaleLabel(n, low, high)}`}
          onClick={() => onChange(n)}
          className={`min-h-11 rounded-[10px] border text-[0.875rem] font-bold cf-mono ${value === n
            ? 'border-[var(--cf-accent)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
            : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)]'}`}
        >
          {n}
        </button>
      ))}
    </div>
    <div className="flex justify-between text-[0.75rem] text-[var(--cf-muted)] mt-1 px-0.5" aria-hidden="true">
      <span>1 = {low}</span>
      <span>5 = {high}</span>
    </div>
  </Field>
);

const WellnessSheet: React.FC<{
  date: string;
  existing: WellnessLog | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ date, existing, onClose, onSaved }) => {
  const [sleepHours, setSleepHours] = useState<number | null>(existing?.sleepHours ?? null);
  const [sleepQuality, setSleepQuality] = useState<number | null>(existing?.sleepQuality ?? null);
  const [fatigue, setFatigue] = useState<number | null>(existing?.fatigue ?? null);
  const [recovery, setRecovery] = useState<number | null>(existing?.recovery ?? null);
  const [soreness, setSoreness] = useState<number | null>(existing?.soreness ?? null);
  const [painAreas, setPainAreas] = useState<WellnessPainArea[]>(existing?.painAreas ?? []);
  const [note, setNote] = useState(existing?.note ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const hasSignal = sleepHours !== null || sleepQuality !== null || fatigue !== null
    || recovery !== null || soreness !== null || painAreas.length > 0;

  const togglePain = (area: WellnessPainArea) => {
    setPainAreas(prev => prev.includes(area) ? prev.filter(item => item !== area) : [...prev, area]);
  };

  const changeSleep = (delta: number) => {
    setSleepHours(prev => {
      const next = Math.max(0, Math.min(14, (prev ?? 0) + delta));
      return Math.round(next * 2) / 2;
    });
  };

  const handleSave = async () => {
    if (!hasSignal) {
      setStatus('error');
      setError('Preencha pelo menos um campo.');
      return;
    }
    setStatus('saving');
    setError(null);
    const now = new Date().toISOString();
    const log: WellnessLog = {
      id: `wellness-${date}`,
      date,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      schemaVersion: 3,
      ...(sleepHours !== null ? { sleepHours } : {}),
      ...(sleepQuality !== null ? { sleepQuality } : {}),
      ...(fatigue !== null ? { fatigue } : {}),
      ...(recovery !== null ? { recovery } : {}),
      ...(soreness !== null ? { soreness } : {}),
      ...(painAreas.length > 0 ? { painAreas } : {}),
      ...(note.trim() ? { note: note.trim().slice(0, 140) } : {}),
    };
    const result = await saveWellnessLog(log);
    if (!result.ok) {
      setStatus('error');
      setError(/IndexedDB|grava/i.test(result.error ?? '')
        ? 'Modo restrito: não é possível salvar agora.'
        : (result.error || 'Não foi possível salvar. Tente de novo.'));
      return;
    }
    setStatus('saved');
    onSaved();
  };

  return (
    <Sheet
      title="Como você está hoje?"
      subtitle="Sensação relatada por você. Não é avaliação médica."
      onClose={onClose}
      footer={(
        <div className="space-y-2">
          {status === 'saved' && (
            <p className="flex items-center gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] px-3 py-2 text-[0.75rem] text-[var(--cf-accent)]" aria-live="polite">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> Registro de hoje salvo
            </p>
          )}
          {status === 'error' && error && (
            <p className="flex items-start gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] px-3 py-2 text-[0.75rem] text-[var(--cf-danger)]" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /><span>{error}</span>
            </p>
          )}
          <button type="button" onClick={handleSave} disabled={status === 'saving'} className={primaryButtonClass}>
            {status === 'error' ? 'Tentar de novo' : status === 'saved' ? 'Salvar de novo' : 'Salvar'}
          </button>
          {status === 'saved' && <button type="button" onClick={onClose} className={secondaryButtonClass}>Fechar</button>}
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label="Sono" unit="horas" hint="Passo de 0,5 h, até 14 h.">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => changeSleep(-0.5)} aria-label="Diminuir sono em meia hora"
              className="w-11 h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] flex items-center justify-center">
              <Minus className="w-4 h-4" />
            </button>
            <div className="flex-1 min-h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] flex items-center justify-center cf-mono text-[1rem] font-bold" aria-live="polite">
              {sleepHours === null ? 'não informado' : `${sleepHours.toFixed(1).replace('.', ',')} h`}
            </div>
            <button type="button" onClick={() => changeSleep(0.5)} aria-label="Aumentar sono em meia hora"
              className="w-11 h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </Field>

        <ScaleButtons label="Qualidade do sono" value={sleepQuality} low="ruim" high="ótima" onChange={setSleepQuality} />
        <ScaleButtons label="Fadiga" value={fatigue} low="leve" high="alta" onChange={setFatigue} />
        <ScaleButtons label="Recuperação" value={recovery} low="baixa" high="alta" onChange={setRecovery} />
        <ScaleButtons label="Dor muscular" value={soreness} low="leve" high="alta" onChange={setSoreness} />

        <Field label="Onde há desconforto" hint="Opcional. Sem intensidade numérica.">
          <div className="flex flex-wrap gap-1.5">
            {PAIN_AREAS.map(area => (
              <button
                key={area.id}
                type="button"
                aria-pressed={painAreas.includes(area.id)}
                onClick={() => togglePain(area.id)}
                className={`min-h-11 px-3 rounded-[10px] border text-[0.8125rem] font-semibold ${painAreas.includes(area.id)
                  ? 'border-[var(--cf-accent)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
                  : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)]'}`}
              >
                {area.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={painAreas.length === 0}
              onClick={() => setPainAreas([])}
              className={`min-h-11 px-3 rounded-[10px] border text-[0.8125rem] font-semibold ${painAreas.length === 0
                ? 'border-[var(--cf-accent)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
                : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)]'}`}
            >
              Nenhuma
            </button>
          </div>
        </Field>

        <Field label="Observação" unit="opcional, 140 caracteres">
          <input
            type="text"
            value={note}
            maxLength={140}
            onChange={event => setNote(event.target.value)}
            className="w-full min-h-11 rounded-[11px] bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 text-[0.875rem] text-[var(--cf-text)]"
            placeholder="Uma linha, se quiser"
          />
        </Field>
      </div>
    </Sheet>
  );
};

export const RecoveryBlock: React.FC<{
  logs: WellnessLog[];
  loading?: boolean;
  onChanged: () => void | Promise<void>;
}> = ({ logs, loading = false, onChanged }) => {
  const [open, setOpen] = useState(false);
  const today = localDateKey();
  const todayLog = logs.find(log => log.date === today) ?? null;

  const week = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
      const key = localDateKey(date);
      return { key, letter: DAY_LETTERS[date.getDay()], log: logs.find(item => item.date === key) ?? null };
    });
  }, [logs]);

  return (
    <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4" data-f5="recovery">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)]">Recuperação</h2>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Sensação relatada por você. Não é avaliação médica.</p>
        </div>
        <button
          type="button"
          data-action="wellness"
          onClick={() => setOpen(true)}
          className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)] shrink-0"
        >
          {todayLog ? 'Editar' : 'Registrar'}
        </button>
      </div>

      {loading ? (
        <div className="mt-3 h-16 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] animate-pulse" aria-hidden="true" />
      ) : (
        <div className="mt-3 grid grid-cols-7 gap-1" aria-label="Últimos 7 dias de recuperação">
          {week.map(day => (
            <div key={day.key} className={`min-h-[56px] rounded-[var(--cf-radius-sm)] p-1 flex flex-col items-center justify-center text-center ${day.log ? 'bg-[var(--cf-surface-2)]' : 'bg-[var(--cf-bg)]'}`}
              title={day.log ? `${day.key}: registro presente` : `${day.key}: sem registro`}
            >
              <span className="text-[0.75rem] text-[var(--cf-muted)]">{day.letter}</span>
              {day.log ? (
                <span className="text-[0.75rem] leading-tight font-semibold text-[var(--cf-text)]">
                  {day.log.sleepHours !== undefined ? `${String(day.log.sleepHours).replace('.', ',')}h` : day.log.fatigue !== undefined ? `F${day.log.fatigue}` : '•'}
                </span>
              ) : (
                <span className="text-[0.75rem] text-[var(--cf-muted)]" aria-label="sem registro">—</span>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2">
        {logs.length === 0 ? 'Sem registros ainda. Um registro por dia, leva 30 s.' : todayLog ? 'Registro de hoje salvo.' : 'Sem registro hoje.'}
      </p>

      {open && (
        <WellnessSheet
          date={today}
          existing={todayLog}
          onClose={() => setOpen(false)}
          onSaved={async () => { await onChanged(); }}
        />
      )}
    </div>
  );
};