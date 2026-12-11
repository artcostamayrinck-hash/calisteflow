/**
 * Fase 5: motor puro de objetivos.
 *
 * O nível atual sai de dados registrados (RecordEntry, Assessment, skills).
 * Ausência de dado é `null`, nunca zero. Percentual só existe com valor atual e
 * baseline reais; sem eles, o critério ainda pode ser concluído por comparação
 * absoluta com a meta, mas não inventa progresso.
 */

import type { Assessment, Goal, GoalCriteria, RecordEntry, SkillStatus } from '../types';

export interface GoalDataSource {
  records: RecordEntry[];
  assessments: Assessment[];
  skillProgress?: Record<string, SkillStatus>;
}

export type GoalSource = 'record' | 'assessment' | 'skill' | null;

export interface GoalEvaluation {
  goalId: string;
  source: GoalSource;
  currentValue: number | null;
  baseline: number | null;
  target: number;
  unit: string | null;
  known: boolean;
  met: boolean | null;
  /** 0–100; null quando falta valor atual ou baseline real. */
  percent: number | null;
  evidenceCount: number;
  reason: 'ok' | 'no_data' | 'no_baseline';
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function compare(current: number, criteria: GoalCriteria): boolean {
  return criteria.comparator === 'lte' ? current <= criteria.target : current >= criteria.target;
}

function percentage(current: number, baseline: number, target: number): number | null {
  if (!Number.isFinite(baseline) || !Number.isFinite(target) || target === baseline) return null;
  const raw = ((current - baseline) / (target - baseline)) * 100;
  return Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
}

function timeOf(value?: string): number {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

interface Sample {
  value: number;
  at: number;
}

function evaluateSamples(goal: Goal, criteria: GoalCriteria, samples: Sample[], source: GoalSource, unit: string | null): GoalEvaluation {
  const sorted = [...samples].sort((a, b) => a.at - b.at);
  const evidenceCount = sorted.length;
  const current = evidenceCount > 0 ? sorted[evidenceCount - 1].value : null;

  // Baseline: declarado no objetivo ou, havendo histórico, o primeiro valor real.
  let baseline: number | null = finite(goal.baseline);
  if (baseline === null && evidenceCount >= 2) baseline = sorted[0].value;

  const target = finite(criteria.target) ?? goal.target;
  const known = current !== null;
  const met = known ? compare(current as number, criteria) : null;
  const percent = known && baseline !== null ? percentage(current as number, baseline, target) : null;

  return {
    goalId: goal.id,
    source,
    currentValue: current,
    baseline,
    target,
    unit,
    known,
    met,
    percent,
    evidenceCount,
    reason: !known ? 'no_data' : baseline === null ? 'no_baseline' : 'ok',
  };
}

function evaluateRecord(goal: Goal, criteria: GoalCriteria, data: GoalDataSource): GoalEvaluation {
  const matches = data.records.filter(record => record.exerciseId === criteria.exerciseId
    && (criteria.recordType === undefined || record.type === criteria.recordType));
  const samples: Sample[] = matches
    .map(record => ({ value: finite(record.value) as number, at: timeOf(record.achievedAt) }))
    .filter(sample => Number.isFinite(sample.value));
  return evaluateSamples(goal, criteria, samples, 'record', criteria.unit ?? null);
}

function evaluateAssessment(goal: Goal, criteria: GoalCriteria, data: GoalDataSource): GoalEvaluation {
  const matches = data.assessments.filter(assessment => {
    if (criteria.assessmentKind && assessment.kind !== criteria.assessmentKind) return false;
    if (criteria.protocol && assessment.protocol !== criteria.protocol) return false;
    return Boolean(criteria.metric && finite(assessment.raw?.[criteria.metric]) !== null);
  });
  const samples: Sample[] = matches.map(assessment => ({
    value: finite(assessment.raw[criteria.metric as string]) as number,
    at: timeOf(assessment.date) || timeOf(assessment.createdAt),
  }));
  return evaluateSamples(goal, criteria, samples, 'assessment', criteria.unit ?? null);
}

function evaluateSkill(goal: Goal, criteria: GoalCriteria, data: GoalDataSource): GoalEvaluation {
  const skillId = criteria.skillId as string;
  const status = data.skillProgress?.[skillId];
  if (status === undefined) {
    return evaluateSamples(goal, criteria, [], 'skill', criteria.unit ?? null);
  }
  const value = status === 'mastered' ? 1 : 0;
  // Habilidade é binária e conhecida: baseline 0 real, sem inventar histórico.
  const samples: Sample[] = [{ value, at: 0 }];
  const evaluation = evaluateSamples(goal, criteria, samples, 'skill', criteria.unit ?? null);
  if (evaluation.baseline === null) evaluation.baseline = 0;
  if (evaluation.percent === null && evaluation.known && evaluation.target !== 0) {
    evaluation.percent = Math.max(0, Math.min(100, Math.round((value / evaluation.target) * 1000) / 10));
  }
  return evaluation;
}

export function evaluateGoal(goal: Goal, data: GoalDataSource): GoalEvaluation {
  switch (goal.criteria.type) {
    case 'record':
      return evaluateRecord(goal, goal.criteria, data);
    case 'assessment':
      return evaluateAssessment(goal, goal.criteria, data);
    case 'skill':
      return evaluateSkill(goal, goal.criteria, data);
    default:
      return evaluateSamples(goal, goal.criteria, [], null, null);
  }
}

/** Vários objetivos simultâneos; cada um avaliado de forma independente. */
export function evaluateGoals(goals: Goal[], data: GoalDataSource): GoalEvaluation[] {
  return goals.map(goal => evaluateGoal(goal, data));
}