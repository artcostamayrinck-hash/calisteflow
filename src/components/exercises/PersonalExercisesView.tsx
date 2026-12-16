import { useEffect, useMemo, useState } from 'react';
import type { RecordEntry, WorkoutSession } from '../../types';
import {
  getVisiblePersonalExercises,
  hasRealPersonalExercises,
  personalExercisePhoto,
  PERSONAL_MUSCLE_LABELS,
  type PersonalExercise,
} from '../../data/personalExercises';
import { getRecordEntries } from '../../utils/healthStorage';
import { PersonalExercisePhotoBlock } from './PersonalExercisePhoto';
import { ExerciseHistorySheet } from '../history/ExerciseHistorySheet';
import { Search, X, LineChart } from 'lucide-react';

interface Props {
  onBackToToday: () => void;
  history?: WorkoutSession[];
}

export function PersonalExercisesView({ onBackToToday, history = [] }: Props) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('todos');
  const [selected, setSelected] = useState<PersonalExercise | null>(null);
  const [historyExercise, setHistoryExercise] = useState<{ id: string; name: string } | null>(null);
  const [records, setRecords] = useState<RecordEntry[]>([]);

  useEffect(() => {
    let alive = true;
    getRecordEntries().then(list => { if (alive) setRecords(list); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const base = getVisiblePersonalExercises();
  const groups = Array.from(new Set(base.map(item => item.muscleGroup).filter(Boolean))) as string[];

  const filtered = useMemo(() => base.filter(item => {
    const matchesQuery = item.name.toLowerCase().includes(query.trim().toLowerCase());
    const matchesGroup = group === 'todos' || item.muscleGroup === group;
    return matchesQuery && matchesGroup;
  }), [base, query, group]);

  return (
    <section data-view="exercises" className="cf-body safe-dock-pb">
      <header className="mb-3">
        <h1 className="cf-display text-[1.5rem] leading-tight font-bold text-[var(--cf-text)]">Exercícios</h1>
        <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-0.5">Seus exercícios cadastrados, com foto e descrição.</p>
      </header>

      {!hasRealPersonalExercises() && (
        <div className="rounded-[14px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-3">
          <p className="text-[0.8125rem] text-[var(--cf-text)]">Nenhum exercício real na base ainda. Os itens abaixo são placeholders rotulados até a lista do diretor chegar.</p>
          <button type="button" onClick={onBackToToday} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Voltar para Hoje</button>
        </div>
      )}

      <label className="relative block mb-2">
        <Search className="w-4 h-4 text-[var(--cf-muted)] absolute left-3 top-3.5" aria-hidden="true" />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar exercício" aria-label="Buscar exercício" className="w-full min-h-11 pl-9 pr-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[0.875rem] text-[var(--cf-text)]" />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="absolute right-0 top-0 min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </label>

      {groups.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto cf-chip-row py-1 mb-1" role="group" aria-label="Filtrar por grupo">
          {['todos', ...groups].map(item => (
            <button key={item} type="button" onClick={() => setGroup(item)} aria-pressed={group === item} className={`min-h-11 px-3 rounded-[var(--cf-radius-md)] border text-[0.75rem] font-semibold whitespace-nowrap ${group === item ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'border-[var(--cf-border)] text-[var(--cf-muted)]'}`}>
              {item === 'todos' ? 'Todos' : PERSONAL_MUSCLE_LABELS[item as keyof typeof PERSONAL_MUSCLE_LABELS] ?? item}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 text-center">
          <Search className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[0.875rem] font-semibold text-[var(--cf-text)] mt-2">Nenhum exercício encontrado</p>
          <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">Tente outro nome ou grupo muscular.</p>
          <button type="button" onClick={() => { setQuery(''); setGroup('todos'); }} className="min-h-11 mt-3 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
            Limpar filtros
          </button>
        </div>
      ) : (
        <ul className="list-none p-0 m-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map(exercise => (
            <li key={exercise.id} className="min-w-0">
              <button type="button" onClick={() => setSelected(exercise)} className="w-full h-full min-h-14 flex items-center gap-3 rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-left active:scale-[0.99] transition">
                <PersonalExercisePhotoBlock exercise={exercise} photo={personalExercisePhoto(exercise)} variant="thumb" decorative />
                <span className="min-w-0">
                  <span className="block text-[0.875rem] font-semibold text-[var(--cf-text)] break-words">{exercise.name}</span>
                  <span className="block text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
                    {[exercise.muscleGroup ? PERSONAL_MUSCLE_LABELS[exercise.muscleGroup] : null, exercise.equipment].filter(Boolean).join(' · ') || 'Sem grupo informado'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--cf-overlay)] p-0 sm:p-4" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" aria-label={selected.name} className="w-full max-w-[560px] max-h-[92dvh] overflow-y-auto rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-bg)] text-[var(--cf-text)] shadow-[var(--cf-shadow-overlay)] p-4" onClick={event => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-2 mb-2">
              <h2 className="cf-display text-[1.25rem] font-bold text-[var(--cf-text)] break-words">{selected.name}</h2>
              <button type="button" onClick={() => setSelected(null)} aria-label="Fechar" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]"><X className="w-5 h-5" aria-hidden="true" /></button>
            </div>
            <PersonalExercisePhotoBlock exercise={selected} photo={personalExercisePhoto(selected)} />
            <button
              type="button"
              data-action="ver-historico-exercicio"
              onClick={() => setHistoryExercise({ id: selected.id, name: selected.name })}
              className="w-full min-h-11 mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)] text-[0.8125rem] font-bold flex items-center justify-center gap-1.5"
            >
              <LineChart className="w-4 h-4" aria-hidden="true" /> Ver histórico e comparação
            </button>
            <p className="text-[0.875rem] text-[var(--cf-text)] mt-3 break-words">{selected.description}</p>
            <dl className="mt-3 space-y-1 text-[0.8125rem]">
              <div className="flex gap-2"><dt className="text-[var(--cf-muted)]">Grupo</dt><dd className="text-[var(--cf-text)]">{selected.muscleGroup ? PERSONAL_MUSCLE_LABELS[selected.muscleGroup] : 'Não informado'}</dd></div>
              <div className="flex gap-2"><dt className="text-[var(--cf-muted)]">Equipamento</dt><dd className="text-[var(--cf-text)]">{selected.equipment || 'Não informado'}</dd></div>
              {selected.note && <div className="flex gap-2"><dt className="text-[var(--cf-muted)]">Nota</dt><dd className="text-[var(--cf-text)] break-words">{selected.note}</dd></div>}
            </dl>
          </div>
        </div>
      )}

      {historyExercise && (
        <ExerciseHistorySheet
          exerciseId={historyExercise.id}
          exerciseName={historyExercise.name}
          history={history}
          records={records}
          onClose={() => setHistoryExercise(null)}
        />
      )}
    </section>
  );
}