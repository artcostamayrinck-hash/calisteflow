import { useEffect, useRef } from 'react';
import { Home, Dumbbell, Activity, User, Play } from 'lucide-react';
import { soundManager } from '../../utils/audio';

/** Áreas da navegação principal. Telas internas de Treinos continuam em NavTab. */
export type AreaTab = 'home' | 'treinos' | 'fisico' | 'perfil';
export type NavTab =
  | AreaTab
  | 'routines'
  | 'planner'
  | 'exercises'
  | 'history';

export function areaOf(tab: NavTab): AreaTab {
  if (tab === 'routines' || tab === 'planner' || tab === 'exercises' || tab === 'history') {
    return 'treinos';
  }
  return tab;
}

interface BottomNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  activeWorkoutRoutineTitle?: string | null;
  onResumeWorkout?: () => void;
}

const TABS: Array<{ id: AreaTab; label: string; aria: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Início', aria: 'Aba Início', Icon: Home },
  { id: 'treinos', label: 'Treinos', aria: 'Aba Treinos', Icon: Dumbbell },
  { id: 'fisico', label: 'Meu físico', aria: 'Aba Meu físico', Icon: Activity },
  { id: 'perfil', label: 'Perfil', aria: 'Aba Perfil', Icon: User },
];

export const BottomNav = ({
  activeTab,
  onTabChange,
  activeWorkoutRoutineTitle,
  onResumeWorkout,
}: BottomNavProps) => {
  const dockRef = useRef<HTMLDivElement>(null);
  const activeArea = areaOf(activeTab);

  // Expõe a altura real do dock para o banner de atualização ancorar sem chutar px.
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const offset = Math.max(0, Math.round(window.innerHeight - rect.top));
      document.documentElement.style.setProperty('--dock-top-offset', `${offset}px`);
      document.documentElement.style.setProperty('--dock-h', `${Math.round(rect.height)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, []);

  const handleTabClick = (tab: AreaTab) => {
    soundManager.triggerHaptic([30]);
    onTabChange(tab);
  };

  return (
    <div ref={dockRef} className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))] left-0 right-0 z-40 px-3 pointer-events-none flex flex-col items-center md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:left-4 md:right-auto md:px-0 md:items-stretch">
      {/* Active Workout Floating Banner */}
      {activeWorkoutRoutineTitle && onResumeWorkout && (
        <div className="w-full max-w-sm mb-2 pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-300 md:max-w-[136px]">
          <button
            onClick={() => {
              soundManager.triggerHaptic([50]);
              onResumeWorkout();
            }}
            className="w-full min-h-11 py-2.5 px-4 rounded-2xl bg-[#34d399] text-[#04120c] font-bold text-xs flex items-center justify-between shadow-xl active:scale-98 transition"
          >
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                <span className="animate-pulse inline-flex rounded-full h-2.5 w-2.5 bg-[#04120c]" />
              </span>
              <span className="truncate max-w-[200px]">Treino ativo: {activeWorkoutRoutineTitle}</span>
            </div>
            <span className="flex items-center gap-1 uppercase tracking-wider text-[0.75rem] bg-[var(--cf-accent-ink)]/10 px-2 py-0.5 rounded-[var(--cf-radius-sm)]">
              Retomar <Play className="w-3 h-3 fill-current ml-0.5" />
            </span>
          </button>
        </div>
      )}

      {/* Dock de 4 áreas: Início, Treinos, Meu físico, Perfil */}
      <nav
        aria-label="Navegação principal"
        className="w-full max-w-md pointer-events-auto rounded-3xl p-1.5 shadow-2xl border border-[var(--cf-border)] bg-[var(--cf-surface)]/95 backdrop-blur-2xl grid grid-cols-4 gap-1.5 md:w-[116px] md:max-w-none md:grid-cols-1 md:p-2 md:gap-1"
      >
        {TABS.map(({ id, label, aria, Icon }) => {
          const isActive = activeArea === id;
          return (
            <button
              key={id}
              onClick={() => handleTabClick(id)}
              aria-label={aria}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'text-[var(--cf-accent)] font-bold bg-[var(--cf-green-bg)]'
                  : 'text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface-2)]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
              <span className="text-[0.75rem] leading-tight tracking-wide">{label}</span>
              <span
                aria-hidden="true"
                className={`w-1 h-1 rounded-full ${isActive ? 'bg-[var(--cf-accent)]' : 'bg-transparent'}`}
              />
            </button>
          );
        })}
      </nav>
    </div>
  );
};