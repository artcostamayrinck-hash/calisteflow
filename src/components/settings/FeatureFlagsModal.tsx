import React, { useState } from 'react';
import { X, Sliders, RotateCcw } from 'lucide-react';
import {
  getFeatureFlags,
  setFeatureFlag,
  resetFeatureFlags,
  type FeatureFlags,
} from '../../utils/featureFlags';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface FeatureFlagsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface FlagConfig {
  key: keyof FeatureFlags;
  title: string;
  description: string;
  experimental?: boolean;
}

const FLAGS_CONFIG: FlagConfig[] = [
  {
    key: 'skillTree',
    title: 'Árvore de Habilidades & Gamificação',
    description: 'Navegação por 8 categorias motoras, 22 skills e critérios de maestria.',
  },
  {
    key: 'structuredPrograms',
    title: 'Programas Estruturados Multi-Semanas',
    description: '6 programas progressivos completos com metas semanais e critérios de formatura.',
  },
  {
    key: 'smartWorkoutGenerator',
    title: 'Gerador Inteligente de Treinos',
    description: 'Prescrição personalizada baseada em nível, tempo e restrições articulares.',
  },
  {
    key: 'audioCoach',
    title: 'Audio Coach Mãos-Livres',
    description: 'Instruções vocais faladas via SpeechSynthesis durante o treino.',
  },
  {
    key: 'soundEffects',
    title: 'Efeitos Sonoros & Vibração Tátil',
    description: 'Sons sintetizados na Web Audio API e vibração háptica nos botões.',
  },
  {
    key: 'experimentalPoseCamera',
    title: 'Análise por Câmera (Experimental)',
    description: 'Detecção de amplitude e ângulo articular via visão computacional no dispositivo.',
    experimental: true,
  },
  {
    key: 'advancedBiometrics',
    title: 'Integração de Sensores (Experimental)',
    description: 'Conexão Bluetooth LE com monitores cardíacos e sensores de potência.',
    experimental: true,
  },
];

export const FeatureFlagsModal: React.FC<FeatureFlagsModalProps> = ({ isOpen, onClose }) => {
  const [flags, setFlags] = useState<FeatureFlags>(getFeatureFlags);
  useBodyScrollLock(isOpen, onClose);

  if (!isOpen) return null;

  const handleToggle = (key: keyof FeatureFlags) => {
    soundManager.triggerHaptic([20]);
    const nextVal = !flags[key];
    const updated = setFeatureFlag(key, nextVal);
    setFlags(updated);
  };

  const handleReset = () => {
    soundManager.triggerHaptic([30]);
    const def = resetFeatureFlags();
    setFlags(def);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="flags-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    >
      <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 id="flags-modal-title" className="text-sm font-bold text-white flex items-center gap-1.5">
                Controle de Recursos (Flags)
              </h2>
              <p className="text-[11px] text-slate-400">Gerenciador centralizado de módulos e experimentos</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {FLAGS_CONFIG.map(cfg => {
            const isEnabled = flags[cfg.key];
            return (
              <div
                key={cfg.key}
                onClick={() => handleToggle(cfg.key)}
                className={`p-3 rounded-xl border transition cursor-pointer flex items-start justify-between gap-3 ${
                  isEnabled
                    ? 'bg-purple-500/10 border-purple-500/30'
                    : 'bg-white/5 border-white/5 opacity-75 hover:opacity-100'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-bold text-white truncate">{cfg.title}</span>
                    {cfg.experimental && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
                        Lab
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{cfg.description}</p>
                </div>

                <div
                  className={`w-9 h-5 rounded-full p-0.5 transition shrink-0 ${
                    isEnabled ? 'bg-purple-500' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      isEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-white/10 bg-slate-900/90 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-white/5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Padrões</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-bold text-xs cursor-pointer shadow-md transition"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
};
