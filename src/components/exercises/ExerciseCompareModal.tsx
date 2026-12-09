import React, { useState, useRef, useEffect } from 'react';
import { BASE_EXERCISES, MUSCLE_LABELS, getExerciseById } from '../../data/exercisesData';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { ExerciseMedia } from '../visuals/figure/ExerciseMedia';
import { X, ArrowLeftRight, ArrowRight } from 'lucide-react';

interface ExerciseCompareModalProps {
  isOpen: boolean;
  initialLeftId?: string | null;
  onClose: () => void;
  onOpenExerciseDetails?: (exerciseId: string) => void;
}

export const ExerciseCompareModal: React.FC<ExerciseCompareModalProps> = ({
  isOpen,
  initialLeftId,
  onClose,
  onOpenExerciseDetails,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(modalRef, isOpen);

  const defaultLeft = initialLeftId && getExerciseById(initialLeftId) ? initialLeftId : 'pushup';
  const defaultRight =
    getExerciseById(defaultLeft)?.progressoes?.[0] ||
    getExerciseById(defaultLeft)?.variacoes?.[0] ||
    'diamond-pushup';

  const [leftId, setLeftId] = useState<string>(defaultLeft);
  const [rightId, setRightId] = useState<string>(
    getExerciseById(defaultRight) ? defaultRight : 'pullup'
  );

  // Reabre sempre com o exercício solicitado, mesmo com o modal já montado.
  useEffect(() => {
    if (!isOpen) return;
    const nextLeft = initialLeftId && getExerciseById(initialLeftId) ? initialLeftId : 'pushup';
    const derived =
      getExerciseById(nextLeft)?.progressoes?.[0] || getExerciseById(nextLeft)?.variacoes?.[0];
    setLeftId(nextLeft);
    setRightId(derived && getExerciseById(derived) ? derived : 'pullup');
  }, [isOpen, initialLeftId]);

  if (!isOpen) return null;

  const left = getExerciseById(leftId) || BASE_EXERCISES[0];
  const right = getExerciseById(rightId) || BASE_EXERCISES[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-exercises-title"
      className="light-scope fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-3xl max-h-[min(92dvh,calc(100dvh-2rem))] bg-slate-950 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-cyan-400" />
            <h2 id="compare-exercises-title" className="text-base sm:text-lg font-black text-white">
              Comparar Variações de Exercícios
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar comparador"
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { item: left, selectedId: leftId, onChange: setLeftId, label: 'Exercício A' },
              { item: right, selectedId: rightId, onChange: setRightId, label: 'Exercício B' },
            ].map(col => (
              <div key={col.label} className="glass-card rounded-2xl p-4 border border-white/10 space-y-3">
                <label className="block space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{col.label}</span>
                  <select
                    value={col.selectedId}
                    onChange={e => col.onChange(e.target.value)}
                    className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-slate-100"
                  >
                    {BASE_EXERCISES.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.difficulty})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex justify-center bg-slate-900/70 rounded-2xl p-2 border border-white/5">
                  <ExerciseMedia exercise={col.item} mode="card" className="w-28 h-28" />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold">
                      {col.item.difficulty}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/5 text-slate-300 font-semibold">
                      {col.item.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/5 text-slate-300 font-semibold">
                      {col.item.type === 'isometric' ? 'Isometria' : 'Repetições'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold text-slate-400 block">Equipamentos:</span>
                    <span className="text-slate-200">
                      {(col.item.equipamento || ['nenhum']).join(', ')}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold text-emerald-400 block">Músculos principais:</span>
                    <span className="text-slate-200">
                      {col.item.primaryMuscles.map(m => MUSCLE_LABELS[m] || m).join(', ')}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold text-sky-400 block">Músculos secundários:</span>
                    <span className="text-slate-300">
                      {col.item.secondaryMuscles.length > 0
                        ? col.item.secondaryMuscles.map(m => MUSCLE_LABELS[m] || m).join(', ')
                        : 'Estabilização geral'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold text-slate-400 block">Prescrição padrão:</span>
                    <span className="font-mono text-slate-200">
                      {col.item.defaultSets}x{' '}
                      {col.item.type === 'isometric'
                        ? `${col.item.defaultHoldSeconds || 20}s`
                        : `${col.item.defaultReps || 10} reps`}{' '}
                      • Descanso {col.item.defaultRestSeconds}s
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed border-t border-white/5 pt-2">
                    {col.item.executionSteps[0]?.description || col.item.description}
                  </p>

                  {onOpenExerciseDetails && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenExerciseDetails(col.item.id);
                      }}
                      className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1"
                    >
                      Abrir ficha completa <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
