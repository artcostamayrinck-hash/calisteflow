import React, { useState } from 'react';
import type { ArticularMovement } from '../../types/biomechanics';
import { ARTICULAR_MOVEMENTS } from '../../data/biomechanicsData';
import { soundManager } from '../../utils/audio';
import {
  Compass,
  Search,
  Sparkles,
} from 'lucide-react';

export const ArticularMovementsView: React.FC = () => {
  const [selectedMovementId, setSelectedMovementId] = useState<string>('flexao');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const selectedMovement: ArticularMovement =
    ARTICULAR_MOVEMENTS.find(m => m.id === selectedMovementId) || ARTICULAR_MOVEMENTS[0];

  const filteredMovements = ARTICULAR_MOVEMENTS.filter(m => {
    const term = searchTerm.toLowerCase();
    return (
      m.name.toLowerCase().includes(term) ||
      m.latinTerm.toLowerCase().includes(term) ||
      m.description.toLowerCase().includes(term) ||
      m.joints.some(j => j.joint.toLowerCase().includes(term) || j.calisthenicsExample.toLowerCase().includes(term))
    );
  });

  const handleSelectMovement = (id: string) => {
    soundManager.triggerHaptic([20]);
    setSelectedMovementId(id);
  };

  return (
    <div className="w-full flex flex-col space-y-5 text-slate-100">
      {/* ── BARRA DE PESQUISA & CABEÇALHO ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-3xl glass-card border border-white/10 bg-slate-900/60">
        <div>
          <h3 className="text-base font-black text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-400" />
            Glossário de Cinemática & Movimentos Articulares
          </h3>
          <p className="text-xs text-slate-400">
            Compreenda os planos anatômicos e como cada articulação atua nos movimentos de calistenia.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar movimento ou articulação..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* ── GRID DOS 11 MOVIMENTOS + DETALHE ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Lista Lateral de Movimentos */}
        <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2 max-h-[520px] overflow-y-auto pr-1">
          {filteredMovements.map(mov => {
            const isSelected = mov.id === selectedMovementId;
            return (
              <button
                key={mov.id}
                type="button"
                onClick={() => handleSelectMovement(mov.id)}
                className={`p-3 rounded-2xl text-left border transition flex flex-col justify-between ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/20 text-white shadow-lg shadow-cyan-500/10'
                    : 'border-white/5 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <span className="text-[10px] font-mono font-bold text-cyan-400 italic">
                    {mov.latinTerm}
                  </span>
                  {isSelected && <span className="w-2 h-2 rounded-full bg-cyan-400 glow-cyan" />}
                </div>
                <h4 className="text-xs font-black text-slate-200">
                  {mov.name}
                </h4>
                <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">
                  {mov.planeAndAxis}
                </span>
              </button>
            );
          })}
        </div>

        {/* Ficha Explicativa Detalhada */}
        <div className="lg:col-span-7 glass-card p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 bg-cyan-950/50 border border-cyan-500/30 px-2.5 py-0.5 rounded-md inline-block mb-1">
                {selectedMovement.planeAndAxis}
              </span>
              <h3 className="text-xl font-black text-white">
                {selectedMovement.name} ({selectedMovement.latinTerm})
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {selectedMovement.description}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Compass className="w-5 h-5" />
            </div>
          </div>

          {/* Destaques na Calistenia */}
          <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
            <span className="text-[10px] font-black uppercase text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Importância na Prática de Calistenia
            </span>
            <ul className="space-y-1 text-xs text-slate-300">
              {selectedMovement.calisthenicsHighlights.map((hl, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-cyan-400 font-bold">•</span>
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Diferenciação por Articulação */}
          <div className="space-y-2.5">
            <span className="text-xs font-black uppercase text-slate-300 block">
              Comportamento por Articulação ({selectedMovement.joints.length})
            </span>

            <div className="space-y-2">
              {selectedMovement.joints.map((jointDetail, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-black/40 border border-white/5 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      {jointDetail.joint}
                    </span>
                    {jointDetail.romDegrees && (
                      <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/40 border border-cyan-500/20 px-2 py-0.5 rounded-md">
                        {jointDetail.romDegrees}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-300">
                    {jointDetail.actionDescription}
                  </p>

                  <div className="text-[11px] text-slate-400 pt-1 flex items-center gap-1.5">
                    <strong className="text-slate-300">Exemplo Calistênico:</strong>
                    <span>{jointDetail.calisthenicsExample}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
