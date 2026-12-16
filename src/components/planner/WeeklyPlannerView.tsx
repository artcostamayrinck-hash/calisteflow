import { useMemo, useState } from 'react';
import type { Routine, WeeklyDayPlan, WeeklyPlan, WorkoutSession } from '../../types';
import { assignDay, routineMinutes, routineDays, dayKey } from '../../utils/personalPlan';
import { getAppSettings } from '../../utils/appSettings';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { soundManager } from '../../utils/audio';
import { addDays, sessionDateKey, startOfWeek } from '../../utils/weeklyInsights';
import { CalendarDays, ChevronLeft, ChevronRight, X, Moon, Dumbbell, CircleDashed, AlertCircle, CheckCircle2 } from 'lucide-react';

interface WeeklyPlannerViewProps {
  plan: WeeklyPlan;
  routines: Routine[];
  history?: WorkoutSession[];
  onUpdatePlan: (updatedPlan: WeeklyPlan) => void;
  onOpenRoutines?: () => void;
  onStartScheduledWorkout?: (routine: Routine) => void;
  onOpenOnboarding?: () => void;
}

const WEEKDAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

type Choice = { kind: 'routine'; routineId: string } | { kind: 'rest' } | { kind: 'none' } | { kind: 'missing'; routineId: string };
type DayKind = 'rotina' | 'descanso' | 'sem-rotina' | 'rotina-ausente';

export const WeeklyPlannerView = ({ plan, routines, history = [], onUpdatePlan, onOpenRoutines }: WeeklyPlannerViewProps) => {
  const [editingDay, setEditingDay] = useState<WeeklyDayPlan | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  useBodyScrollLock(Boolean(editingDay), () => setEditingDay(null));

  const weekStartsOn = getAppSettings().weekStartsOn === 'sunday' ? 0 : 1;
  const today = new Date();
  const currentWeekStart = startOfWeek(today, weekStartsOn);
  const viewedWeekStart = addDays(currentWeekStart, weekOffset * 7);
  const isCurrentWeek = weekOffset === 0;
  const isPastWeek = weekOffset < 0;
  const isFutureWeek = weekOffset > 0;
  const isReadOnly = !isCurrentWeek;

  const orderedPlanDays = useMemo(() => {
    const firstDayOfWeek = weekStartsOn;
    return [...plan.days].sort((a, b) =>
      (a.dayOfWeek - firstDayOfWeek + 7) % 7 - (b.dayOfWeek - firstDayOfWeek + 7) % 7
    );
  }, [plan.days, weekStartsOn]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, WorkoutSession[]>();
    history.forEach(session => {
      const key = sessionDateKey(session);
      if (!key) return;
      const list = map.get(key) ?? [];
      list.push(session);
      map.set(key, list);
    });
    return map;
  }, [history]);

  const fmtDayMonth = (date: Date) => date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace(/\.$/, '');
  const rangeLabel = `${fmtDayMonth(viewedWeekStart)} a ${fmtDayMonth(addDays(viewedWeekStart, 6))}`;
  const periodLabel = isCurrentWeek ? 'Semana atual' : isPastWeek ? 'Semana passada' : 'Próxima semana';

  const openDay = (day: WeeklyDayPlan) => {
    setEditingDay(day);
    setSaved(false);
    setError('');
    if (day.routineId && routines.some(routine => routine.id === day.routineId)) {
      setChoice({ kind: 'routine', routineId: day.routineId });
    } else if (day.routineId) {
      // Vínculo com rotina apagada: reflete o estado real, não finge "Sem rotina".
      setChoice({ kind: 'missing', routineId: day.routineId });
    } else if (day.state === 'none') {
      setChoice({ kind: 'none' });
    } else if (day.state === 'rest' || (day.state === undefined && day.isActive === false && !day.routineId)) {
      setChoice({ kind: 'rest' });
    } else {
      setChoice({ kind: 'none' });
    }
  };

  const save = () => {
    if (!editingDay || !choice) return;
    if (choice.kind === 'missing') {
      setError('Escolha uma rotina, Descanso ou Sem rotina para este dia.');
      return;
    }
    if (choice.kind === 'routine' && !routines.some(routine => routine.id === choice.routineId)) {
      setError('Rotina não encontrada. Escolha outra.');
      return;
    }
    soundManager.triggerHaptic([30]);
    onUpdatePlan(assignDay(plan, editingDay.dayOfWeek, choice));
    setSaved(true);
    setError('');
    window.setTimeout(() => setEditingDay(null), 350);
  };

  const choiceRow = (checked: boolean) =>
    `min-h-12 flex items-center gap-3 rounded-[var(--cf-radius-md)] px-3 py-2 ${checked ? 'bg-[var(--cf-green-bg)]' : 'bg-[var(--cf-surface)]'}`;

  return (
    <section data-view="planner" className="cf-body safe-dock-pb">
      <header className="mb-3">
        <h1 className="cf-display text-[1.5rem] leading-tight font-bold text-[var(--cf-text)]">Semana</h1>
        <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-0.5">Uma rotina por dia. Descanso é uma escolha explícita.</p>
      </header>

      <div className="flex gap-1.5 mb-3" role="group" aria-label="Rotinas ou semana">
        <button type="button" onClick={onOpenRoutines} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Rotinas</button>
        <button type="button" aria-current="true" className="min-h-11 px-3 rounded-[var(--cf-radius-md)] border border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Semana</button>
      </div>

      {/* F5: consulta de semanas (somente leitura fora da semana atual) */}
      <div data-block="semana-seletor" className="mb-3">
        <div className="flex items-center justify-between gap-1.5" role="group" aria-label="Navegar entre semanas">
          <button
            type="button"
            data-action="semana-anterior"
            onClick={() => { soundManager.triggerHaptic([15]); setWeekOffset(value => value - 1); }}
            aria-label="Semana anterior"
            className="min-h-11 px-2.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[0.75rem] font-semibold text-[var(--cf-text)] flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Semana anterior</span>
          </button>
          <button
            type="button"
            data-action="semana-atual"
            aria-current={isCurrentWeek ? 'true' : undefined}
            onClick={() => setWeekOffset(0)}
            className={`min-h-11 px-3 rounded-[var(--cf-radius-md)] border text-[0.75rem] font-semibold ${isCurrentWeek ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)]'}`}
          >
            Atual
          </button>
          <button
            type="button"
            data-action="semana-proxima"
            disabled={weekOffset >= 1}
            onClick={() => { soundManager.triggerHaptic([15]); setWeekOffset(value => Math.min(1, value + 1)); }}
            aria-label="Próxima semana"
            className="min-h-11 px-2.5 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[0.75rem] font-semibold text-[var(--cf-text)] flex items-center gap-1 disabled:opacity-40"
          >
            <span>Próxima</span>
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
        <p data-week-range className="text-[0.75rem] text-[var(--cf-muted)] mt-1.5 text-center">
          {periodLabel} · {rangeLabel}
        </p>
        {isReadOnly && (
          <p data-block="aviso-semana" role="status" className="mt-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] px-3 py-2 text-[0.75rem] leading-snug text-[var(--cf-muted)] text-center">
            {isPastWeek
              ? 'Somente leitura: você está consultando uma semana passada. Para alterar o plano fixo, toque em Atual.'
              : 'Prévia somente leitura da próxima semana. Para alterar o plano fixo, toque em Atual.'}
          </p>
        )}
      </div>

      {routines.length === 0 && (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-5 mb-3 text-center">
          <CalendarDays className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[0.875rem] font-semibold text-[var(--cf-text)] mt-2">Nenhuma rotina ainda</p>
          <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">Crie uma rotina em Minhas rotinas para atribuir aos dias.</p>
          {onOpenRoutines && (
            <button type="button" onClick={onOpenRoutines} className="min-h-11 mt-3 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
              Criar rotina
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2" data-block="semana-dias">
        {orderedPlanDays.map(day => {
          const routine = day.routineId ? routines.find(item => item.id === day.routineId) : undefined;
          const isRest = day.state === 'rest' || (day.state === undefined && !day.isActive && !day.routineId);
          const isNone = day.state === 'none';
          const isToday = isCurrentWeek && day.dayOfWeek === today.getDay();
          const dayDate = addDays(viewedWeekStart, (day.dayOfWeek - weekStartsOn + 7) % 7);
          const dateKeyForDay = dayKey(dayDate);
          const daySessions = !isFutureWeek ? (sessionsByDate.get(dateKeyForDay) ?? []) : [];
          const isDone = !isFutureWeek && daySessions.length > 0;
          const kind: DayKind = routine
            ? 'rotina'
            : day.routineId
              ? 'rotina-ausente'
              : isRest
                ? 'descanso'
                : 'sem-rotina';
          const label = kind === 'descanso'
            ? 'Descanso'
            : kind === 'sem-rotina' || (isNone && !routine)
              ? 'Sem rotina'
              : kind === 'rotina-ausente'
                ? 'Rotina não encontrada'
                : routine!.title;
          const KindIcon = kind === 'rotina' ? Dumbbell : kind === 'descanso' ? Moon : kind === 'rotina-ausente' ? AlertCircle : CircleDashed;
          const stateClass = isToday
            ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)]'
            : kind === 'sem-rotina'
              ? 'border-dashed border-[var(--cf-border)] bg-transparent'
              : kind === 'rotina-ausente'
                ? 'border-[var(--cf-danger)] bg-[var(--cf-surface)]'
                : kind === 'descanso'
                  ? 'border-transparent bg-[var(--cf-surface)]'
                  : 'border-[var(--cf-border)] bg-[var(--cf-surface)]';
          const barClass = kind === 'rotina'
            ? 'bg-[var(--cf-accent)]'
            : kind === 'rotina-ausente'
              ? 'bg-[var(--cf-danger)]'
              : kind === 'descanso'
                ? 'bg-[var(--cf-track)]'
                : 'bg-transparent';
          const iconClass = kind === 'rotina'
            ? 'bg-[var(--cf-surface-2)] text-[var(--cf-accent)]'
            : kind === 'rotina-ausente'
              ? 'bg-[var(--cf-danger-bg)] text-[var(--cf-danger)]'
              : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)]';
          const subtext = isPastWeek
            ? daySessions.length > 0
              ? `${daySessions.length} ${daySessions.length === 1 ? 'sessão registrada' : 'sessões registradas'} · ${daySessions[0].routineTitle || 'Treino'}${daySessions.length > 1 ? ` +${daySessions.length - 1}` : ''}`
              : 'Sem sessão registrada'
            : routine
              ? `${routineMinutes(routine)} min · ${routine.exercises.length} exercícios`
              : kind === 'descanso'
                ? 'Dia de descanso'
                : kind === 'rotina-ausente'
                  ? isReadOnly ? 'A rotina deste dia não existe mais.' : 'A rotina deste dia foi apagada. Toque para escolher outra.'
                  : 'Sem treino atribuído';
          return (
            <button
              key={day.dayOfWeek}
              type="button"
              data-day-kind={kind}
              data-day-today={isToday ? 'true' : 'false'}
              data-day-done={isDone ? 'true' : 'false'}
              data-day-readonly={isReadOnly ? 'true' : 'false'}
              data-day-date={dateKeyForDay}
              aria-disabled={isReadOnly ? 'true' : undefined}
              onClick={() => { if (!isReadOnly) openDay(day); }}
              aria-label={`Rotina de ${WEEKDAY_NAMES[day.dayOfWeek]}: ${label}`}
              className={`w-full min-h-[68px] rounded-[var(--cf-radius-lg)] border px-3 py-2.5 text-left flex items-center gap-3 transition active:scale-[0.99] ${stateClass} ${isReadOnly ? 'cursor-default' : ''}`}
            >
              <span aria-hidden="true" className={`w-1 self-stretch rounded-full shrink-0 ${barClass}`} />
              <span aria-hidden="true" className={`w-10 h-10 min-w-10 rounded-[var(--cf-radius-md)] flex items-center justify-center shrink-0 ${iconClass}`}>
                <KindIcon className="w-5 h-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[0.875rem] font-semibold break-words ${kind === 'descanso' || kind === 'sem-rotina' ? 'text-[var(--cf-muted)]' : 'text-[var(--cf-text)]'}`}>{label}</span>
                  {isToday && (
                    <span className="px-2 py-0.5 rounded-full text-[0.75rem] font-bold bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]">Hoje</span>
                  )}
                  {isDone && (
                    <span data-badge="concluido" className="px-2 py-0.5 rounded-full text-[0.75rem] font-bold bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Concluído
                    </span>
                  )}
                </span>
                <span className="block text-[0.75rem] leading-snug text-[var(--cf-muted)] mt-0.5 break-words">{subtext}</span>
              </span>
              {!isReadOnly && <ChevronRight className="w-[18px] h-[18px] shrink-0 text-[var(--cf-muted)]" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {editingDay && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--cf-overlay)] p-0 sm:p-4" onClick={() => setEditingDay(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rotina do dia"
            className="w-full max-w-[520px] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-bg)] text-[var(--cf-text)] shadow-[var(--cf-shadow-overlay)] p-4 max-h-[90dvh] overflow-y-auto"
            onClick={event => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <h2 className="cf-display text-[1.125rem] font-bold text-[var(--cf-text)]">Rotina do dia</h2>
                <p className="text-[0.8125rem] text-[var(--cf-muted)]">{WEEKDAY_NAMES[editingDay.dayOfWeek]}</p>
              </div>
              <button type="button" onClick={() => setEditingDay(null)} aria-label="Fechar" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              {routines.map(routine => {
                const others = routineDays(plan, routine.id).filter(day => day !== editingDay.dayOfWeek);
                const checked = choice?.kind === 'routine' && choice.routineId === routine.id;
                return (
                  <label key={routine.id} className={choiceRow(checked)}>
                    <input
                      type="radio"
                      name="day-routine"
                      checked={checked}
                      onChange={() => setChoice({ kind: 'routine', routineId: routine.id })}
                      className="h-5 w-5 shrink-0 accent-[var(--cf-accent)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-[0.875rem] text-[var(--cf-text)] break-words">{routine.title}</span>
                      <span className="block text-[0.75rem] text-[var(--cf-muted)]">
                        {routineMinutes(routine)} min
                        {others.length > 0 ? ` · Também em ${others.map(day => WEEKDAY_NAMES[day].replace('-feira', '').toLowerCase()).join(', ')}` : ''}
                      </span>
                    </span>
                  </label>
                );
              })}

              {editingDay.routineId && !routines.some(routine => routine.id === editingDay.routineId) && (
                <label className={choiceRow(choice?.kind === 'missing')}>
                  <input
                    type="radio"
                    name="day-routine"
                    checked={choice?.kind === 'missing'}
                    onChange={() => editingDay.routineId && setChoice({ kind: 'missing', routineId: editingDay.routineId })}
                    className="h-4 w-4 accent-[var(--cf-accent)]"
                  />
                  <span className="min-w-0">
                    <span className="block text-[0.875rem] text-[var(--cf-text)] break-words">Rotina não encontrada</span>
                    <span className="block text-[0.75rem] text-[var(--cf-muted)]">A rotina deste dia foi apagada. Escolha outra opção.</span>
                  </span>
                </label>
              )}

              <label className={choiceRow(choice?.kind === 'rest')}>
                <input type="radio" name="day-routine" checked={choice?.kind === 'rest'} onChange={() => setChoice({ kind: 'rest' })} className="h-5 w-5 shrink-0 accent-[var(--cf-accent)]" />
                <span className="flex items-center gap-2 text-[0.875rem] text-[var(--cf-text)]"><Moon className="w-4 h-4 text-[var(--cf-muted)]" aria-hidden="true" /> Descanso</span>
              </label>
              <label className={choiceRow(choice?.kind === 'none')}>
                <input type="radio" name="day-routine" checked={choice?.kind === 'none'} onChange={() => setChoice({ kind: 'none' })} className="h-5 w-5 shrink-0 accent-[var(--cf-accent)]" />
                <span className="flex items-center gap-2 text-[0.875rem] text-[var(--cf-text)]"><CircleDashed className="w-4 h-4 text-[var(--cf-muted)]" aria-hidden="true" /> Sem rotina</span>
              </label>
            </div>

            {error && (
              <p className="flex items-start gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] px-3 py-2 text-[0.8125rem] text-[var(--cf-danger)] mt-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /><span>{error}</span>
              </p>
            )}
            {saved && (
              <p className="flex items-center gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] px-3 py-2 text-[0.8125rem] text-[var(--cf-accent)] mt-2" role="status">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> Dia atualizado.
              </p>
            )}

            <button type="button" onClick={save} className="w-full min-h-11 mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold">
              Salvar
            </button>
          </div>
        </div>
      )}

      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-3 flex items-center gap-1.5">
        <CalendarDays className="w-4 h-4" aria-hidden="true" /> Editar a rotina muda todos os dias que a usam.
      </p>
    </section>
  );
};
