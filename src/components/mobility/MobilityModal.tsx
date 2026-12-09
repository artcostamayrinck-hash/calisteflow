import React, { useState, useEffect, useRef } from 'react';
import type { MobilityRoutine, MobilityRegionId } from '../../data/mobilityRoutinesData';
import {
  MOBILITY_ROUTINES,
  MOBILITY_REGION_LABELS,
  POSTURE_BIOMECHANICS_GUIDE,
} from '../../data/mobilityRoutinesData';
import { getExerciseById } from '../../data/exercisesData';
import { getFavoriteMobilityIds, toggleFavoriteMobility } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { ExerciseMedia } from '../visuals/figure/ExerciseMedia';
import {
  X,
  Activity,
  ShieldCheck,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Star,
  Clock,
  Compass,
} from 'lucide-react';

interface MobilityModalProps {
  isOpen: boolean;
  initialTab?: 'mobilidade' | 'preparacao' | 'postura';
  initialRegion?: MobilityRegionId | 'todas' | 'favoritos';
  onClose: () => void;
  onInspectExercise?: (exerciseId: string) => void;
}

export const MobilityModal: React.FC<MobilityModalProps> = ({
  isOpen,
  initialTab = 'mobilidade',
  initialRegion = 'todas',
  onClose,
  onInspectExercise,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useBodyScrollLock(isOpen, onClose);
  useFocusTrap(modalRef, isOpen);

  const [tab, setTab] = useState<'mobilidade' | 'preparacao' | 'postura'>(initialTab);
  const [regionFilter, setRegionFilter] = useState<MobilityRegionId | 'todas' | 'favoritos'>(initialRegion);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(getFavoriteMobilityIds);

  // Player guiado da rotina selecionada
  const [activeRoutine, setActiveRoutine] = useState<MobilityRoutine | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running || !activeRoutine) return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          soundManager.playCountdownBeep();
          if (stepIdx + 1 < activeRoutine.steps.length) {
            const nextStep = stepIdx + 1;
            setStepIdx(nextStep);
            return activeRoutine.steps[nextStep].durationSeconds;
          }
          setRunning(false);
          soundManager.triggerHaptic([50, 40, 50]);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, activeRoutine, stepIdx]);

  if (!isOpen) return null;

  const startRoutine = (routine: MobilityRoutine) => {
    soundManager.unlockAudio();
    soundManager.triggerHaptic([30]);
    setActiveRoutine(routine);
    setStepIdx(0);
    setSecondsLeft(routine.steps[0]?.durationSeconds || 45);
    setRunning(true);
  };

  const handleToggleFav = (id: string) => {
    soundManager.triggerHaptic([20]);
    setFavoriteIds(toggleFavoriteMobility(id));
  };

  const mobilityList = MOBILITY_ROUTINES.filter(r => {
    if (tab === 'preparacao') return r.kind === 'preparacao';
    if (r.kind !== 'mobilidade') return false;
    if (regionFilter === 'favoritos') return favoriteIds.includes(r.id);
    if (regionFilter === 'todas') return true;
    return r.region === regionFilter;
  });

  const activeStep = activeRoutine?.steps[stepIdx] ?? null;
  const activeStepExercise = activeStep ? getExerciseById(activeStep.exerciseId) : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobility-modal-title"
      className="light-scope fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-3xl max-h-[min(92dvh,calc(100dvh-2rem))] bg-slate-950 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-slate-900/60 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Mobilidade, Preparação Articular & Postura
            </span>
            <h2 id="mobility-modal-title" className="text-base sm:text-lg font-black text-white mt-0.5">
              {activeRoutine ? activeRoutine.title : 'Cuidado Articular & Amplitude (3–5 min)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mobilidade"
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeRoutine && activeStep ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-teal-300">
                Etapa {stepIdx + 1} de {activeRoutine.steps.length} • {activeRoutine.regionLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveRoutine(null);
                  setRunning(false);
                }}
                className="text-xs font-bold text-slate-400 hover:text-white"
              >
                Voltar à lista
              </button>
            </div>

            {activeStepExercise && (
              <div className="flex justify-center bg-slate-900/70 rounded-2xl p-3 border border-white/10">
                <ExerciseMedia exercise={activeStepExercise} mode="detail" />
              </div>
            )}

            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2 text-center">
              <h3 className="text-base font-black text-white">{activeStep.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{activeStep.cue}</p>
              <div className="text-4xl font-mono font-black text-emerald-400 pt-2">
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </div>
            </div>

            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setStepIdx(0);
                  setSecondsLeft(activeRoutine.steps[0]?.durationSeconds || 45);
                  setRunning(false);
                }}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" /> Reiniciar
              </button>
              <button
                type="button"
                onClick={() => setRunning(v => !v)}
                className="px-6 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1.5 min-h-[44px]"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                {running ? 'Pausar' : 'Continuar'}
              </button>
              {stepIdx + 1 < activeRoutine.steps.length && (
                <button
                  type="button"
                  onClick={() => {
                    const next = stepIdx + 1;
                    setStepIdx(next);
                    setSecondsLeft(activeRoutine.steps[next].durationSeconds);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
                >
                  <SkipForward className="w-4 h-4" /> Próxima Etapa
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 p-2.5 border-b border-white/10 bg-slate-950/80 overflow-x-auto shrink-0">
              {([
                { id: 'mobilidade', label: 'Mobilidade (3–5 min)' },
                { id: 'preparacao', label: 'Preparação Pré-Treino' },
                { id: 'postura', label: 'Biomecânica Postural (7 Áreas)' },
              ] as const).map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition min-h-[40px] ${
                    tab === item.id
                      ? 'bg-emerald-500 text-slate-950 font-black shadow'
                      : 'text-slate-400 hover:text-white bg-white/[0.03]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'mobilidade' && (
              <div className="px-4 pt-3 flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setRegionFilter('todas')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap ${
                    regionFilter === 'todas' ? 'bg-teal-400 text-slate-950 font-black' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  Todas as Regiões
                </button>
                <button
                  type="button"
                  onClick={() => setRegionFilter('favoritos')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap ${
                    regionFilter === 'favoritos' ? 'bg-amber-400 text-slate-950 font-black' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  ★ Favoritas ({favoriteIds.length})
                </button>
                {(Object.keys(MOBILITY_REGION_LABELS) as MobilityRegionId[]).map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegionFilter(r)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap ${
                      regionFilter === r ? 'bg-teal-400 text-slate-950 font-black' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {MOBILITY_REGION_LABELS[r]}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
              {tab === 'postura' ? (
                <>
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-slate-300 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Conteúdo educativo para consciência corporal e qualidade de execução na calistenia. Não substitui avaliação clínica ou médica individual.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {POSTURE_BIOMECHANICS_GUIDE.map(item => (
                      <div key={item.id} className="glass-card rounded-2xl p-4 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
                            <Compass className="w-4 h-4" /> {item.region}
                          </h3>
                          {onInspectExercise && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectExercise(item.recommendedExerciseId);
                              }}
                              className="text-[11px] font-bold text-cyan-300 hover:underline"
                            >
                              Ver prática
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          <strong className="text-slate-100">Alinhamento: </strong>
                          {item.idealAlignment}
                        </p>
                        <p className="text-xs text-amber-200/90 leading-relaxed">
                          <strong>Evitar: </strong>
                          {item.commonCompensation}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-white/5">
                          <strong className="text-slate-300">Dica prática: </strong>
                          {item.practicalCue}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              ) : mobilityList.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {mobilityList.map(routine => {
                    const isFav = favoriteIds.includes(routine.id);
                    return (
                      <div key={routine.id} className="glass-card rounded-2xl p-4 border border-white/10 flex flex-col justify-between space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-teal-500/15 text-teal-300 border border-teal-500/30">
                              {routine.regionLabel}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-cyan-400" /> {routine.durationMinutes} min
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleFav(routine.id)}
                                aria-label={isFav ? 'Remover mobilidade dos favoritos' : 'Favoritar rotina de mobilidade'}
                                className={`p-1.5 rounded-lg ${isFav ? 'text-amber-300 bg-amber-400/15' : 'text-slate-500 hover:text-white'}`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-300' : ''}`} />
                              </button>
                            </div>
                          </div>
                          <h3 className="text-sm font-black text-white">{routine.title}</h3>
                          <p className="text-xs text-slate-400 leading-relaxed">{routine.subtitle}</p>
                          {routine.recommendedBefore && (
                            <p className="text-[11px] text-emerald-300 font-semibold">{routine.recommendedBefore}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => startRoutine(routine)}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 min-h-[44px]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Iniciar ({routine.steps.length} etapas)
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center glass-card rounded-2xl text-xs text-slate-400">
                  Nenhuma rotina de mobilidade neste filtro. Marque suas preferidas com ★ para acesso rápido.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
