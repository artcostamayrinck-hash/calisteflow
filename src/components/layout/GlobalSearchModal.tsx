import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { Routine } from '../../types';
import { getVisiblePersonalExercises } from '../../data/personalExercises';
import { MOBILITY_ROUTINES } from '../../data/mobilityRoutinesData';
import { isFuzzyMatch } from '../../utils/fuzzySearch';
import { routineMinutes, routineTotalSets } from '../../utils/personalPlan';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { Search, X, Dumbbell, Activity, BookOpen } from 'lucide-react';

interface GlobalSearchModalProps {
  isOpen: boolean;
  routines: Routine[];
  onClose: () => void;
  onSelectExercise: (exerciseId: string) => void;
  onSelectRoutine: (routine: Routine) => void;
  onSelectMobility: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  routines,
  onClose,
  onSelectExercise,
  onSelectRoutine,
  onSelectMobility,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(modalRef, isOpen);

  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const results = useMemo(() => {
    const q = query.trim();
    const exercises = getVisiblePersonalExercises();
    if (!q) {
      return {
        exercises: exercises.slice(0, 4),
        routines: routines.slice(0, 3),
        mobility: MOBILITY_ROUTINES.slice(0, 3),
      };
    }
    return {
      exercises: exercises.filter(
        ex =>
          isFuzzyMatch(ex.name, q) ||
          isFuzzyMatch(ex.description, q)
      ).slice(0, 8),
      routines: routines
        .filter(r => isFuzzyMatch(r.title, q) || isFuzzyMatch(r.description, q))
        .slice(0, 5),
      mobility: MOBILITY_ROUTINES.filter(
        m => isFuzzyMatch(m.title, q) || isFuzzyMatch(m.regionLabel, q) || isFuzzyMatch(m.subtitle, q)
      ).slice(0, 5),
    };
  }, [query, routines]);

  if (!isOpen) return null;

  const totalCount =
    results.exercises.length +
    results.routines.length +
    results.mobility.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-title"
      className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 pt-12 bg-[var(--cf-overlay)] backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[82dvh] bg-[var(--cf-bg)] text-[var(--cf-text)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)] flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-3.5 sm:p-4 border-b border-[var(--cf-border)] flex items-center gap-2.5 bg-[var(--cf-surface)]">
          <Search className="w-4 h-4 text-[var(--cf-accent)] shrink-0" />
          <input
            ref={inputRef}
            id="global-search-title"
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar exercícios, rotinas ou mobilidade..."
            aria-label="Pesquisa global no CalisteFlow"
            className="flex-1 min-h-11 bg-transparent text-[0.875rem] text-[var(--cf-text)] placeholder:text-[var(--cf-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pesquisa global"
            className="tap-icon p-1.5 rounded-full bg-[var(--cf-surface-2)] hover:bg-[var(--cf-track)] text-[var(--cf-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {totalCount === 0 && (
            <div className="py-8 flex flex-col items-center gap-2 text-center">
              <Search className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
              <p className="text-[0.8125rem] text-[var(--cf-muted)]">
                Nenhum resultado encontrado para &ldquo;{query}&rdquo;. Tente outro nome.
              </p>
            </div>
          )}

          {results.exercises.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-accent)] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Exercícios
              </h3>
              {results.exercises.map(ex => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectExercise(ex.id);
                  }}
                  className="tap-target w-full p-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] hover:border-[var(--cf-green-line)] border border-[var(--cf-border)] flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-[0.8125rem] font-semibold text-[var(--cf-text)]">{ex.name}</span>
                  <span className="text-[0.75rem] text-[var(--cf-muted)] shrink-0">{ex.muscleGroup ?? 'Exercício'}</span>
                </button>
              ))}
            </section>
          )}

          {results.routines.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5" /> Rotinas
              </h3>
              {results.routines.map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectRoutine(r);
                  }}
                  className="tap-target w-full p-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] hover:border-[var(--cf-green-line)] border border-[var(--cf-border)] flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-[0.8125rem] font-semibold text-[var(--cf-text)]">{r.title}</span>
                  <span className="text-[0.75rem] text-[var(--cf-muted)] text-right">
                    {routineMinutes(r)} min · {r.exercises.length} exercícios · {r.circuit ? 'circuito' : `${routineTotalSets(r)} séries`}
                  </span>
                </button>
              ))}
            </section>
          )}

          {results.mobility.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-accent)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Mobilidade & Preparação Articular
              </h3>
              {results.mobility.map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectMobility();
                  }}
                  className="tap-target w-full p-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] hover:border-[var(--cf-green-line)] border border-[var(--cf-border)] flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-[0.8125rem] font-semibold text-[var(--cf-text)]">{m.title}</span>
                  <span className="text-[0.75rem] text-[var(--cf-muted)] shrink-0">{m.durationMinutes} min · {m.regionLabel}</span>
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
