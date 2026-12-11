import React, { useMemo, useState } from 'react';
import type { Assessment, Goal, RecordEntry, SkillStatus } from '../../types';
import { evaluateGoals, type GoalEvaluation } from '../../utils/goalEngine';
import { saveGoal, deleteGoal } from '../../utils/healthStorage';
import { getExerciseById } from '../../data/exercisesData';
import { GOAL_PRESETS, goalFromPreset, type GoalPreset } from '../../data/goalPresets';
import { Sheet } from './Sheet';

const DAY = 86400000;

function ageLabel(iso: string | null): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const days = Math.max(0, Math.floor((Date.now() - t) / DAY));
  if (days === 0) return 'hoje';
  return `há ${days} dia${days === 1 ? '' : 's'}`;
}

function evidenceAge(goal: Goal, records: RecordEntry[], assessments: Assessment[]): string | null {
  if (goal.criteria.type === 'skill') return 'árvore de habilidades';
  if (goal.criteria.type === 'record') {
    const matches = records.filter(record => record.exerciseId === goal.criteria.exerciseId);
    const latest = matches.map(record => record.achievedAt).sort().pop() ?? null;
    return ageLabel(latest);
  }
  const matches = assessments.filter(assessment => !goal.criteria.metric || assessment.raw?.[goal.criteria.metric] !== undefined);
  const latest = matches.map(assessment => assessment.date || assessment.createdAt).sort().pop() ?? null;
  return ageLabel(latest);
}

function currentText(evaluation: GoalEvaluation): string {
  if (!evaluation.known) return 'Ainda sem registro. Faça uma sessão para começar.';
  if (evaluation.source === 'skill') return evaluation.currentValue === 1 ? 'Nó dominado' : 'Ainda em prática';
  return `${evaluation.currentValue} ${evaluation.unit ?? ''}`.trim();
}

export const GoalsBlock: React.FC<{
  goals: Goal[];
  records: RecordEntry[];
  assessments: Assessment[];
  skillProgress: Record<string, SkillStatus>;
  onChanged: () => void | Promise<void>;
  onOpenExercise?: (exerciseId: string) => void;
}> = ({ goals, records, assessments, skillProgress, onChanged, onOpenExercise }) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evaluations = useMemo(
    () => new Map(evaluateGoals(goals.filter(goal => goal.status !== 'completed' || goal.status === 'completed'), { records, assessments, skillProgress }).map(item => [item.goalId, item])),
    [goals, records, assessments, skillProgress]
  );

  const active = goals.filter(goal => goal.status === 'active' || goal.status === 'completed');
  const visible = showAll ? active : active.slice(0, 3);

  const availablePresets = GOAL_PRESETS.filter(preset => !preset.exerciseId || Boolean(getExerciseById(preset.exerciseId)));

  const handleCreate = async (preset: GoalPreset) => {
    setBusy(true);
    setError(null);
    const result = await saveGoal(goalFromPreset(preset));
    setBusy(false);
    if (!result.ok) {
      setError(/IndexedDB|grava/i.test(result.error ?? '') ? 'Modo restrito: não é possível salvar agora.' : (result.error || 'Não foi possível salvar a meta.'));
      return;
    }
    setSheetOpen(false);
    await onChanged();
  };

  const updateStatus = async (goal: Goal, status: Goal['status']) => {
    setBusy(true);
    const result = await saveGoal({ ...goal, status, updatedAt: new Date().toISOString() });
    setBusy(false);
    if (result.ok) await onChanged();
    else setError(result.error || 'Não foi possível atualizar a meta.');
  };

  const handleDelete = async (goal: Goal) => {
    if (!window.confirm(`Apagar a meta "${goal.title}"?`)) return;
    setBusy(true);
    const ok = await deleteGoal(goal.id);
    setBusy(false);
    if (ok) await onChanged();
    else setError('Não foi possível apagar a meta.');
  };

  return (
    <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-4" data-f5="goals">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)]">Objetivos</h2>
          <p className="text-[12px] text-[var(--cf-muted)] mt-0.5">Meta pessoal, não promessa de resultado.</p>
        </div>
        <button type="button" data-action="goals-new" onClick={() => setSheetOpen(true)}
          className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-accent)] shrink-0">
          Criar meta
        </button>
      </div>

      {error && <p className="text-[12px] text-[var(--cf-text)] mt-2" role="alert"><b aria-hidden="true">! </b>{error}</p>}

      {active.length === 0 ? (
        <p className="text-[12.5px] text-[var(--cf-muted)] mt-3">Nenhuma meta ainda.</p>
      ) : (
        <div className="space-y-2 mt-3">
          {visible.map(goal => {
            const evaluation = evaluations.get(goal.id);
            if (!evaluation) return null;
            const done = evaluation.met === true || goal.status === 'completed';
            return (
              <article key={goal.id} data-goal-id={goal.id} className="rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-bg)] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="cf-display text-[14px] font-bold text-[var(--cf-text)]">{goal.title}</h3>
                    <p className="text-[12px] text-[var(--cf-muted)] mt-0.5">Nível atual</p>
                    <p className="text-[13px] font-semibold text-[var(--cf-text)]">{currentText(evaluation)}</p>
                    {evaluation.known && evidenceAge(goal, records, assessments) && (
                      <p className="text-[11.5px] text-[var(--cf-muted)]">atualizado {evidenceAge(goal, records, assessments)}</p>
                    )}
                  </div>
                  {done ? <span className="text-[12px] font-bold text-[var(--cf-accent)]">Concluída</span> : null}
                </div>

                {evaluation.percent !== null && (
                  <div className="mt-2">
                    <div className="h-1.5 rounded-full bg-[var(--cf-track)] overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-[var(--cf-accent)]" style={{ width: `${evaluation.percent}%` }} />
                    </div>
                    <p className="cf-mono text-[12px] text-[var(--cf-muted)] mt-1">{evaluation.percent}%</p>
                  </div>
                )}
                {evaluation.known && evaluation.percent === null && (
                  <p className="text-[11.5px] text-[var(--cf-muted)] mt-2">Sem baseline registrado; a conclusão usa a meta absoluta.</p>
                )}

                <p className="text-[12px] text-[var(--cf-muted)] mt-2">
                  Conclui quando {goal.criteria.comparator === 'lte' ? '≤' : '≥'} {goal.criteria.target} {goal.unit ?? ''}
                </p>

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {goal.criteria.exerciseId && onOpenExercise && (
                    <button type="button" onClick={() => onOpenExercise(goal.criteria.exerciseId as string)}
                      className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-text)]">
                      Ver exercício
                    </button>
                  )}
                  {goal.status === 'active' && (
                    <button type="button" onClick={() => updateStatus(goal, 'paused')} disabled={busy}
                      className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-muted)]">
                      Pausar
                    </button>
                  )}
                  {goal.status === 'paused' && (
                    <button type="button" onClick={() => updateStatus(goal, 'active')} disabled={busy}
                      className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-accent)]">
                      Retomar
                    </button>
                  )}
                  {done && goal.status !== 'completed' && (
                    <button type="button" onClick={() => updateStatus(goal, 'completed')} disabled={busy}
                      className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-text)]">
                      Arquivar
                    </button>
                  )}
                  <button type="button" onClick={() => handleDelete(goal)} disabled={busy}
                    className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-muted)]">
                    Apagar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {active.length > 3 && (
        <button type="button" onClick={() => setShowAll(value => !value)} className="min-h-11 mt-2 text-[13px] font-semibold text-[var(--cf-accent)]">
          {showAll ? 'Ver menos' : `Ver todas (${active.length})`}
        </button>
      )}

      {sheetOpen && (
        <Sheet title="Criar meta" subtitle="Escolha um critério objetivo. Meta pessoal, não promessa de resultado." onClose={() => setSheetOpen(false)}>
          <div className="space-y-2">
            {availablePresets.map(preset => (
              <button
                key={preset.id}
                type="button"
                data-preset-id={preset.id}
                disabled={busy}
                onClick={() => handleCreate(preset)}
                className="w-full min-h-11 text-left rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3"
              >
                <span className="block cf-display text-[14px] font-bold text-[var(--cf-text)]">{preset.title}</span>
                <span className="block text-[12px] text-[var(--cf-muted)] mt-0.5">{preset.completion}</span>
              </button>
            ))}
          </div>
          {error && <p className="text-[12px] text-[var(--cf-text)] mt-2" role="alert"><b aria-hidden="true">! </b>{error}</p>}
        </Sheet>
      )}
    </div>
  );
};