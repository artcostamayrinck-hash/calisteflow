import { useMemo, useState } from 'react';
import type { Routine, WeeklyDayPlan, WeeklyPlan } from '../../types';
import { assignDay, routineMinutes, routineDays } from '../../utils/personalPlan';
import { getAppSettings } from '../../utils/appSettings';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { soundManager } from '../../utils/audio';
import { CalendarDays, ChevronRight, X } from 'lucide-react';

interface WeeklyPlannerViewProps {
  plan: WeeklyPlan;
  routines: Routine[];
  onUpdatePlan: (updatedPlan: WeeklyPlan) => void;
  onOpenRoutines?: () => void;
  onStartScheduledWorkout?: (routine: Routine) => void;
  onOpenOnboarding?: () => void;
}

const WEEKDAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

type Choice = { kind: 'routine'; routineId: string } | { kind: 'rest' } | { kind: 'none' } | { kind: 'missing'; routineId: string };

export const WeeklyPlannerView = ({ plan, routines, onUpdatePlan, onOpenRoutines }: WeeklyPlannerViewProps) => {
  const [editingDay, setEditingDay] = useState<WeeklyDayPlan | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  useBodyScrollLock(Boolean(editingDay), () => setEditingDay(null));

  const orderedPlanDays = useMemo(() => {
    const firstDayOfWeek = getAppSettings().weekStartsOn === 'sunday' ? 0 : 1;
    return [...plan.days].sort((a, b) =>
      (a.dayOfWeek - firstDayOfWeek + 7) % 7 - (b.dayOfWeek - firstDayOfWeek + 7) % 7
    );
  }, [plan.days]);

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

  return (
    <section data-view="planner" className="cf-body safe-dock-pb">
      <header className="mb-3">
        <h1 className="cf-display text-[1.5rem] leading-tight font-bold text-[var(--cf-text)]">Semana</h1>
        <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-0.5">Uma rotina por dia. Descanso é uma escolha explícita.</p>
      </header>

      <div className="flex gap-1.5 mb-3" role="group" aria-label="Rotinas ou semana">
        <button type="button" onClick={onOpenRoutines} className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-muted)]">Rotinas</button>
        <button type="button" aria-current="true" className="min-h-11 px-3 rounded-[11px] border border-[var(--cf-accent)] text-[0.8125rem] font-semibold text-[var(--cf-accent)]">Semana</button>
      </div>

      {routines.length === 0 && (
        <p className="rounded-[14px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 text-[0.8125rem] mb-3">
          Nenhuma rotina ainda. Crie uma em Minhas rotinas para atribuir aos dias.
        </p>
      )}

      <div className="flex flex-col gap-2">
        {orderedPlanDays.map(day => {
          const routine = day.routineId ? routines.find(item => item.id === day.routineId) : undefined;
          const isRest = day.state === 'rest' || (day.state === undefined && !day.isActive && !day.routineId);
          const isNone = day.state === 'none';
          const isToday = day.dayOfWeek === new Date().getDay();
          const label = isRest
            ? 'Descanso'
            : isNone
              ? 'Sem rotina'
              : routine
                ? routine.title
                : day.routineId
                  ? 'Rotina não encontrada'
                  : 'Sem rotina';
          return (
            <button
              key={day.dayOfWeek}
              type="button"
              onClick={() => openDay(day)}
              aria-label={`Rotina de ${WEEKDAY_NAMES[day.dayOfWeek]}: ${label}`}
              className="w-full min-h-[60px] rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-left flex items-center gap-3"
            >
              <span className="cf-mono text-[0.75rem] text-[var(--cf-muted)] w-9 shrink-0">{day.shortName}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-[0.875rem] font-semibold text-[var(--cf-text)] break-words">{label}</span>
                  {isToday && (
                    <span className="px-2 py-0.5 rounded-full text-[0.75rem] font-bold bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border border-[var(--cf-green-line)]">Hoje</span>
                  )}
                </span>
                <span className="block text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
                  {routine ? `${routineMinutes(routine)} min · ${routine.exercises.length} exercícios` : isRest ? 'Dia de descanso' : 'Sem treino atribuído'}
                </span>
              </span>
              <ChevronRight className="w-[18px] h-[18px] shrink-0 text-[var(--cf-muted)]" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {editingDay && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4" onClick={() => setEditingDay(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Rotina do dia"
            className="w-full max-w-[520px] rounded-t-[18px] sm:rounded-[18px] border border-[var(--cf-border)] bg-[var(--cf-bg)] p-4 max-h-[90dvh] overflow-y-auto"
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
                return (
                  <label key={routine.id} className="min-h-11 flex items-center gap-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2">
                    <input
                      type="radio"
                      name="day-routine"
                      checked={choice?.kind === 'routine' && choice.routineId === routine.id}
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
                <label className="min-h-11 flex items-center gap-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2">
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

              <label className="min-h-11 flex items-center gap-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2">
                <input type="radio" name="day-routine" checked={choice?.kind === 'rest'} onChange={() => setChoice({ kind: 'rest' })} className="h-5 w-5 shrink-0 accent-[var(--cf-accent)]" />
                <span className="text-[0.875rem] text-[var(--cf-text)]">Descanso</span>
              </label>
              <label className="min-h-11 flex items-center gap-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2">
                <input type="radio" name="day-routine" checked={choice?.kind === 'none'} onChange={() => setChoice({ kind: 'none' })} className="h-5 w-5 shrink-0 accent-[var(--cf-accent)]" />
                <span className="text-[0.875rem] text-[var(--cf-text)]">Sem rotina</span>
              </label>
            </div>

            {error && <p className="text-[0.8125rem] text-[var(--cf-accent)] mt-2" role="alert">{error}</p>}
            {saved && <p className="text-[0.8125rem] text-[var(--cf-accent)] mt-2" role="status">Dia atualizado.</p>}

            <button type="button" onClick={save} className="w-full min-h-11 mt-3 rounded-[12px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] cf-display text-[0.875rem] font-bold">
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