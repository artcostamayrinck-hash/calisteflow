import React from 'react';
import { CalendarDays, Dumbbell, Layers, BookOpen, History, ChevronRight } from 'lucide-react';
import type { NavTab } from '../layout/BottomNav';

interface TreinosHubViewProps {
  onOpen: (tab: NavTab) => void;
  onOpenPrograms: () => void;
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

export const TreinosHubView: React.FC<TreinosHubViewProps> = ({ onOpen, onOpenPrograms }) => {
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