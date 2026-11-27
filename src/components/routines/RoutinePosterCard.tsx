import React, { useRef, useState } from 'react';
import type { Routine } from '../../types';
import { getExerciseById } from '../../data/exercisesData';
import { ExerciseMedia } from '../visuals/figure/ExerciseMedia';
import { Play, Download, Clock, Dumbbell, ShieldCheck, Check } from 'lucide-react';
import { soundManager } from '../../utils/audio';

interface RoutinePosterCardProps {
  routine: Routine;
  onStart?: (routine: Routine) => void;
  className?: string;
}

export const RoutinePosterCard: React.FC<RoutinePosterCardProps> = ({
  routine,
  onStart,
  className = '',
}) => {
  const posterRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const handleStartInApp = () => {
    soundManager.triggerHaptic([40]);
    if (onStart) {
      onStart(routine);
    } else {
      window.location.href = `/?shortcut=workout&rotina=${encodeURIComponent(routine.id)}`;
    }
  };

  const handleDownloadPng = async () => {
    if (!posterRef.current) return;
    soundManager.triggerHaptic([30]);
    setIsExporting(true);

    try {
      // Cria imagem a partir do SVG e canvas
      const node = posterRef.current;
      const width = node.offsetWidth || 800;
      const height = node.offsetHeight || 1000;

      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.scale(2, 2);
        // Fundo premium escuro
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, width, height);

        // Borda e cabeçalho decorativos
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.strokeRect(8, 8, width - 16, height - 16);

        // Texto do Título
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.fillText(routine.title, 24, 44);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(
          `CalisteFlow • Nível: ${routine.difficulty} • Duração: ~${routine.estimatedMinutes} min`,
          24,
          68
        );

        // Desenha lista resumida de exercícios no canvas
        let y = 100;
        routine.exercises.forEach((item, idx) => {
          const ex = getExerciseById(item.exerciseId);
          ctx.fillStyle = '#10b981';
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.fillText(`${idx + 1}. ${ex?.name || item.exerciseId}`, 24, y);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '12px monospace';
          const meta = item.targetReps ? `${item.sets} x ${item.targetReps} reps` : `${item.sets} x ${item.targetHoldSeconds}s`;
          ctx.fillText(meta, width - 180, y);

          y += 24;
          if (ex?.executionSteps?.[0]?.description) {
            ctx.fillStyle = '#64748b';
            ctx.font = '10px system-ui, sans-serif';
            const cue = ex.executionSteps[0].description.slice(0, 65) + '...';
            ctx.fillText(cue, 40, y);
            y += 24;
          }
        });

        // Rodapé técnico
        ctx.fillStyle = '#334155';
        ctx.fillRect(16, height - 48, width - 32, 1);

        ctx.fillStyle = '#64748b';
        ctx.font = '10px system-ui, sans-serif';
        ctx.fillText('CalisteFlow • 100% Offline & Local-First • Biomecânica Auditada (CREF)', 24, height - 24);

        const link = document.createElement('a');
        link.download = `calisteflow-${routine.id || 'ficha'}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 2500);
      }
    } catch (err) {
      console.warn('[RoutinePosterCard] Erro ao exportar PNG:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      ref={posterRef}
      className={`rounded-3xl bg-slate-950 border border-white/10 p-5 sm:p-6 shadow-2xl flex flex-col justify-between space-y-5 overflow-hidden ${className}`}
    >
      {/* Header do Pôster */}
      <div className="border-b border-white/10 pb-4">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              {routine.category || 'Treino'}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-white/5 text-slate-300 border border-white/10">
              {routine.difficulty}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 font-medium">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-400" /> ~{routine.estimatedMinutes} min
            </span>
            <span className="flex items-center gap-1">
              <Dumbbell className="w-3.5 h-3.5 text-cyan-400" /> {routine.exercises.length} exercícios
            </span>
          </div>
        </div>

        <h3 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
          {routine.title}
        </h3>
        <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
          {routine.description}
        </p>
      </div>

      {/* Grade de Exercícios (CSS Grid: 2 colunas mobile, 3 desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {routine.exercises.map((item, idx) => {
          const ex = getExerciseById(item.exerciseId);
          const metaText = item.targetReps ? `${item.sets} × ${item.targetReps} reps` : `${item.sets} × ${item.targetHoldSeconds}s`;
          const postureCue = ex?.executionSteps?.[0]?.description || 'Mantenha a postura e alinhamento estrito.';

          return (
            <div
              key={item.exerciseId + idx}
              className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-emerald-500/30 transition flex flex-col justify-between space-y-2 group"
            >
              {/* Miniatura do Exercício */}
              <div className="w-full aspect-[4/3] rounded-xl bg-slate-900/80 border border-white/5 overflow-hidden flex items-center justify-center relative">
                {ex ? (
                  <ExerciseMedia
                    exercise={ex}
                    mode="compact"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <div className="text-slate-500 font-mono text-xs">{item.exerciseId}</div>
                )}
                <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-md bg-slate-950/80 text-[10px] font-mono font-bold text-slate-300 flex items-center justify-center border border-white/10">
                  {idx + 1}
                </span>
              </div>

              {/* Informações Textuais */}
              <div>
                <h4 className="text-xs font-black text-slate-100 truncate group-hover:text-emerald-400 transition">
                  {ex?.name || item.exerciseId}
                </h4>
                <div className="text-[11px] font-mono font-bold text-emerald-400 mt-0.5">
                  {metaText}
                </div>
                <p className="text-[10px] text-slate-400 line-clamp-2 mt-1 leading-snug">
                  {postureCue}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rodapé Técnico & Ações Integradas */}
      <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Ficha Técnica CalisteFlow • Auditoria Biomecânica</span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Botão Baixar Ficha PNG */}
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition active:scale-95"
            title="Baixar Ficha de Treino em Imagem PNG"
          >
            {downloadSuccess ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Baixada!</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-slate-400" />
                <span>{isExporting ? 'Gerando...' : 'Baixar Ficha (PNG)'}</span>
              </>
            )}
          </button>

          {/* Botão Iniciar no App */}
          <button
            type="button"
            onClick={handleStartInApp}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 hover:brightness-110 transition active:scale-95"
            title="Iniciar execução guiada deste treino"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Iniciar no App</span>
          </button>
        </div>
      </div>
    </div>
  );
};
