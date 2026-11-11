import React, { useState } from 'react';
import type { PrehabRoutine } from '../../types/biomechanics';
import { PREHAB_ROUTINES, suggestPrehabForExercises } from '../../data/biomechanicsData';
import { soundManager } from '../../utils/audio';
import {
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  AlertCircle,
  RotateCcw,
  Zap,
} from 'lucide-react';

interface PrehabRoutineRunnerProps {
  initialJoint?: 'punho' | 'cotovelo' | 'ombro' | 'quadril' | 'joelho' | 'tornozelo';
  contextualExerciseIds?: string[];
  onComplete?: () => void;
}

export const PrehabRoutineRunner: React.FC<PrehabRoutineRunnerProps> = ({
  initialJoint = 'ombro',
  contextualExerciseIds = [],
  onComplete,
}) => {
  // Se houver exercícios de contexto, calcula sugestão automática
  const suggestedRoutines = contextualExerciseIds.length > 0
    ? suggestPrehabForExercises(contextualExerciseIds)
    : [];

  const defaultJoint = suggestedRoutines[0]?.joint || initialJoint;
  const [selectedJoint, setSelectedJoint] = useState<typeof initialJoint>(defaultJoint);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);

  const routine: PrehabRoutine =
    PREHAB_ROUTINES.find(r => r.joint === selectedJoint) || PREHAB_ROUTINES[0];

  const currentStep = routine.steps[currentStepIndex] || routine.steps[0];
  const totalSteps = routine.steps.length;

  const handleSelectJoint = (joint: typeof initialJoint) => {
    soundManager.triggerHaptic([20]);
    setSelectedJoint(joint);
    setCurrentStepIndex(0);
    setIsCompleted(false);
  };

  const handleNextStep = () => {
    soundManager.triggerHaptic([25]);
    if (currentStepIndex < totalSteps - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      setIsCompleted(true);
      if (onComplete) onComplete();
    }
  };

  const handleReset = () => {
    soundManager.triggerHaptic([20]);
    setCurrentStepIndex(0);
    setIsCompleted(false);
  };

  return (
    <div className="w-full flex flex-col space-y-5 text-slate-100">
      {/* ── BANNER DE SUGESTÃO INTELIGENTE DE PREHAB (SE HOUVER CONTEXTO DE TREINO) ── */}
      {suggestedRoutines.length > 0 && (
        <div className="p-3.5 rounded-2xl glass-card border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                Prehab Recomendado para Seu Treino
              </span>
              <p className="text-xs text-slate-200 font-semibold">
                Sugerimos preparar: {suggestedRoutines.map(r => r.joint.toUpperCase()).join(' & ')}
              </p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {suggestedRoutines.map(sr => (
              <button
                key={sr.joint}
                type="button"
                onClick={() => handleSelectJoint(sr.joint)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedJoint === sr.joint
                    ? 'bg-emerald-400 text-slate-950 font-black shadow-md'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {sr.joint.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── SELETOR DAS 6 ARTICULAÇÕES ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {PREHAB_ROUTINES.map(r => {
          const isSelected = r.joint === selectedJoint;
          return (
            <button
              key={r.joint}
              type="button"
              onClick={() => handleSelectJoint(r.joint)}
              className={`p-3 rounded-2xl text-left border transition flex flex-col justify-between ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-lg shadow-emerald-500/10'
                  : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1">
                <span className="text-[10px] font-black uppercase text-emerald-400">
                  {r.durationMinutes} min
                </span>
                {isSelected && <span className="w-2 h-2 rounded-full bg-emerald-400 glow-emerald" />}
              </div>
              <p className="text-xs font-bold leading-tight line-clamp-1 text-slate-200 capitalize">
                {r.joint}s
              </p>
              <span className="text-[9px] text-slate-400 block mt-0.5">
                {r.steps.length} exercícios
              </span>
            </button>
          );
        })}
      </div>

      {/* ── CARD PRINCIPAL DA ROTINA DE PREHAB ── */}
      <div className="glass-card p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-0.5 rounded-md">
                Articulação: {routine.joint}
              </span>
              <span className="text-xs text-slate-400 font-semibold">
                {routine.durationMinutes} minutos
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mt-1">
              {routine.title}
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              {routine.description}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        {!isCompleted ? (
          <div className="space-y-4 pt-2">
            {/* Indicador de passos */}
            <div className="flex items-center gap-1.5">
              {routine.steps.map((st, idx) => (
                <div
                  key={st.stepNumber}
                  className={`flex-1 h-1.5 rounded-full transition-all ${
                    idx < currentStepIndex
                      ? 'bg-emerald-400'
                      : idx === currentStepIndex
                      ? 'bg-emerald-400/80'
                      : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>

            {/* Conteúdo do Passo */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">
                  Passo {currentStep.stepNumber} de {totalSteps}
                </span>
                <span className="text-xs font-mono font-bold text-slate-300 bg-black/40 px-2 py-0.5 rounded-lg border border-white/5">
                  {currentStep.targetReps ? `${currentStep.targetReps} repetições` : `${currentStep.durationSeconds} segundos`}
                </span>
              </div>

              <h4 className="text-base font-bold text-white">
                {currentStep.title}
              </h4>

              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {currentStep.instructions}
              </p>

              {/* Foco e Cuidados */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                  <strong>Foco:</strong> {currentStep.jointFocus}
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span><strong>Atenção:</strong> {currentStep.safetyCaution}</span>
                </div>
              </div>
            </div>

            {/* Botões de Ação */}
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition active:scale-95"
                title="Reiniciar rotina de prehab"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleNextStep}
                className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/20 hover:brightness-110 active:scale-98 transition glow-emerald"
              >
                {currentStepIndex < totalSteps - 1 ? (
                  <>
                    Próximo Exercício ({currentStepIndex + 2}/{totalSteps}) <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Concluir Preparação Articular <CheckCircle2 className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-6 flex flex-col items-center text-center space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 glow-emerald">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white">Prehab Articular Concluído!</h3>
              <p className="text-xs text-slate-300 max-w-sm mt-1">
                Líquido sinovial distribuído e cápsula articular preparada para suportar carga biomecânica.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="py-3 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
            >
              Repetir Preparação ou Escolher Outra Articulação
            </button>
          </div>
        )}

        {/* Salvaguarda Ética */}
        <div className="pt-3 border-t border-white/5 text-[10px] text-slate-500">
          ⚠️ <strong>Nota:</strong> {routine.ethicalNote}
        </div>
      </div>
    </div>
  );
};
