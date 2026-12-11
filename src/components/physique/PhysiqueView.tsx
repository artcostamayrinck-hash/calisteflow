import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Assessment, BodyMeasurement, Goal, PersonalRecord, RecordEntry, SkillStatus, WeeklyPlan, WellnessLog, WorkoutSession } from '../../types';
import {
  computeConsistency,
  computeStrength,
  computeEndurance,
  computeMobility,
  computeControl,
  bandFor,
  validSessions,
  type AttributeId,
  type AttributeResult,
  type ControlSkill,
} from '../../utils/physiqueAttributes';
import { getAssessments, getBodyMeasurements, getRecordEntries, getWellnessLogs, getGoals } from '../../utils/healthStorage';
import { getStrengthAssessments, getSkillTreeProgress } from '../../utils/storage';
import { deriveAssessmentFromStrength } from '../../utils/schemaV3';
import { getSkillProgressMap } from '../../utils/gamificationStorage';
import { SKILL_TREE_NODES } from '../../data/skillsData';
import { Sheet, secondaryButtonClass } from './Sheet';
import { AssessmentSheets } from './AssessmentSheets';
import { MeasurementsSheet } from './MeasurementsSheet';
import { RecoveryBlock } from './RecoveryBlock';
import { GoalsBlock } from './GoalsBlock';
import { WeeklyBars } from './WeeklyBars';
import { ATTRIBUTE_META } from './attributeMeta';

interface PhysiqueViewProps {
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  currentStreakDays: number;
}

type Period = '30' | '90' | 'tudo';
type SheetState =
  | { kind: 'detail'; attribute: AttributeId }
  | { kind: 'hub' }
  | { kind: 'assessment'; initial: 'strength' | 'mobility' | 'control' | null }
  | { kind: 'measurements' }
  | null;

const DAY = 86400000;
const ATTRIBUTE_ORDER: AttributeId[] = ['forca', 'resistencia', 'mobilidade', 'controle', 'consistencia'];

function daysSince(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / DAY)) : 0;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('pt-BR') : '—';
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

const VolumeBars: React.FC<{ history: WorkoutSession[] }> = ({ history }) => {
  const weeks = useMemo(() => {
    const now = Date.now();
    const out: number[] = [];
    for (let w = 7; w >= 0; w -= 1) {
      const end = now - w * 7 * DAY;
      const start = end - 7 * DAY;
      out.push(
        history.reduce((sum, s) => {
          const t = new Date(s.endTime || s.startTime).getTime();
          return Number.isFinite(t) && t > start && t <= end ? sum + (s.totalSetsCompleted || 0) : sum;
        }, 0)
      );
    }
    return out;
  }, [history]);
  const max = Math.max(1, ...weeks);
  const total = weeks.reduce((a, b) => a + b, 0);

  return (
    <figure className="m-0">
      <div className="flex items-end gap-1.5 h-12" role="img" aria-label={`Volume: ${total} séries nas últimas 8 semanas`}>
        {weeks.map((sets, i) => (
          <span key={i} className="flex-1 rounded-t-[3px]" style={{ height: `${Math.max(4, (sets / max) * 100)}%`, background: sets === 0 ? 'var(--cf-track)' : 'var(--cf-accent)' }} />
        ))}
      </div>
      <table className="sr-only">
        <caption>Volume de séries por semana</caption>
        <tbody>{weeks.map((sets, i) => <tr key={i}><td>{i === 7 ? 'esta semana' : `há ${7 - i}`}</td><td>{sets} séries</td></tr>)}</tbody>
      </table>
    </figure>
  );
};

export const PhysiqueView: React.FC<PhysiqueViewProps> = ({ history, weeklyPlan, currentStreakDays }) => {
  const [period, setPeriod] = useState<Period>('30');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [wellness, setWellness] = useState<WellnessLog[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [skillProgress, setSkillProgress] = useState<Record<string, SkillStatus>>({});
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [a, m, r, w, g] = await Promise.all([
      getAssessments(),
      getBodyMeasurements(),
      getRecordEntries(),
      getWellnessLogs(),
      getGoals(),
    ]);
    setAssessments(a);
    setMeasurements(m);
    setRecords(r);
    setWellness(w);
    setGoals(g);
    setSkillProgress(getSkillTreeProgress());
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const allAssessments = useMemo(() => {
    const migrated = getStrengthAssessments()
      .map(sa => deriveAssessmentFromStrength(sa, Date.now()))
      .filter((a): a is Assessment => a !== null);
    const ids = new Set(assessments.map(a => a.id));
    return [...assessments, ...migrated.filter(a => !ids.has(a.id))];
  }, [assessments]);

  const skills = useMemo<ControlSkill[]>(() => {
    const progress = getSkillProgressMap();
    return Object.values(progress)
      .filter(p => p.status !== 'locked')
      .map(p => {
        const node = SKILL_TREE_NODES.find(n => n.id === p.skillId);
        const level = node?.difficulty
          ? node.difficulty.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          : undefined;
        return { status: p.status, level };
      });
  }, []);

  const computeAt = useCallback((id: AttributeId, at: Date): AttributeResult => {
    switch (id) {
      case 'forca': return computeStrength(allAssessments, at);
      case 'resistencia': return computeEndurance(history, at);
      case 'mobilidade': return computeMobility({ assessments: allAssessments, history }, at);
      case 'controle': return computeControl({ history, skills, assessments: allAssessments }, at);
      default: return computeConsistency(history, weeklyPlan, currentStreakDays, at);
    }
  }, [allAssessments, history, skills, weeklyPlan, currentStreakDays]);

  const results = useMemo(() => {
    const now = new Date();
    return Object.fromEntries(ATTRIBUTE_ORDER.map(id => [id, computeAt(id, now)])) as Record<AttributeId, AttributeResult>;
  }, [computeAt]);

  const pending = ATTRIBUTE_ORDER.filter(id => id !== 'consistencia' && results[id].valor === null).length;
  // Prática não disputa ranking com atributos medidos (escalas diferentes).
  const withValue = ATTRIBUTE_ORDER.filter(id => results[id].valor !== null && !results[id].pratica);
  const strongest = withValue.reduce<AttributeId | null>((best, id) =>
    best === null || (results[id].valor as number) > (results[best].valor as number) ? id : best, null);
  const weakest = withValue.reduce<AttributeId | null>((worst, id) =>
    worst === null || (results[id].valor as number) < (results[worst].valor as number) ? id : worst, null);

  const latest = measurements[0] ?? null;
  const waist = measurements.find(m => m.circumferencesCm?.waist)?.circumferencesCm?.waist ?? null;
  const imc = latest?.weightKg && latest?.heightCm
    ? Math.round((latest.weightKg / Math.pow(latest.heightCm / 100, 2)) * 10) / 10
    : null;

  const recentRecords = useMemo<PersonalRecord[]>(() => {
    if (records.length > 0) {
      return records.slice(0, 3).map(r => ({
        exerciseId: r.exerciseId, exerciseName: r.exerciseName, type: r.type === 'isometric_seconds' ? 'isometric_seconds' : 'reps',
        value: r.value, achievedAt: r.achievedAt, sessionId: r.sessionId,
      }));
    }
    const best = new Map<string, PersonalRecord>();
    history.forEach(s => (s.newPRs || []).forEach(pr => {
      const key = `${pr.exerciseId}:${pr.type}`;
      const cur = best.get(key);
      if (!cur || pr.value > cur.value) best.set(key, pr);
    }));
    return Array.from(best.values()).sort((a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime()).slice(0, 3);
  }, [records, history]);

  const mastered = Object.values(getSkillProgressMap()).filter(s => s.status === 'mastered').length;
  const inProgress = Object.values(getSkillProgressMap()).filter(s => s.status === 'in_progress').length;

  if (loading) {
    return (
      <section data-view="fisico" className="cf-body px-1">
        <div className="h-7 w-40 rounded bg-[var(--cf-surface)] mb-3" />
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="h-24 rounded-[15px] bg-[var(--cf-surface)]" />)}
        </div>
      </section>
    );
  }

  return (
    <section data-view="fisico" className="cf-body">
      <h1 className="cf-display text-[25px] leading-tight font-bold tracking-tight text-[var(--cf-text)]">Meu físico</h1>
      <p className="text-[13px] leading-snug text-[var(--cf-muted)] mb-3">Sua evolução, sem inventar número.</p>

      <div className="flex gap-1.5 bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-xl p-1 mb-4" role="tablist" aria-label="Período de comparação">
        {([['30', '30 dias'], ['90', '90 dias'], ['tudo', 'Tudo']] as Array<[Period, string]>).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={period === id} onClick={() => setPeriod(id)}
            className={`flex-1 min-h-11 rounded-[9px] text-[12px] font-semibold cf-display ${period === id ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'text-[var(--cf-muted)]'}`}>
            {label}
          </button>
        ))}
      </div>

      {/* 1. Atributos */}
      <div className="flex items-center justify-between min-h-11 mb-1">
        <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Atributos</h2>
        <span className="text-[12px] text-[var(--cf-muted)]">janela do motor</span>
      </div>
      <div className="attr-grid">
        {ATTRIBUTE_ORDER.map(id => {
          const result = results[id];
          const band = bandFor(result.valor);
          const na = result.valor === null;
          const pratica = Boolean(result.pratica);
          const titulo = pratica ? 'Mobilidade (prática)' : ATTRIBUTE_META[id].curto;
          return (
            <button key={id} type="button" data-attribute={id} onClick={() => setSheet({ kind: 'detail', attribute: id })}
              className="attr-card border border-[var(--cf-border)] bg-[var(--cf-surface)] text-left min-h-[126px] p-2.5 flex flex-col justify-between">
              <span>
                <span className="block cf-display text-[13px] leading-tight font-bold text-[var(--cf-text)]">{titulo}</span>
                <span className={`block text-[12px] font-semibold mt-0.5 ${na ? 'text-[var(--cf-muted)]' : 'text-[var(--cf-band)]'}`}>
                  {na ? 'Pendente' : pratica ? 'Índice de prática' : band.palavra}
                </span>
              </span>
              <span className="block cf-mono text-[22px] leading-none font-bold text-[var(--cf-text)] my-1.5">{na ? '—' : Math.round(result.valor as number)}</span>
              <span aria-hidden="true" className="block h-1.5 rounded-full overflow-hidden" style={{
                background: na ? 'repeating-linear-gradient(45deg, var(--cf-track), var(--cf-track) 4px, var(--cf-surface-2) 4px, var(--cf-surface-2) 8px)' : 'var(--cf-track)',
              }}>
                {!na && <i className="block h-full rounded-full bg-[var(--cf-accent)]" style={{ width: `${result.valor as number}%` }} />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[12.5px] leading-snug text-[var(--cf-muted)] mt-2 mb-4">
        {withValue.length < 2
          ? `Ainda coletando: ${withValue.length} atributo${withValue.length === 1 ? '' : 's'} medido${withValue.length === 1 ? '' : 's'}.`
          : `Ponto forte: ${ATTRIBUTE_META[strongest as AttributeId].curto}. A melhorar: ${ATTRIBUTE_META[weakest as AttributeId].curto}.`}
      </p>

      {/* 2. Composição corporal */}
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-4">
        <div className="flex items-center justify-between min-h-9">
          <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Composição corporal</h2>
        </div>
        <div className="grid grid-cols-3 gap-2 my-2">
          {[['Peso', latest?.weightKg ? `${formatNumber(latest.weightKg)} kg` : '—'], ['Altura', latest?.heightCm ? `${formatNumber(latest.heightCm)} cm` : '—'], ['IMC', imc ? formatNumber(imc) : '—']].map(([k, v]) => (
            <div key={k} className="rounded-[10px] bg-[var(--cf-bg)] border border-[var(--cf-border)] p-2 text-center">
              <p className="text-[11px] text-[var(--cf-muted)]">{k}</p>
              <p className="cf-mono text-[14px] font-bold text-[var(--cf-text)] mt-0.5">{v}</p>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-[var(--cf-muted)] mb-2">
          {waist ? `Cintura ${formatNumber(waist)} cm · ${daysSince(latest?.measuredAt || new Date().toISOString())} dias` : 'Cintura não informada'}
        </p>
        <button type="button" data-action="measurements" onClick={() => setSheet({ kind: 'measurements' })} className={secondaryButtonClass}>Registrar medida</button>
      </div>

      {/* 3. Desenvolvimento */}
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-4">
        <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)] mb-2">Desenvolvimento</h2>
        <p className="cf-display text-[12px] font-bold text-[var(--cf-text)] mb-1">Recordes</p>
        {recentRecords.length === 0 ? (
          <p className="text-[12.5px] text-[var(--cf-muted)]">Nenhum recorde registrado.</p>
        ) : recentRecords.map(pr => (
          <div key={`${pr.exerciseId}-${pr.type}`} className="flex items-baseline justify-between gap-2 text-[13px] py-1 border-t border-[var(--cf-border)] first:border-t-0">
            <span className="text-[var(--cf-text)] truncate">{pr.exerciseName}</span>
            <span className="cf-mono font-bold text-[var(--cf-text)] shrink-0">{pr.value}<span className="cf-body font-normal text-[11px] text-[var(--cf-muted)] ml-1">{pr.type === 'reps' ? 'reps' : 's'} · {shortDate(pr.achievedAt)}</span></span>
          </div>
        ))}
        <p className="cf-display text-[12px] font-bold text-[var(--cf-text)] mt-3 mb-1">Habilidades</p>
        <p className="text-[12.5px] text-[var(--cf-muted)]"><b className="text-[var(--cf-text)]">{mastered}</b> dominadas · <b className="text-[var(--cf-text)]">{inProgress}</b> em prática</p>
        <p className="cf-display text-[12px] font-bold text-[var(--cf-text)] mt-3 mb-1">Volume de 8 semanas</p>
        <VolumeBars history={history} />
      </div>

      {/* 4. Avaliações */}
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Avaliações</h2>
            <p className="text-[12.5px] text-[var(--cf-muted)] mt-0.5">
              {pending > 0 ? `${pending} atributo${pending > 1 ? 's' : ''} pendente${pending > 1 ? 's' : ''} · 15 min` : 'Avaliações em dia · próxima em 4 semanas'}
            </p>
          </div>
          <button type="button" data-action="assessments" onClick={() => setSheet({ kind: 'hub' })} className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-accent)] shrink-0">
            {pending > 0 ? 'Avaliar' : 'Reavaliar'}
          </button>
        </div>
      </div>

      {/* 5. Recuperação */}
      <RecoveryBlock logs={wellness} loading={loading} onChanged={reload} />

      {/* 6. Objetivos */}
      <GoalsBlock
        goals={goals}
        records={records}
        assessments={allAssessments}
        skillProgress={skillProgress}
        onChanged={reload}
      />

      <p className="text-[11px] text-[var(--cf-muted)] mt-3 px-1">
        Estimativa a partir dos seus registros no app. Atributo não é diagnóstico de saúde.
      </p>

      {sheet?.kind === 'detail' && (
        <AttributeDetail
          id={sheet.attribute}
          result={results[sheet.attribute]}
          period={period}
          computeAt={computeAt}
          assessments={allAssessments}
          history={history}
          onClose={() => setSheet(null)}
          onEvaluate={() => {
            const map: Partial<Record<AttributeId, 'strength' | 'mobility' | 'control'>> = { forca: 'strength', mobilidade: 'mobility', controle: 'control' };
            setSheet({ kind: 'assessment', initial: map[sheet.attribute] ?? null });
          }}
        />
      )}
      {sheet?.kind === 'hub' && (
        <AssessmentSheets initialKind={null} assessments={allAssessments} onClose={() => setSheet(null)} onSaved={reload} />
      )}
      {sheet?.kind === 'assessment' && (
        <AssessmentSheets initialKind={sheet.initial} assessments={allAssessments} onClose={() => setSheet(null)} onSaved={reload} />
      )}
      {sheet?.kind === 'measurements' && (
        <MeasurementsSheet measurements={measurements} onClose={() => setSheet(null)} onChanged={reload} />
      )}

      <span className="sr-only" aria-live="polite">{pending} atributos pendentes de avaliação</span>
    </section>
  );
};

// ---------- Detalhe ----------
const AttributeDetail: React.FC<{
  id: AttributeId;
  result: AttributeResult;
  period: Period;
  computeAt: (id: AttributeId, at: Date) => AttributeResult;
  assessments: Assessment[];
  history: WorkoutSession[];
  onClose: () => void;
  onEvaluate: () => void;
}> = ({ id, result, period, computeAt, assessments, history, onClose, onEvaluate }) => {
  const meta = ATTRIBUTE_META[id];
  const band = bandFor(result.valor);
  const na = result.valor === null;
  const pratica = Boolean(result.pratica);
  const titulo = pratica ? 'Mobilidade (prática)' : meta.nome;
  const status = na ? 'Avaliação pendente' : pratica ? 'Índice de prática' : band.palavra;

  const series = useMemo(() => {
    const now = Date.now();
    return Array.from({ length: 8 }, (_, i) => computeAt(id, new Date(now - (7 - i) * 7 * DAY)).valor);
  }, [id, computeAt]);

  const comparison = (days: number): string => {
    if (period === 'tudo') return '';
    const now = new Date();
    const before = computeAt(id, new Date(now.getTime() - days * DAY));
    const current = computeAt(id, now);
    if (before.valor === null || current.valor === null) return 'Sem comparação no período';
    const delta = Math.round((current.valor - before.valor) * 10) / 10;
    return `${days} dias: ${Math.round(before.valor)} → ${Math.round(current.valor)} (${delta >= 0 ? '+' : ''}${formatNumber(delta)})`;
  };

  const dataUsed = useMemo(() => {
    if (id === 'forca' || id === 'mobilidade' || id === 'controle') {
      const kind = id === 'forca' ? 'strength' : id === 'mobilidade' ? 'mobility' : 'control';
      return assessments.filter(a => a.kind === kind)
        .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())
        .slice(0, 3)
        .map(a => `${shortDate(a.date || a.createdAt)} · ${a.protocol}`);
    }
    return [...history]
      .sort((a, b) => new Date(b.endTime || b.startTime).getTime() - new Date(a.endTime || a.startTime).getTime())
      .slice(0, 3)
      .map(s => `${shortDate(s.endTime || s.startTime)} · ${s.routineTitle}`);
  }, [id, assessments, history]);

  const since28 = Date.now() - 28 * DAY;
  const mobilitySessions = validSessions(history, new Date()).filter(s => {
    const t = new Date(s.endTime || s.startTime).getTime();
    return t >= since28 && /mobilidade|alongamento|mobility|stretch/i.test(s.routineTitle || '');
  }).length;
  const sessions28 = validSessions(history, new Date()).filter(s => new Date(s.endTime || s.startTime).getTime() >= since28).length;
  const sessions60 = validSessions(history, new Date()).filter(s => new Date(s.endTime || s.startTime).getTime() >= Date.now() - 60 * DAY).length;
  const skillCount = Object.values(getSkillProgressMap()).filter(s => s.status !== 'locked').length;

  const why = id === 'forca'
    ? (na ? 'Sem avaliação completa nos últimos 120 dias.' : 'Avaliação de força mais recente.')
    : id === 'resistencia'
      ? `${sessions60} sessões nos últimos 60 dias.`
      : id === 'mobilidade'
        ? (na ? 'Sem bateria e menos de 4 sessões de mobilidade em 28 dias.' : `${mobilitySessions} sessões de mobilidade em 28 dias.`)
        : id === 'controle'
          ? `${skillCount} habilidades em prática ou concluídas.`
          : `${sessions28} sessões nos últimos 28 dias.`;

  return (
    <Sheet title={titulo} subtitle={status} onClose={onClose}
      footer={meta.dependeDeTeste ? <button type="button" className={secondaryButtonClass} onClick={onEvaluate}>Atualizar avaliação</button> : undefined}>
      <div className="flex items-end justify-between gap-3 mb-3">
        <div>
          <p className={`text-[12px] font-semibold ${na ? 'text-[var(--cf-muted)]' : 'text-[var(--cf-band)]'}`}>{status}</p>
          <p className="cf-mono text-[40px] leading-none font-bold text-[var(--cf-text)] mt-1">{na ? '—' : Math.round(result.valor as number)}</p>
          <p className="text-[11.5px] text-[var(--cf-muted)]">de 100</p>
        </div>
        <span className="text-[11.5px] text-[var(--cf-muted)] text-right">Estimativa pelos<br />seus registros no app</span>
      </div>
      {pratica && (
        <p className="text-[12px] text-[var(--cf-muted)] mb-3">Prática não é flexibilidade afirmada. Faça a bateria de 2 testes para medir amplitude.</p>
      )}

      {na ? (
        <div className="rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
          <p className="text-[12.5px] text-[var(--cf-muted)]"><b className="text-[var(--cf-text)]">Como avaliar:</b> {result.motivo ?? meta.avalia}</p>
        </div>
      ) : (
        <>
          <WeeklyBars values={series} label={meta.nome} />
          <div className="mt-3 space-y-0.5 text-[12.5px] text-[var(--cf-text)]">
            {period !== 'tudo' && <p>{comparison(30)}</p>}
            {period !== 'tudo' && <p>{comparison(90)}</p>}
          </div>
          <p className="text-[12.5px] text-[var(--cf-muted)] mt-2"><b className="text-[var(--cf-text)]">Por que mudou:</b> {why}</p>
        </>
      )}

      <div className="mt-3 text-[12.5px] leading-relaxed text-[var(--cf-muted)]">
        <p><b className="text-[var(--cf-text)]">O que mede:</b> {meta.mede}</p>
        <p className="mt-1.5"><b className="text-[var(--cf-text)]">O que não dá para afirmar:</b> {meta.naoAfirma}</p>
      </div>

      <details className="mt-3 rounded-[13px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
        <summary className="cursor-pointer min-h-11 flex items-center text-[12.5px] font-semibold text-[var(--cf-text)]">Como é calculado</summary>
        <p className="text-[12px] leading-relaxed text-[var(--cf-muted)] mt-2">{meta.como}</p>
        <p className="text-[12px] leading-relaxed text-[var(--cf-muted)] mt-1.5">
          Janela de {result.janelaDias} dias · confiança {result.confianca ?? 'não informada'} · fontes: {result.fontes.join(', ')}.
        </p>
      </details>

      <div className="mt-3">
        <p className="text-[12px] font-semibold text-[var(--cf-text)] mb-1">Dados usados</p>
        {dataUsed.length === 0 ? (
          <p className="text-[12px] text-[var(--cf-muted)]">Nenhum registro no período.</p>
        ) : dataUsed.map((line, i) => <p key={i} className="text-[12px] text-[var(--cf-muted)]">{line}</p>)}
      </div>
    </Sheet>
  );
};