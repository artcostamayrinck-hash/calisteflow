import React, { useState, useEffect } from 'react';
import type { BiomechanicsHubTab } from '../../types/biomechanics';
import type { MuscleGroup } from '../../types';
import { InteractiveMuscleMap } from '../visuals/InteractiveMuscleMap';
import { PostureRoutinePlayer } from './PostureRoutinePlayer';
import { PrehabRoutineRunner } from './PrehabRoutineRunner';
import { ArticularMovementsView } from './ArticularMovementsView';
import { MobilityLibraryView } from './MobilityLibraryView';
import { RecoveryPanelView } from './RecoveryPanelView';
import { soundManager } from '../../utils/audio';
import {
  Compass,
  X,
  Activity,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Layers,
} from 'lucide-react';

interface BiomechanicsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: BiomechanicsHubTab;
  initialMuscleGroup?: MuscleGroup | null;
  contextualExerciseIds?: string[];
  onNavigateToExercisesWithMuscle?: (muscleGroup: MuscleGroup) => void;
}

export const BiomechanicsHubModal: React.FC<BiomechanicsHubModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'muscle_map',
  initialMuscleGroup = null,
  contextualExerciseIds = [],
  onNavigateToExercisesWithMuscle,
}) => {
  const [activeTab, setActiveTab] = useState<BiomechanicsHubTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  // Bloqueio de scroll do body quando o modal estiver aberto
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTabChange = (tab: BiomechanicsHubTab) => {
    soundManager.triggerHaptic([20]);
    setActiveTab(tab);
  };

  const tabsConfig = [
    { id: 'muscle_map' as const, label: 'Mapa Muscular', icon: Layers },
    { id: 'articular_movements' as const, label: 'Cinemática & Movimentos', icon: Compass },
    { id: 'posture_breaks' as const, label: 'Postura & Pausas', icon: Activity },
    { id: 'prehab' as const, label: 'Prehab Articular', icon: ShieldCheck },
    { id: 'mobility_library' as const, label: 'Mobilidade', icon: Sparkles },
    { id: 'recovery' as const, label: 'Recuperação', icon: HeartPulse },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="biomechanics-hub-title"
    >
      <div
        className="w-full max-w-5xl max-h-[min(94dvh,calc(100dvh-1.5rem))] bg-slate-900 border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={e => e.stopPropagation()}
      >
        {/* ── CABEÇALHO DO MODAL ── */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0 glow-teal">
              <Compass className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="biomechanics-hub-title" className="text-base sm:text-lg font-black tracking-tight text-white">
                  Anatomia, Biomecânica & Mobilidade
                </h2>
                <span className="text-[10px] font-black uppercase tracking-wider text-teal-400 bg-teal-950/50 border border-teal-500/30 px-2 py-0.5 rounded-md hidden sm:inline">
                  Módulo Educativo
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Compreensão anatômica, cinemática das articulações e preparação funcional integrada.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-2xl text-slate-400 hover:text-white hover:bg-white/5 transition active:scale-95"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── BARRA DE ABAS ROLÁVEL ── */}
        <div className="px-3 sm:px-5 py-2.5 bg-slate-950/40 border-b border-white/5 overflow-x-auto shrink-0 flex items-center gap-1.5 scrollbar-none">
          {tabsConfig.map(t => {
            const Icon = t.icon;
            const isCurrent = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold shrink-0 transition-all active:scale-95 ${
                  isCurrent
                    ? 'bg-gradient-to-r from-teal-500/25 to-emerald-500/20 text-teal-300 border border-teal-400/40 shadow-md glow-teal'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${isCurrent ? 'text-teal-400' : 'text-slate-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── CONTEÚDO ATIVO DA ABA COM ROLAGEM ── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeTab === 'muscle_map' && (
            <InteractiveMuscleMap
              defaultSelectedGroup={initialMuscleGroup}
              onNavigateToExercisesWithMuscle={muscleGroup => {
                onClose();
                if (onNavigateToExercisesWithMuscle) {
                  onNavigateToExercisesWithMuscle(muscleGroup);
                }
              }}
            />
          )}

          {activeTab === 'articular_movements' && (
            <ArticularMovementsView />
          )}

          {activeTab === 'posture_breaks' && (
            <PostureRoutinePlayer onClose={onClose} />
          )}

          {activeTab === 'prehab' && (
            <PrehabRoutineRunner
              contextualExerciseIds={contextualExerciseIds}
              onComplete={onClose}
            />
          )}

          {activeTab === 'mobility_library' && (
            <MobilityLibraryView />
          )}

          {activeTab === 'recovery' && (
            <RecoveryPanelView />
          )}
        </div>
      </div>
    </div>
  );
};
