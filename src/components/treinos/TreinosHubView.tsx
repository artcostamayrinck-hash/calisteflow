import React, { useState } from 'react';
import { Dumbbell, BookOpen, History, ChevronRight, ShieldAlert, X, CalendarDays, PersonStanding } from 'lucide-react';
import type { NavTab } from '../layout/BottomNav';
import type { WorkoutSession } from '../../types';

interface TreinosHubViewProps {
  onOpen: (tab: NavTab) => void;
  onOpenMobility?: () => void;
  history: WorkoutSession[];
}

const ROWS: Array<{
  id: string;
  icon: React.ElementType;
  title: string;
  support: string;
  action: 'planner' | 'routines' | 'exercises' | 'history' | 'mobility';
}> = [
  { id: 'rotinas', icon: Dumbbell, title: 'Minhas rotinas', support: 'Rotinas fixas e os dias de cada uma', action: 'routines' },
  { id: 'semana', icon: CalendarDays, title: 'Semana', support: 'Uma rotina para cada dia', action: 'planner' },
  { id: 'exercicios', icon: BookOpen, title: 'Exercícios', support: 'Seus exercícios cadastrados', action: 'exercises' },
  { id: 'mobilidade', icon: PersonStanding, title: 'Mobilidade', support: 'Alongamentos, preparação e postura', action: 'mobility' },
  { id: 'historico', icon: History, title: 'Histórico', support: 'Sessões registradas', action: 'history' },
];

export const TreinosHubView: React.FC<TreinosHubViewProps> = ({ onOpen, onOpenMobility, history }) => {
  const [dismissedDeload, setDismissedDeload] = useState(false);

  // D15: sugestão de deload após 4 semanas intensas (12+ sessões em 28 dias), restaurada do b9b62ff.
  const isDeloadRecommended = (() => {
    if (history.length < 12) return false;
    const now = Date.now();
    const fourWeeksMs = 28 * 86400000;
    const recent = history.filter(s => {
      const t = new Date(s.endTime || s.startTime).getTime();
      return Number.isFinite(t) && now - t <= fourWeeksMs;
    });
    return recent.length >= 12;
  })();

  const handle = (action: (typeof ROWS)[number]['action']) => {
    if (action === 'mobility') {
      onOpenMobility?.();
      return;
    }
    onOpen(action);
  };

  return (
    <section aria-labelledby="treinos-title" data-view="treinos-hub" className="cf-body">
      <h1 id="treinos-title" className="cf-display text-[1.5625rem] leading-tight font-bold tracking-tight text-[var(--cf-text)]">
        Treinos
      </h1>
      <p className="text-[0.8125rem] leading-snug text-[var(--cf-muted)] mb-4">
        Seu plano, rotinas e histórico.
      </p>

      {isDeloadRecommended && !dismissedDeload && (
        <div data-block="deload" className="mb-4 rounded-[15px] border border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] p-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-[18px] h-[18px] shrink-0 text-[var(--cf-accent)] mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.75rem] uppercase tracking-[0.08em] font-bold text-[var(--cf-accent)] cf-display">
                Recuperação &amp; supercompensação
              </p>
              <p className="text-[0.8125rem] leading-snug font-bold text-[var(--cf-text)] mt-0.5">
                Sugestão de semana de deload
              </p>
              <p className="text-[0.75rem] leading-snug text-[var(--cf-text)] mt-1">
                Quatro semanas seguidas de treino regular. Reduzir 30 a 40% do volume de séries, mantendo o plano, alivia tendões e acelera ganhos. Pare se houver dor aguda.
              </p>
              <button
                type="button"
                onClick={() => setDismissedDeload(true)}
                className="min-h-11 mt-1 -ml-1 px-1 text-[0.75rem] font-bold text-[var(--cf-accent)]"
              >
                Entendido
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDismissedDeload(true)}
              aria-label="Dispensar sugestão de deload"
              className="min-h-11 min-w-11 -mt-1 -mr-1 flex items-center justify-center text-[var(--cf-muted)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {ROWS.map(({ id, icon: Icon, title, support, action }) => (
          <button
            key={id}
            type="button"
            onClick={() => handle(action)}
            aria-label={`Abrir ${title}`}
            className="w-full min-h-16 flex items-center gap-3 px-3 py-2 text-left rounded-[15px] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] transition active:scale-[0.99] hover:border-[var(--cf-green-line)]"
          >
            <span className="w-10 h-10 min-w-10 rounded-[11px] bg-[var(--cf-green-bg)] text-[var(--cf-accent)] flex items-center justify-center" aria-hidden="true">
              <Icon className="w-5 h-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.875rem] leading-tight font-bold cf-display">{title}</span>
              <span className="block text-[0.75rem] leading-snug text-[var(--cf-muted)] mt-0.5">{support}</span>
            </span>
            <ChevronRight className="w-[18px] h-[18px] ml-auto shrink-0 text-[var(--cf-muted)]" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
};
