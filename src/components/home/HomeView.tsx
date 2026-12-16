import React, { useEffect, useMemo, useState } from 'react';
import type { Routine, WorkoutStats, WeeklyPlan, WorkoutSession, WellnessLog } from '../../types';
import { getPersonalExercise, personalExercisePhoto } from '../../data/personalExercises';
import { getWellnessLogs } from '../../utils/healthStorage';
import { routineMinutes, routineMuscleLabels, routineTotalSets, resolveToday } from '../../utils/personalPlan';
import type { MobilityRegionId } from '../../data/mobilityRoutinesData';
import { soundManager } from '../../utils/audio';
import { CalendarDays, BookOpen, ChevronRight, ChevronDown, Dumbbell, CheckCircle2, AlertCircle, PersonStanding, Play, X, Check, Moon } from 'lucide-react';
import { getAppSettings } from '../../utils/appSettings';
import { buildWeekStrip, relativeSessionDay, sessionTimestamp } from '../../utils/weeklyInsights';

interface HomeViewProps {
  stats: WorkoutStats;
  history: WorkoutSession[];
  weeklyPlan: WeeklyPlan;
  routines: Routine[];
  hasActiveWorkout?: boolean;
  onStartRoutine: (routine: Routine, sourceDay?: number) => void;
  onNavigateTo: (tab: 'routines' | 'planner' | 'exercises' | 'history') => void;
  onOpenMobility: (region?: MobilityRegionId | 'todas', tab?: 'mobilidade' | 'preparacao' | 'postura') => void;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function shortTime(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return `${`${date.getHours()}`.padStart(2, '0')}:${`${date.getMinutes()}`.padStart(2, '0')}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  history,
  weeklyPlan,
  routines,
  hasActiveWorkout = false,
  onStartRoutine,
  onNavigateTo,
  onOpenMobility,
}) => {
  const [wellness, setWellness] = useState<WellnessLog[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [showSecond, setShowSecond] = useState(false);
  const [otherDayOpen, setOtherDayOpen] = useState(false);
  const [confirmOtherDay, setConfirmOtherDay] = useState<{ routine: Routine; day: number } | null>(null);
  const [warmupExpanded, setWarmupExpanded] = useState(false);

  useEffect(() => {
    let alive = true;
    getWellnessLogs().then(logs => { if (alive) setWellness(logs); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const today = useMemo(() => resolveToday(weeklyPlan, routines, history), [weeklyPlan, routines, history]);
  const todayName = WEEKDAYS[new Date().getDay()];
  const weekStartsOn = getAppSettings().weekStartsOn === 'sunday' ? 0 : 1;
  const weekSummary = useMemo(
    () => buildWeekStrip(weeklyPlan, routines, history, new Date(), weekStartsOn),
    [weeklyPlan, routines, history, weekStartsOn]
  );
  const lastSession = useMemo(() => {
    const items = history
      .map(session => ({ session, at: sessionTimestamp(session) }))
      .filter((item): item is { session: WorkoutSession; at: number } => item.at !== null);
    items.sort((a, b) => b.at - a.at);
    return items[0] ?? null;
  }, [history]);

  const recentWellness = wellness.filter(log => {
    const t = new Date(`${log.date}T12:00:00`).getTime();
    return Number.isFinite(t) && Date.now() - t <= 7 * 86400000;
  });
  const poorSleepOrFatigue = recentWellness.some(log =>
    (log.sleepHours !== undefined && log.sleepHours < 6)
    || (log.sleepQuality !== undefined && log.sleepQuality <= 2)
    || (log.fatigue !== undefined && log.fatigue >= 4)
  );

  const routine = today.routine;
  const sets = routine ? routineTotalSets(routine) : 0;
  const minutes = routine ? routineMinutes(routine) : 0;
  const groups = routine ? routineMuscleLabels(routine) : [];
  const isMobilityRoutine = Boolean(routine && /alongamento|mobilidade/i.test(routine.title));
  const exercises = routine?.exercises ?? [];
  const warmupItems = exercises.filter(item => item.isWarmup);
  const mainExercises = exercises.filter(item => !item.isWarmup);
  const visibleExercises = expanded ? mainExercises : mainExercises.slice(0, 5);
  const warmupPhoto = warmupItems.length > 0
    ? personalExercisePhoto(getPersonalExercise(warmupItems[0].exerciseId) ?? { id: '', name: '', description: '' })
    : undefined;

  const start = () => {
    if (!routine) return;
    soundManager.triggerHaptic([40]);
    onStartRoutine(routine);
  };

  const startOtherDay = (day: WeeklyPlan['days'][number]) => {
    const target = routines.find(item => item.id === day.routineId);
    if (!target) return;
    soundManager.triggerHaptic([30]);
    if (hasActiveWorkout) {
      setConfirmOtherDay({ routine: target, day: day.dayOfWeek });
      return;
    }
    setOtherDayOpen(false);
    onStartRoutine(target, day.dayOfWeek);
  };

  const otherDays = useMemo(() => {
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.map(dayOfWeek => {
      const entry = weeklyPlan.days.find(day => day.dayOfWeek === dayOfWeek);
      const routine = entry?.routineId ? routines.find(item => item.id === entry.routineId) : undefined;
      const isRest = entry?.state === 'rest' || (entry?.state === undefined && entry?.isActive === false && !entry?.routineId);
      const label = routine
        ? routine.title
        : isRest
          ? 'Descanso'
          : entry?.routineId
            ? 'Rotina não encontrada'
            : 'Sem rotina';
      return { dayOfWeek, entry, routine, label, disabled: !routine };
    });
  }, [weeklyPlan.days, routines]);

  const otherDaysWithRoutine = otherDays.filter(day => Boolean(day.routine));

  const title = (() => {
    if (today.status === 'routine') return ['Vamos', 'treinar?'];
    if (today.status === 'done') return ['Treino de hoje', 'concluído'];
    if (today.status === 'rest') return ['Hoje é', 'descanso'];
    if (today.status === 'missing-routine') return ['Rotina', 'não encontrada'];
    if (today.status === 'no-routines') return ['Nenhuma rotina', 'ainda'];
    return [`Nenhuma rotina em`, todayName];
  })();

  const startAction = () => {
    if (today.status === 'done' && routine) {
      setShowSecond(true);
      start();
      return;
    }
    if (routine) start();
    else if (routines.length === 0) onNavigateTo('routines');
    else onNavigateTo('planner');
  };

  return (
    <section data-view="home" className="cf-body">
      <div>
        <p className="cf-display text-[0.75rem] uppercase tracking-[0.1em] text-[var(--cf-muted)] font-semibold">
          Hoje, {todayName}
        </p>
        <h1 className="cf-display text-[1.6875rem] leading-[1.12] font-bold tracking-tight text-[var(--cf-text)] mt-0.5 mb-3">
          {title[0]}{' '}
          {title[1] && <span className="text-[var(--cf-accent)]">{title[1]}</span>}
        </h1>
      </div>

      <div
        data-block="treino"
        data-today-status={today.status}
        className={`rounded-[var(--cf-radius-xl)] border bg-[var(--cf-surface)] p-4 mb-4 ${today.status === 'routine' ? 'border-[var(--cf-green-line)]' : 'border-[var(--cf-border)]'}`}
      >
        {today.status === 'routine' && routine && (
          <>
            <p className="cf-display text-[0.75rem] uppercase tracking-[0.09em] font-bold text-[var(--cf-accent)] mb-1">{isMobilityRoutine ? 'Mobilidade/Alongamento' : 'Treino de hoje'}</p>
            <h2 className="cf-display text-[1.3125rem] leading-[1.12] font-bold text-[var(--cf-text)] mb-1 break-words">{routine.title}</h2>
            <p className="text-[0.8125rem] text-[var(--cf-muted)] mb-1">
              {routine.circuit
                ? `${minutes} min · Modo circuito · ${routine.circuit.rounds} volta(s) · ${routine.circuit.workSeconds} s esforço / ${routine.circuit.restSeconds} s descanso`
                : `${minutes} min · ${sets} séries${groups.length > 0 ? ` · ${groups.slice(0, 3).join(' · ')}` : ''}`}
            </p>
            <button
              type="button"
              onClick={startAction}
              className="w-full min-h-12 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold flex items-center justify-center gap-2 mt-2 active:scale-[0.98] transition"
            >
              <Play className="w-[18px] h-[18px] fill-current" aria-hidden="true" /> {routine.circuit ? 'Começar circuito' : isMobilityRoutine ? 'Começar alongamento' : 'Começar treino'}
            </button>
            {warmupItems.length > 0 && (
              <details
                data-warmup-block
                open={warmupItems.length <= 2 ? true : warmupExpanded}
                onToggle={event => { if (warmupItems.length > 2) setWarmupExpanded(event.currentTarget.open); }}
                className="mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-2.5"
              >
                <summary className="cf-display text-[0.75rem] font-bold uppercase tracking-wide text-[var(--cf-muted)] min-h-11 flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span>Aquecimento{warmupItems.length > 2 ? ` (${warmupItems.length})` : ''}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${warmupItems.length <= 2 || warmupExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                </summary>
                {warmupPhoto && (
                  <div className="mt-1.5 w-full max-w-[180px] rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] overflow-hidden">
                    <img src={warmupPhoto.src} alt={warmupPhoto.alt} width={warmupPhoto.width} height={warmupPhoto.height} loading="lazy" className="cf-photo-soft w-full rounded-[var(--cf-radius-md)] aspect-[4/3] object-cover" />
                  </div>
                )}
                <ul className="mt-1.5 space-y-1.5 list-none p-0">
                  {warmupItems.map(item => {
                    const exercise = getPersonalExercise(item.exerciseId);
                    const note = item.notes && !(exercise?.perSide && /cada lado/i.test(item.notes)) ? item.notes : '';
                    return (
                      <li key={item.exerciseId}>
                        <div className="flex items-baseline justify-between gap-2 text-[0.78125rem]">
                          <span className="text-[var(--cf-text)] break-words">{exercise?.name ?? item.exerciseId}{exercise?.perSide ? ' · cada lado' : ''}</span>
                          <span className="cf-mono text-[0.75rem] text-[var(--cf-muted)] shrink-0">
                            {item.targetText ?? `${item.sets} x ${item.targetHoldSeconds ? `${item.targetHoldSeconds} s` : `${item.targetReps ?? 10}`}`}
                          </span>
                        </div>
                        {note && <p className="text-[0.75rem] leading-snug text-[var(--cf-muted)] break-words mt-0.5">{note}</p>}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
            <ul className="mt-3 space-y-1 list-none p-0">
              {visibleExercises.map(item => {
                const exercise = getPersonalExercise(item.exerciseId);
                return (
                  <li key={item.exerciseId} className="flex items-baseline justify-between gap-2 text-[0.8125rem] border-t border-[var(--cf-border)] py-1.5">
                    <span className="text-[var(--cf-text)] break-words">{exercise?.name ?? item.exerciseId}{exercise?.perSide ? ' · cada lado' : ''}</span>
                    <span className="cf-mono text-[0.75rem] text-[var(--cf-muted)] shrink-0">
                      {routine.circuit ? `${item.targetHoldSeconds ?? routine.circuit.workSeconds} s` : `${item.sets} x ${item.targetHoldSeconds ? `${item.targetHoldSeconds} s` : `${item.targetReps ?? 10}`}`}
                    </span>
                  </li>
                );
              })}
            </ul>
            {mainExercises.length > 5 && (
              <button type="button" onClick={() => setExpanded(value => !value)} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                {expanded ? 'Ver menos' : `Ver todos os ${mainExercises.length}`}
              </button>
            )}
            {today.otherSession && (
              <p data-block="outro-treino" className="text-[0.75rem] text-[var(--cf-muted)] mt-2 border-t border-[var(--cf-border)] pt-2">
                Outro treino concluído hoje: {today.otherSession.routineTitle}
                {today.otherSession.totalSetsCompleted ? ` · ${today.otherSession.totalSetsCompleted} séries` : ''}. O treino fixo de hoje continua disponível.
              </p>
            )}
          </>
        )}

        {today.status === 'done' && (
          <>
            <p className="cf-display text-[0.75rem] uppercase tracking-[0.09em] font-bold text-[var(--cf-accent)] mb-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Concluído hoje
            </p>
            <h2 className="cf-display text-[1.3125rem] leading-[1.12] font-bold text-[var(--cf-text)] mb-1 break-words">
              {routine?.title || today.session?.routineTitle || 'Treino de hoje'}
            </h2>
            <p className="text-[0.8125rem] text-[var(--cf-muted)]">
              Registrado às {shortTime(today.session?.endTime || today.session?.startTime)}
              {today.session?.totalSetsCompleted ? ` · ${today.session.totalSetsCompleted} séries` : ''}
            </p>
            <div className="flex gap-2 mt-2">
              <button type="button" onClick={startAction} className="flex-1 min-h-11 rounded-[12px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">
                Treinar de novo
              </button>
              <button type="button" onClick={() => onNavigateTo('history')} className="flex-1 min-h-11 rounded-[12px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                Ver sessão
              </button>
            </div>
            {showSecond && <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2">Treino aberto para uma nova sessão.</p>}
          </>
        )}

        {today.status === 'rest' && (
          <>
            <p className="cf-display text-[0.75rem] uppercase tracking-[0.09em] font-bold text-[var(--cf-accent)] mb-1">Descanso</p>
            <p className="text-[0.875rem] text-[var(--cf-text)]">
              {today.next
                ? `Próximo treino: ${WEEKDAYS[today.next.day.dayOfWeek]}, ${today.next.routine.title}.`
                : 'Nenhum dia com rotina atribuída.'}
            </p>
            <div className="flex gap-2 mt-2">
              <button type="button" onClick={() => onNavigateTo('planner')} className="flex-1 min-h-11 rounded-[12px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">
                Atribuir rotina a hoje
              </button>
            </div>
          </>
        )}

        {today.status === 'missing-routine' && (
          <>
            <p className="text-[0.875rem] text-[var(--cf-text)]">Ela foi apagada. Escolha outra para {todayName}.</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => onNavigateTo('planner')} className="flex-1 min-h-11 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
                Escolher rotina
              </button>
            </div>
          </>
        )}

        {today.status === 'no-routine' && (
          <>
            <p className="text-[0.875rem] text-[var(--cf-text)]">Escolha uma rotina para este dia.</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => onNavigateTo('planner')} className="flex-1 min-h-11 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
                Escolher rotina
              </button>
            </div>
          </>
        )}

        {today.status === 'no-routines' && (
          <>
            <Dumbbell className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
            <p className="text-[0.875rem] text-[var(--cf-text)] text-center mt-2">Crie a primeira rotina e atribua aos dias.</p>
            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => onNavigateTo('routines')} className="flex-1 min-h-11 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
                Criar rotina
              </button>
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        data-action="other-day"
        onClick={() => { soundManager.triggerHaptic([20]); setOtherDayOpen(true); }}
        className="w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)] mb-3"
      >
        Treinar como outro dia
      </button>

      {poorSleepOrFatigue && (
        <p className="text-[0.75rem] text-[var(--cf-muted)] mb-3 px-1">
          Sono ou fadiga registrados como ruins. Mantenha as séries e pare se sentir dor.
        </p>
      )}

      {/* F1: faixa compacta dos 7 dias da semana atual (plano + histórico) */}
      <div data-block="semana-atual" className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5 mb-1.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="cf-display text-[0.75rem] font-bold text-[var(--cf-text)]">Sua semana</p>
          <p data-week-progress className="text-[0.75rem] font-semibold text-[var(--cf-muted)] text-right">
            {weekSummary.planned > 0
              ? `${weekSummary.completed}/${weekSummary.planned} treinos na semana`
              : 'Nenhum treino planejado'}
          </p>
        </div>
        <ol data-week-strip className="grid grid-cols-7 gap-1 list-none p-0 m-0" aria-label="Progresso da semana atual">
          {weekSummary.days.map(day => {
            const stateClass = day.state === 'feito'
              ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
              : day.state === 'descanso'
                ? 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)]'
                : 'bg-[var(--cf-bg)] text-[var(--cf-muted)]';
            const stateLabel = day.state === 'feito' ? 'feito' : day.state === 'descanso' ? 'descanso' : 'pendente';
            return (
              <li
                key={day.dateKey}
                data-week-day={day.dateKey}
                data-state={day.state}
                data-today={day.isToday ? 'true' : 'false'}
                data-planned={day.planned ? 'true' : 'false'}
                aria-current={day.isToday ? 'date' : undefined}
                aria-label={`${stateLabel}${day.isToday ? ', hoje' : ''}`}
                title={`${stateLabel}${day.isToday ? ' (hoje)' : ''}`}
                style={day.isToday ? { outline: '2px solid var(--cf-accent)', outlineOffset: '1px' } : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-[var(--cf-radius-sm)] ${stateClass}`}
              >
                <span className="cf-display text-[0.75rem] font-bold leading-none">{day.letter}</span>
                {day.state === 'feito'
                  ? <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  : day.state === 'descanso'
                    ? <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    : <span aria-hidden="true" className="block w-1.5 h-1.5 rounded-full bg-[var(--cf-muted)]" />}
              </li>
            );
          })}
        </ol>
      </div>

      {/* F2: no máximo 2 mini-cards de estatística acima dos atalhos */}
      <div data-block="estatisticas-home" className="grid grid-cols-2 gap-2 mb-2.5">
        <div data-stat="treinos-semana" className="min-w-0 rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5">
          <p className="text-[0.75rem] text-[var(--cf-muted)]">Treinos na semana</p>
          <p className="cf-display text-[1.25rem] leading-tight font-bold text-[var(--cf-text)] mt-0.5">{weekSummary.sessions}</p>
          <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
            {weekSummary.planned > 0 ? `de ${weekSummary.planned} planejados` : 'nesta semana'}
          </p>
        </div>
        <div data-stat="ultima-sessao" className="min-w-0 rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5">
          <p className="text-[0.75rem] text-[var(--cf-muted)]">Última sessão</p>
          {lastSession ? (
            <>
              <p className="text-[0.8125rem] leading-tight font-semibold text-[var(--cf-text)] mt-0.5 break-words">{lastSession.session.routineTitle || 'Treino'}</p>
              <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">{relativeSessionDay(lastSession.at)}</p>
            </>
          ) : (
            <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-0.5">Nenhuma ainda</p>
          )}
        </div>
      </div>

      <nav data-block="atalhos" className="grid grid-cols-3 gap-2 mb-3" aria-label="Atalhos da Home">
        {[
          { label: 'Semana', Icon: CalendarDays, onClick: () => onNavigateTo('planner') },
          { label: 'Exercícios', Icon: BookOpen, onClick: () => onNavigateTo('exercises') },
          { label: 'Mobilidade', Icon: PersonStanding, onClick: () => onOpenMobility('todas', 'mobilidade') },
        ].map(({ label, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={() => { soundManager.triggerHaptic([20]); onClick(); }}
            className="min-h-[52px] rounded-[13px] bg-[var(--cf-surface)] text-[var(--cf-text)] flex flex-col items-center justify-center gap-1 px-1 py-1.5"
          >
            <Icon className="w-5 h-5 text-[var(--cf-muted)]" aria-hidden="true" />
            <span className="cf-display text-[0.75rem] font-semibold leading-none">{label}</span>
          </button>
        ))}
      </nav>

      <button
        type="button"
        onClick={() => onNavigateTo('routines')}
        className="w-full min-h-[52px] flex items-center gap-2.5 px-3.5 rounded-[14px] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-left"
      >
        <span className="text-[0.75rem] text-[var(--cf-muted)]">Minhas rotinas</span>
        <span className="text-[0.75rem] font-bold text-[var(--cf-accent)] ml-auto">Abrir</span>
        <ChevronRight className="w-4 h-4 text-[var(--cf-muted)]" aria-hidden="true" />
      </button>

      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-3 px-1">
        Seus registros ficam neste aparelho. Nada é enviado para servidor.
      </p>

      {otherDayOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--cf-overlay)] p-0 sm:p-4" onClick={() => { setOtherDayOpen(false); setConfirmOtherDay(null); }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Treinar como outro dia"
            className="w-full max-w-[520px] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-bg)] p-4 max-h-[90dvh] overflow-y-auto shadow-[var(--cf-shadow-overlay)]"
            onClick={event => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <h2 className="cf-display text-[1.125rem] font-bold text-[var(--cf-text)]">Treinar como outro dia</h2>
                <p className="text-[0.8125rem] text-[var(--cf-muted)]">Só para esta sessão. A Semana não muda.</p>
              </div>
              <button type="button" onClick={() => { setOtherDayOpen(false); setConfirmOtherDay(null); }} aria-label="Fechar" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {otherDaysWithRoutine.length <= 1 && (
              <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3 mb-2 text-[0.8125rem] text-[var(--cf-text)]">
                <p>Nenhuma rotina atribuída nos outros dias.</p>
                <button type="button" onClick={() => { setOtherDayOpen(false); onNavigateTo('planner'); }} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                  Abrir Semana
                </button>
              </div>
            )}

            <ul className="list-none p-0 m-0 space-y-2">
              {otherDays.map(day => {
                const isToday = day.dayOfWeek === new Date().getDay();
                return (
                  <li key={day.dayOfWeek}>
                    <button
                      type="button"
                      disabled={day.disabled}
                      onClick={() => startOtherDay(day.entry!)}
                      aria-label={`Treinar ${WEEKDAYS[day.dayOfWeek]}${isToday ? ' (hoje)' : ''}: ${day.label}`}
                      className={`w-full min-h-[52px] rounded-[12px] border px-3 py-2 text-left flex items-center gap-2 ${day.disabled ? 'border-[var(--cf-border)] text-[var(--cf-muted)] opacity-70' : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)]'}`}
                    >
                      <span className="cf-mono text-[0.75rem] text-[var(--cf-muted)] w-10 shrink-0 uppercase">{WEEKDAYS[day.dayOfWeek].slice(0, 3)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.875rem] font-semibold break-words">{day.label}</span>
                        {isToday && <span className="block text-[0.75rem] text-[var(--cf-accent)]">hoje</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {confirmOtherDay && (
              <>
                <div className="mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-warn-bg)] p-3 text-[0.8125rem] text-[var(--cf-warn)] flex items-start gap-2" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>Já existe um treino em andamento. Descartar e abrir a rotina de outro dia?</p>
                </div>
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOtherDayOpen(false);
                      setConfirmOtherDay(null);
                      onStartRoutine(confirmOtherDay.routine, confirmOtherDay.day);
                    }}
                    className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-[0.8125rem]"
                  >
                    Descartar e abrir
                  </button>
                  <button type="button" onClick={() => setConfirmOtherDay(null)} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] font-semibold text-[0.8125rem]">
                    Manter treino atual
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};