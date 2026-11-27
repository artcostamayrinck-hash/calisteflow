import React, { useState } from 'react';
import { X, ShieldAlert, Clock, BatteryLow, Check, Sparkles } from 'lucide-react';
import { soundManager } from '../../utils/audio';
import type { Routine, RoutineExercise, JointLimitation } from '../../types';
import { getExerciseById } from '../../data/exercisesData';
import { JOINT_RISK_MAP } from '../../utils/workoutGenerator';

interface DailyContextCheckinModalProps {
  routine: Routine;
  onApplyContext: (modifiedRoutine: Routine, message: string) => void;
  onClose: () => void;
}

export const DailyContextCheckinModal: React.FC<DailyContextCheckinModalProps> = ({
  routine,
  onApplyContext,
  onClose,
}) => {
  const [selectedJoints, setSelectedJoints] = useState<JointLimitation[]>([]);
  const [is15MinCompressed, setIs15MinCompressed] = useState(false);
  const [isLowEnergyMode, setIsLowEnergyMode] = useState(false);

  const toggleJoint = (joint: JointLimitation) => {
    soundManager.triggerHaptic([30]);
    setSelectedJoints(prev =>
      prev.includes(joint) ? prev.filter(j => j !== joint) : [...prev, joint]
    );
  };

  const handleApply = () => {
    soundManager.triggerHaptic([40]);

    if (isLowEnergyMode) {
      const mobilityRoutine: Routine = {
        ...routine,
        id: `mobility-${routine.id}`,
        title: `Mobilidade & Descompressão (${routine.title})`,
        description: 'Sessão suave de 10 min de mobilidade e alívio articular para manter o hábito sem sobrecarga.',
        estimatedMinutes: 10,
        difficulty: 'Iniciante',
        exercises: [
          { exerciseId: 'rotacao-punho', sets: 2, targetReps: 12, restSeconds: 30 },
          { exerciseId: 'descompressao-ombro', sets: 2, targetHoldSeconds: 30, restSeconds: 30 },
          { exerciseId: 'gato-camelo', sets: 2, targetReps: 10, restSeconds: 30 },
          { exerciseId: 'alongamento-lombar', sets: 2, targetHoldSeconds: 30, restSeconds: 30 },
        ].filter(e => getExerciseById(e.exerciseId)),
      };
      onApplyContext(mobilityRoutine, '🌿 Modo Baixa Energia ativado: 10 min de mobilidade e alívio articular.');
      return;
    }

    let updatedExercises: RoutineExercise[] = [...routine.exercises];
    const changesMade: string[] = [];

    // 1. Substituição por sensibilidade articular
    if (selectedJoints.length > 0) {
      updatedExercises = updatedExercises.map(item => {
        const ex = getExerciseById(item.exerciseId);
        if (!ex) return item;

        const hasRisk = selectedJoints.some(lim => {
          const risks = JOINT_RISK_MAP[lim];
          return risks && risks.includes(item.exerciseId);
        });

        if (hasRisk && ex.regressoes && ex.regressoes.length > 0) {
          const safeAltId = ex.regressoes[0];
          const altEx = getExerciseById(safeAltId);
          if (altEx) {
            changesMade.push(`${ex.name} ➔ ${altEx.name}`);
            return {
              ...item,
              exerciseId: safeAltId,
              targetReps: item.targetReps ? Math.min(item.targetReps, altEx.defaultReps || 10) : undefined,
              targetHoldSeconds: item.targetHoldSeconds,
            };
          }
        }
        return item;
      });
    }

    // 2. Compressor de tempo (15 min): reduz séries para 2 e descanso otimizado
    let estMin = routine.estimatedMinutes;
    if (is15MinCompressed) {
      updatedExercises = updatedExercises.map(e => ({
        ...e,
        sets: Math.min(e.sets, 2),
        restSeconds: Math.min(e.restSeconds, 45),
      }));
      estMin = 15;
      changesMade.push('Tempo reduzido para 15 min (2 séries por exercício)');
    }

    const modifiedRoutine: Routine = {
      ...routine,
      title: `${routine.title} (Adaptada)`,
      estimatedMinutes: estMin,
      exercises: updatedExercises,
    };

    const msg = changesMade.length > 0
      ? `⚡ Treino adaptado com sucesso: ${changesMade.slice(0, 2).join(', ')}`
      : 'Treino confirmado para a sessão de hoje.';

    onApplyContext(modifiedRoutine, msg);
  };

  const jointsList: { id: JointLimitation; label: string; icon: string }[] = [
    { id: 'punho', label: 'Punhos', icon: '✋' },
    { id: 'ombro', label: 'Ombros', icon: '💪' },
    { id: 'lombar', label: 'Lombar', icon: '🧘' },
    { id: 'joelho', label: 'Joelhos', icon: '🦵' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-in fade-in"
    >
      <div className="relative w-full max-w-md bg-slate-950 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 id="checkin-modal-title" className="text-sm sm:text-base font-black text-slate-100">
                Check-in Diário do Treino
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">Ajuste em 5 segundos antes de começar</p>
            </div>
          </div>
          <button
            onClick={() => {
              soundManager.triggerHaptic([30]);
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Fechar check-in"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Check-in Articular */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200">Alguma articulação sensível hoje?</span>
            <span className="text-[10px] text-slate-400">Substitui automaticamente</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {jointsList.map(j => {
              const active = selectedJoints.includes(j.id);
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => toggleJoint(j.id)}
                  className={`p-2.5 rounded-2xl flex flex-col items-center gap-1 border text-center transition active:scale-95 ${
                    active
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 font-bold'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="text-base">{j.icon}</span>
                  <span className="text-[11px]">{j.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Compressor de Tempo */}
        <div
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setIs15MinCompressed(prev => !prev);
          }}
          className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
            is15MinCompressed
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
              : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/20'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${is15MinCompressed ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-400'}`}>
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block">Compressor: Só tenho 15 min hoje</span>
              <span className="text-[10px] text-slate-400">Otimiza séries para 2 e descansos curtos</span>
            </div>
          </div>
          <div className={`w-5 h-5 rounded-lg border flex items-center justify-center ${is15MinCompressed ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-bold' : 'border-white/20'}`}>
            {is15MinCompressed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </div>
        </div>

        {/* 3. Modo Dia de Baixa Energia */}
        <div
          onClick={() => {
            soundManager.triggerHaptic([30]);
            setIsLowEnergyMode(prev => !prev);
          }}
          className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
            isLowEnergyMode
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/20'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${isLowEnergyMode ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-400'}`}>
              <BatteryLow className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block">Modo Dia de Baixa Energia</span>
              <span className="text-[10px] text-slate-400">Troca por 10 min de mobilidade mantendo o streak</span>
            </div>
          </div>
          <div className={`w-5 h-5 rounded-lg border flex items-center justify-center ${isLowEnergyMode ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-bold' : 'border-white/20'}`}>
            {isLowEnergyMode && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([30]);
              onClose();
            }}
            className="flex-1 min-h-[48px] px-4 rounded-2xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 hover:text-white transition active:scale-95"
          >
            Manter Original
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 hover:brightness-110 transition active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            Aplicar & Iniciar
          </button>
        </div>
      </div>
    </div>
  );
};
