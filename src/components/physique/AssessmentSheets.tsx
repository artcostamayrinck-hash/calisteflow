import React, { useEffect, useMemo, useState } from 'react';
import type { Assessment, StrengthAssessment } from '../../types';
import { saveStrengthAssessment } from '../../utils/storage';
import { saveAssessment } from '../../utils/healthStorage';
import { soundManager } from '../../utils/audio';
import { Sheet, Field, inputClass, primaryButtonClass, secondaryButtonClass } from './Sheet';

type Kind = 'strength' | 'mobility' | 'control';

interface AssessmentSheetsProps {
  initialKind: Kind | null;
  assessments: Assessment[];
  onClose: () => void;
  onSaved: () => void;
}

const KIND_LABEL: Record<Kind, string> = {
  strength: 'Força',
  mobility: 'Mobilidade',
  control: 'Controle',
};

const KIND_TIME: Record<Kind, string> = {
  strength: '5 testes · cerca de 10 min',
  mobility: '2 testes · cerca de 5 min',
  control: '3 holds · cerca de 8 min',
};

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function novoId(kind: Kind): string {
  return `assessment-${kind}-${Date.now()}`;
}

export const AssessmentSheets: React.FC<AssessmentSheetsProps> = ({ initialKind, assessments, onClose, onSaved }) => {
  const [kind, setKind] = useState<Kind | null>(initialKind);

  const lastByKind = useMemo(() => {
    const out: Partial<Record<Kind, Assessment>> = {};
    assessments.forEach(a => {
      if (a.kind === 'strength' || a.kind === 'mobility' || a.kind === 'control') {
        if (!out[a.kind]) out[a.kind] = a;
      }
    });
    return out;
  }, [assessments]);

  if (kind === null) {
    return (
      <Sheet title="Avaliações" subtitle="Medir para saber. Sem número inventado." onClose={onClose}>
        <div className="space-y-2">
          {(Object.keys(KIND_LABEL) as Kind[]).map(k => {
            const last = lastByKind[k];
            return (
              <button
                key={k}
                type="button"
                data-assessment={k}
                onClick={() => setKind(k)}
                className="w-full min-h-[72px] text-left rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 flex items-center justify-between gap-3"
              >
                <span className="min-w-0">
                  <span className="block cf-display text-[15px] font-bold text-[var(--cf-text)]">{KIND_LABEL[k]}</span>
                  <span className="block text-[12px] text-[var(--cf-muted)] mt-0.5">{KIND_TIME[k]}</span>
                  <span className="block text-[12px] text-[var(--cf-muted)] mt-1">
                    {last ? `Última: ${new Date(last.date || last.createdAt).toLocaleDateString('pt-BR')}` : 'Nunca avaliado'}
                  </span>
                </span>
                <span className="text-[13px] font-semibold text-[var(--cf-accent)] shrink-0">Avaliar</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11.5px] leading-snug text-[var(--cf-muted)] mt-3">
          Estimativa a partir dos seus registros no app. Pare se sentir dor.
        </p>
      </Sheet>
    );
  }

  const back = () => setKind(null);

  if (kind === 'strength') {
    return <StrengthForm assessments={assessments} onBack={back} onClose={onClose} onSaved={onSaved} />;
  }
  if (kind === 'mobility') {
    return <MobilityForm onBack={back} onClose={onClose} onSaved={onSaved} />;
  }
  return <ControlForm onBack={back} onClose={onClose} onSaved={onSaved} />;
};

// ---------- Força ----------
const STRENGTH_FIELDS = [
  { key: 'pushups', label: 'Flexões', unit: 'reps' },
  { key: 'pullups', label: 'Barra fixa', unit: 'reps' },
  { key: 'dips', label: 'Mergulhos', unit: 'reps' },
  { key: 'squats', label: 'Agachamentos', unit: 'reps' },
  { key: 'plankSeconds', label: 'Prancha', unit: 'segundos' },
] as const;

type StrengthKey = (typeof STRENGTH_FIELDS)[number]['key'];

const StrengthForm: React.FC<{
  assessments: Assessment[];
  onBack: () => void;
  onClose: () => void;
  onSaved: () => void;
}> = ({ assessments, onBack, onClose, onSaved }) => {
  const last = assessments.find(a => a.kind === 'strength');
  const [values, setValues] = useState<Record<StrengthKey, string>>(() => ({
    pushups: String(last?.raw.pushups ?? ''),
    pullups: String(last?.raw.pullups ?? ''),
    dips: String(last?.raw.dips ?? ''),
    squats: String(last?.raw.squats ?? ''),
    plankSeconds: String(last?.raw.plankSeconds ?? ''),
  }));
  const [cannot, setCannot] = useState<Record<StrengthKey, boolean>>({
    pushups: false, pullups: false, dips: false, squats: false, plankSeconds: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError(null);
    const raw = {} as Record<StrengthKey, number>;
    for (const field of STRENGTH_FIELDS) {
      const n = cannot[field.key] ? 0 : parseFloat(values[field.key].replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 9999) {
        setError(`Confira o valor de ${field.label.toLowerCase()}.`);
        return;
      }
      raw[field.key] = Math.round(n);
    }
    setSaving(true);
    const now = new Date().toISOString();
    const date = today();
    const score = (v: number, k: number) => (100 * v) / (v + k);
    const overall = Math.round(
      0.25 * score(raw.pushups, 30) + 0.25 * score(raw.pullups, 8) + 0.2 * score(raw.dips, 12) +
      0.15 * score(raw.squats, 40) + 0.15 * score(raw.plankSeconds, 120)
    );
    const legacy: StrengthAssessment = {
      id: `sa_${Date.now()}`,
      date: now,
      scores: {
        push: Math.round(score(raw.pushups, 30)),
        pull: Math.round(score(raw.pullups, 8)),
        core: Math.round(score(raw.plankSeconds, 120)),
        legs: Math.round(score(raw.squats, 40)),
        dip: Math.round(score(raw.dips, 12)),
      },
      rawValues: raw,
      overallScore: overall,
      level: overall >= 85 ? 'Elite' : overall >= 68 ? 'Avançado' : overall >= 45 ? 'Intermediário' : 'Iniciante',
    };
    const assessment: Assessment = {
      id: novoId('strength'), date, kind: 'strength', protocol: 'strength-5-v1',
      raw: { ...raw }, createdAt: now, updatedAt: now, schemaVersion: 3,
    };
    const result = await saveAssessment(assessment);
    if (!result.ok) {
      setSaving(false);
      setError('Não foi possível salvar agora. Seus dados continuam aqui; tente de novo.');
      return;
    }
    saveStrengthAssessment(legacy);
    soundManager.triggerHaptic([30, 40]);
    setSaving(false);
    onSaved();
    onClose();
  };

  return (
    <Sheet
      title="Avaliação de força"
      subtitle="Estimativa pelos testes do app, nunca força máxima."
      onClose={onClose}
      footer={<button type="button" data-action="save-assessment" className={primaryButtonClass} onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar avaliação'}</button>}
    >
      <button type="button" onClick={onBack} className="min-h-11 min-w-11 text-[13px] font-semibold text-[var(--cf-muted)] mb-2">Voltar</button>
      <div className="rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 text-[12.5px] text-[var(--cf-muted)] mb-3">
        Meça repetições completas em boa forma. Pare se houver dor aguda.
      </div>
      <div className="space-y-3">
        {STRENGTH_FIELDS.map(field => (
          <div key={field.key}>
            <Field label={field.label} unit={field.unit}>
              <input
                type="number" inputMode="numeric" min={0} step={1}
                className={inputClass}
                value={cannot[field.key] ? '0' : values[field.key]}
                disabled={cannot[field.key]}
                onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}
              />
            </Field>
            <button
              type="button"
              aria-pressed={cannot[field.key]}
              onClick={() => setCannot(c => ({ ...c, [field.key]: !c[field.key] }))}
              className="mt-1 min-h-11 w-full flex items-center gap-2 text-left text-[12px] text-[var(--cf-muted)]"
            >
              <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-[6px] border flex items-center justify-center font-bold ${cannot[field.key] ? 'bg-[var(--cf-accent)] border-[var(--cf-accent)] text-[var(--cf-accent-ink)]' : 'border-[var(--cf-border)]'}`}>
                {cannot[field.key] ? '✓' : ''}
              </span>
              Não consigo fazer (conta como 0)
            </button>
          </div>
        ))}
      </div>
      {error && (
        <div className="mt-3">
          <p className="text-[12.5px] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{error}</p>
          <button type="button" onClick={save} disabled={saving} className={`${secondaryButtonClass} min-h-11 mt-2`}>Tentar de novo</button>
        </div>
      )}
    </Sheet>
  );
};

// ---------- Mobilidade ----------
const MobilityForm: React.FC<{ onBack: () => void; onClose: () => void; onSaved: () => void }> = ({ onBack, onClose, onSaved }) => {
  const [sit, setSit] = useState('');
  const [shoulderL, setShoulderL] = useState('');
  const [shoulderR, setShoulderR] = useState('');
  const [sex, setSex] = useState<'female' | 'male' | 'other' | ''>('');
  const [age, setAge] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError(null);
    const sitN = parseFloat(sit.replace(',', '.'));
    const lN = parseFloat(shoulderL.replace(',', '.'));
    const rN = parseFloat(shoulderR.replace(',', '.'));
    if (!Number.isFinite(sitN) || sitN < -30 || sitN > 40) { setError('Alcance sentado: use cm entre -30 e +40 (antes dos pés é negativo).'); return; }
    if (!Number.isFinite(lN) || lN < -40 || lN > 20 || !Number.isFinite(rN) || rN < -40 || rN > 20) {
      setError('Alcance de ombro: use cm entre -40 e +20 em cada lado.'); return;
    }
    const ageN = age.trim() === '' ? undefined : parseInt(age, 10);
    if (ageN !== undefined && (!Number.isFinite(ageN) || ageN < 10 || ageN > 100)) { setError('Idade deve ficar entre 10 e 100 anos.'); return; }

    setSaving(true);
    const now = new Date().toISOString();
    const assessment: Assessment = {
      id: novoId('mobility'), date: today(), kind: 'mobility', protocol: 'mobility-2-v1',
      raw: { sitReachCm: sitN, shoulderReachLCm: lN, shoulderReachRCm: rN },
      context: sex || ageN !== undefined ? { sex: sex || undefined, age: ageN } : undefined,
      createdAt: now, updatedAt: now, schemaVersion: 3,
    };
    const result = await saveAssessment(assessment);
    setSaving(false);
    if (!result.ok) { setError('Não foi possível salvar agora. Seus dados continuam aqui; tente de novo.'); return; }
    soundManager.triggerHaptic([30, 40]);
    onSaved(); onClose();
  };

  return (
    <Sheet
      title="Avaliação de mobilidade"
      subtitle="Dois testes caseiros. Vale o pior lado do ombro."
      onClose={onClose}
      footer={<button type="button" data-action="save-assessment" className={primaryButtonClass} onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar avaliação'}</button>}
    >
      <button type="button" onClick={onBack} className="min-h-11 min-w-11 text-[13px] font-semibold text-[var(--cf-muted)] mb-2">Voltar</button>
      <div className="rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 text-[12.5px] text-[var(--cf-muted)] mb-3">
        Aqueça 3 min de mobilidade leve. Pare no primeiro desconforto, nunca na dor.
      </div>
      <div className="space-y-4">
        <div>
          <Field label="Sentar e alcançar" unit="cm" hint="Ponta dos pés = 0. Antes dos pés é negativo.">
            <input type="number" inputMode="decimal" step="0.5" className={inputClass} value={sit} onChange={e => setSit(e.target.value)} placeholder="ex.: 12" />
          </Field>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[var(--cf-text)] mb-1">Alcance de ombro atrás das costas <span className="font-normal text-[12px] text-[var(--cf-muted)]">cm por lado</span></p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Esquerdo"><input type="number" inputMode="decimal" step="0.5" className={inputClass} value={shoulderL} onChange={e => setShoulderL(e.target.value)} placeholder="ex.: -8" /></Field>
            <Field label="Direito"><input type="number" inputMode="decimal" step="0.5" className={inputClass} value={shoulderR} onChange={e => setShoulderR(e.target.value)} placeholder="ex.: -5" /></Field>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Sexo" hint="Ajusta a referência">
            <select className={inputClass} value={sex} onChange={e => setSex(e.target.value as typeof sex)}>
              <option value="">Prefiro não dizer</option>
              <option value="female">Feminino</option>
              <option value="male">Masculino</option>
              <option value="other">Outro</option>
            </select>
          </Field>
          <Field label="Idade" unit="anos">
            <input type="number" inputMode="numeric" min={10} max={100} className={inputClass} value={age} onChange={e => setAge(e.target.value)} placeholder="ex.: 34" />
          </Field>
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <p className="text-[12.5px] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{error}</p>
          <button type="button" onClick={save} disabled={saving} className={`${secondaryButtonClass} min-h-11 mt-2`}>Tentar de novo</button>
        </div>
      )}
    </Sheet>
  );
};

// ---------- Controle ----------
const HoldTimer: React.FC<{ hold: string; onStop: (seconds: number) => void }> = ({ hold, onStop }) => {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setElapsed(v => v + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div className="flex items-center gap-2 mt-1">
      <button
        type="button"
        data-action={`timer-${hold}`}
        aria-pressed={running}
        onClick={() => {
          if (running) { setRunning(false); onStop(elapsed); }
          else { setElapsed(0); setRunning(true); }
        }}
        className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[12.5px] font-semibold text-[var(--cf-accent)]"
      >
        {running ? `Parar (${elapsed}s)` : 'Iniciar cronômetro'}
      </button>
      {running && <span className="cf-mono text-[12.5px] text-[var(--cf-muted)]" aria-live="off">{elapsed}s</span>}
    </div>
  );
};

const ControlForm: React.FC<{ onBack: () => void; onClose: () => void; onSaved: () => void }> = ({ onBack, onClose, onSaved }) => {
  const [hollow, setHollow] = useState('');
  const [lsit, setLsit] = useState('');
  const [tap, setTap] = useState('');
  const [pain, setPain] = useState('nenhum');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError(null);
    const h = parseInt(hollow || '0', 10);
    const l = parseInt(lsit || '0', 10);
    const t = parseInt(tap || '0', 10);
    if ([h, l, t].some(v => !Number.isFinite(v) || v < 0 || v > 600)) {
      setError('Use segundos entre 0 e 600. Zero vale quando não conseguiu manter.');
      return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    const assessment: Assessment = {
      id: novoId('control'), date: today(), kind: 'control', protocol: 'control-3-holds-v1',
      raw: { hollowSeconds: h, lsitSeconds: l, shoulderTapSeconds: t },
      note: pain === 'nenhum' ? undefined : `dor: ${pain}`,
      createdAt: now, updatedAt: now, schemaVersion: 3,
    };
    const result = await saveAssessment(assessment);
    setSaving(false);
    if (!result.ok) { setError('Não foi possível salvar agora. Seus dados continuam aqui; tente de novo.'); return; }
    soundManager.triggerHaptic([30, 40]);
    onSaved(); onClose();
  };

  return (
    <Sheet
      title="Avaliação de controle"
      subtitle="Três holds. Técnica antes de tempo."
      onClose={onClose}
      footer={<button type="button" data-action="save-assessment" className={primaryButtonClass} onClick={save} disabled={saving}>{saving ? 'Salvando...' : 'Salvar avaliação'}</button>}
    >
      <button type="button" onClick={onBack} className="min-h-11 min-w-11 text-[13px] font-semibold text-[var(--cf-muted)] mb-2">Voltar</button>
      <div className="rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 text-[12.5px] text-[var(--cf-muted)] mb-3">
        Pare se sentir dor. Hollow para quando a lombar descola; L-sit para quando o quadril cai; toque de ombro para quando o quadril gira.
      </div>
      <div className="space-y-3">
        <div>
          <Field label="Hollow body na parede" unit="segundos"><input type="number" inputMode="numeric" min={0} max={600} className={inputClass} value={hollow} onChange={e => setHollow(e.target.value)} placeholder="0" /></Field>
          <HoldTimer hold="hollow" onStop={s => setHollow(String(s))} />
        </div>
        <div>
          <Field label="L-sit na cadeira ou chão" unit="segundos"><input type="number" inputMode="numeric" min={0} max={600} className={inputClass} value={lsit} onChange={e => setLsit(e.target.value)} placeholder="0" /></Field>
          <HoldTimer hold="lsit" onStop={s => setLsit(String(s))} />
        </div>
        <div>
          <Field label="Prancha com toque de ombro" unit="segundos"><input type="number" inputMode="numeric" min={0} max={600} className={inputClass} value={tap} onChange={e => setTap(e.target.value)} placeholder="0" /></Field>
          <HoldTimer hold="tap" onStop={s => setTap(String(s))} />
        </div>
        <Field label="Dor articular" hint="Registrar dor não é diagnóstico; reduz o componente sem dor.">
          <select className={inputClass} value={pain} onChange={e => setPain(e.target.value)}>
            <option value="nenhum">Nenhuma</option>
            <option value="punho">Punho</option>
            <option value="ombro">Ombro</option>
            <option value="cotovelo">Cotovelo</option>
            <option value="joelho">Joelho</option>
            <option value="lombar">Lombar</option>
          </select>
        </Field>
      </div>
      {error && (
        <div className="mt-3">
          <p className="text-[12.5px] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{error}</p>
          <button type="button" onClick={save} disabled={saving} className={`${secondaryButtonClass} min-h-11 mt-2`}>Tentar de novo</button>
        </div>
      )}
      <button type="button" onClick={onBack} className={`${secondaryButtonClass} mt-4`}>Cancelar</button>
    </Sheet>
  );
};