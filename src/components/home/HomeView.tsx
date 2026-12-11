import React, { useEffect, useMemo, useState } from 'react';
import type { Routine, WorkoutStats, WeeklyPlan, WorkoutSession, MuscleGroup } from '../../types';
import { convertDayPlanToRoutine } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { getActiveProgram } from '../../utils/gamificationStorage';
import { STRUCTURED_PROGRAMS } from '../../data/programsData';
import { getExerciseById } from '../../data/exercisesData';
import { computeConsistency } from '../../utils/physiqueAttributes';
import { getAppSettings, saveAppSettings } from '../../utils/appSettings';
import { getWellnessLogs } from '../../utils/healthStorage';
import { assessOverload } from '../../utils/recoveryEngine';
import { preventiveMobilityForExercises } from '../../utils/preventiveMobility';
import type { MobilityRegionId } from '../../data/mobilityRoutinesData';
import { MuscleMap } from '../visuals/MuscleMap';
import { MUSCLE_ANATOMY_INFO } from '../visuals/figure/muscleAnatomyData';
import {
  Play,
  CalendarDays,
  Layers,
  BookOpen,
  PersonStanding,
  ChevronRight,
  Lightbulb,
  Moon,
} from 'lucide-react';

interface HomeViewProps {
  stats: WorkoutStats;
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  routines: Routine[];
  onStartRoutine: (routine: Routine) => void;
  onNavigateTo: (tab: 'routines' | 'planner' | 'exercises' | 'history') => void;
  onOpenPrograms: () => void;
  onOpenMobility: (region?: MobilityRegionId | 'todas', tab?: 'mobilidade' | 'preparacao' | 'postura') => void;
  onOpenPhysique: () => void;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const BACK_MUSCLES: MuscleGroup[] = ['costas', 'biceps', 'lombar', 'posteriores', 'panturrilhas', 'triceps'];
const FRONT_MUSCLES: MuscleGroup[] = ['peito', 'quadriceps', 'abdomen'];

const MUSCLE_SHORT: Record<MuscleGroup, string> = {
  peito: 'Peito',
  costas: 'Costas',
  ombros: 'Ombros',
  triceps: 'Tríceps',
  biceps: 'Bíceps',
  abdomen: 'Core',
  lombar: 'Lombar',
  quadriceps: 'Quadríceps',
  posteriores: 'Posteriores',
  gluteos: 'Glúteos',
  panturrilhas: 'Panturrilhas',
  antebraco: 'Antebraço',
};

function todayLabel(): string {
  return `Hoje, ${WEEKDAYS[new Date().getDay()]}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const TIP_REPEAT_DAYS = 7;
const TIP_REPEAT_MS = TIP_REPEAT_DAYS * 86400000;
type TipEntry = { muscle: string; tip?: string; at: number };

/** Dicas ainda dentro da janela de 7 dias, descartando lixo e datas futuras. */
function recentTips(entries: TipEntry[], now: number): TipEntry[] {
  return entries.filter(e => Number.isFinite(e.at) && e.at > now - TIP_REPEAT_MS && e.at <= now);
}

/**
 * Dica do dia real: biblioteca do app + músculo primário com impressão mais antiga.
 * O que não se repete em 7 dias é a DICA (frase) já mostrada, não o músculo:
 * quem treina o mesmo grupo em dias seguidos continua recebendo orientação.
 */
function buildDailyTip(
  history: WorkoutSession[],
  todayMuscles: MuscleGroup[],
  shown: TipEntry[],
  now: number
): { muscle: MuscleGroup; tip: string } | null {
  if (history.length < 3) return null;

  // Uma dica por dia: voltar à home repete a mesma frase e não consome o estoque.
  const today = dayKey(new Date(now));
  const todayTip = shown.find(e => e.tip && Number.isFinite(e.at) && dayKey(new Date(e.at)) === today);
  if (todayTip?.tip) return { muscle: todayTip.muscle as MuscleGroup, tip: todayTip.tip };

  if (todayMuscles.length === 0) return null;

  const usedTexts = new Set(recentTips(shown, now).map(e => e.tip).filter(Boolean) as string[]);

  const lastSeen = new Map<MuscleGroup, number>();
  history.forEach(s => {
    const t = new Date(s.endTime || s.startTime).getTime();
    if (!Number.isFinite(t)) return;
    (s.musclesWorked || []).forEach(m => {
      const prev = lastSeen.get(m);
      if (prev === undefined || t > prev) lastSeen.set(m, t);
    });
  });

  const ranked = [...todayMuscles].sort((a, b) => (lastSeen.get(a) ?? 0) - (lastSeen.get(b) ?? 0));
  for (const muscle of ranked) {
    const tip = MUSCLE_ANATOMY_INFO[muscle]?.calisthenicsTip;
    if (tip && !usedTexts.has(tip)) return { muscle, tip };
  }
  return null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  stats,
  history,
  weeklyPlan,
  routines,
  onStartRoutine,
  onNavigateTo,
  onOpenPrograms,
  onOpenMobility,
  onOpenPhysique,
}) => {
  const [dismissedNotice, setDismissedNotice] = useState(false);
  const [dismissedPrep, setDismissedPrep] = useState(false);
  const [dismissedOverload, setDismissedOverload] = useState(false);
  const [wellnessLogs, setWellnessLogs] = useState<import('../../types').WellnessLog[]>([]);

  useEffect(() => {
    let alive = true;
    getWellnessLogs().then(logs => { if (alive) setWellnessLogs(logs); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const todayDayNum = new Date().getDay();
  const todayPlan = weeklyPlan.days.find(d => d.dayOfWeek === todayDayNum);
  const hasTodayWorkout = Boolean(todayPlan?.isActive && todayPlan.blocks.length > 0);
  const isFirstAccess = history.length === 0;

  const activeProgram = getActiveProgram();
  const activeProgramInfo = activeProgram
    ? STRUCTURED_PROGRAMS.find(p => p.id === activeProgram.programId) || null
    : null;

  const totalSets = todayPlan
    ? todayPlan.blocks.reduce((sum, b) => sum + b.exercises.reduce((s, e) => s + e.sets, 0), 0)
    : 0;
  const minutes = todayPlan?.targetDurationMinutes ?? 0;

  const todayExercises = useMemo(() => (todayPlan?.blocks ?? [])
    .flatMap(block => block.exercises)
    .map(item => getExerciseById(item.exerciseId))
    .filter((exercise): exercise is NonNullable<typeof exercise> => Boolean(exercise)), [todayPlan]);

  const preventive = useMemo(() => preventiveMobilityForExercises(todayExercises), [todayExercises]);
  const overload = useMemo(() => assessOverload(history, wellnessLogs), [history, wellnessLogs]);

  const mobilityRegion = (region: string | undefined): MobilityRegionId | 'todas' => {
    const valid: MobilityRegionId[] = ['cervical', 'ombros', 'punhos', 'toracica', 'quadril', 'joelhos', 'tornozelos'];
    return region && (valid as string[]).includes(region) ? region as MobilityRegionId : 'todas';
  };
  const firstPrep = preventive.routines[0]?.routine ?? null;

  const muscles = (() => {
    const set = new Set<MuscleGroup>();
    // Só o trabalho principal define os músculos do card: aquecimento e volta à calma
    // trazem ombros/antebraço de outros grupos e contaminavam a ilustração (ex.: dia de pernas).
    const mainBlocks = (todayPlan?.blocks ?? []).filter(b => b.type === 'main');
    const source = mainBlocks.length > 0 ? mainBlocks : (todayPlan?.blocks ?? []);
    source.forEach(b =>
      b.exercises.forEach(e => {
        const ex = getExerciseById(e.exerciseId);
        ex?.primaryMuscles.forEach(m => set.add(m));
      })
    );
    const collected = Array.from(set);
    // Mantém o que o dia declara e os exercícios realmente tocam; sem isso, um exercício
    // acessório de outro grupo aparecia antes do músculo que nomeia o treino.
    const declared = (todayPlan?.focuses ?? []).filter((f): f is MuscleGroup =>
      collected.includes(f as MuscleGroup)
    );
    return (declared.length > 0 ? declared : collected).slice(0, 8);
  })();

  const illustrationSide: 'front' | 'back' =
    muscles.some(m => BACK_MUSCLES.includes(m)) && !muscles.some(m => FRONT_MUSCLES.includes(m))
      ? 'back'
      : 'front';

  const nextActiveDay = (() => {
    for (let i = 1; i <= 7; i++) {
      const d = weeklyPlan.days.find(dd => dd.dayOfWeek === (todayDayNum + i) % 7);
      if (d?.isActive && d.blocks.length > 0) return d;
    }
    return null;
  })();

  const yesterdayWasActive = (() => {
    const y = new Date(Date.now() - 86400000);
    const plan = weeklyPlan.days.find(d => d.dayOfWeek === y.getDay());
    return Boolean(plan?.isActive && plan.blocks.length > 0);
  })();
  const trainedYesterday = history.some(s => dayKey(new Date(s.endTime || s.startTime)) === dayKey(new Date(Date.now() - 86400000)));
  const showYesterdayNotice = yesterdayWasActive && !trainedYesterday && history.length > 0 && !dismissedNotice;

  const startToday = () => {
    soundManager.triggerHaptic([50]);
    if (todayPlan && hasTodayWorkout) {
      onStartRoutine(convertDayPlanToRoutine(todayPlan));
    } else if (routines.length > 0) {
      onStartRoutine(routines[0]);
    } else {
      onNavigateTo('routines');
    }
  };

  const consistency = computeConsistency(history, weeklyPlan, stats.currentStreakDays);
  const tip = buildDailyTip(history, muscles, getAppSettings().tipHistory ?? [], Date.now());

  // Registra a dica exibida em appSettings.tipHistory (campo dentro do objeto já persistido, sem chave nova).
  // Espera 1,2 s: durante a montagem o plano pode chegar em duas etapas e só a dica final é a que o usuário vê.
  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      const settings = getAppSettings();
      const entries = recentTips(settings.tipHistory ?? [], now);
      const today = dayKey(new Date(now));
      if (entries.some(e => Number.isFinite(e.at) && dayKey(new Date(e.at)) === today)) return;
      if (entries.some(e => e.tip === tip.tip)) return;
      saveAppSettings({ ...settings, tipHistory: [...entries, { muscle: tip.muscle, tip: tip.tip, at: now }] });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [tip?.tip]);

  const [titleLead, titleAccent] = isFirstAccess
    ? ['Comece por um programa', '']
    : hasTodayWorkout
      ? ['Vamos', 'treinar?']
      : ['Dia de', 'descanso'];

  return (
    <section data-view="home" className="cf-body">
      <div data-block="saudacao">
        <p className="cf-display flex items-center gap-1.5 text-[12px] uppercase tracking-[0.1em] text-[var(--cf-muted)] font-semibold">
          <span aria-hidden="true" className="w-[5px] h-[5px] rounded-full bg-[var(--cf-accent)]" />
          {todayLabel()}
        </p>
        <h1 className="cf-display text-[27px] leading-[1.12] font-bold tracking-tight text-[var(--cf-text)] mt-0.5 mb-3">
          {titleLead}{titleAccent ? <>{' '}<span className="text-[var(--cf-accent)] underline decoration-[var(--cf-accent)]/45 decoration-2 underline-offset-4">{titleAccent}</span></> : null}
        </h1>
      </div>

      {/* Card do treino de hoje: elemento principal */}
      <div data-block="treino" className="relative overflow-hidden rounded-[22px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-3 h-[167px] flex flex-col">
        <div className="grid grid-cols-[1fr_64px] gap-3 items-start flex-1">
          <div className="min-w-0">
            <p className="cf-display text-[12px] uppercase tracking-[0.09em] font-bold text-[var(--cf-accent)] mb-1">
              {isFirstAccess
                ? 'Primeiro passo'
                : !hasTodayWorkout
                  ? 'Hoje é descanso'
                  : activeProgramInfo
                    ? `Programa ativo · Semana ${activeProgram?.currentWeek ?? 1}`
                    : 'Treino de hoje'}
            </p>
            <h2 className="cf-display text-[21px] leading-[1.12] font-bold text-[var(--cf-text)] mb-1 line-clamp-2">
              {isFirstAccess
                ? 'Escolha um programa'
                : hasTodayWorkout
                  ? todayPlan?.name
                  : nextActiveDay
                    ? `Próximo: ${nextActiveDay.shortName}, ${nextActiveDay.name.replace(/\s*\(.*/, '')}`
                    : 'Sem treino planejado'}
            </h2>
            <p className="text-[13px] text-[var(--cf-muted)] mb-1">
              {isFirstAccess
                ? 'Planos guiados, semana a semana'
                : hasTodayWorkout
                  ? `${minutes ? `${minutes} min` : '—'} · ${totalSets ? `${totalSets} séries` : '—'}`
                  : 'Recuperar também faz parte do plano'}
            </p>
            {hasTodayWorkout && muscles.length > 0 && (
              <p className="text-[12px] text-[var(--cf-muted)] capitalize">
                {muscles.slice(0, 3).map(m => MUSCLE_SHORT[m]).join(' · ')}
              </p>
            )}
          </div>

          {hasTodayWorkout && muscles.length > 0 && (
            <div className="shrink-0 w-16 h-[84px] overflow-hidden" aria-hidden="true">
              <MuscleMap primaryMuscles={muscles} compact side={illustrationSide} />
            </div>
          )}
        </div>

        {isFirstAccess ? (
          <button
            type="button"
            onClick={onOpenPrograms}
            className="w-full min-h-[46px] rounded-[13px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[14px] font-bold flex items-center justify-center gap-2 active:scale-[0.99] mt-2"
          >
            Ver programas
          </button>
        ) : hasTodayWorkout ? (
          <button
            type="button"
            onClick={startToday}
            className="w-full min-h-[46px] rounded-[13px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[14px] font-bold flex items-center justify-center gap-2 active:scale-[0.99] mt-2"
          >
            <Play className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
            Começar treino
          </button>
        ) : (
          <button
            type="button"
            onClick={startToday}
            className="w-full min-h-[46px] rounded-[13px] border border-[var(--cf-green-line)] text-[var(--cf-accent)] cf-display text-[13px] font-bold flex items-center justify-center active:scale-[0.99] mt-2"
          >
            Treinar mesmo assim
          </button>
        )}
      </div>

      {hasTodayWorkout && preventive.routines.length > 0 && !dismissedPrep && (
        <div data-f5="prep" className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-3">
          <p className="cf-display text-[12px] uppercase tracking-[0.08em] font-bold text-[var(--cf-accent)] mb-1">Preparação sugerida</p>
          <ul className="space-y-1 mb-2">
            {preventive.routines.slice(0, 2).map(item => (
              <li key={item.routine.id} className="flex items-baseline justify-between gap-2 text-[13px] text-[var(--cf-text)]">
                <span className="truncate">{item.routine.title}</span>
                <span className="cf-mono text-[12px] text-[var(--cf-muted)] shrink-0">{item.routine.durationMinutes} min</span>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" onClick={() => firstPrep && onOpenMobility(mobilityRegion(firstPrep.region), 'preparacao')}
              className="flex-1 min-h-11 rounded-[11px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[13px] font-bold">
              Fazer agora
            </button>
            {preventive.routines.length > 2 && (
              <button type="button" onClick={() => onOpenMobility('todas', 'preparacao')}
                className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-text)]">
                Ver todas
              </button>
            )}
            <button type="button" onClick={() => setDismissedPrep(true)}
              className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-muted)]">
              Pular
            </button>
          </div>
        </div>
      )}

      {overload.deloadSuggested && !dismissedOverload && (
        <div data-f5="overload" className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-3">
          <p className="cf-display text-[13px] font-bold text-[var(--cf-text)]">Muita carga nesta semana.</p>
          <p className="text-[12px] text-[var(--cf-muted)] mt-0.5">Sugestão: preparação e um dia mais leve. Nada muda no plano sem você.</p>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={() => onOpenMobility('todas', 'preparacao')}
              className="flex-1 min-h-11 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-accent)]">
              Ver sugestão
            </button>
            <button type="button" onClick={() => setDismissedOverload(true)}
              className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[13px] font-semibold text-[var(--cf-muted)]">
              Manter
            </button>
          </div>
        </div>
      )}

      {showYesterdayNotice && (
        <div className="flex items-center gap-2 mb-3 px-1">
          <p className="text-[12px] text-[var(--cf-muted)] flex-1">O treino de ontem não foi registrado.</p>
          <button
            type="button"
            onClick={() => setDismissedNotice(true)}
            className="min-h-11 px-2 text-[12px] font-semibold text-[var(--cf-accent)]"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Dica do dia: só existe no DOM a partir de 3 sessões */}
      {history.length >= 3 && (
        <div data-block="dica" className="flex items-center gap-2.5 min-h-[57px] px-3.5 mb-3 rounded-[14px] border border-[var(--cf-border)] bg-[var(--cf-surface)]">
          {tip ? (
            <Lightbulb className="w-[18px] h-[18px] shrink-0 text-[var(--cf-accent)]" aria-hidden="true" />
          ) : (
            <Moon className="w-[18px] h-[18px] shrink-0 text-[var(--cf-muted)]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="cf-display text-[12px] uppercase tracking-[0.08em] font-bold text-[var(--cf-muted)]">
              Dica do dia
            </p>
            <p className="text-[13px] leading-snug text-[var(--cf-text)] truncate" title={tip?.tip}>
              {tip ? tip.tip : 'Sem dica nova hoje. Volta no próximo treino.'}
            </p>
          </div>
        </div>
      )}

      {/* Atalhos: verde só na interação */}
      <nav data-block="atalhos" className="grid grid-cols-4 gap-2 mb-3" aria-label="Atalhos da Home">
        {[
          { label: 'Semana', Icon: CalendarDays, onClick: () => onNavigateTo('planner') },
          { label: 'Programas', Icon: Layers, onClick: onOpenPrograms },
          { label: 'Biblioteca', Icon: BookOpen, onClick: () => onNavigateTo('exercises') },
          { label: 'Mobilidade', Icon: PersonStanding, onClick: () => onOpenMobility('todas', 'mobilidade') },
        ].map(({ label, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              soundManager.triggerHaptic([20]);
              onClick();
            }}
            className="group min-h-[52px] rounded-[13px] bg-[var(--cf-surface)] text-[var(--cf-text)] flex flex-col items-center justify-center gap-1 px-1 py-1.5 active:bg-[var(--cf-green-bg)] active:scale-[0.98] hover:bg-[var(--cf-surface-2)]"
          >
            <Icon className="w-5 h-5 text-[var(--cf-muted)] group-hover:text-[var(--cf-accent)] group-active:text-[var(--cf-accent)]" aria-hidden="true" />
            <span className="cf-display text-[12px] font-semibold leading-none">{label}</span>
          </button>
        ))}
      </nav>

      {/* Faixa compacta do físico: só Consistência tem número real */}
      <button
        type="button"
        data-block="fisico"
        onClick={onOpenPhysique}
        className="w-full min-h-[52px] flex items-center gap-2.5 px-3.5 rounded-[14px] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-left active:scale-[0.99]"
      >
        <span className="w-2 h-2 rounded-full bg-[var(--cf-accent)] shrink-0" aria-hidden="true" />
        <span className="text-[12px] text-[var(--cf-muted)] truncate">
          {consistency.valor === null
            ? 'Atributos pendentes'
            : `Consistência ${Math.round(consistency.valor)} · 4 pendentes`}
        </span>
        <span className="text-[12px] font-bold text-[var(--cf-accent)] ml-auto shrink-0">Ver</span>
        <ChevronRight className="w-4 h-4 text-[var(--cf-muted)] shrink-0" aria-hidden="true" />
      </button>

      <p className="text-[11px] text-[var(--cf-muted)] mt-3 px-1">
        Estimativa a partir dos seus registros no app. Nada é enviado para servidor.
      </p>
    </section>
  );
};