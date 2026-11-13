import React, { useState, useEffect } from 'react';
import type { Routine } from '../../types';
import { soundManager } from '../../utils/audio';
import {
  ShieldAlert,
  Play,
  Pause,
  SkipForward,
  CheckCircle2,
  ChevronRight,
  Flame,
  Activity,
  AlertTriangle,
} from 'lucide-react';

interface WarmupChecklistModalProps {
  routine: Routine;
  onComplete: () => void;
  onSkip: () => void;
}

interface WarmupDrill {
  id: string;
  title: string;
  targetJoint: string;
  durationSeconds: number;
  instruction: string;
  emphasis?: boolean;
}

export const WarmupChecklistModal: React.FC<WarmupChecklistModalProps> = ({
  routine,
  onComplete,
  onSkip,
}) => {
  // Detecta se a rotina exige forte apoio de mãos/punhos
  const hasHandSupport = routine.exercises.some(e => {
    const id = (e.exerciseId || '').toLowerCase();
    return (
      id.includes('flexao') ||
      id.includes('pushup') ||
      id.includes('prancha') ||
      id.includes('plank') ||
      id.includes('handstand') ||
      id.includes('paralela') ||
      id.includes('dip') ||
      id.includes('l-sit') ||
      id.includes('frog') ||
      id.includes('crow')
    );
  });

  const drills: WarmupDrill[] = [
    {
      id: 'punhos',
      title: 'Mobilidade Ativa de Punhos & Dedos',
      targetJoint: 'Punhos & Antebraço',
      durationSeconds: 45,
      instruction:
        'Círculos lentos com as mãos entrelaçadas e pressão suave dos punhos contra o solo em flexão e extensão.',
      emphasis: hasHandSupport,
    },
    {
      id: 'ombros',
      title: 'Círculos de Braço & Manguito Rotador',
      targetJoint: 'Ombros & Escápulas',
      durationSeconds: 45,
      instruction:
        'Grandes rotações para frente e para trás, mantendo a postura ereta e ativando a musculatura estabilizadora.',
    },
    {
      id: 'escapulas',
      title: 'Retração & Protração Escapular (Gato-Vaca)',
      targetJoint: 'Escápulas & Coluna Torácica',
      durationSeconds: 45,
      instruction:
        'Em quatro apoios, afaste bem as escápulas empurrando o chão e depois una-as suavemente sem dobrar os cotovelos.',
    },
    {
      id: 'quadril_geral',
      title: 'Rotação Torácica & Ativação Geral',
      targetJoint: 'Quadril, Tornozelos & Core',
      durationSeconds: 45,
      instruction:
        'Agachamento dinâmico leve e rotações de tronco lentas para elevar a temperatura corporal e soltar a cápsula sinovial.',
    },
  ];

  const [currentStep, setCurrentStep] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(drills[0].durationSeconds);
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [showSkipConfirmation, setShowSkipConfirmation] = useState<boolean>(false);

  const activeDrill = drills[currentStep];

  // Cronômetro do exercício de aquecimento atual
  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          soundManager.playCountdownBeep();
          if (currentStep < drills.length - 1) {
            const nextIdx = currentStep + 1;
            setCurrentStep(nextIdx);
            return drills[nextIdx].durationSeconds;
          } else {
            soundManager.playSuccessChime();
            onComplete();
            return 0;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, currentStep, drills, onComplete]);

  const handleNextDrill = () => {
    soundManager.triggerHaptic([30]);
    if (currentStep < drills.length - 1) {
      const nextIdx = currentStep + 1;
      setCurrentStep(nextIdx);
      setSecondsLeft(drills[nextIdx].durationSeconds);
    } else {
      soundManager.playSuccessChime();
      onComplete();
    }
  };

  const handleConfirmSkip = () => {
    setShowSkipConfirmation(false);
    onSkip();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="warmup-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-slate-950/85 backdrop-blur-xl animate-fade-in"
    >
      <div className="relative w-full max-w-lg bg-[#0c1220] border border-emerald-500/30 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Activity className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                Segurança Articular
              </span>
              <h2 id="warmup-title" className="text-base sm:text-lg font-black text-white leading-tight">
                Aquecimento Articular (3 min)
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSkipConfirmation(true)}
            className="text-xs font-bold text-slate-400 hover:text-slate-200 min-h-[44px] px-2.5 py-1 rounded-xl glass-card active:scale-95 transition"
          >
            Pular
          </button>
        </div>

        {/* Alerta de Apoio de Mãos / Ênfase em Punhos */}
        {hasHandSupport && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-amber-200">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-300">Ênfase em Punhos Recomendada</p>
              <p className="text-[11px] text-amber-200/80 leading-relaxed">
                Seu treino contém flexões, pranchas ou apoios de solo. Prepare a flexibilidade e a
                sinóvia dos punhos para absorver a carga corporal com conforto.
              </p>
            </div>
          </div>
        )}

        {/* Barra de Progresso dos 4 Movimentos */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] font-bold text-slate-400">
            <span>Passo {currentStep + 1} de {drills.length}</span>
            <span>{activeDrill.targetJoint}</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {drills.map((drill, idx) => (
              <div
                key={drill.id}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx < currentStep
                    ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50'
                    : idx === currentStep
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 animate-pulse'
                    : 'bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Card do Exercício Atual de Aquecimento */}
        <div className="glass-card rounded-2xl p-4 sm:p-5 border border-white/10 flex flex-col items-center text-center space-y-3 relative overflow-hidden">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Flame className="w-6 h-6 text-amber-400" />
          </div>

          <div>
            <h3 className="text-base sm:text-lg font-black text-white">{activeDrill.title}</h3>
            <p className="text-xs text-slate-300 mt-1 max-w-sm leading-relaxed">
              {activeDrill.instruction}
            </p>
          </div>

          {/* Cronômetro Gigante */}
          <div className="py-1">
            <div
              className="font-mono text-5xl sm:text-6xl font-black text-emerald-400 tracking-wider tabular-nums"
              aria-hidden="true"
            >
              {secondsLeft}s
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tempo Restante do Exercício
            </span>
          </div>

          {/* Controles do Aquecimento */}
          <div className="flex items-center gap-3 w-full justify-center pt-1">
            <button
              type="button"
              onClick={() => setIsRunning(!isRunning)}
              className="h-12 min-h-[48px] px-5 rounded-2xl glass-card border border-white/10 font-bold text-xs text-slate-200 active:scale-95 flex items-center gap-2"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isRunning ? 'Pausar' : 'Retomar'}</span>
            </button>
            <button
              type="button"
              onClick={handleNextDrill}
              className="h-12 min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs active:scale-95 flex items-center gap-2 shadow-lg shadow-emerald-500/20"
            >
              <span>{currentStep === drills.length - 1 ? 'Iniciar Treino de Força' : 'Próximo Movimento'}</span>
              <ChevronRight className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Botão de Finalização Rápida de Aquecimento */}
        <button
          type="button"
          onClick={() => {
            soundManager.playSuccessChime();
            onComplete();
          }}
          className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-xs hover:bg-emerald-500/25 active:scale-95 transition flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Já estou aquecido — Iniciar Treino Diretamente</span>
        </button>

        {/* Diálogo de Confirmação para Pular */}
        {showSkipConfirmation && (
          <div className="absolute inset-0 z-20 bg-slate-950/95 backdrop-blur-md rounded-3xl p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h4 className="text-base font-black text-white">Pular Aquecimento Articular?</h4>
              <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                Na calistenia, tendões de punhos e ombros suportam alavancas pesadas. O aquecimento
                mobiliza a sinóvia e previne estiramentos.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 w-full max-w-xs pt-2">
              <button
                type="button"
                onClick={() => setShowSkipConfirmation(false)}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500 text-slate-950 font-black text-xs active:scale-95 shadow-lg shadow-emerald-500/20"
              >
                Voltar e Continuar Aquecendo
              </button>
              <button
                type="button"
                onClick={handleConfirmSkip}
                className="w-full min-h-[48px] py-2.5 rounded-2xl glass-card border border-rose-500/30 text-rose-300 font-bold text-xs hover:bg-rose-500/10 active:scale-95"
              >
                Pular Mesmo Assim
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
