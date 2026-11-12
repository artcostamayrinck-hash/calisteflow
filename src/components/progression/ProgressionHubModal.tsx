import React, { useState, useMemo } from 'react';
import type { WorkoutStats, WorkoutSession, PersonalRecord, Routine, WeeklyPlan, MuscleGroup } from '../../types';
import type {
  SkillCategory,
  TechnicalSkill,
  UserSkillProgress,
  StructuredProgram,
  UserProgramEnrollment,
  TrainingGoal,
  PerformanceProfile,
  PerformanceReport,
  GoalCategory,
} from '../../types/progression';
import { SKILL_CATEGORIES_CONFIG, SKILL_TREE_NODES } from '../../data/skillsData';
import { STRUCTURED_PROGRAMS } from '../../data/programsData';
import { INITIAL_TRAINING_GOALS } from '../../data/trainingGoalsData';
import { MUSCLE_LABELS } from '../../data/exercisesData';
import {
  getSkillProgressMap,
  saveSkillProgress,
  getProgramEnrollments,
  getActiveProgram,
  enrollInProgram,
  completeProgramSession,
  pauseProgram,
  resumeProgram,
  abandonProgram,
  restartProgram,
  getTrainingGoals,
  saveTrainingGoal,
  updateTrainingGoalProgress,
  toggleTrainingGoalCompleted,
  deleteTrainingGoal,
  calculatePerformanceProfile,
  generatePerformanceReport,
} from '../../utils/progressionStorage';
import { getStoredWeeklyPlan } from '../../utils/storage';
import { SkillDetailModal } from './SkillDetailModal';
import { ProgramDetailModal } from './ProgramDetailModal';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  X,
  TrendingUp,
  Calendar,
  Target,
  BarChart3,
  ChevronRight,
  CheckCircle2,
  Plus,
  Trash2,
  Award,
  Search,
  Check,
  BookOpen,
} from 'lucide-react';

interface ProgressionHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: WorkoutStats;
  history: WorkoutSession[];
  personalRecords: Record<string, PersonalRecord>;
  weeklyPlan?: WeeklyPlan;
  onStartRoutine: (routine: Routine) => void;
  onOpenExerciseDetails?: (exerciseId: string) => void;
  initialTab?: 'skills' | 'programs' | 'goals' | 'reports';
}

export const ProgressionHubModal: React.FC<ProgressionHubModalProps> = ({
  isOpen,
  onClose,
  stats,
  history,
  personalRecords,
  weeklyPlan: initialWeeklyPlan,
  onStartRoutine,
  onOpenExerciseDetails,
  initialTab = 'skills',
}) => {
  useBodyScrollLock(isOpen, onClose);

  const [activeTab, setActiveTab] = useState<'skills' | 'programs' | 'goals' | 'reports'>(initialTab);
  const [selectedSkillCategory, setSelectedSkillCategory] = useState<SkillCategory | 'todas'>('todas');
  const [skillSearchQuery, setSkillSearchQuery] = useState<string>('');
  const [inspectingSkill, setInspectingSkill] = useState<TechnicalSkill | null>(null);
  const [inspectingProgram, setInspectingProgram] = useState<StructuredProgram | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'monthly'>('weekly');

  // Goals State & Add Goal Modal
  const [goalsList, setGoalsList] = useState<TrainingGoal[]>(() => getTrainingGoals());
  const [showAddGoalModal, setShowAddGoalModal] = useState<boolean>(false);
  const [newGoalTitle, setNewGoalTitle] = useState<string>('');
  const [newGoalCategory, setNewGoalCategory] = useState<GoalCategory>('repeticoes');
  const [newGoalTarget, setNewGoalTarget] = useState<number>(10);
  const [newGoalCurrent, setNewGoalCurrent] = useState<number>(0);
  const [newGoalUnit, setNewGoalUnit] = useState<string>('reps');
  const [newGoalTargetDate, setNewGoalTargetDate] = useState<string>('');
  const [newGoalNotes, setNewGoalNotes] = useState<string>('');

  // Skills & Programs storage states
  const [skillsProgress, setSkillsProgress] = useState<Record<string, UserSkillProgress>>(() => getSkillProgressMap());
  const [programEnrollments, setProgramEnrollments] = useState<UserProgramEnrollment[]>(() => getProgramEnrollments());

  const weeklyPlan = useMemo(() => initialWeeklyPlan || getStoredWeeklyPlan(), [initialWeeklyPlan]);

  // Performance Profile
  const performanceProfile: PerformanceProfile = useMemo(
    () => calculatePerformanceProfile(history, stats, personalRecords),
    [history, stats, personalRecords, skillsProgress, goalsList, programEnrollments]
  );

  // Performance Report
  const performanceReport: PerformanceReport = useMemo(
    () => generatePerformanceReport(reportPeriod, history, personalRecords, weeklyPlan),
    [reportPeriod, history, personalRecords, weeklyPlan]
  );

  const activeProgramEnrollment = useMemo(() => getActiveProgram(), [programEnrollments]);

  // Filtering skills
  const filteredSkills = useMemo(() => {
    return SKILL_TREE_NODES.filter(skill => {
      const matchesCategory = selectedSkillCategory === 'todas' || skill.category === selectedSkillCategory;
      const matchesSearch =
        skillSearchQuery.trim() === '' ||
        skill.name.toLowerCase().includes(skillSearchQuery.toLowerCase()) ||
        skill.description.toLowerCase().includes(skillSearchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedSkillCategory, skillSearchQuery]);

  // Skill status toggle
  const handleUpdateSkillStatus = (skillId: string, status: any, stepIndex?: number) => {
    const updatedMap = saveSkillProgress(skillId, status, stepIndex);
    setSkillsProgress({ ...updatedMap });
  };

  // Goals actions
  const handleSaveNewGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;

    soundManager.triggerHaptic([30]);
    saveTrainingGoal({
      title: newGoalTitle.trim(),
      description: newGoalNotes.trim() || 'Meta personalizada de desenvolvimento atlético.',
      category: newGoalCategory,
      targetValue: Number(newGoalTarget) || 1,
      currentValue: Number(newGoalCurrent) || 0,
      unit: newGoalUnit.trim() || 'reps',
      targetDate: newGoalTargetDate || undefined,
      completed: (Number(newGoalCurrent) || 0) >= (Number(newGoalTarget) || 1),
      notes: newGoalNotes.trim() || undefined,
    });

    setGoalsList(getTrainingGoals());
    setShowAddGoalModal(false);
    setNewGoalTitle('');
    setNewGoalNotes('');
    setNewGoalTarget(10);
    setNewGoalCurrent(0);
    setNewGoalTargetDate('');
  };

  const handleUpdateGoalVal = (goalId: string, delta: number) => {
    soundManager.triggerHaptic([15]);
    const goal = goalsList.find(g => g.id === goalId);
    if (!goal) return;
    const nextVal = Math.max(0, goal.currentValue + delta);
    updateTrainingGoalProgress(goalId, nextVal);
    setGoalsList(getTrainingGoals());
  };

  const handleToggleGoalCompleted = (goalId: string) => {
    soundManager.triggerHaptic([30]);
    toggleTrainingGoalCompleted(goalId);
    setGoalsList(getTrainingGoals());
  };

  const handleDeleteGoal = (goalId: string) => {
    soundManager.triggerHaptic([20]);
    deleteTrainingGoal(goalId);
    setGoalsList(getTrainingGoals());
  };

  const handleLoadPresetGoals = () => {
    soundManager.triggerHaptic([30]);
    for (const preset of INITIAL_TRAINING_GOALS) {
      if (!goalsList.some(g => g.id === preset.id || g.title === preset.title)) {
        saveTrainingGoal(preset);
      }
    }
    setGoalsList(getTrainingGoals());
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="progression-hub-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[min(94dvh,calc(100dvh-1.5rem))] glass-panel border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden bg-slate-950/95"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="progression-hub-title" className="text-base sm:text-lg font-black text-slate-100">
                  Progressão Técnica & Performance
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold">
                  {performanceProfile.totalWorkouts} treinos • {performanceProfile.masteredSkillsCount} skills dominadas
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium hidden sm:block">
                Acompanhamento analítico de habilidades calistênicas, metas mensuráveis e programas estruturados.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Fechar painel de progressão"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition active:scale-95 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Professional Tabs Navigation */}
        <div className="flex items-center gap-1 p-2 sm:px-5 border-b border-white/10 shrink-0 bg-slate-950/80 overflow-x-auto no-scrollbar">
          {[
            {
              id: 'skills',
              label: 'Progressão Técnica',
              icon: BookOpen,
              count: `${performanceProfile.masteredSkillsCount}/${performanceProfile.totalSkillsCount}`,
            },
            {
              id: 'programs',
              label: 'Programas de Treino',
              icon: Calendar,
              badge: activeProgramEnrollment ? '1 Ativo' : undefined,
            },
            {
              id: 'goals',
              label: 'Objetivos Pessoais',
              icon: Target,
              count: `${performanceProfile.completedGoalsCount}/${goalsList.length}`,
            },
            {
              id: 'reports',
              label: 'Relatórios de Desempenho',
              icon: BarChart3,
            },
          ].map(tab => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundManager.triggerHaptic([15]);
                  setActiveTab(tab.id as any);
                }}
                className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 cursor-pointer active:scale-95 ${
                  isSelected
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-md glow-emerald'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                      isSelected ? 'bg-slate-950/30 text-slate-950 font-mono font-bold' : 'bg-white/10 text-slate-400 font-mono'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.badge && (
                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-cyan-400 text-slate-950">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ======================================================== */}
        {/* ABA 1: PROGRESSÃO TÉCNICA (HABILIDADES)                  */}
        {/* ======================================================== */}
        {activeTab === 'skills' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Category Filter Pills & Search */}
            <div className="p-3 border-b border-white/5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0 bg-slate-900/40">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedSkillCategory('todas')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer active:scale-95 ${
                    selectedSkillCategory === 'todas'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  Todas ({SKILL_TREE_NODES.length})
                </button>
                {(Object.keys(SKILL_CATEGORIES_CONFIG) as SkillCategory[]).map(cat => {
                  const cfg = SKILL_CATEGORIES_CONFIG[cat];
                  const isCatSelected = selectedSkillCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundManager.triggerHaptic([15]);
                        setSelectedSkillCategory(cat);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                        isCatSelected
                          ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{cfg.icon}</span>
                      <span>{cfg.label.split('&')[0].trim()}</span>
                    </button>
                  );
                })}
              </div>

              {/* Search input */}
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={skillSearchQuery}
                  onChange={e => setSkillSearchQuery(e.target.value)}
                  placeholder="Buscar habilidade..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Skills Grid */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSkills.map(skill => {
                  const progress = skillsProgress[skill.id];
                  const rawStatus = progress?.status as string | undefined;
                  const isMastered = rawStatus === 'dominado' || rawStatus === 'mastered';
                  const isInProgress = rawStatus === 'em_desenvolvimento' || rawStatus === 'in_progress';
                  const stage =
                    skill.levelStage ||
                    (skill.tier === 1
                      ? 'Fundamento'
                      : skill.tier === 2
                      ? 'Intermediário'
                      : skill.tier === 3
                      ? 'Avançado'
                      : 'Master');

                  return (
                    <div
                      key={skill.id}
                      onClick={() => {
                        soundManager.triggerHaptic([20]);
                        setInspectingSkill(skill);
                      }}
                      className={`p-4 rounded-3xl border transition flex flex-col justify-between space-y-3 cursor-pointer group hover:border-cyan-400/40 ${
                        isMastered
                          ? 'bg-emerald-500/5 border-emerald-500/30'
                          : isInProgress
                          ? 'bg-cyan-500/5 border-cyan-500/30'
                          : 'bg-white/[0.02] border-white/5'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl">{skill.icon || '🤸'}</span>
                            <div>
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                {stage}
                              </span>
                              <h3 className="text-sm font-black text-slate-100 group-hover:text-cyan-300 transition">
                                {skill.name}
                              </h3>
                            </div>
                          </div>
                          <span
                            className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              isMastered
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : isInProgress
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                : 'bg-white/10 text-slate-400'
                            }`}
                          >
                            {isMastered ? 'Dominado' : isInProgress ? 'Em Treino' : 'Disponível'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                          {skill.description}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{skill.progressionSteps.length} etapas progressivas</span>
                        <span className="font-bold text-cyan-400 flex items-center gap-0.5 group-hover:translate-x-0.5 transition">
                          Roteiro <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ABA 2: PROGRAMAS ESTRUTURADOS DE TREINAMENTO             */}
        {/* ======================================================== */}
        {activeTab === 'programs' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {STRUCTURED_PROGRAMS.map(program => {
                const enrollment = programEnrollments.find(e => e.programId === program.id);
                const isEnrolled = enrollment && enrollment.status !== 'abandoned';
                const isCompleted = enrollment?.status === 'completed';
                const isPaused = enrollment?.status === 'paused';
                const totalSessions = program.weeks.flatMap(w => w.sessions).length;
                const completedSessions = enrollment?.completedSessionIds.length || 0;
                const progressPct = Math.min(100, Math.round((completedSessions / totalSessions) * 100));

                return (
                  <div
                    key={program.id}
                    onClick={() => {
                      soundManager.triggerHaptic([20]);
                      setInspectingProgram(program);
                    }}
                    className="p-5 rounded-3xl glass-card border border-white/10 hover:border-cyan-400/40 transition flex flex-col justify-between space-y-4 cursor-pointer group shadow-lg"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl">{program.icon || '📋'}</span>
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            {program.durationWeeks} Semanas • {program.sessionsPerWeek}x/sem • {program.recommendedLevel}
                          </span>
                        </div>
                        {isEnrolled && (
                          <span
                            className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              isCompleted
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : isPaused
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                                : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            }`}
                          >
                            {isCompleted ? 'Concluído' : isPaused ? 'Pausado' : 'Em Andamento'}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-black text-slate-100 group-hover:text-cyan-300 transition">
                        {program.title}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed font-medium">
                        {program.subtitle}
                      </p>

                      {isEnrolled && (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-400">
                            <span>Sessões: {completedSessions}/{totalSessions}</span>
                            <span className="text-cyan-400">{progressPct}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs font-bold text-cyan-400">
                      <span>Ver Estrutura do Programa</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ABA 3: OBJETIVOS PESSOAIS DE TREINAMENTO                 */}
        {/* ======================================================== */}
        {activeTab === 'goals' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Header Actions & Quick Metrics */}
            <div className="glass-card p-4 sm:p-5 rounded-3xl border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-100 flex items-center gap-2">
                  <Target className="w-5 h-5 text-cyan-400" />
                  Metas Físicas Mensuráveis
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Defina marcos objetivos de repetições, tempo sob tensão e consistência.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowAddGoalModal(true)}
                  className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition cursor-pointer shadow-md"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Novo Objetivo</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadPresetGoals}
                  className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition cursor-pointer border border-white/5"
                >
                  <span>Metas Sugeridas</span>
                </button>
              </div>
            </div>

            {/* Goals Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {goalsList.map(goal => {
                const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
                const isDone = goal.completed || goal.currentValue >= goal.targetValue;

                return (
                  <div
                    key={goal.id}
                    className={`p-4 sm:p-5 rounded-3xl border transition flex flex-col justify-between space-y-3.5 ${
                      isDone
                        ? 'bg-emerald-500/5 border-emerald-500/30'
                        : 'bg-white/[0.02] border-white/5'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 block">
                            {goal.category.replace('_', ' ')}
                          </span>
                          <h4 className="text-sm font-bold text-slate-100">{goal.title}</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleGoalCompleted(goal.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
                            isDone
                              ? 'bg-emerald-500 text-slate-950 shadow-md'
                              : 'bg-white/5 hover:bg-white/10 text-slate-400 border border-white/10'
                          }`}
                          title={isDone ? 'Marcar como não concluído' : 'Marcar como concluído'}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-400 leading-relaxed font-medium">
                        {goal.description}
                      </p>

                      {/* Progress Bar & Value */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs font-mono font-bold">
                          <span className="text-slate-300">
                            {goal.currentValue} / {goal.targetValue} {goal.unit}
                          </span>
                          <span className={isDone ? 'text-emerald-400' : 'text-cyan-400'}>{pct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isDone
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                : 'bg-gradient-to-r from-cyan-500 to-blue-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Quick Increment Controls & Delete */}
                    <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateGoalVal(goal.id, -1)}
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs active:scale-95 transition cursor-pointer font-mono"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateGoalVal(goal.id, 1)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-bold text-xs active:scale-95 transition cursor-pointer font-mono"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateGoalVal(goal.id, 5)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-bold text-xs active:scale-95 transition cursor-pointer font-mono"
                        >
                          +5
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(goal.id)}
                        className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg transition active:scale-90"
                        title="Excluir objetivo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ABA 4: RELATÓRIOS DE DESEMPENHO ATLÉTICO                 */}
        {/* ======================================================== */}
        {activeTab === 'reports' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Period Selector Tabs */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 bg-slate-900/60 p-1 rounded-2xl border border-white/5">
                <button
                  type="button"
                  onClick={() => setReportPeriod('weekly')}
                  className={`py-1.5 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
                    reportPeriod === 'weekly'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Semanal (Últimos 7 dias)
                </button>
                <button
                  type="button"
                  onClick={() => setReportPeriod('monthly')}
                  className={`py-1.5 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
                    reportPeriod === 'monthly'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mensal (Últimos 30 dias)
                </button>
              </div>

              <span className="text-[11px] text-slate-400 font-mono">
                Período: {new Date(performanceReport.startDate).toLocaleDateString('pt-BR')} até{' '}
                {new Date(performanceReport.endDate).toLocaleDateString('pt-BR')}
              </span>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-3xl glass-card border border-white/10 space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Treinos Feitos</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-100">
                  {performanceReport.completedWorkoutsCount}
                </div>
                <div className="text-[11px] text-slate-400 font-medium font-mono">
                  {performanceReport.totalTrainingMinutes}m totais
                </div>
              </div>

              <div className="p-4 rounded-3xl glass-card border border-white/10 space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Adesão ao Plano</span>
                  <TrendingUp className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-100">
                  {performanceReport.adherencePercentage}%
                </div>
                <div className="text-[11px] text-slate-400 font-medium">
                  Meta: {performanceReport.targetFrequencyDays} treinos/período
                </div>
              </div>

              <div className="p-4 rounded-3xl glass-card border border-white/10 space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Recordes (PRs)</span>
                  <Award className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-2xl font-black font-mono text-amber-300">
                  {performanceReport.prsBrokenCount}
                </div>
                <div className="text-[11px] text-slate-400 font-medium">
                  {performanceReport.prsBrokenCount === 1 ? 'Marca superada' : 'Marcas superadas'}
                </div>
              </div>

              <div className="p-4 rounded-3xl glass-card border border-white/10 space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Sessões Programas</span>
                  <Calendar className="w-4 h-4 text-teal-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-100">
                  {performanceReport.programsSessionsCompleted}
                </div>
                <div className="text-[11px] text-slate-400 font-medium">Programas guiados</div>
              </div>
            </div>

            {/* Volume de Treino por Grupo Muscular (Visual Bar Chart) */}
            <div className="p-5 rounded-3xl glass-card border border-white/10 space-y-3.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-cyan-400" /> Volume de Treino por Grupamento (Séries Concluídas)
              </h3>
              <div className="space-y-2.5">
                {(Object.entries(performanceReport.muscleVolumeSummary) as [MuscleGroup, number][]).map(
                  ([muscle, sets]) => {
                    const maxSets = Math.max(1, ...Object.values(performanceReport.muscleVolumeSummary));
                    const barPct = Math.round((sets / maxSets) * 100);

                    return (
                      <div key={muscle} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span className="text-slate-300 font-semibold">{MUSCLE_LABELS[muscle] || muscle}</span>
                          <span className="text-slate-400 font-mono font-bold">{sets} séries</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-400 transition-all duration-300"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            {/* Recordes do Período */}
            {performanceReport.prsList.length > 0 && (
              <div className="p-5 rounded-3xl glass-card border border-amber-500/25 bg-amber-500/5 space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-400" /> Recordes Pessoais Superados no Período
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {performanceReport.prsList.map((pr, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-2xl bg-slate-950/40 border border-white/5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-100 block">{pr.exerciseName}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(pr.date).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <span className="font-mono font-black text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-lg border border-amber-500/25">
                        {pr.valueText}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Resumo Analítico Profissional */}
            <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/60 border border-white/10 space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Parecer Técnico do Período
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
                {performanceReport.analyticalSummary}
              </p>
            </div>
          </div>
        )}

        {/* Modal: Adicionar Novo Objetivo */}
        {showAddGoalModal && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
            onClick={() => setShowAddGoalModal(false)}
          >
            <div
              className="w-full max-w-md glass-panel border border-white/15 rounded-3xl p-5 sm:p-6 space-y-4 bg-slate-950 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
                  <Target className="w-4 h-4 text-cyan-400" />
                  Cadastrar Novo Objetivo
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddGoalModal(false)}
                  className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveNewGoal} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Título do Objetivo</label>
                  <input
                    type="text"
                    required
                    value={newGoalTitle}
                    onChange={e => setNewGoalTitle(e.target.value)}
                    placeholder="Ex: Conquistar 15 flexões diamante"
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Categoria</label>
                    <select
                      value={newGoalCategory}
                      onChange={e => setNewGoalCategory(e.target.value as GoalCategory)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                    >
                      <option value="repeticoes">Repetições</option>
                      <option value="tempo_isometria">Tempo de Isometria</option>
                      <option value="habilidade">Habilidade Técnica</option>
                      <option value="frequencia">Frequência</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Unidade</label>
                    <input
                      type="text"
                      value={newGoalUnit}
                      onChange={e => setNewGoalUnit(e.target.value)}
                      placeholder="reps, seg, dias..."
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Valor Atual</label>
                    <input
                      type="number"
                      min={0}
                      value={newGoalCurrent}
                      onChange={e => setNewGoalCurrent(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">Valor Meta</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newGoalTarget}
                      onChange={e => setNewGoalTarget(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Prazo Alvo (Opcional)</label>
                  <input
                    type="date"
                    value={newGoalTargetDate}
                    onChange={e => setNewGoalTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Critério de Execução / Notas</label>
                  <textarea
                    rows={2}
                    value={newGoalNotes}
                    onChange={e => setNewGoalNotes(e.target.value)}
                    placeholder="Ex: Execução estrita sem quebrar alinhamento escapular..."
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddGoalModal(false)}
                    className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs hover:brightness-110 transition cursor-pointer shadow-md"
                  >
                    Salvar Objetivo
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Detalhes de Habilidade */}
        {inspectingSkill && (
          <SkillDetailModal
            skill={inspectingSkill}
            userProgress={skillsProgress[inspectingSkill.id]}
            allSkillsProgress={skillsProgress}
            onClose={() => setInspectingSkill(null)}
            onUpdateStatus={handleUpdateSkillStatus}
            onOpenExercise={onOpenExerciseDetails}
          />
        )}

        {/* Modal: Detalhes de Programa Guiado */}
        {inspectingProgram && (
          <ProgramDetailModal
            program={inspectingProgram}
            enrollment={programEnrollments.find(e => e.programId === inspectingProgram.id)}
            onClose={() => setInspectingProgram(null)}
            onEnroll={programId => {
              enrollInProgram(programId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onCompleteSession={(programId, sessionId) => {
              completeProgramSession(programId, sessionId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onPause={programId => {
              pauseProgram(programId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onResume={programId => {
              resumeProgram(programId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onAbandon={programId => {
              abandonProgram(programId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onRestart={programId => {
              restartProgram(programId);
              setProgramEnrollments(getProgramEnrollments());
            }}
            onStartSessionWorkout={routine => {
              setInspectingProgram(null);
              onClose();
              onStartRoutine(routine);
            }}
          />
        )}
      </div>
    </div>
  );
};
