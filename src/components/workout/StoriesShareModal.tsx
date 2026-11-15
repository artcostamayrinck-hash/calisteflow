import React, { useRef } from 'react';
import type { WorkoutSession } from '../../types';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  X,
  Share2,
  Flame,
  Clock,
  CheckCircle2,
  Trophy,
  Sparkles,
} from 'lucide-react';

interface StoriesShareModalProps {
  session: WorkoutSession;
  onClose: () => void;
}

export const StoriesShareModal: React.FC<StoriesShareModalProps> = ({
  session,
  onClose,
}) => {
  useBodyScrollLock(true, onClose);
  const cardRef = useRef<HTMLDivElement>(null);

  const durationMin = Math.round((session.durationSeconds || 0) / 60);
  const totalReps = session.exercises.reduce((acc, ex) => {
    return (
      acc +
      ex.sets.reduce((sAcc, s) => sAcc + (s.completed && s.completedReps ? s.completedReps : 0), 0)
    );
  }, 0);

  const totalHoldsSec = session.exercises.reduce((acc, ex) => {
    return (
      acc +
      ex.sets.reduce((sAcc, s) => sAcc + (s.completed && s.completedSeconds ? s.completedSeconds : 0), 0)
    );
  }, 0);

  const handleShare = async () => {
    soundManager.triggerHaptic([30]);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Treino Concluído: ${session.routineTitle} no CalistenFlow`,
          text: `Finalizei meu treino ${session.routineTitle} (${session.totalSetsCompleted} séries, ${durationMin} min) no CalistenFlow! 💪🔥`,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(
        `Treino Concluído: ${session.routineTitle} (${session.totalSetsCompleted} séries, ${durationMin} min) no CalistenFlow! 💪`
      );
      alert('Texto do treino copiado para a área de transferência!');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stories-share-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-sm flex flex-col items-center max-h-[96dvh]">
        {/* Header Actions */}
        <div className="w-full flex items-center justify-between pb-3 text-slate-100 shrink-0">
          <span id="stories-share-title" className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Card de Vitória para Stories
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition"
            aria-label="Fechar prévia de stories"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stories Card 9:16 Aspect Ratio Frame */}
        <div
          ref={cardRef}
          className="w-full aspect-[9/16] rounded-3xl p-6 flex flex-col justify-between bg-gradient-to-b from-slate-900 via-slate-950 to-emerald-950 border-2 border-emerald-500/40 shadow-2xl shadow-emerald-500/30 text-white relative overflow-hidden select-none"
        >
          {/* Ambient Glows */}
          <div className="absolute -top-20 -right-20 w-44 h-44 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 w-44 h-44 rounded-full bg-teal-500/20 blur-3xl" />

          {/* Card Top: Branding */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-md">
                <Flame className="w-5 h-5 text-slate-950 fill-current" />
              </div>
              <span className="font-black text-sm tracking-tight text-white">CalistenFlow</span>
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
              {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
            </span>
          </div>

          {/* Card Center: Big Achievement & Routine Info */}
          <div className="relative z-10 space-y-4 my-auto text-center">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-2xl glow-emerald animate-pulse">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                Treino Finalizado
              </span>
              <h3 className="text-2xl font-black text-white tracking-tight leading-tight px-2">
                {session.routineTitle}
              </h3>
            </div>

            {/* 3 Metrics Grid */}
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="p-2.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-sm">
                <Clock className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                <span className="font-mono text-base font-black text-white block">
                  {durationMin}m
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-400">Duração</span>
              </div>

              <div className="p-2.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-sm">
                <CheckCircle2 className="w-4 h-4 text-teal-400 mx-auto mb-1" />
                <span className="font-mono text-base font-black text-white block">
                  {session.totalSetsCompleted}
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-400">Séries</span>
              </div>

              <div className="p-2.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-sm">
                <Flame className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                <span className="font-mono text-base font-black text-white block">
                  {totalReps > 0 ? totalReps : `${totalHoldsSec}s`}
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-400">
                  {totalReps > 0 ? 'Reps' : 'Hold'}
                </span>
              </div>
            </div>

            {/* PRs achieved callout */}
            {session.newPRs && session.newPRs.length > 0 && (
              <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>{session.newPRs.length} Novo(s) Recorde(s) Pessoal(is)!</span>
              </div>
            )}
          </div>

          {/* Card Footer: Call to Action URL */}
          <div className="relative z-10 text-center pt-2 border-t border-white/10">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
              calistenflow.app • Força Sem Aparelhos
            </span>
          </div>
        </div>

        {/* Share Button CTA */}
        <div className="w-full pt-3 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleShare}
            className="flex-1 min-h-[48px] py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/30 hover:brightness-110 active:scale-98 transition glow-emerald cursor-pointer"
          >
            <Share2 className="w-4 h-4 stroke-[2.5]" />
            <span>Compartilhar nos Stories</span>
          </button>
        </div>
      </div>
    </div>
  );
};
