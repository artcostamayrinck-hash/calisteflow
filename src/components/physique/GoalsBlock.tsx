import React, { useMemo, useState } from 'react';
import type { Goal, RecordEntry } from '../../types';
import { evaluateGoals, type GoalEvaluation } from '../../utils/goalEngine';
import { saveGoal, deleteGoal } from '../../utils/healthStorage';
import { getVisiblePersonalExercises } from '../../data/personalExercises';
import { Sheet } from './Sheet';
import { AlertCircle, Target } from 'lucide-react';

function currentText(evaluation: GoalEvaluation): string {
  if (!evaluation.known) return 'Ainda sem registro. Faça uma sessão para começar.';
  return `${evaluation.currentValue} ${evaluation.unit ?? ''}`.trim();
}

export const GoalsBlock: React.FC<{
  goals: Goal[];
  records: RecordEntry[];
  onChanged: () => void | Promise<void>;
  onOpenExercise?: (exerciseId: string) => void;
}> = ({ goals, records, onChanged, onOpenExercise }) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [exerciseId, setExerciseId] = useState('');
  const [unit, setUnit] = useState<'reps' | 'seconds'>('reps');
  const [target, setTarget] = useState('10');
  const [note, setNote] = useState('');

  const base = getVisiblePersonalExercises();
  const evaluations = useMemo(
    () => new Map(evaluateGoals(goals, { records, assessments: [] }).map(item => [item.goalId, item])),
    [goals, records]
  );

  const archived = goals.filter(goal => goal.criteria.type === 'skill');
  const active = goals.filter(goal => goal.criteria.type !== 'skill' && (goal.status === 'active' || goal.status === 'completed'));
  const visible = showAll ? active : active.slice(0, 3);

  const handleCreate = async () => {
    const goalTarget = parseInt(target, 10);
    if (!title.trim() || !exerciseId || !Number.isFinite(goalTarget) || goalTarget <= 0) {
      setError('Preencha nome, exercício e valor alvo.');
      return;
    }
    if (unit === 'seconds' && /parada de m|handstand/i.test(base.find(item => item.id === exerciseId)?.name ?? '') && goalTarget !== 10) {
      setError('A meta de parada de mão usa 10 segundos isométrico na parede.');
      return;
    }
    setBusy(true);
    setError(null);
    const now = new Date().toISOString();
    const result = await saveGoal({
      id: `goal-${Date.now()}`,
      kind: 'strength',
      title: title.trim(),
      target: goalTarget,
      unit,
      note: note.trim() || undefined,
      status: 'active',
      criteria: { type: 'record', exerciseId, recordType: unit === 'seconds' ? 'isometric_seconds' : 'reps', comparator: 'gte', target: goalTarget, unit },
      createdAt: now,
      updatedAt: now,
      schemaVersion: 3,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'Não foi possível salvar a meta.');
      return;
    }
    setSheetOpen(false);
    setTitle('');
    setExerciseId('');
    setNote('');
    await onChanged();
  };

  const updateStatus = async (goal: Goal, status: Goal['status']) => {
    setBusy(true);
    const result = await saveGoal({
      ...goal,
      status,
      updatedAt: new Date().toISOString(),
      ...(status === 'completed' ? { achievedAt: new Date().toISOString() } : {}),
    });
    setBusy(false);
    if (result.ok) await onChanged();
    else setError(result.error || 'Não foi possível atualizar a meta.');
  };

  const handleDelete = async (goal: Goal) => {
    setBusy(true);
    const ok = await deleteGoal(goal.id);
    setBusy(false);
    setPendingDelete(null);
    if (ok) await onChanged();
    else setError('Não foi possível apagar a meta.');
  };

  return (
    <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4" data-f5="goals">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="cf-display text-[0.9375rem] font-bold text-[var(--cf-text)]">Metas</h2>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Meta pessoal, não promessa de resultado.</p>
        </div>
        <button type="button" onClick={() => setSheetOpen(true)} className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)] shrink-0">
          Criar meta
        </button>
      </div>

      {error && (
        <p className="flex items-start gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] px-3 py-2 text-[0.75rem] text-[var(--cf-danger)] mt-2" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /><span>{error}</span>
        </p>
      )}

      {active.length === 0 ? (
        <div className="mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3 text-center">
          <Target className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[0.78125rem] text-[var(--cf-muted)] mt-1">Nenhuma meta ainda. Criar meta leva menos de um minuto.</p>
        </div>
      ) : (
        <div className="space-y-2 mt-3">
          {visible.map(goal => {
            const evaluation = evaluations.get(goal.id);
            if (!evaluation) return null;
            const done = evaluation.met === true || goal.status === 'completed';
            return (
              <article key={goal.id} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="cf-display text-[0.875rem] font-bold text-[var(--cf-text)] break-words">{goal.title}</h3>
                    <p className="text-[0.8125rem] text-[var(--cf-text)] mt-0.5">{currentText(evaluation)}</p>
                    {goal.note && <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5 break-words">{goal.note}</p>}
                  </div>
                  {done && <span className="text-[0.75rem] font-bold px-2 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)] shrink-0">Concluída</span>}
                </div>

                {evaluation.percent !== null && (
                  <div className="mt-2">
                    <div className="h-1.5 rounded-full bg-[var(--cf-track)] overflow-hidden" aria-hidden="true">
                      <div className="h-full rounded-full bg-[var(--cf-accent)]" style={{ width: `${evaluation.percent}%` }} />
                    </div>
                    <p className="cf-mono text-[0.75rem] text-[var(--cf-muted)] mt-1">{evaluation.percent}%</p>
                  </div>
                )}

                <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2">
                  Conclui quando ≥ {goal.criteria.target} {goal.unit ?? ''}
                </p>
                {done && goal.achievedAt && (
                  <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1">Concluída em {new Date(goal.achievedAt).toLocaleDateString('pt-BR')}</p>
                )}

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {goal.criteria.exerciseId && onOpenExercise && (
                    <button type="button" onClick={() => onOpenExercise(goal.criteria.exerciseId as string)} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">
                      Ver exercício
                    </button>
                  )}
                  {goal.status === 'active' && (
                    <button type="button" onClick={() => updateStatus(goal, 'paused')} disabled={busy} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Pausar</button>
                  )}
                  {goal.status === 'paused' && (
                    <button type="button" onClick={() => updateStatus(goal, 'active')} disabled={busy} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Retomar</button>
                  )}
                  {done && goal.status !== 'completed' && (
                    <button type="button" onClick={() => updateStatus(goal, 'completed')} disabled={busy} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Arquivar</button>
                  )}
                  <button type="button" onClick={() => setPendingDelete(goal.id)} disabled={busy} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Apagar</button>
                </div>

                {pendingDelete === goal.id && (
                  <div className="mt-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-bg)] p-2">
                    <p className="text-[0.8125rem] text-[var(--cf-text)]">Apagar a meta "{goal.title}"?</p>
                    <div className="flex gap-2 mt-2">
                      <button type="button" onClick={() => handleDelete(goal)} disabled={busy} className="min-h-11 px-3 rounded-[10px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">Apagar</button>
                      <button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 px-3 rounded-[10px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Cancelar</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {archived.length > 0 && (
        <div className="mt-3 space-y-2">
          {archived.map(goal => (
            <article key={goal.id} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3">
              <h3 className="cf-display text-[0.875rem] font-bold text-[var(--cf-text)] break-words">{goal.title}</h3>
              <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Meta arquivada, sem forma de progredir.</p>
            </article>
          ))}
        </div>
      )}

      {active.length > 3 && (
        <button type="button" onClick={() => setShowAll(value => !value)} className="min-h-11 mt-2 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
          {showAll ? 'Ver menos' : `Ver todas (${active.length})`}
        </button>
      )}

      {sheetOpen && (
        <Sheet title="Criar meta" subtitle="Nome, exercício da base, tipo e valor alvo." onClose={() => setSheetOpen(false)}>
          <div className="space-y-2">
            <label className="block text-[0.75rem] text-[var(--cf-muted)]">Nome
              <input value={title} onChange={event => setTitle(event.target.value)} maxLength={40} className="mt-1 block w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]" />
            </label>
            <label className="block text-[0.75rem] text-[var(--cf-muted)]">Exercício
              <select value={exerciseId} onChange={event => setExerciseId(event.target.value)} className="mt-1 block w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]">
                <option value="">Escolha</option>
                {base.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[0.75rem] text-[var(--cf-muted)]">Tipo
                <select value={unit} onChange={event => setUnit(event.target.value as 'reps' | 'seconds')} className="mt-1 block w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]">
                  <option value="reps">Repetições</option>
                  <option value="seconds">Segundos</option>
                </select>
              </label>
              <label className="block text-[0.75rem] text-[var(--cf-muted)]">Valor alvo
                <input type="number" min={1} value={target} onChange={event => setTarget(event.target.value)} className="mt-1 block w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]" />
              </label>
            </div>
            <label className="block text-[0.75rem] text-[var(--cf-muted)]">Observação (opcional)
              <input value={note} onChange={event => setNote(event.target.value)} maxLength={120} className="mt-1 block w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]" />
            </label>
            {error && (
              <p className="flex items-start gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] px-3 py-2 text-[0.75rem] text-[var(--cf-danger)]" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /><span>{error}</span>
              </p>
            )}
            <button type="button" onClick={handleCreate} disabled={busy} className="w-full min-h-11 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.875rem] font-bold">Salvar meta</button>
          </div>
        </Sheet>
      )}
    </div>
  );
};