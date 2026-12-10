import React, { useMemo, useState } from 'react';
import type { WorkoutSession, WeeklyPlan, PersonalRecord } from '../../types';
import { computeConsistency, bandFor, type AttributeResult } from '../../utils/physiqueAttributes';
import { getSkillProgressMap } from '../../utils/gamificationStorage';
import { SKILL_TREE_NODES } from '../../data/skillsData';

interface PhysiqueViewProps {
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  currentStreakDays: number;
}

type Period = '30' | '90' | 'tudo';

interface AttributeRow {
  id: string;
  nome: string;
  result: AttributeResult | null;
  mede: string;
  como: string;
  avaliar: string;
}

const MIN_DAYS_PERIOD: Record<Period, number> = { '30': 30, '90': 90, tudo: 36500 };

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function collectRecords(history: WorkoutSession[], days: number): PersonalRecord[] {
  const from = Date.now() - days * 86400000;
  const best = new Map<string, PersonalRecord>();
  history.forEach(session => {
    (session.newPRs || []).forEach(pr => {
      const t = new Date(pr.achievedAt).getTime();
      if (!Number.isFinite(t) || t < from) return;
      const key = `${pr.exerciseId}:${pr.type}`;
      const current = best.get(key);
      if (!current || pr.value > current.value) best.set(key, pr);
    });
  });
  return Array.from(best.values()).sort(
    (a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime()
  );
}

export const PhysiqueView: React.FC<PhysiqueViewProps> = ({ history, weeklyPlan, currentStreakDays }) => {
  const [period, setPeriod] = useState<Period>('tudo');

  const consistency = useMemo(
    () => computeConsistency(history, weeklyPlan, currentStreakDays),
    [history, weeklyPlan, currentStreakDays]
  );

  const attributes: AttributeRow[] = [
    {
      id: 'forca',
      nome: 'Força',
      result: null,
      mede: 'Capacidade de produzir força e progredir nos exercícios.',
      como: 'Ainda sem fórmula implementada nesta versão. Não mostramos número estimado.',
      avaliar: 'A avaliação de força já existe no app; a fórmula pública entra na próxima fase.',
    },
    {
      id: 'resistencia',
      nome: 'Resistência',
      result: null,
      mede: 'Sustentar esforço e volume ao longo da sessão.',
      como: 'Ainda sem fórmula implementada nesta versão.',
      avaliar: 'Precisa de 4 semanas de sessões com séries concluídas.',
    },
    {
      id: 'mobilidade',
      nome: 'Mobilidade',
      result: null,
      mede: 'Prática de mobilidade e amplitude alcançada.',
      como: 'Ainda sem fórmula implementada nesta versão.',
      avaliar: 'Precisa de 3 sessões de mobilidade ou 1 avaliação de amplitude.',
    },
    {
      id: 'controle',
      nome: 'Controle corporal',
      result: null,
      mede: 'Equilíbrio, estabilidade e domínio de habilidades.',
      como: 'Ainda sem fórmula implementada nesta versão.',
      avaliar: 'Precisa de passos de habilidade registrados e holds concluídos.',
    },
    {
      id: 'consistencia',
      nome: 'Consistência',
      result: consistency,
      mede: 'Manter o hábito, não treinar forte.',
      como: '40% frequência (28 dias) + 25% semanas ativas + 20% sequência atual + 15% adesão ao plano. Sem plano, a adesão vira frequência.',
      avaliar: 'Precisa de 14 dias desde a primeira sessão e pelo menos 3 sessões registradas.',
    },
  ];

  const periodDays = MIN_DAYS_PERIOD[period];
  const records = collectRecords(history, periodDays);
  const skills = getSkillProgressMap();
  const mastered = Object.values(skills).filter(s => s.status === 'mastered');
  const inProgress = Object.values(skills).filter(s => s.status === 'in_progress');
  const masteredTitles = mastered
    .map(s => SKILL_TREE_NODES.find(n => n.id === s.skillId)?.name)
    .filter(Boolean)
    .slice(0, 3) as string[];

  return (
    <section data-view="fisico" className="cf-body">
      <h1 className="cf-display text-[25px] leading-tight font-bold tracking-tight text-[var(--cf-text)]">
        Meu físico
      </h1>
      <p className="text-[13px] leading-snug text-[var(--cf-muted)] mb-3">
        Sua evolução, sem inventar número.
      </p>

      <div className="flex gap-1.5 bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-xl p-1 mb-4" role="tablist" aria-label="Período">
        {([
          ['30', '30 dias'],
          ['90', '90 dias'],
          ['tudo', 'Tudo'],
        ] as Array<[Period, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={period === id}
            onClick={() => setPeriod(id)}
            className={`flex-1 min-h-11 rounded-[9px] text-[12px] font-semibold cf-display ${
              period === id ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'text-[var(--cf-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between min-h-11 mb-1">
        <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Atributos</h2>
        <span className="text-[12px] text-[var(--cf-muted)]">28 dias</span>
      </div>

      <div className="attr-grid">
        {attributes.map(attr => {
          const valor = attr.result?.valor ?? null;
          const band = bandFor(valor);
          const na = valor === null;
          return (
            <details key={attr.id} className="attr-card border border-[var(--cf-border)] bg-[var(--cf-surface)] [&[open]]:col-span-3">
              <summary className="list-none cursor-pointer min-h-[124px] p-2.5 flex flex-col justify-between">
                <div>
                  <span className="block cf-display text-[13px] leading-tight font-bold text-[var(--cf-text)]">
                    {attr.nome}
                  </span>
                  <span className={`block text-[12px] font-semibold mt-0.5 ${na ? 'text-[var(--cf-muted)]' : 'text-[var(--cf-band)]'}`}>
                    {band.palavra}
                  </span>
                </div>
                <span className="block cf-mono text-[22px] leading-none font-bold text-[var(--cf-text)] my-1.5">
                  {valor === null ? '—' : Math.round(valor)}
                </span>
                <span
                  aria-hidden="true"
                  className="block h-1.5 rounded-full overflow-hidden"
                  style={{
                    background: na
                      ? 'repeating-linear-gradient(45deg, var(--cf-track), var(--cf-track) 4px, var(--cf-surface-2) 4px, var(--cf-surface-2) 8px)'
                      : 'var(--cf-track)',
                  }}
                >
                  {!na && <i className="block h-full rounded-full bg-[var(--cf-accent)]" style={{ width: `${valor}%` }} />}
                </span>
              </summary>
              <div className="border-t border-[var(--cf-border)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[var(--cf-muted)]">
                <p><b className="text-[var(--cf-text)]">O que mede:</b> {attr.mede}</p>
                <p className="mt-1.5"><b className="text-[var(--cf-text)]">Como é calculado:</b> {attr.como}</p>
                {na && <p className="mt-1.5"><b className="text-[var(--cf-text)]">O que falta:</b> {attr.result?.motivo ?? attr.avaliar}</p>}
                {attr.result && attr.result.valor !== null && (
                  <p className="mt-1.5">
                    <b className="text-[var(--cf-text)]">Fontes:</b> {attr.result.fontes.join(', ')} · janela de {attr.result.janelaDias} dias.
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>

      <div className="flex items-center justify-between min-h-11 mt-4 mb-1">
        <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Composição corporal</h2>
      </div>
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
        {[
          ['Peso', 'Não informado'],
          ['Altura', 'Não informado'],
          ['Gordura corporal', 'Não informado'],
          ['Medidas', 'Nenhuma registrada'],
        ].map(([k, v], i) => (
          <div key={k} className={`flex items-baseline justify-between text-[13px] py-1.5 ${i > 0 ? 'border-t border-[var(--cf-border)]' : ''}`}>
            <span className="text-[var(--cf-muted)]">{k}</span>
            <span className="font-bold text-[var(--cf-text)]">{v}</span>
          </div>
        ))}
        <p className="text-[12px] leading-snug text-[var(--cf-muted)] mt-2">
          O registro de medidas e o cálculo de composição entram depois da trava de migração de dados. Nada é estimado sem método.
        </p>
      </div>

      <div className="flex items-center justify-between min-h-11 mt-4 mb-1">
        <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Desenvolvimento</h2>
      </div>
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3">
        <p className="cf-display text-[12px] font-bold text-[var(--cf-text)] mb-1">Recordes</p>
        {records.length === 0 ? (
          <p className="text-[12.5px] text-[var(--cf-muted)]">Nenhum recorde registrado no período.</p>
        ) : (
          records.slice(0, 3).map(pr => (
            <div key={`${pr.exerciseId}-${pr.type}`} className="flex items-baseline justify-between gap-2 text-[13px] py-1.5 border-t border-[var(--cf-border)] first:border-t-0">
              <span className="text-[var(--cf-text)] truncate">{pr.exerciseName}</span>
              <span className="cf-mono font-bold text-[var(--cf-text)] shrink-0">
                {pr.value}
                <span className="cf-body font-normal text-[11px] text-[var(--cf-muted)] ml-1">
                  {pr.type === 'reps' ? 'reps' : 's'} · {formatDate(pr.achievedAt)}
                </span>
              </span>
            </div>
          ))
        )}

        <p className="cf-display text-[12px] font-bold text-[var(--cf-text)] mt-3 mb-1">Habilidades</p>
        {mastered.length === 0 && inProgress.length === 0 ? (
          <p className="text-[12.5px] text-[var(--cf-muted)]">Nenhuma habilidade marcada até agora.</p>
        ) : (
          <div className="text-[12.5px] text-[var(--cf-muted)]">
            <p>
              <b className="text-[var(--cf-text)]">{mastered.length}</b> dominadas ·{' '}
              <b className="text-[var(--cf-text)]">{inProgress.length}</b> em prática
            </p>
            {masteredTitles.length > 0 && (
              <p className="mt-1">Últimas: {masteredTitles.join(', ')}.</p>
            )}
          </div>
        )}
      </div>

      <details className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] mt-3">
        <summary className="list-none cursor-pointer min-h-[52px] flex items-center justify-between px-3.5 text-[13px] font-semibold cf-display text-[var(--cf-text)]">
          Recuperação
          <span className="text-[12px] font-normal text-[var(--cf-muted)]">sono e fadiga</span>
        </summary>
        <div className="px-3.5 pb-3 text-[12.5px] leading-relaxed text-[var(--cf-muted)]">
          Sem registro de sono ou fadiga. O modelo de recuperação entra na fase de dados, com migração versionada.
        </div>
      </details>

      <p className="text-[11px] text-[var(--cf-muted)] mt-3 px-1">
        Estimativa a partir dos seus registros no app. Atributo não é diagnóstico de saúde.
      </p>
    </section>
  );
};