import React, { useState } from 'react';
import type {
  UserOnboardingProfile,
  FitnessGoal,
  ExerciseDifficulty,
  EquipmentType,
  JointLimitation,
} from '../../types';
import { getStoredUserProfile, saveUserProfile } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  X,
  User,
  Target,
  Dumbbell,
  Clock,
  Calendar,
  ShieldCheck,
  Save,
  Sparkles,
  Check,
  Sliders,
} from 'lucide-react';

interface TrainingProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated?: (profile: UserOnboardingProfile) => void;
}

const FITNESS_GOALS_LIST: Array<{ id: FitnessGoal; label: string; desc: string; emoji: string }> = [
  { id: 'forca', label: 'Força Máxima', desc: 'Progredir para cargas pesadas e skills estáticas', emoji: '⚡' },
  { id: 'hipertrofia', label: 'Hipertrofia Muscular', desc: 'Construção e volume muscular com peso corporal', emoji: '💪' },
  { id: 'resistencia', label: 'Resistência Muscular', desc: 'Altas repetições e resistência sob fadiga', emoji: '🔥' },
  { id: 'skills', label: 'Skills de Calistenia', desc: 'Handstand, Muscle-up, Front Lever, Planche', emoji: '🤸' },
  { id: 'condicionamento', label: 'Condicionamento & Queima', desc: 'Metabolismo acelerado e circuitos aeróbicos', emoji: '🏃' },
  { id: 'mobilidade', label: 'Mobilidade & Saúde Articular', desc: 'Flexibilidade ativa, postura e alívio de dores', emoji: '🧘' },
];

const DIFFICULTY_LEVELS: Array<{ id: ExerciseDifficulty; label: string; desc: string }> = [
  { id: 'Iniciante', label: 'Iniciante', desc: 'Desenvolvendo força básica (até 5 flexões ou 1 barra)' },
  { id: 'Intermediário', label: 'Intermediário', desc: 'Executa 10-15 flexões e 5-8 barras fixas com boa forma' },
  { id: 'Avançado', label: 'Avançado', desc: 'Domina flexões diamante, barras peito e paralelas com carga' },
  { id: 'Elite', label: 'Elite', desc: 'Executa Muscle-ups limpos, L-sit avançado e transições complexas' },
];

const EQUIPMENT_OPTIONS: Array<{ id: EquipmentType; label: string; icon: string }> = [
  { id: 'nenhum', label: 'Apenas Solo (Sem Equipamentos)', icon: '🥋' },
  { id: 'barra', label: 'Barra Fixa', icon: '🪵' },
  { id: 'paralelas', label: 'Barras Paralelas / Dips', icon: '🪜' },
  { id: 'argolas', label: 'Argolas Olímpicas', icon: '⭕' },
  { id: 'elastico', label: 'Elásticos / Minibands', icon: '🪢' },
  { id: 'banco', label: 'Banco / Sofá Firme', icon: '🛋️' },
  { id: 'parede', label: 'Parede Livre', icon: '🧱' },
  { id: 'cadeira', label: 'Cadeira Resistente', icon: '🪑' },
  { id: 'toalha', label: 'Toalha de Apoio', icon: '🧣' },
];

const JOINT_LIMITATIONS_LIST: Array<{ id: JointLimitation; label: string; tip: string }> = [
  { id: 'punho', label: 'Punhos / Mãos', tip: 'Evita hiperflexão dorsal sob carga e handstand direto' },
  { id: 'ombro', label: 'Ombros / Manguito', tip: 'Evita mergulhos profundos e sobrecargas no extremo de amplitude' },
  { id: 'joelho', label: 'Joelhos / Patela', tip: 'Substitui pistol squats e saltos de alto impacto' },
  { id: 'lombar', label: 'Coluna Lombar', tip: 'Filtra alavancas de retroversão forçada como dragon flag completo' },
];

export const TrainingProfileModal: React.FC<TrainingProfileModalProps> = ({
  isOpen,
  onClose,
  onProfileUpdated,
}) => {
  useBodyScrollLock(isOpen, onClose);

  const [stored] = useState<UserOnboardingProfile>(() => {
    const current = getStoredUserProfile();
    return (
      current || {
        goal: 'hipertrofia',
        secondaryGoals: ['forca'],
        level: 'Iniciante',
        equipments: ['nenhum', 'barra'],
        daysSelected: [1, 3, 5],
        durationMinutes: 30,
        focusMode: 'auto',
        limitations: [],
        preferences: {
          focusStyle: 'equilibrado',
          preferredRestSeconds: 60,
          includeWarmup: true,
          includeStretching: true,
        },
      }
    );
  });

  const [goal, setGoal] = useState<FitnessGoal>(stored.goal || 'hipertrofia');
  const [secondaryGoals, setSecondaryGoals] = useState<FitnessGoal[]>(stored.secondaryGoals || ['forca']);
  const [level, setLevel] = useState<ExerciseDifficulty>(
    stored.level === 'Nunca treinei' ? 'Iniciante' : (stored.level as ExerciseDifficulty) || 'Iniciante'
  );
  const [equipments, setEquipments] = useState<EquipmentType[]>(stored.equipments || ['nenhum']);
  const [durationMinutes, setDurationMinutes] = useState<15 | 20 | 30 | 45 | 60>(stored.durationMinutes || 30);
  const [frequencyDays, setFrequencyDays] = useState<number>(stored.daysSelected?.length || 3);
  const [limitations, setLimitations] = useState<JointLimitation[]>(stored.limitations || []);
  const [focusStyle, setFocusStyle] = useState<'equilibrado' | 'superiores' | 'inferiores' | 'skills_isometria'>(
    stored.preferences?.focusStyle || 'equilibrado'
  );
  const [preferredRestSeconds, setPreferredRestSeconds] = useState<number>(
    stored.preferences?.preferredRestSeconds || 60
  );
  const [includeWarmup, setIncludeWarmup] = useState<boolean>(stored.preferences?.includeWarmup ?? true);
  const [includeStretching, setIncludeStretching] = useState<boolean>(stored.preferences?.includeStretching ?? true);

  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const toggleSecondaryGoal = (g: FitnessGoal) => {
    soundManager.triggerHaptic([15]);
    if (g === goal) return;
    setSecondaryGoals(prev => (prev.includes(g) ? prev.filter(item => item !== g) : [...prev, g]));
  };

  const toggleEquipment = (eq: EquipmentType) => {
    soundManager.triggerHaptic([15]);
    setEquipments(prev => {
      if (eq === 'nenhum') {
        return prev.includes('nenhum') && prev.length > 1 ? prev.filter(e => e !== 'nenhum') : ['nenhum'];
      }
      const withoutNenhum = prev.filter(e => e !== 'nenhum');
      return withoutNenhum.includes(eq)
        ? withoutNenhum.filter(e => e !== eq).length > 0
          ? withoutNenhum.filter(e => e !== eq)
          : ['nenhum']
        : [...withoutNenhum, eq];
    });
  };

  const toggleLimitation = (lim: JointLimitation) => {
    soundManager.triggerHaptic([20]);
    setLimitations(prev => (prev.includes(lim) ? prev.filter(l => l !== lim) : [...prev, lim]));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    soundManager.triggerHaptic([40]);

    // Calcular dias selecionados baseado na frequência escolhida (ex: 3 dias -> Seg, Qua, Sex)
    const frequencyMap: Record<number, number[]> = {
      2: [2, 4], // Ter, Qui
      3: [1, 3, 5], // Seg, Qua, Sex
      4: [1, 2, 4, 5], // Seg, Ter, Qui, Sex
      5: [1, 2, 3, 4, 5], // Seg a Sex
      6: [1, 2, 3, 4, 5, 6], // Seg a Sáb
    };
    const daysSelected = frequencyMap[frequencyDays] || [1, 3, 5];

    const updatedProfile: UserOnboardingProfile = {
      ...stored,
      goal,
      secondaryGoals,
      level,
      equipments,
      durationMinutes,
      daysSelected,
      limitations,
      preferences: {
        focusStyle,
        preferredRestSeconds,
        includeWarmup,
        includeStretching,
      },
      updatedAt: new Date().toISOString(),
    };

    saveUserProfile(updatedProfile);
    if (onProfileUpdated) {
      onProfileUpdated(updatedProfile);
    }

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 700);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--cf-overlay)] backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[min(92dvh,calc(100dvh-2rem))] sm:max-h-[88dvh] bg-[var(--cf-bg)] border border-[var(--cf-border)] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-[var(--cf-border)] flex items-center justify-between shrink-0 bg-[var(--cf-surface)]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)] flex items-center justify-center shrink-0">
              <User className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[0.75rem] font-semibold uppercase tracking-widest text-[var(--cf-accent)] block">
                CalisteFlow 2.0 • Local-First
              </span>
              <h2 id="profile-modal-title" className="text-[1rem] sm:text-[1.25rem] font-bold text-[var(--cf-text)] tracking-tight">
                Meu Perfil de Treinamento
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2.5 rounded-full bg-[var(--cf-surface-2)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-track)] transition min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Fechar perfil"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com Rolagem */}
        <form onSubmit={handleSave} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Mensagem de privacidade */}
          <div className="p-3.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] border border-[var(--cf-border)] flex items-center gap-3 text-[0.75rem] text-[var(--cf-muted)]">
            <ShieldCheck className="w-5 h-5 text-[var(--cf-accent)] shrink-0" />
            <span>
              Suas preferências ficam salvas exclusivamente na memória local do seu dispositivo. Nenhum dado pessoal invasivo é transmitido ou vendido.
            </span>
          </div>

          {/* 1. Nível de Experiência */}
          <div className="space-y-2.5">
            <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--cf-accent)]" />
              1. Nível de Experiência na Calistenia
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DIFFICULTY_LEVELS.map(lvl => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([15]);
                    setLevel(lvl.id);
                  }}
                  className={`p-3 rounded-[var(--cf-radius-md)] border text-left transition active:scale-[0.98] ${
                    level === lvl.id
                      ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-text)]'
                      : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-green-line)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{lvl.label}</span>
                    {level === lvl.id && <Check className="w-4 h-4 text-[var(--cf-accent)] stroke-[3]" />}
                  </div>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1 leading-snug">{lvl.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Objetivo Principal e Secundários */}
          <div className="space-y-2.5">
            <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--cf-accent)]" />
              2. Objetivo Principal do Treino
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FITNESS_GOALS_LIST.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([20]);
                    setGoal(g.id);
                    setSecondaryGoals(prev => prev.filter(item => item !== g.id));
                  }}
                  className={`p-3 rounded-[var(--cf-radius-md)] border text-left transition active:scale-[0.98] ${
                    goal === g.id
                      ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-text)]'
                      : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-green-line)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm flex items-center gap-2">
                      <span>{g.emoji}</span>
                      {g.label}
                    </span>
                    {goal === g.id && <Check className="w-4 h-4 text-[var(--cf-accent)] stroke-[3]" />}
                  </div>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1 leading-snug">{g.desc}</p>
                </button>
              ))}
            </div>

            {/* Objetivos Secundários */}
            <div className="pt-2">
              <span className="text-[0.75rem] font-semibold text-[var(--cf-muted)] block mb-1.5">
                Objetivos Secundários (Toque para marcar/desmarcar):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FITNESS_GOALS_LIST.filter(g => g.id !== goal).map(g => {
                  const isSelected = secondaryGoals.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleSecondaryGoal(g.id)}
                      className={`px-3 py-1.5 rounded-[var(--cf-radius-md)] text-xs font-bold transition active:scale-95 flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border border-[var(--cf-green-line)]'
                          : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border border-[var(--cf-border)] hover:text-[var(--cf-text)]'
                      }`}
                    >
                      <span>{g.emoji}</span>
                      <span>{g.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Equipamentos Disponíveis */}
          <div className="space-y-2.5">
            <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-[var(--cf-accent)]" />
              3. Equipamentos que Você Possui
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EQUIPMENT_OPTIONS.map(eq => {
                const isSelected = equipments.includes(eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => toggleEquipment(eq.id)}
                    className={`p-2.5 rounded-[var(--cf-radius-md)] border text-left transition active:scale-95 flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
                        : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    <span className="text-lg shrink-0">{eq.icon}</span>
                    <span className="text-xs font-bold leading-tight">{eq.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Tempo Disponível por Sessão & Frequência Semanal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Tempo Disponível */}
            <div className="space-y-2">
              <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--cf-accent)]" />
                4. Tempo por Treino
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {([15, 20, 30, 45, 60] as const).map(mins => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setDurationMinutes(mins);
                    }}
                    className={`py-2 rounded-[var(--cf-radius-md)] text-xs font-bold transition active:scale-95 ${
                      durationMinutes === mins
                        ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]'
                        : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border border-[var(--cf-border)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            {/* Frequência Semanal */}
            <div className="space-y-2">
              <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--cf-accent)]" />
                5. Dias por Semana
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[2, 3, 4, 5, 6].map(days => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([15]);
                      setFrequencyDays(days);
                    }}
                    className={`py-2 rounded-[var(--cf-radius-md)] text-xs font-bold transition active:scale-95 ${
                      frequencyDays === days
                        ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]'
                        : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border border-[var(--cf-border)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    {days}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. Preferências de Treinamento */}
          <div className="space-y-3 p-4 rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] border border-[var(--cf-border)]">
            <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--cf-accent)]" />
              6. Preferências de Treinamento
            </span>

            {/* Foco de Distribuição */}
            <div>
              <span className="text-[0.75rem] font-semibold text-[var(--cf-muted)] block mb-1.5">Divisão Preferida:</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { id: 'equilibrado', label: 'Equilibrado' },
                  { id: 'superiores', label: 'Foco Superiores' },
                  { id: 'inferiores', label: 'Foco Pernas' },
                  { id: 'skills_isometria', label: 'Skills & Isometrias' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFocusStyle(opt.id as any)}
                    className={`py-1.5 px-2 rounded-[var(--cf-radius-md)] text-[0.75rem] font-bold transition ${
                      focusStyle === opt.id
                        ? 'bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] text-[var(--cf-accent)]'
                        : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] border border-[var(--cf-border)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Descanso Padrão */}
            <div>
              <span className="text-[0.75rem] font-semibold text-[var(--cf-muted)] block mb-1.5">Descanso Entre Séries:</span>
              <div className="flex gap-2">
                {[30, 45, 60, 90, 120].map(sec => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setPreferredRestSeconds(sec)}
                    className={`flex-1 py-1 rounded-[var(--cf-radius-md)] text-[0.75rem] font-bold font-mono transition ${
                      preferredRestSeconds === sec
                        ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]'
                        : 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] border border-[var(--cf-border)]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Inclusão de Aquecimento e Alongamento */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIncludeWarmup(!includeWarmup)}
                className={`p-2.5 rounded-[var(--cf-radius-md)] border text-xs font-bold flex items-center justify-between transition ${
                  includeWarmup
                    ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
                    : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-muted)]'
                }`}
              >
                <span>Aquecimento Articular</span>
                <span className={`w-3.5 h-3.5 rounded-full ${includeWarmup ? 'bg-[var(--cf-accent)]' : 'bg-[var(--cf-track)]'}`} />
              </button>

              <button
                type="button"
                onClick={() => setIncludeStretching(!includeStretching)}
                className={`p-2.5 rounded-[var(--cf-radius-md)] border text-xs font-bold flex items-center justify-between transition ${
                  includeStretching
                    ? 'bg-[var(--cf-green-bg)] border-[var(--cf-green-line)] text-[var(--cf-accent)]'
                    : 'bg-[var(--cf-surface-2)] border-[var(--cf-border)] text-[var(--cf-muted)]'
                }`}
              >
                <span>Alongamento Final</span>
                <span className={`w-3.5 h-3.5 rounded-full ${includeStretching ? 'bg-[var(--cf-accent)]' : 'bg-[var(--cf-track)]'}`} />
              </button>
            </div>
          </div>

          {/* 6. Limitações articulares para adaptar sugestões de treino */}
          <div className="space-y-2.5">
            <label className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--cf-text)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--cf-danger)]" />
              7. Desconfortos ou Limitações Articulares
            </label>
            <p className="text-[0.75rem] text-[var(--cf-muted)]">
              Selecione caso sinta dor ou recomendação médica em alguma região. O gerador filtrará automaticamente exercícios com torque articular excessivo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {JOINT_LIMITATIONS_LIST.map(lim => {
                const isSelected = limitations.includes(lim.id);
                return (
                  <button
                    key={lim.id}
                    type="button"
                    onClick={() => toggleLimitation(lim.id)}
                    className={`p-3 rounded-[var(--cf-radius-md)] border text-left transition active:scale-95 ${
                      isSelected
                        ? 'bg-[var(--cf-danger-bg)] border-[var(--cf-danger)] text-[var(--cf-danger)]'
                        : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-text)] hover:border-[var(--cf-green-line)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{lim.label}</span>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[0.75rem] ${
                          isSelected ? 'bg-[var(--cf-danger)] text-[var(--cf-accent-ink)] font-bold' : 'border border-[var(--cf-border)]'
                        }`}
                      >
                        {isSelected ? '✓' : ''}
                      </span>
                    </div>
                    <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1">{lim.tip}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rodapé do Form */}
          <div className="pt-4 border-t border-[var(--cf-border)] flex items-center justify-end gap-3 sticky bottom-0 bg-[var(--cf-bg)] py-3 -mx-4 px-4 sm:-mx-6 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] border border-[var(--cf-border)] text-[0.75rem] font-semibold text-[var(--cf-text)] hover:bg-[var(--cf-track)] min-h-11"
            >
              Cancelar
            </button>

            <button
              type="submit"
              className={`px-6 py-2.5 rounded-[var(--cf-radius-md)] font-bold text-[0.8125rem] sm:text-[0.875rem] flex items-center gap-2 transition active:scale-[0.98] min-h-11 ${
                savedSuccess
                  ? 'bg-[var(--cf-accent-strong)] text-[var(--cf-accent-ink)]'
                  : 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] hover:bg-[var(--cf-accent-strong)]'
              }`}
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Perfil Salvo com Sucesso!</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Salvar Perfil de Treino</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

