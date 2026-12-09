/**
 * Inspetor Anatômico e Muscular Interativo — CalisteFlow
 * Aberto ao tocar em qualquer músculo no modelo anatômico ou no mapa muscular.
 */

import React, { useMemo, useRef } from 'react';
import type { Exercise, MuscleGroup } from '../../../types';
import { BASE_EXERCISES, MUSCLE_LABELS } from '../../../data/exercisesData';
import { MUSCLE_ANATOMY_INFO } from './muscleAnatomyData';
import { MuscleMap } from '../MuscleMap';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../../utils/useFocusTrap';
import { X, MapPin, Activity, Layers, Dumbbell, ArrowRight, Sparkles } from 'lucide-react';

export interface MuscleInspectorModalProps {
  muscle: MuscleGroup | null;
  exercise?: Exercise;
  onSelectMuscle: (muscle: MuscleGroup) => void;
  onSelectExercise?: (exerciseId: string) => void;
  onClose: () => void;
}

export const MuscleInspectorModal: React.FC<MuscleInspectorModalProps> = ({
  muscle,
  exercise,
  onSelectMuscle,
  onSelectExercise,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useBodyScrollLock(Boolean(muscle), onClose);
  useFocusTrap(modalRef, Boolean(muscle));

  const info = muscle ? MUSCLE_ANATOMY_INFO[muscle] : null;

  const participation = useMemo(() => {
    if (!muscle || !exercise) return null;
    if (exercise.primaryMuscles.includes(muscle)) {
      return {
        role: 'Agonista Principal',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        desc: `Motor primário gerando a força principal em ${exercise.name}.`,
      };
    }
    if (exercise.secondaryMuscles.includes(muscle)) {
      return {
        role: 'Sinergista Secundário',
        badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
        desc: `Auxilia o movimento e estabiliza as articulações durante ${exercise.name}.`,
      };
    }
    return {
      role: 'Estabilizador / Neutro',
      badgeClass: 'bg-slate-700/40 text-slate-300 border-white/10',
      desc: `Mantém suporte postural neutro sem foco primário em ${exercise.name}.`,
    };
  }, [muscle, exercise]);

  const relatedExercises = useMemo(() => {
    if (!muscle) return [];
    const primaries = BASE_EXERCISES.filter(
      ex => ex.primaryMuscles.includes(muscle) && ex.id !== exercise?.id
    );
    const secondaries = BASE_EXERCISES.filter(
      ex =>
        !ex.primaryMuscles.includes(muscle) &&
        ex.secondaryMuscles.includes(muscle) &&
        ex.id !== exercise?.id
    );
    return [...primaries.slice(0, 4), ...secondaries.slice(0, 2)].slice(0, 6);
  }, [muscle, exercise]);

  if (!muscle || !info) return null;

  return (
    <div
      className="light-scope fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="muscle-inspector-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-xl max-h-[min(90dvh,calc(100dvh-2rem))] bg-slate-900 border border-white/15 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100 outline-none"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-950/60">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Sistema Muscular Interativo
            </span>
            <h2 id="muscle-inspector-title" className="text-base sm:text-lg font-black text-white">
              {info.label}
            </h2>
            <p className="text-xs text-slate-400">{info.technicalName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar inspetor muscular"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Mapa Anatômico Interativo para alternar entre qualquer grupo muscular */}
          <MuscleMap
            primaryMuscles={exercise?.primaryMuscles ?? [muscle]}
            secondaryMuscles={exercise?.secondaryMuscles ?? info.synergists}
            selectedMuscle={muscle}
            onSelectMuscle={onSelectMuscle}
            size="sm"
          />

          {/* Participação no movimento ativo */}
          {participation && (
            <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  Participação no Movimento
                </span>
                <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${participation.badgeClass}`}>
                  {participation.role}
                </span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{participation.desc}</p>
            </div>
          )}

          {/* Localização Anatômica & Função Principal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Localização Anatômica
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{info.location}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Função Principal
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{info.primaryFunction}</p>
            </div>
          </div>

          {/* Dica prática e Músculos Auxiliares */}
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-100">
            <strong className="text-emerald-300">Execução Calistênica: </strong>
            {info.calisthenicsTip}
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" /> Músculos Auxiliares (Sinergistas)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {info.synergists.map(syn => (
                <button
                  key={syn}
                  type="button"
                  onClick={() => onSelectMuscle(syn)}
                  className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-bold text-sky-200 transition active:scale-95"
                >
                  {MUSCLE_LABELS[syn] || syn}
                </button>
              ))}
            </div>
          </div>

          {/* Exercícios relacionados */}
          {relatedExercises.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5 text-emerald-400" /> Exercícios Relacionados
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {relatedExercises.map(rel => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => {
                      if (onSelectExercise) {
                        onSelectExercise(rel.id);
                        onClose();
                      }
                    }}
                    disabled={!onSelectExercise}
                    className={`p-3 rounded-2xl bg-slate-950/60 border border-white/10 text-left flex items-center justify-between gap-2 transition ${
                      onSelectExercise ? 'hover:border-emerald-400/50 hover:bg-white/[0.04] active:scale-95 cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 truncate">{rel.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {rel.primaryMuscles.includes(muscle) ? 'Alvo principal' : 'Secundário'} • {rel.difficulty}
                      </div>
                    </div>
                    {onSelectExercise && <ArrowRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
