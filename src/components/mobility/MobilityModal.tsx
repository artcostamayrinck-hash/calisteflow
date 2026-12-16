import React, { useState, useEffect, useRef } from 'react';
import type { MobilityRoutine, MobilityRegionId } from '../../data/mobilityRoutinesData';
import {
  MOBILITY_ROUTINES,
  MOBILITY_REGION_LABELS,
  POSTURE_BIOMECHANICS_GUIDE,
} from '../../data/mobilityRoutinesData';
import { getFavoriteMobilityIds, toggleFavoriteMobility } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useFocusTrap } from '../../utils/useFocusTrap';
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobility-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-3xl max-h-[min(92dvh,calc(100dvh-2rem))] bg-[var(--cf-bg)] text-[var(--cf-text)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)] flex flex-col overflow-hidden outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-[var(--cf-border)] flex items-center justify-between gap-3 bg-[var(--cf-surface)] shrink-0">
          <div>
            <span className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--cf-accent)] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Mobilidade, Preparação Articular & Postura
            </span>
            <h2 id="mobility-modal-title" className="text-[1rem] sm:text-[1.25rem] font-bold text-[var(--cf-text)] mt-0.5">
              {activeRoutine ? activeRoutine.title : 'Cuidado Articular & Amplitude (3–5 min)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mobilidade"
            className="min-w-11 min-h-11 rounded-full bg-[var(--cf-surface-2)] hover:bg-[var(--cf-track)] text-[var(--cf-muted)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeRoutine && activeStep ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--cf-accent)]">
                Etapa {stepIdx + 1} de {activeRoutine.steps.length} • {activeRoutine.regionLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveRoutine(null);
                  setRunning(false);
                }}
                className="text-xs font-bold text-[var(--cf-muted)] hover:text-[var(--cf-text)] min-h-11 px-2"
              >
                Voltar à lista
              </button>
            </div>

            {/* Passo ilustrado apenas com o texto do roteiro pessoal. */}

            <div className="p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] border border-[var(--cf-border)] space-y-2 text-center">
              <h3 className="text-[1rem] font-bold text-[var(--cf-text)]">{activeStep.title}</h3>
              <p className="text-xs text-[var(--cf-muted)] leading-relaxed">{activeStep.cue}</p>
              <div className="cf-mono text-[3rem] leading-none font-bold text-[var(--cf-accent)] tabular-nums pt-2">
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
                className="px-4 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] hover:border-[var(--cf-green-line)] text-[var(--cf-text)] text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" /> Reiniciar
              </button>
              <button
                type="button"
                onClick={() => setRunning(v => !v)}
                className="px-6 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-xs flex items-center gap-1.5 min-h-[44px]"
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
                  className="px-4 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[var(--cf-accent)] text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
                >
                  <SkipForward className="w-4 h-4" /> Próxima Etapa
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 p-2.5 border-b border-[var(--cf-border)] bg-[var(--cf-surface)] overflow-x-auto cf-chip-row shrink-0">
              {([
                { id: 'mobilidade', label: 'Mobilidade (3–5 min)' },
                { id: 'preparacao', label: 'Preparação Pré-Treino' },
                { id: 'postura', label: 'Biomecânica Postural (7 Áreas)' },
              ] as const).map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-pressed={tab === item.id}
                  className={`px-3.5 rounded-[var(--cf-radius-md)] text-[0.75rem] font-semibold whitespace-nowrap transition min-h-11 inline-flex items-center border ${
                    tab === item.id
                      ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border-[var(--cf-green-line)]'
                      : 'text-[var(--cf-muted)] hover:text-[var(--cf-text)] bg-[var(--cf-surface-2)] border-[var(--cf-border)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'mobilidade' && (
              <div className="px-4 pt-2 flex items-center gap-1.5 overflow-x-auto cf-chip-row py-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setRegionFilter('todas')}
                  aria-pressed={regionFilter === 'todas'}
                  className={`px-3 rounded-[var(--cf-radius-md)] text-[0.75rem] font-semibold whitespace-nowrap min-h-11 inline-flex items-center border ${
                    regionFilter === 'todas' ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border-[var(--cf-green-line)]' : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border-[var(--cf-border)]'
                  }`}
                >
                  Todas as Regiões
                </button>
                <button
                  type="button"
                  onClick={() => setRegionFilter('favoritos')}
                  aria-pressed={regionFilter === 'favoritos'}
                  className={`px-3 rounded-[var(--cf-radius-md)] text-[0.75rem] font-semibold whitespace-nowrap min-h-11 inline-flex items-center border ${
                    regionFilter === 'favoritos' ? 'bg-[var(--cf-warn)] text-[var(--cf-accent-ink)] border-[var(--cf-warn)]' : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border-[var(--cf-border)]'
                  }`}
                >
                  ★ Favoritas ({favoriteIds.length})
                </button>
                {(Object.keys(MOBILITY_REGION_LABELS) as MobilityRegionId[]).map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegionFilter(r)}
                    aria-pressed={regionFilter === r}
                    className={`px-3 rounded-[var(--cf-radius-md)] text-[0.75rem] font-semibold whitespace-nowrap min-h-11 inline-flex items-center border ${
                      regionFilter === r ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border-[var(--cf-green-line)]' : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border-[var(--cf-border)]'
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
                  <div className="p-3.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] text-[0.75rem] text-[var(--cf-muted)] flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[var(--cf-accent)] shrink-0 mt-0.5" />
                    <span>
                      Conteúdo educativo para consciência corporal e qualidade de execução na calistenia. Não substitui avaliação clínica ou médica individual.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {POSTURE_BIOMECHANICS_GUIDE.map(item => (
                      <div key={item.id} className="rounded-[var(--cf-radius-lg)] p-4 bg-[var(--cf-surface)] border border-[var(--cf-border)] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-[var(--cf-accent)] flex items-center gap-1.5">
                            <Compass className="w-4 h-4" /> {item.region}
                          </h3>
                          {onInspectExercise && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectExercise(item.recommendedExerciseId);
                              }}
                              className="text-[0.75rem] font-bold text-[var(--cf-accent)] hover:underline min-h-11 px-1"
                            >
                              Ver prática
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-[var(--cf-text)] leading-relaxed">
                          <strong>Alinhamento: </strong>
                          {item.idealAlignment}
                        </p>
                        <p className="text-xs text-[var(--cf-muted)] leading-relaxed">
                          <strong>Evitar: </strong>
                          {item.commonCompensation}
                        </p>
                        <p className="text-[0.75rem] text-[var(--cf-muted)] leading-relaxed pt-1 border-t border-[var(--cf-border)]">
                          <strong className="text-[var(--cf-text)]">Dica prática: </strong>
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
                      <div key={routine.id} className="rounded-[var(--cf-radius-lg)] p-4 bg-[var(--cf-surface)] border border-[var(--cf-border)] flex flex-col justify-between space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-[var(--cf-radius-sm)] text-[0.75rem] font-semibold uppercase bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border border-[var(--cf-green-line)]">
                              {routine.regionLabel}
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-[0.75rem] font-mono text-[var(--cf-muted)] flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[var(--cf-accent)]" /> {routine.durationMinutes} min
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleFav(routine.id)}
                                aria-label={isFav ? 'Remover mobilidade dos favoritos' : 'Favoritar rotina de mobilidade'}
                                aria-pressed={isFav}
                                className={`min-w-11 min-h-11 flex items-center justify-center rounded-[var(--cf-radius-sm)] ${isFav ? 'text-[var(--cf-warn)] bg-[var(--cf-warn-bg)]' : 'text-[var(--cf-muted)] hover:text-[var(--cf-text)]'}`}
                              >
                                <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                              </button>
                            </div>
                          </div>
                          <h3 className="text-sm font-bold text-[var(--cf-text)]">{routine.title}</h3>
                          <p className="text-xs text-[var(--cf-muted)] leading-relaxed">{routine.subtitle}</p>
                          {routine.recommendedBefore && (
                            <p className="text-[0.75rem] text-[var(--cf-accent)] font-semibold">{routine.recommendedBefore}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => startRoutine(routine)}
                          className="w-full py-2.5 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] hover:bg-[var(--cf-accent-strong)] active:scale-[0.98] text-[var(--cf-accent-ink)] font-bold text-xs flex items-center justify-center gap-1.5 min-h-[44px]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Iniciar ({routine.steps.length} etapas)
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 flex flex-col items-center gap-2 text-center rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[0.8125rem] text-[var(--cf-muted)]">
                  <Compass className="w-6 h-6 text-[var(--cf-muted)]" aria-hidden="true" />
                  <p>Nenhuma rotina de mobilidade neste filtro. Marque suas preferidas com estrela para acesso rápido.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
