import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { Routine } from '../../types';
import { BASE_EXERCISES } from '../../data/exercisesData';
import { STRUCTURED_PROGRAMS } from '../../data/programsData';
import { MOBILITY_ROUTINES } from '../../data/mobilityRoutinesData';
import { isFuzzyMatch } from '../../utils/fuzzySearch';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { Search, X, Dumbbell, Calendar, Activity, BookOpen } from 'lucide-react';

interface GlobalSearchModalProps {
  isOpen: boolean;
  routines: Routine[];
  onClose: () => void;
  onSelectExercise: (exerciseId: string) => void;
  onSelectRoutine: (routine: Routine) => void;
  onSelectProgram: (programId: string) => void;
  onSelectMobility: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  routines,
  onClose,
  onSelectExercise,
  onSelectRoutine,
  onSelectProgram,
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
    if (!q) {
      return {
        exercises: BASE_EXERCISES.slice(0, 4),
        routines: routines.slice(0, 3),
        programs: STRUCTURED_PROGRAMS.slice(0, 3),
        mobility: MOBILITY_ROUTINES.slice(0, 3),
      };
    }
    return {
      exercises: BASE_EXERCISES.filter(
        ex =>
          isFuzzyMatch(ex.name, q) ||
          isFuzzyMatch(ex.description, q) ||
          ex.sinonimos?.some(s => isFuzzyMatch(s, q))
      ).slice(0, 8),
      routines: routines
        .filter(r => isFuzzyMatch(r.title, q) || isFuzzyMatch(r.description, q))
        .slice(0, 5),
      programs: STRUCTURED_PROGRAMS.filter(
        p => isFuzzyMatch(p.title, q) || isFuzzyMatch(p.description, q)
      ).slice(0, 5),
      mobility: MOBILITY_ROUTINES.filter(
        m => isFuzzyMatch(m.title, q) || isFuzzyMatch(m.regionLabel, q) || isFuzzyMatch(m.subtitle, q)
      ).slice(0, 5),
    };
  }, [query, routines]);

  if (!isOpen) return null;

  const totalCount =
    results.exercises.length +
    results.routines.length +
    results.programs.length +
    results.mobility.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-title"
      className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 pt-12 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[82dvh] bg-slate-950 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-3.5 sm:p-4 border-b border-white/10 flex items-center gap-2.5 bg-slate-900/70">
          <Search className="w-4 h-4 text-emerald-400 shrink-0" />
          <input
            ref={inputRef}
            id="global-search-title"
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar exercícios, rotinas, programas ou mobilidade..."
            aria-label="Pesquisa global no CalisteFlow"
            className="flex-1 min-h-11 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pesquisa global"
            className="tap-icon p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {totalCount === 0 && (
            <p className="text-center text-xs text-slate-400 py-8">
              Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
            </p>
          )}

          {results.exercises.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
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
                  className="tap-target w-full p-2.5 rounded-xl bg-white/[0.03] hover:bg-emerald-500/10 border border-white/5 flex items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-100">{ex.name}</span>
                  <span className="text-[10px] text-slate-400">{ex.difficulty} • {ex.category}</span>
                </button>
              ))}
            </section>
          )}

          {results.programs.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Programas Estruturados
              </h3>
              {results.programs.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectProgram(p.id);
                  }}
                  className="tap-target w-full p-2.5 rounded-xl bg-white/[0.03] hover:bg-cyan-500/10 border border-white/5 flex items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-100">{p.title}</span>
                  <span className="text-[10px] text-slate-400">{p.durationWeeks} sem • {p.recommendedLevel}</span>
                </button>
              ))}
            </section>
          )}

          {results.routines.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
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
                  className="tap-target w-full p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 flex items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-100">{r.title}</span>
                  <span className="text-[10px] text-slate-400">{r.estimatedMinutes} min • {r.category}</span>
                </button>
              ))}
            </section>
          )}

          {results.mobility.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[10px] font-black uppercase tracking-wider text-teal-400 flex items-center gap-1.5">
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
                  className="tap-target w-full p-2.5 rounded-xl bg-white/[0.03] hover:bg-teal-500/10 border border-white/5 flex items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-100">{m.title}</span>
                  <span className="text-[10px] text-slate-400">{m.durationMinutes} min • {m.regionLabel}</span>
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
