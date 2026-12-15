import { useState } from 'react';
import type { Routine, WeeklyPlan, WorkoutSession } from '../../types';
import { routineDays, routineMinutes, routineTotalSets } from '../../utils/personalPlan';
import { soundManager } from '../../utils/audio';
import { Plus, Search, X, Dumbbell, AlertCircle } from 'lucide-react';

interface RoutineListViewProps {
  routines: Routine[];
  weeklyPlan: WeeklyPlan;
  history?: WorkoutSession[];
  onStartRoutine: (routine: Routine) => void;
  onEditRoutine: (routine: Routine) => void;
  onDuplicateRoutine: (routine: Routine) => void;
  onDeleteRoutine: (id: string) => void;
  onCreateNewRoutine: () => void;
  onOpenWeek: () => void;
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const RoutineListView = ({
  routines,
  weeklyPlan,
  onStartRoutine,
  onEditRoutine,
  onDuplicateRoutine,
  onDeleteRoutine,
  onCreateNewRoutine,
  onOpenWeek,
}: RoutineListViewProps) => {
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const filtered = routines.filter(routine => routine.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <section data-view="routines" className="cf-body safe-dock-pb">
      <header className="mb-3">
        <h1 className="cf-display text-[1.5rem] leading-tight font-bold text-[var(--cf-text)]">Minhas rotinas</h1>
        <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-0.5">Suas rotinas fixas e os dias de cada uma.</p>
      </header>

      <div className="flex gap-1.5 mb-3" role="group" aria-label="Rotinas ou semana">
        <button type="button" aria-current="true" className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Rotinas</button>
        <button type="button" onClick={onOpenWeek} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Semana</button>
      </div>

      <button type="button" onClick={onCreateNewRoutine} className="w-full min-h-12 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold flex items-center justify-center gap-2 mb-3 active:scale-[0.98] transition">
        <Plus className="w-4 h-4" aria-hidden="true" /> Nova rotina
      </button>

      <label className="relative block mb-3">
        <Search className="w-4 h-4 text-[var(--cf-muted)] absolute left-3 top-3.5" aria-hidden="true" />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar rotina por nome" aria-label="Buscar rotina" className="w-full min-h-11 pl-9 pr-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[0.875rem] text-[var(--cf-text)]" />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="absolute right-0 top-0 min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </label>

      {routines.length === 0 ? (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 text-center">
          <Dumbbell className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[1rem] font-semibold text-[var(--cf-text)] mt-2">Nenhuma rotina ainda</p>
          <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">Crie a primeira rotina e atribua aos dias da semana.</p>
          <button type="button" onClick={onCreateNewRoutine} className="min-h-11 mt-3 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
            Criar rotina
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 text-center">
          <Search className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-2">Nenhuma rotina com esse nome.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map(routine => {
            const days = routineDays(weeklyPlan, routine.id);
            return (
              <article key={routine.id} className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
                <h2 className="text-[0.9375rem] font-bold text-[var(--cf-text)] break-words">{routine.title}</h2>
                <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
                  {routineMinutes(routine)} min · {routine.exercises.length} exercícios · {routine.circuit ? 'circuito' : `${routineTotalSets(routine)} séries`}
                </p>
                {routine.circuit && (
                  <p className="text-[0.75rem] font-semibold text-[var(--cf-accent)] mt-0.5">
                    Modo circuito · {routine.circuit.rounds} volta(s) · {routine.circuit.workSeconds} s esforço / {routine.circuit.restSeconds} s descanso
                  </p>
                )}
                <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
                  {days.length > 0 ? days.map(day => WEEKDAYS[day]).join(', ') : 'Sem dia atribuído'}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button type="button" onClick={() => onStartRoutine(routine)} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold active:scale-[0.98] transition">Treinar</button>
                  <button type="button" onClick={() => onEditRoutine(routine)} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Editar</button>
                  <button type="button" onClick={() => onDuplicateRoutine(routine)} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Duplicar</button>
                  <button type="button" onClick={() => { soundManager.triggerHaptic([20]); setPendingDelete(routine.id); }} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Excluir</button>
                </div>

                {pendingDelete === routine.id && (
                  <div className="mt-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] p-3 text-[var(--cf-danger)]" role="alertdialog" aria-label="Confirmar exclusão">
                    <p className="text-[0.8125rem] flex items-start gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="text-[var(--cf-text)]">Excluir "{routine.title}"? Os dias que usam esta rotina ficam sem rotina. Sessões salvas não são apagadas.</span>
                    </p>
                    <div className="flex gap-2 mt-2">
                      <button type="button" onClick={() => { onDeleteRoutine(routine.id); setPendingDelete(null); }} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">Excluir rotina</button>
                      <button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Cancelar</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};