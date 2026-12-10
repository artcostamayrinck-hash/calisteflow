import React, { useState } from 'react';
import { CalendarDays, Dumbbell, Layers, BookOpen, History, ChevronRight, ShieldAlert, X } from 'lucide-react';
import type { NavTab } from '../layout/BottomNav';
import type { WorkoutSession } from '../../types';

interface TreinosHubViewProps {
  onOpen: (tab: NavTab) => void;
  onOpenPrograms: () => void;
  history: WorkoutSession[];
}

const ROWS: Array<{
  id: string;
  icon: React.ElementType;
  title: string;
  support: string;
  action: 'planner' | 'routines' | 'programs' | 'exercises' | 'history';
}> = [
  { id: 'semana', icon: CalendarDays, title: 'Semana', support: 'Seu plano dos 7 dias', action: 'planner' },
  { id: 'rotinas', icon: Dumbbell, title: 'Rotinas', support: 'Treinos prontos e os seus', action: 'routines' },
  { id: 'programas', icon: Layers, title: 'Programas', support: 'Planos guiados, semana a semana', action: 'programs' },
  { id: 'biblioteca', icon: BookOpen, title: 'Biblioteca', support: 'Exercícios, execução e músculos', action: 'exercises' },
  { id: 'historico', icon: History, title: 'Histórico', support: 'Sessões e treinos anteriores', action: 'history' },
];

export const TreinosHubView: React.FC<TreinosHubViewProps> = ({ onOpen, onOpenPrograms, history }) => {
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
    if (action === 'programs') onOpenPrograms();
    else onOpen(action);
  };

  return (
    <section aria-labelledby="treinos-title" data-view="treinos-hub">
      <h1 id="treinos-title" className="text-[25px] leading-tight font-bold tracking-tight text-[#ededed] [font-family:Bahnschrift,'Segoe UI',system-ui,sans-serif]">
        Treinos
      </h1>
      <p className="text-[13px] leading-snug text-[#a3a3a3] mb-4">
        Seu plano, rotinas, programas e biblioteca.
      </p>

      {isDeloadRecommended && !dismissedDeload && (
        <div data-block="deload" className="mb-4 rounded-[15px] border border-[#34755b] bg-[#123024] p-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-[18px] h-[18px] shrink-0 text-[#34d399] mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-[0.08em] font-bold text-[#34d399] [font-family:Bahnschrift,'Segoe UI',system-ui,sans-serif]">
                Recuperação &amp; supercompensação
              </p>
              <p className="text-[13px] leading-snug font-bold text-[#ededed] mt-0.5">
                Sugestão de semana de deload
              </p>
              <p className="text-[12px] leading-snug text-[#d4d4d4] mt-1">
                Quatro semanas seguidas de treino regular. Reduzir 30 a 40% do volume de séries, mantendo o plano, alivia tendões e acelera ganhos. Pare se houver dor aguda.
              </p>
              <button
                type="button"
                onClick={() => setDismissedDeload(true)}
                className="min-h-11 mt-1 -ml-1 px-1 text-[12px] font-bold text-[#34d399]"
              >
                Entendido
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDismissedDeload(true)}
              aria-label="Dispensar sugestão de deload"
              className="min-h-11 min-w-11 -mt-1 -mr-1 flex items-center justify-center text-[#a3a3a3]"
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
            className="w-full min-h-16 flex items-center gap-3 px-3 py-2 text-left rounded-[15px] bg-[#141414] border border-[#2a2a2a] text-[#ededed] transition active:scale-[0.99] hover:border-[#34755b]"
          >
            <span className="w-10 h-10 min-w-10 rounded-[11px] bg-[#123024] text-[#34d399] flex items-center justify-center" aria-hidden="true">
              <Icon className="w-5 h-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] leading-tight font-bold [font-family:Bahnschrift,'Segoe UI',system-ui,sans-serif]">{title}</span>
              <span className="block text-[12px] leading-snug text-[#a3a3a3] mt-0.5">{support}</span>
            </span>
            <ChevronRight className="w-[18px] h-[18px] ml-auto shrink-0 text-[#a3a3a3]" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
};