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
      className="view-4telas fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="routine-detail-title"
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[min(92dvh,calc(100dvh-2rem))] sm:max-h-[88dvh] glass-panel border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 glass-panel">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-[0.75rem] font-bold uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {routine.category}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-white/[0.06] text-slate-300 border border-white/10">
              {routine.difficulty}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar detalhes da rotina"
            className="tap-icon p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Title & Stats */}
          <div>
            <h2 id="routine-detail-title" className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">{routine.title}</h2>
            <p className="text-sm text-slate-400 mt-1 leading-relaxed font-semibold">{routine.description}</p>

            <div className="flex flex-wrap items-center gap-3 mt-4 pt-4 border-t border-white/10 text-xs text-slate-300">
              <div className="flex items-center gap-1.5 glass-card px-3 py-1.5 rounded-2xl border border-white/5">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold">{routineMinutes(routine)} minutos</span>
              </div>
              <div className="flex items-center gap-1.5 glass-card px-3 py-1.5 rounded-2xl border border-white/5">
                <Dumbbell className="w-4 h-4 text-cyan-400" />
                <span className="font-semibold">{routine.exercises.length} exercícios</span>
              </div>
              <div className="flex items-center gap-1.5 glass-card px-3 py-1.5 rounded-2xl border border-white/5">
                <Shield className="w-4 h-4 text-amber-400" />
                <span className="font-semibold">{routine.circuit ? `Modo circuito · ${routine.circuit.rounds} volta(s) · ${routine.circuit.workSeconds} s / ${routine.circuit.restSeconds} s` : `${totalSets} séries totais`}</span>
              </div>
            </div>
          </div>

          {/* Exercises Sequence */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Sequência de Exercícios ({routine.exercises.length})
              </h3>
              <span className="text-[0.75rem] text-slate-400">
                Ordem recomendada: Aquecimento → Treino → Alongamento
              </span>
            </div>

            <div className="space-y-2.5">
              {routine.exercises.map((re, index) => {
                const ex = getPersonalExercise(re.exerciseId);
                return (
                  <div
                    key={index}
                    className="p-4 glass-card rounded-2xl border border-white/5 hover:border-white/15 transition flex items-center justify-between gap-3 shadow-md"
                  >
                    <div className="flex items-center gap-3.5">
                      {ex ? (
                        <PersonalExercisePhotoBlock
                          exercise={ex}
                          photo={personalExercisePhoto(ex)}
                          variant="thumb"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-xl bg-white/[0.06] text-slate-300 font-bold text-xs flex items-center justify-center shrink-0 border border-white/10 font-mono">
                          {index + 1}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-100">
                            {ex ? ex.name : re.exerciseId}
                          </span>

                          {ex && (
                            <span className="text-[0.75rem] px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 border border-white/5">
                              {ex.muscleGroup ?? 'Exercício'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-emerald-400 mt-0.5 flex items-center gap-2 font-mono">
                          <span>
                            {routine.circuit ? `${re.targetHoldSeconds ?? routine.circuit.workSeconds} s por exercício` : `${re.sets} séries × ${re.targetReps ? `${re.targetReps} reps` : `${re.targetHoldSeconds}s`}`}
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="text-slate-400">
                            {routine.circuit ? `${routine.circuit.restSeconds} s de descanso entre exercícios` : `${re.restSeconds}s descanso`}
                          </span>
                        </div>
                        {re.notes && (
                          <p className="text-[0.75rem] text-amber-300/80 mt-1 italic font-semibold">
                            Nota: {re.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {ex && (
                      <button
                        onClick={() => onSelectExerciseToInspect(ex.id)}
                        className="tap-icon p-2.5 rounded-xl text-slate-400 hover:text-emerald-400 hover:bg-white/[0.08] transition shrink-0"
                        title="Ver instruções de postura"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Bottom CTA com Safe Area */}
        <div className="p-4 sm:p-5 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] border-t border-white/10 glass-panel flex items-center justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl glass-card text-slate-300 text-xs font-bold hover:bg-white/[0.08] transition"
          >
            Voltar
          </button>
          <button
            onClick={() => {
              onClose();
              onStart(routine);
            }}
            className="flex-1 sm:flex-none px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/25 hover:brightness-110 active:scale-95 transition glow-emerald"
          >
            <Play className="w-4 h-4 fill-current" /> Iniciar Treino Agora
          </button>
        </div>
      </div>
    </div>
  );
};
