import { useRef } from 'react';
import type { Routine } from '../../types';
import { getPersonalExercise, personalExercisePhoto } from '../../data/personalExercises';
import { routineMinutes } from '../../utils/personalPlan';
import { PersonalExercisePhotoBlock } from '../exercises/PersonalExercisePhoto';
import { X, Play, Clock, Dumbbell, Shield, Info } from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';

interface RoutineDetailModalProps {
  routine: Routine | null;
  onClose: () => void;
  onStart: (routine: Routine) => void;
  onSelectExerciseToInspect: (exerciseId: string) => void;
}

export const RoutineDetailModal = ({
  routine,
  onClose,
  onStart,
  onSelectExerciseToInspect,
}: RoutineDetailModalProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(Boolean(routine), onClose);
  useFocusTrap(panelRef, Boolean(routine));

  if (!routine) return null;

  // Rotina pessoal: sem dados de pose ou fases herdadas.
  const totalSets = routine.exercises.reduce((acc, curr) => acc + curr.sets, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="routine-detail-title"
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[min(92dvh,calc(100dvh-2rem))] sm:max-h-[88dvh] bg-[var(--cf-bg)] text-[var(--cf-text)] border border-[var(--cf-border)] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)] flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--cf-border)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-[var(--cf-radius-sm)] text-[0.75rem] font-bold uppercase tracking-widest bg-[var(--cf-green-bg)] text-[var(--cf-accent)]">
              {routine.category}
            </span>
            <span className="px-2.5 py-0.5 rounded-[var(--cf-radius-sm)] text-xs font-bold bg-[var(--cf-surface-2)] text-[var(--cf-muted)]">
              {routine.difficulty}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da rotina"
            className="min-h-11 min-w-11 rounded-full text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)] flex items-center justify-center transition shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Title & Stats */}
          <div>
            <h2 id="routine-detail-title" className="cf-display text-[1.25rem] sm:text-[1.5rem] font-bold text-[var(--cf-text)] tracking-tight break-words">{routine.title}</h2>
            <p className="text-[0.875rem] text-[var(--cf-muted)] mt-1 leading-relaxed">{routine.description}</p>

            <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-[var(--cf-border)] text-xs">
              <div className="flex items-center gap-1.5 bg-[var(--cf-surface)] px-3 py-2 rounded-[var(--cf-radius-md)] text-[var(--cf-text)]">
                <Clock className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" />
                <span className="font-semibold">{routineMinutes(routine)} minutos</span>
              </div>
              <div className="flex items-center gap-1.5 bg-[var(--cf-surface)] px-3 py-2 rounded-[var(--cf-radius-md)] text-[var(--cf-text)]">
                <Dumbbell className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" />
                <span className="font-semibold">{routine.exercises.length} exercícios</span>
              </div>
              <div className="flex items-center gap-1.5 bg-[var(--cf-surface)] px-3 py-2 rounded-[var(--cf-radius-md)] text-[var(--cf-text)]">
                <Shield className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" />
                <span className="font-semibold">{routine.circuit ? `Modo circuito · ${routine.circuit.rounds} volta(s) · ${routine.circuit.workSeconds} s / ${routine.circuit.restSeconds} s` : `${totalSets} séries totais`}</span>
              </div>
            </div>
          </div>

          {/* Exercises Sequence */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cf-muted)]">
                Sequência de Exercícios ({routine.exercises.length})
              </h3>
              <span className="text-[0.75rem] text-[var(--cf-muted)]">
                Ordem recomendada: Aquecimento → Treino → Alongamento
              </span>
            </div>

            <div className="space-y-2">
              {routine.exercises.map((re, index) => {
                const ex = getPersonalExercise(re.exerciseId);
                return (
                  <div
                    key={index}
                    className="p-3 sm:p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {ex ? (
                        <PersonalExercisePhotoBlock
                          exercise={ex}
                          photo={personalExercisePhoto(ex)}
                          variant="thumb"
                          decorative
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] text-[var(--cf-muted)] font-bold text-xs flex items-center justify-center shrink-0 cf-mono">
                          {index + 1}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[0.875rem] text-[var(--cf-text)] break-words">
                            {ex ? ex.name : re.exerciseId}
                          </span>
                          {ex && (
                            <span className="text-[0.75rem] px-2 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] text-[var(--cf-muted)]">
                              {ex.muscleGroup ?? 'Exercício'}
                            </span>
                          )}
                        </div>
                        <div className="text-[0.75rem] text-[var(--cf-text)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono">
                          <span className="text-[var(--cf-accent)] font-bold">
                            {routine.circuit ? `${re.targetHoldSeconds ?? routine.circuit.workSeconds} s por exercício` : `${re.sets} séries × ${re.targetReps ? `${re.targetReps} reps` : `${re.targetHoldSeconds}s`}`}
                          </span>
                          <span className="text-[var(--cf-muted)]" aria-hidden="true">•</span>
                          <span className="text-[var(--cf-muted)]">
                            {routine.circuit ? `${routine.circuit.restSeconds} s de descanso entre exercícios` : `${re.restSeconds}s descanso`}
                          </span>
                        </div>
                        {re.notes && (
                          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1 break-words">
                            Nota: {re.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {ex && (
                      <button
                        type="button"
                        onClick={() => onSelectExerciseToInspect(ex.id)}
                        className="min-h-11 min-w-11 rounded-[var(--cf-radius-md)] text-[var(--cf-muted)] hover:text-[var(--cf-accent)] hover:bg-[var(--cf-surface-2)] flex items-center justify-center transition shrink-0"
                        title="Ver instruções de postura"
                        aria-label={`Ver instruções de ${ex.name}`}
                      >
                        <Info className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Bottom CTA com Safe Area */}
        <div className="p-4 sm:p-5 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] border-t border-[var(--cf-border)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] text-[var(--cf-text)] text-[0.8125rem] font-semibold hover:bg-[var(--cf-surface)] transition"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStart(routine);
            }}
            className="flex-1 sm:flex-none min-h-12 px-6 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" /> Iniciar Treino Agora
          </button>
        </div>
      </div>
    </div>
  );
};
