import React, { useState, useRef } from 'react';
import type { Routine } from '../../types';
import type { StructuredProgram, UserProgramEnrollment } from '../../types/gamification';
import { STRUCTURED_PROGRAMS } from '../../data/programsData';
import {
  getProgramEnrollments,
  enrollInProgram,
  completeProgramSession,
  pauseProgram,
  resumeProgram,
  abandonProgram,
  restartProgram,
} from '../../utils/gamificationStorage';
import { getFavoriteProgramIds, toggleFavoriteProgram } from '../../utils/storage';
import { ProgramDetailModal } from '../progression/ProgramDetailModal';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { X, Calendar, Star, ChevronRight } from 'lucide-react';

interface ProgramsModalProps {
  isOpen: boolean;
  initialProgramId?: string | null;
  onClose: () => void;
  onStartRoutine: (routine: Routine) => void;
}

export const ProgramsModal: React.FC<ProgramsModalProps> = ({
  isOpen,
  initialProgramId,
  onClose,
  onStartRoutine,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(modalRef, isOpen);

  const [categoryFilter, setCategoryFilter] = useState<'todos' | 'favoritos' | StructuredProgram['category']>('todos');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(getFavoriteProgramIds);
  const [enrollments, setEnrollments] = useState<UserProgramEnrollment[]>(getProgramEnrollments);
  const [selectedProgram, setSelectedProgram] = useState<StructuredProgram | null>(() =>
    initialProgramId ? STRUCTURED_PROGRAMS.find(p => p.id === initialProgramId) || null : null
  );

  if (!isOpen) return null;

  const refreshEnrollments = () => setEnrollments(getProgramEnrollments());

  const list = STRUCTURED_PROGRAMS.filter(p => {
    if (categoryFilter === 'favoritos') return favoriteIds.includes(p.id);
    if (categoryFilter === 'todos') return true;
    return p.category === categoryFilter;
  });

  const selectedEnrollment = selectedProgram
    ? enrollments.find(e => e.programId === selectedProgram.id) || null
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="programs-browser-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="light-scope w-full max-w-3xl max-h-[min(92dvh,calc(100dvh-2rem))] bg-slate-950 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-900/60 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Programas Estruturados
            </span>
            <h2 id="programs-browser-title" className="text-base sm:text-lg font-black text-white mt-0.5">
              Rotinas Progressivas por Objetivo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar programas"
            className="tap-icon p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-white/5 shrink-0">
          {([
            { id: 'todos', label: `Todos (${STRUCTURED_PROGRAMS.length})` },
            { id: 'favoritos', label: `★ Favoritos (${favoriteIds.length})` },
            { id: 'iniciante', label: 'Iniciante' },
            { id: 'forca', label: 'Força' },
            { id: 'resistencia', label: 'Resistência' },
            { id: 'skill', label: 'Skills' },
            { id: 'mobilidade', label: 'Mobilidade' },
          ] as const).map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id)}
              className={`tap-target px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap ${
                categoryFilter === f.id ? 'bg-emerald-500 text-slate-950 font-black' : 'bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {list.map(prog => {
            const enr = enrollments.find(e => e.programId === prog.id && e.status !== 'abandoned');
            const isFav = favoriteIds.includes(prog.id);
            return (
              <div
                key={prog.id}
                className="glass-card rounded-2xl p-4 border border-white/10 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg" aria-hidden="true">{prog.icon}</span>
                    <div className="flex items-center gap-1.5">
                      {enr && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {enr.status === 'completed' ? 'Concluído' : enr.status === 'paused' ? 'Pausado' : `${enr.completedSessionIds.length} sessões`}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.triggerHaptic([20]);
                          setFavoriteIds(toggleFavoriteProgram(prog.id));
                        }}
                        aria-label={isFav ? 'Remover programa dos favoritos' : 'Favoritar programa'}
                        className={`tap-icon p-1.5 rounded-lg ${isFav ? 'text-amber-300 bg-amber-400/15' : 'text-slate-500 hover:text-white'}`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-300' : ''}`} />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-sm font-black text-white">{prog.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{prog.description}</p>
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-300 font-semibold">
                    <span className="px-2 py-0.5 rounded bg-white/5">{prog.durationWeeks} semanas</span>
                    <span className="px-2 py-0.5 rounded bg-white/5">{prog.sessionsPerWeek}x/semana</span>
                    <span className="px-2 py-0.5 rounded bg-white/5">{prog.recommendedLevel}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProgram(prog)}
                  className="w-full py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 font-black text-xs flex items-center justify-center gap-1 transition min-h-[44px]"
                >
                  Abrir Programa <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
          {list.length === 0 && (
            <div className="sm:col-span-2 p-8 text-center glass-card rounded-2xl text-xs text-slate-400">
              Nenhum programa favorito ainda. Toque na ★ em qualquer programa para salvar aqui.
            </div>
          )}
        </div>
      </div>

      {selectedProgram && (
        <ProgramDetailModal
          program={selectedProgram}
          enrollment={selectedEnrollment}
          onClose={() => setSelectedProgram(null)}
          onEnroll={id => {
            enrollInProgram(id);
            refreshEnrollments();
          }}
          onCompleteSession={(pId, sId) => {
            completeProgramSession(pId, sId);
            refreshEnrollments();
          }}
          onPause={id => {
            pauseProgram(id);
            refreshEnrollments();
          }}
          onResume={id => {
            resumeProgram(id);
            refreshEnrollments();
          }}
          onAbandon={id => {
            abandonProgram(id);
            refreshEnrollments();
          }}
          onRestart={id => {
            restartProgram(id);
            refreshEnrollments();
          }}
          onStartSessionWorkout={routine => {
            onClose();
            onStartRoutine(routine);
          }}
        />
      )}
    </div>
  );
};
