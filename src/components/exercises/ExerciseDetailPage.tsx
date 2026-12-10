import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise, MovementPattern } from '../../types';
import { MUSCLE_LABELS, EXERCISES_DATABASE } from '../../data/exercisesData';
import { ExerciseMedia } from '../visuals/figure/ExerciseMedia';
import { getFavoriteExerciseIds, toggleFavoriteExercise } from '../../utils/storage';
import { contextLabel, substituteContextsFor, type SubstituteContext } from '../../utils/exerciseSubstitutes';
import { resolveDemonstration } from '../../utils/exerciseDemo';

interface ExerciseDetailPageProps {
  exercise: Exercise;
  onBack: () => void;
  onOpenExercise: (id: string) => void;
  onStartExercise: (exercise: Exercise) => void;
  onOpenBiomechanics: (exercise: Exercise) => void;
  onOpenCompare: (exerciseId: string) => void;
  onSeeAllSubstitutes: (context: string) => void;
}

const PATTERN_LABELS: Record<MovementPattern, string> = {
  'empurrar-horizontal': 'Empurrar horizontal',
  'empurrar-vertical': 'Empurrar vertical',
  mergulhos: 'Mergulhos',
  'puxar-vertical': 'Puxar vertical',
  'puxar-horizontal': 'Puxar horizontal',
  'core-anterior': 'Core anterior',
  'core-lateral': 'Core lateral',
  'costas-baixa': 'Costas baixa',
  'agachamento-pernas': 'Agachamento e pernas',
  skills: 'Habilidades',
  aquecimento: 'Aquecimento',
  alongamento: 'Alongamento',
};

const JOINT_KEYS = ['punho', 'ombro', 'cotovelo', 'joelho', 'lombar', 'tornozelo', 'quadril'];

function pressableClass(active = false): string {
  return `min-h-11 min-w-11 rounded-xl border px-3 text-[13px] font-semibold transition active:scale-[0.99] ${
    active
      ? 'border-[var(--cf-accent)] bg-[var(--cf-accent)]/15 text-[var(--cf-text)]'
      : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-muted)] hover:text-[var(--cf-text)]'
  }`;
}

function blockClass(): string {
  return 'rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-3';
}

export const ExerciseDetailPage = ({
  exercise,
  onBack,
  onOpenExercise,
  onStartExercise,
  onOpenBiomechanics,
  onOpenCompare,
  onSeeAllSubstitutes,
}: ExerciseDetailPageProps) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(() => getFavoriteExerciseIds().includes(exercise.id));
  const [context, setContext] = useState<SubstituteContext | null>(null);

  const all = EXERCISES_DATABASE;
  const demo = useMemo(() => resolveDemonstration(exercise, all), [exercise, all]);
  const contexts = useMemo(() => substituteContextsFor(exercise, all), [exercise, all]);
  const activeContext = context && contexts.some(item => item.context === context) ? context : contexts[0]?.context ?? null;
  const activeMatches = contexts.find(item => item.context === activeContext)?.matches ?? [];
  const reduceMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const joints = useMemo(() => {
    const keys = Object.keys(exercise.adaptacoes ?? {}).filter(key => JOINT_KEYS.includes(key));
    return keys.length > 0 ? keys : JOINT_KEYS.filter(key => exercise.primaryMuscles.includes(key as never) || exercise.secondaryMuscles.includes(key as never));
  }, [exercise]);

  const caution = exercise.safetyCautions?.[0] ?? null;
  const extraCautions = exercise.safetyCautions?.slice(1) ?? [];
  const steps = exercise.executionSteps ?? [];
  const mistakes = exercise.commonMistakes ?? [];
  const reviewed = Boolean(exercise.reviewedBy && !/pendente|não verificado|nao verificado/i.test(`${exercise.reviewedBy.name} ${exercise.reviewedBy.reviewDate}`));

  useEffect(() => {
    titleRef.current?.focus();
  }, [exercise.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (menuOpen) { setMenuOpen(false); return; }
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, onBack]);

  const canonicalUrl = `${window.location.origin}/exercicios/${encodeURIComponent(exercise.id)}`;
  const share = async () => {
    setMenuOpen(false);
    try {
      if (navigator.share) {
        await navigator.share({ title: `${exercise.name} · CalisteFlow`, url: canonicalUrl });
        setShareStatus('Link copiado');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(canonicalUrl);
        setShareStatus('Link copiado');
      } else {
        throw new Error('clipboard indisponível');
      }
    } catch {
      setShareStatus('Não foi possível copiar.');
    }
  };

  const toggleFavorite = () => {
    setFavorite(toggleFavoriteExercise(exercise.id).includes(exercise.id));
  };

  const chips = [
    { label: 'Séries', value: String(exercise.defaultSets || '—') },
    { label: exercise.type === 'isometric' ? 'Tempo' : 'Reps', value: exercise.type === 'isometric' ? `${exercise.defaultHoldSeconds ?? '—'} s` : String(exercise.defaultReps ?? '—') },
    { label: 'Descanso', value: `${exercise.defaultRestSeconds ?? '—'} s` },
  ];

  return (
    <div className="cf-detail-page pb-24" data-view="exercise-detail">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-[var(--cf-border)] bg-[var(--cf-bg)]/95 px-3 py-2 backdrop-blur">
        <button type="button" onClick={onBack} className="min-h-11 min-w-11 flex items-center justify-center rounded-xl border border-[var(--cf-border)]" aria-label="Voltar para a biblioteca">
          <span aria-hidden="true">←</span>
        </button>
        <h1 ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 text-[18px] font-bold leading-tight text-[var(--cf-text)] outline-none">
          {exercise.name}
        </h1>
        <button type="button" onClick={toggleFavorite} aria-pressed={favorite} aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} className="min-h-11 min-w-11 flex items-center justify-center rounded-xl border border-[var(--cf-border)]">
          <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
        </button>
        <div className="relative" ref={menuRef}>
          <button type="button" onClick={() => setMenuOpen(v => !v)} aria-expanded={menuOpen} aria-label="Mais opções" className="min-h-11 min-w-11 flex items-center justify-center rounded-xl border border-[var(--cf-border)]">
            <span aria-hidden="true">⋯</span>
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-12 z-40 w-52 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-1 shadow-xl">
              <button type="button" role="menuitem" onClick={share} className="min-h-11 w-full rounded-lg px-3 text-left text-[13px] text-[var(--cf-text)]">Compartilhar</button>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onOpenCompare(exercise.id); }} className="min-h-11 w-full rounded-lg px-3 text-left text-[13px] text-[var(--cf-text)]">Comparar variações</button>
            </div>
          )}
        </div>
      </header>

      {shareStatus && (
        <p role="status" className="mx-3 mt-2 rounded-lg border border-[var(--cf-border)] px-3 py-2 text-[12px] text-[var(--cf-muted)]">{shareStatus}</p>
      )}

      <div className="mx-auto w-full max-w-[760px] px-3 pt-3 space-y-3">
        <div data-preexisting-media className="overflow-hidden rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)]">
          <ExerciseMedia exercise={demo.mediaExercise} mode="detail" autoPlay={!reduceMotion} isPaused={reduceMotion} className="h-[200px] w-full" />
        </div>

        {demo.inheritedFrom && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--cf-muted)]">
            <span>Demonstração do movimento base: {demo.inheritedFrom.name}</span>
            <button type="button" onClick={() => onOpenExercise(demo.inheritedFrom!.id)} className={pressableClass()}>
              Ver movimento base
            </button>
          </div>
        )}
        {!demo.hasSpecific && (
          <p className="text-[12px] text-[var(--cf-muted)]">Sem demonstração específica. Sem animação; veja os passos.</p>
        )}

        <div className="cf-detail-chips grid grid-cols-3 gap-2" aria-label="Prescrição padrão">
          {chips.map(chip => (
            <div key={chip.label} className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2 py-2 text-center">
              <span className="block text-[10px] uppercase tracking-wide text-[var(--cf-muted)]">{chip.label}</span>
              <span className="text-[14px] font-bold text-[var(--cf-text)]">{chip.value}</span>
            </div>
          ))}
        </div>

        <button type="button" onClick={() => onStartExercise(exercise)} className="min-h-11 w-full rounded-[13px] bg-[var(--cf-accent)] px-4 font-bold text-[var(--cf-accent-ink)]">
          Iniciar exercício
        </button>

        <section className={blockClass()} aria-labelledby="detail-how">
          <h2 id="detail-how" className="text-[14px] font-bold text-[var(--cf-text)]">Como executar</h2>
          {steps.length === 0 ? (
            <p className="text-[12px] text-[var(--cf-muted)]">Passos ainda não cadastrados.</p>
          ) : (
            <>
              <ol className="list-decimal space-y-2 pl-5 text-[13px] text-[var(--cf-text)]">
                {steps.slice(0, 2).map(step => (
                  <li key={step.step}><span className="font-semibold">{step.title}:</span> {step.description}</li>
                ))}
              </ol>
              {steps.length > 2 && (
                <details>
                  <summary className={`${pressableClass()} inline-flex items-center`}>Ver os {steps.length} passos</summary>
                  <ol className="mt-2 list-decimal space-y-2 pl-5 text-[13px] text-[var(--cf-text)]">
                    {steps.slice(2).map(step => (
                      <li key={step.step}><span className="font-semibold">{step.title}:</span> {step.description}</li>
                    ))}
                  </ol>
                </details>
              )}
            </>
          )}
        </section>

        <section className={blockClass()} aria-labelledby="detail-bio">
          <h2 id="detail-bio" className="text-[14px] font-bold text-[var(--cf-text)]">Leitura biomecânica</h2>
          <dl className="cf-bio-grid grid grid-cols-[88px_1fr] gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-[var(--cf-muted)]">Padrão</dt>
            <dd className="text-[var(--cf-text)]">{exercise.padrao ? PATTERN_LABELS[exercise.padrao] : 'não informado'}</dd>
            <dt className="text-[var(--cf-muted)]">Articulações</dt>
            <dd className="flex flex-wrap gap-1">
              {joints.length === 0 ? <span>não informadas</span> : joints.map(joint => (
                <button key={joint} type="button" onClick={() => setContext(joint as SubstituteContext)} className="min-h-11 rounded-lg border border-[var(--cf-border)] px-2 text-[12px] text-[var(--cf-text)]">
                  {contextLabel(joint)}
                </button>
              ))}
            </dd>
            <dt className="text-[var(--cf-muted)]">Atenção</dt>
            <dd className="text-[var(--cf-text)]">{caution ?? 'sem cautela registrada'}</dd>
          </dl>
          {extraCautions.length > 0 && (
            <details>
              <summary className={`${pressableClass()} inline-flex items-center`}>Ver detalhes</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-[var(--cf-muted)]">{extraCautions.map(item => <li key={item}>{item}</li>)}</ul>
            </details>
          )}
          <button type="button" onClick={() => onOpenBiomechanics(exercise)} className={pressableClass()}>Entender o movimento</button>
        </section>

        <section className={blockClass()} aria-labelledby="detail-substitutes">
          <h2 id="detail-substitutes" className="text-[14px] font-bold text-[var(--cf-text)]">Se não puder fazer</h2>
          {contexts.length === 0 ? (
            <p className="text-[12px] text-[var(--cf-muted)]">Sem substituto registrado para este exercício. Ajuste a amplitude ou o descanso, e pare se sentir dor.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {contexts.slice(0, 3).map(option => (
                  <button key={option.context} type="button" onClick={() => setContext(option.context)} aria-pressed={activeContext === option.context} data-context={option.context} className={pressableClass(activeContext === option.context)}>
                    {contextLabel(option.context)}
                  </button>
                ))}
              </div>
              {activeContext && (
                <div className="space-y-2">
                  {activeMatches.length === 0 ? (
                    <p className="text-[12px] text-[var(--cf-muted)]">Sem substituto registrado para {contextLabel(activeContext).toLowerCase()}. Ajuste a amplitude ou o descanso, e pare se sentir dor.</p>
                  ) : (
                    <ul className="space-y-2">
                      {activeMatches.map(match => (
                        <li key={match.exercise.id}>
                          <button type="button" onClick={() => onOpenExercise(match.exercise.id)} data-substitute-id={match.exercise.id} className="min-h-11 w-full rounded-xl border border-[var(--cf-border)] px-3 py-2 text-left">
                            <span className="block text-[13px] font-semibold text-[var(--cf-text)]">{match.exercise.name}</span>
                            <span className="block text-[12px] text-[var(--cf-muted)]">{match.reason} · {match.difficultyDelta}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" onClick={() => onSeeAllSubstitutes(activeContext)} className={pressableClass()}>Ver todos na biblioteca</button>
                </div>
              )}
            </>
          )}
        </section>

        <section className={blockClass()} aria-labelledby="detail-muscles">
          <h2 id="detail-muscles" className="text-[14px] font-bold text-[var(--cf-text)]">Músculos</h2>
          <p className="text-[13px] text-[var(--cf-text)]">
            {exercise.primaryMuscles.length > 0 ? exercise.primaryMuscles.map(m => MUSCLE_LABELS[m] ?? m).join(' · ') : 'Músculos não informados.'}
          </p>
          {exercise.secondaryMuscles.length > 0 && (
            <p className="text-[12px] text-[var(--cf-muted)]">Secundários: {exercise.secondaryMuscles.map(m => MUSCLE_LABELS[m] ?? m).join(' · ')}</p>
          )}
        </section>

        <section className={blockClass()} aria-labelledby="detail-more">
          <h2 id="detail-more" className="text-[14px] font-bold text-[var(--cf-text)]">Ver mais</h2>

          <details>
            <summary className={`${pressableClass()} inline-flex items-center`}>Erros comuns</summary>
            {mistakes.length === 0 ? <p className="mt-2 text-[12px] text-[var(--cf-muted)]">Sem erros cadastrados.</p> : (
              <ul className="mt-2 space-y-2 text-[12px] text-[var(--cf-text)]">
                {mistakes.slice(0, 3).map(item => <li key={item.mistake}><b>{item.mistake}:</b> {item.correction}</li>)}
                {mistakes.slice(3).map(item => <li key={item.mistake}><b>{item.mistake}:</b> {item.correction}</li>)}
              </ul>
            )}
          </details>

          <details>
            <summary className={`${pressableClass()} inline-flex items-center`}>Respiração</summary>
            <p className="mt-2 text-[12px] text-[var(--cf-text)]">{exercise.breathingTip || 'Sem orientação de respiração cadastrada.'}</p>
          </details>

          <details>
            <summary className={`${pressableClass()} inline-flex items-center`}>Segurança</summary>
            {exercise.safetyCautions?.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-[var(--cf-text)]">{exercise.safetyCautions.map(item => <li key={item}>{item}</li>)}</ul>
            ) : <p className="mt-2 text-[12px] text-[var(--cf-muted)]">Sem cautela registrada.</p>}
          </details>

          {[
            { key: 'variacoes', label: 'Variações', ids: exercise.variacoes ?? [] },
            { key: 'progressoes', label: 'Progressões', ids: exercise.progressoes ?? [] },
            { key: 'regressoes', label: 'Regressões', ids: exercise.regressoes ?? [] },
          ].filter(group => group.ids.length > 0).map(group => (
            <details key={group.key}>
              <summary className={`${pressableClass()} inline-flex items-center`}>{group.label}</summary>
              <ul className="mt-2 space-y-1">
                {group.ids.map(id => {
                  const item = all.find(ex => ex.id === id);
                  return item ? (
                    <li key={id}><button type="button" onClick={() => onOpenExercise(id)} className="min-h-11 w-full text-left text-[12px] text-[var(--cf-text)]">{item.name}</button></li>
                  ) : null;
                })}
              </ul>
            </details>
          ))}

          <details>
            <summary className={`${pressableClass()} inline-flex items-center`}>Revisão</summary>
            <p className="mt-2 text-[12px] text-[var(--cf-text)]">
              {reviewed ? `Revisado por ${exercise.reviewedBy?.name} em ${exercise.reviewedBy?.reviewDate}.` : 'Sem revisão profissional verificada.'}
            </p>
          </details>
        </section>
      </div>
    </div>
  );
};