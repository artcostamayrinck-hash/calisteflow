import React, { useState } from 'react';
import type { MobilityExerciseItem, MobilityGoal } from '../../types/biomechanics';
import { MOBILITY_EXERCISES } from '../../data/biomechanicsData';
import { soundManager } from '../../utils/audio';
import {
  Activity,
  Filter,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

export const MobilityLibraryView: React.FC = () => {
  const [selectedJoint, setSelectedJoint] = useState<string>('todas');
  const [selectedGoal, setSelectedGoal] = useState<string>('todos');
  const [selectedItem, setSelectedItem] = useState<MobilityExerciseItem>(MOBILITY_EXERCISES[0]);

  const filteredExercises = MOBILITY_EXERCISES.filter(ex => {
    const matchesJoint = selectedJoint === 'todas' || ex.joint === selectedJoint;
    const matchesGoal = selectedGoal === 'todos' || ex.goal === selectedGoal;
    return matchesJoint && matchesGoal;
  });

  const handleSelectExercise = (item: MobilityExerciseItem) => {
    soundManager.triggerHaptic([20]);
    setSelectedItem(item);
  };

  const goalLabels: Record<MobilityGoal, string> = {
    mobilidade_ativa: 'Mobilidade Ativa',
    controle_articular_cars: 'Controle Articular (CARs)',
    alongamento_dinamico: 'Alongamento Dinâmico',
    descompressao: 'Descompressão Articular',
  };

  return (
    <div className="w-full flex flex-col space-y-5 text-slate-100">
      {/* ── FILTROS DA BIBLIOTECA DE MOBILIDADE ── */}
      <div className="p-4 rounded-3xl glass-card border border-white/10 bg-slate-900/60 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase text-slate-300 flex items-center gap-1.5">
            <Filter className="w-4 h-4 text-emerald-400" />
            Filtrar Biblioteca de Mobilidade
          </span>
          <span className="text-xs text-slate-400">
            {filteredExercises.length} exercícios encontrados
          </span>
        </div>

        {/* Articulações */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs">
          <span className="text-slate-400 font-bold shrink-0 mr-1">Articulação:</span>
          {['todas', 'ombros', 'coluna', 'quadril', 'joelhos', 'tornozelos', 'punhos'].map(joint => (
            <button
              key={joint}
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setSelectedJoint(joint);
              }}
              className={`px-3 py-1 rounded-xl border capitalize transition ${
                selectedJoint === joint
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 font-bold'
                  : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200'
              }`}
            >
              {joint}
            </button>
          ))}
        </div>

        {/* Objetivos */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-xs">
          <span className="text-slate-400 font-bold shrink-0 mr-1">Objetivo:</span>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'mobilidade_ativa', label: 'Mobilidade Ativa' },
            { id: 'controle_articular_cars', label: 'Controle Articular (CARs)' },
            { id: 'descompressao', label: 'Descompressão' },
          ].map(obj => (
            <button
              key={obj.id}
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setSelectedGoal(obj.id);
              }}
              className={`px-3 py-1 rounded-xl border transition ${
                selectedGoal === obj.id
                  ? 'border-teal-400 bg-teal-500/20 text-teal-300 font-bold'
                  : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200'
              }`}
            >
              {obj.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── GRID DOS EXERCÍCIOS + DETALHE ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Lista Lateral */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 max-h-[500px] overflow-y-auto pr-1">
          {filteredExercises.map(item => {
            const isSelected = item.id === selectedItem.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectExercise(item)}
                className={`p-3.5 rounded-2xl text-left border transition flex flex-col justify-between ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-lg shadow-emerald-500/10'
                    : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <span className="text-[10px] font-black uppercase text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-500/20">
                    {item.joint}
                  </span>
                  <span className="text-[10px] text-slate-400">{item.prescribedDose}</span>
                </div>
                <h4 className="text-xs font-black text-slate-200 mt-0.5">
                  {item.name}
                </h4>
                <span className="text-[10px] text-slate-400 block line-clamp-1 mt-1">
                  {goalLabels[item.goal] || item.goal}
                </span>
              </button>
            );
          })}
        </div>

        {/* Detalhe do Exercício de Mobilidade */}
        <div className="lg:col-span-7 glass-card p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-0.5 rounded-md">
                  {goalLabels[selectedItem.goal] || selectedItem.goal}
                </span>
                <span className="text-xs text-slate-400 font-semibold">
                  Dose: {selectedItem.prescribedDose}
                </span>
              </div>
              <h3 className="text-xl font-black text-white mt-1">
                {selectedItem.name}
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {selectedItem.description}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
          </div>

          {/* Instruções de Execução */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
            <span className="text-xs font-black uppercase text-slate-300 block mb-1">
              Como Executar Corretamente
            </span>
            <ol className="space-y-2 text-xs text-slate-200">
              {selectedItem.instructions.map((inst, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-lg bg-emerald-500/20 text-emerald-300 font-black flex items-center justify-center shrink-0 text-[10px]">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{inst}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Dica Biomecânica de Foco */}
          <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-start gap-2.5 text-xs text-teal-300">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-teal-400" />
            <span>
              <strong>Dica de Controle Articular:</strong> {selectedItem.biomechanicalCue}
            </span>
          </div>

          {/* Contraindicações e Cuidados */}
          {selectedItem.contraindications.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <strong>Atenção / Evitar se:</strong>
                <ul className="list-disc list-inside mt-0.5 text-amber-200">
                  {selectedItem.contraindications.map((ci, idx) => (
                    <li key={idx}>{ci}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
