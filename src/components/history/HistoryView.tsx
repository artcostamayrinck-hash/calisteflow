import { useState, useRef, useMemo, useEffect } from 'react';
import type { WorkoutSession, WorkoutStats, PersonalRecord, TrainingDiaryEntry, DiaryFeeling, RecordEntry } from '../../types';
import { MUSCLE_LABELS } from '../../utils/muscleLabels';
import { getVisiblePersonalExercises } from '../../data/personalExercises';
import {
  getPersonalRecords,
  getAdaptiveProgressionDecisions,
  saveAdaptiveProgressionDecision,
  getDiaryEntries,
  saveDiaryEntry,
  deleteDiaryEntry,
} from '../../utils/storage';
import { getRecordEntries } from '../../utils/healthStorage';
import { computeProgressionSuggestions, detectStagnation, type ProgressionSuggestion } from '../../utils/trainingIntelligence';
import { ExerciseHistorySheet } from './ExerciseHistorySheet';
import { getAppSettings, formatWeightValue } from '../../utils/appSettings';
import { soundManager } from '../../utils/audio';
import {
  Target,
  Clock,
  Flame,
  CheckCircle2,
  Calendar,
  Trash2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Play,
  Award,
  Download,
  Upload,
  BarChart3,
  AlertCircle,
  TrendingUp,
  Sparkles,
  ArrowRight,
  Check,
  Filter,
  BookOpen,
} from 'lucide-react';

interface HistoryViewProps {
  history: WorkoutSession[];
  stats: WorkoutStats;
  onDeleteSession: (sessionId: string) => void;
  onNavigateToRoutines: () => void;
  onImportBackup?: (importedHistory: WorkoutSession[]) => void;
}

export const HistoryView = ({
  history,
  stats,
  onDeleteSession,
  onNavigateToRoutines,
  onImportBackup,
}: HistoryViewProps) => {
  const [activeTab, setActiveTab] = useState<'sessoes' | 'evolucao' | 'recordes' | 'diario' | 'progressoes'>('sessoes');
  const [periodFilter, setPeriodFilter] = useState<'todos' | '7dias' | '30dias' | 'mes'>('todos');
  const [exerciseFilter, setExerciseFilter] = useState<string>('todos');
  const weightUnit = getAppSettings().weightUnit || 'kg';

  const [diaryEntries, setDiaryEntries] = useState<TrainingDiaryEntry[]>(getDiaryEntries);
  const [diaryFeeling, setDiaryFeeling] = useState<DiaryFeeling>('bom');
  const [diaryObs, setDiaryObs] = useState('');
  const [diaryDiff, setDiaryDiff] = useState('');
  const [diaryImprov, setDiaryImprov] = useState('');
  const [diaryGoals, setDiaryGoals] = useState('');

  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<WorkoutSession[] | null>(null);
  const [importNotice, setImportNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showVolumeAnalytics, setShowVolumeAnalytics] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [personalRecords] = useState<Record<string, PersonalRecord>>(getPersonalRecords);
  const [recordEntries, setRecordEntries] = useState<RecordEntry[]>([]);
  const [decisionsVersion, setDecisionsVersion] = useState(0);
  const [selectedExercise, setSelectedExercise] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let alive = true;
    getRecordEntries()
      .then(entries => { if (alive) setRecordEntries(entries); })
      .catch(() => { if (alive) setRecordEntries([]); });
    return () => { alive = false; };
  }, []);

  const catalog = useMemo(
    () => getVisiblePersonalExercises().map(exercise => ({
      id: exercise.id,
      name: exercise.name,
      type: 'reps' as const,
      progressions: undefined,
    })),
    []
  );

  const adaptiveSuggestions = useMemo<ProgressionSuggestion[]>(
    () => computeProgressionSuggestions(
      { history, records: recordEntries, catalog },
      { now: new Date(), decisions: getAdaptiveProgressionDecisions() }
    ),
    [history, recordEntries, catalog, decisionsVersion]
  );

  const stagnationWarnings = useMemo(
    () => detectStagnation(history).filter(result => result.stagnated),
    [history]
  );

  const recordTimeline = useMemo(() => {
    const byKey = new Map<string, RecordEntry[]>();
    recordEntries.forEach(entry => {
      const key = `${entry.exerciseId}:${entry.type}`;
      byKey.set(key, [...(byKey.get(key) ?? []), entry]);
    });
    const withDelta: Array<RecordEntry & { delta: number | null }> = [];
    byKey.forEach(list => {
      const ordered = [...list].sort((a, b) => new Date(a.achievedAt).getTime() - new Date(b.achievedAt).getTime());
      ordered.forEach((entry, index) => {
        withDelta.push({ ...entry, delta: index > 0 ? Math.round((entry.value - ordered[index - 1].value) * 10) / 10 : null });
      });
    });
    return withDelta.sort((a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime());
  }, [recordEntries]);

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${secs.toString().padStart(2, '0')}s`;
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  // Coletar lista de exercícios únicos que o usuário já realizou
  const performedExercises = useMemo(() => {
    const map = new Map<string, string>();
    history.forEach(s => {
      s.exercises.forEach(ex => {
        if (!map.has(ex.exerciseId)) {
          map.set(ex.exerciseId, ex.exerciseName);
        }
      });
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [history]);

  // Histórico filtrado por período e por exercício
  const filteredHistory = useMemo(() => {
    const now = Date.now();
    return history.filter(session => {
      const sessionTime = new Date(session.endTime || session.startTime).getTime();

      // Filtro de período
      if (periodFilter === '7dias' && now - sessionTime > 7 * 86400000) return false;
      if (periodFilter === '30dias' && now - sessionTime > 30 * 86400000) return false;
      if (periodFilter === 'mes') {
        const d = new Date(sessionTime);
        const cur = new Date();
        if (d.getMonth() !== cur.getMonth() || d.getFullYear() !== cur.getFullYear()) return false;
      }

      // Filtro de exercício
      if (exerciseFilter !== 'todos') {
        const hasEx = session.exercises.some(ex => ex.exerciseId === exerciseFilter);
        if (!hasEx) return false;
      }

      return true;
    });
  }, [history, periodFilter, exerciseFilter]);

  // Decisão na Progressão Adaptativa
  const handleProgressionDecision = (suggestionId: string, accepted: boolean) => {
    soundManager.triggerHaptic([30]);
    saveAdaptiveProgressionDecision(suggestionId, accepted);
    setDecisionsVersion(version => version + 1);
  };

  // Calculate muscle volume distribution
  const muscleVolumeMap: Record<string, number> = {};
  history.forEach(session => {
    session.musclesWorked?.forEach(m => {
      muscleVolumeMap[m] = (muscleVolumeMap[m] || 0) + (session.totalSetsCompleted || 1);
    });
  });

  const sortedMuscles = Object.entries(muscleVolumeMap).sort((a, b) => b[1] - a[1]);
  const maxMuscleSets = sortedMuscles.length > 0 ? sortedMuscles[0][1] : 1;

  // Evolução: Comparativo semanal, mensal e série das últimas 6 semanas
  const evolutionAnalytics = useMemo(() => {
    const now = Date.now();
    const dayMs = 86400000;
    const sumPeriod = (minMs: number, maxMs: number) => {
      const list = history.filter(s => {
        const t = new Date(s.endTime || s.startTime).getTime();
        return t >= minMs && t < maxMs;
      });
      return {
        workouts: list.length,
        minutes: Math.round(list.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / 60),
        sets: list.reduce((acc, s) => acc + (s.totalSetsCompleted || 0), 0),
      };
    };

    const weekCur = sumPeriod(now - 7 * dayMs, now + dayMs);
    const weekPrev = sumPeriod(now - 14 * dayMs, now - 7 * dayMs);

    const dNow = new Date();
    const monthStart = new Date(dNow.getFullYear(), dNow.getMonth(), 1).getTime();
    const prevMonthStart = new Date(dNow.getFullYear(), dNow.getMonth() - 1, 1).getTime();
    const monthCur = sumPeriod(monthStart, now + dayMs);
    const monthPrev = sumPeriod(prevMonthStart, monthStart);

    const weeksChart = Array.from({ length: 6 }, (_, i) => {
      const idxFromNow = 5 - i;
      const end = now - idxFromNow * 7 * dayMs + dayMs;
      const start = end - 7 * dayMs;
      const data = sumPeriod(start, end);
      return {
        label: idxFromNow === 0 ? 'Atual' : `-${idxFromNow}s`,
        ...data,
      };
    });

    const maxChartSets = Math.max(1, ...weeksChart.map(w => w.sets));
    return { weekCur, weekPrev, monthCur, monthPrev, weeksChart, maxChartSets };
  }, [history]);

  const handleSaveDiary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diaryObs.trim()) return;
    soundManager.triggerHaptic([30]);
    const nowIso = new Date().toISOString();
    const next = saveDiaryEntry({
      id: `diary-${Date.now()}`,
      date: nowIso.split('T')[0],
      feeling: diaryFeeling,
      observations: diaryObs.trim(),
      difficulties: diaryDiff.trim() || undefined,
      improvements: diaryImprov.trim() || undefined,
      personalGoals: diaryGoals.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setDiaryEntries(next);
    setDiaryObs('');
    setDiaryDiff('');
    setDiaryImprov('');
    setDiaryGoals('');
  };

  // Set of dates with completed workouts (YYYY-MM-DD)
  const workoutDatesSet = new Set(
    history.map(s => {
      const d = new Date(s.endTime || s.startTime);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })
  );

  // Generate 28-day consistency calendar
  const calendarDays = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (27 - i));
    const str = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return {
      date: d,
      dateStr: str,
      dayNum: d.getDate(),
      trained: workoutDatesSet.has(str),
      isToday: i === 27,
    };
  });

  // Calculate workouts completed this week (since Monday)
  const workoutsThisWeek = (() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    monday.setHours(0, 0, 0, 0);

    return history.filter(s => new Date(s.endTime || s.startTime).getTime() >= monday.getTime()).length;
  })();

  // Lembrete mensal de backup (D17)
  const [backupDismissed, setBackupDismissed] = useState(false);
  const isBackupReminderDue = (() => {
    if (history.length < 2 || backupDismissed) return false;
    try {
      const last = localStorage.getItem('calistheflow_last_backup_date');
      if (!last) return true;
      const daysSince = (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24);
      return daysSince >= 30;
    } catch {
      return false;
    }
  })();

  // Export JSON Backup
  const handleExportBackup = () => {
    try {
      localStorage.setItem('calistheflow_last_backup_date', new Date().toISOString());
    } catch {}
    const data = {
      version: '1.2.0',
      exportedAt: new Date().toISOString(),
      stats,
      history,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calisteflow-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Import JSON Backup: prévia inline, sem confirm/alert nativos.
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed.history)) {
          setPendingImport(parsed.history as WorkoutSession[]);
          setImportNotice(null);
        } else {
          setPendingImport(null);
          setImportNotice({ type: 'error', text: 'Arquivo de backup inválido: não contém a lista de treinos esperada.' });
        }
      } catch {
        setPendingImport(null);
        setImportNotice({ type: 'error', text: 'Erro ao processar o arquivo de backup. Verifique se é um JSON válido.' });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    if (onImportBackup) {
      onImportBackup(pendingImport);
    } else {
      localStorage.setItem('calistheflow_history_v1', JSON.stringify(pendingImport));
      window.location.reload();
    }
    setImportNotice({ type: 'success', text: `Backup restaurado: ${pendingImport.length} treinos carregados.` });
    setPendingImport(null);
  };

  return (
    <div className="view-4telas space-y-6 safe-dock-pb">
      {/* Header with Export / Import Actions */}
      <div className="relative glass-card rounded-3xl p-5 sm:p-7 overflow-hidden border border-white/10 shadow-2xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-100 flex items-center gap-2.5 tracking-tight">
              <Target className="w-7 h-7 text-amber-400" />
              Histórico & Progresso
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-lg leading-relaxed font-medium">
              Acompanhe sua consistência calistênica, volume sob tensão e histórico de treinos salvo localmente.
            </p>
          </div>

          {/* Backup Buttons */}
          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".json"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-2xl glass-card text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5 border border-white/10 transition active:scale-95"
              title="Importar Backup JSON"
            >
              <Upload className="w-3.5 h-3.5 text-cyan-400" /> Importar
            </button>
            <button
              onClick={handleExportBackup}
              disabled={history.length === 0}
              className="px-3.5 py-2 rounded-2xl glass-card text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5 border border-white/10 disabled:opacity-40 transition active:scale-95 glow-emerald"
              title="Baixar Backup JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Exportar
            </button>
          </div>
        </div>
      </div>

      {importNotice && (
        <div role="status" className={`glass-card rounded-2xl p-3 border text-xs ${importNotice.type === 'error' ? 'border-rose-500/40 bg-rose-500/10 text-rose-200' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'}`}>
          {importNotice.text}
        </div>
      )}

      {pendingImport && (
        <div className="glass-card rounded-2xl p-3 border border-cyan-500/40 bg-cyan-500/10 text-xs text-cyan-100" role="dialog" aria-label="Confirmar restauração de backup">
          <p>Restaurar substitui o histórico atual ({history.length} treinos) por {pendingImport.length} treinos do arquivo.</p>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={confirmImport} className="min-h-11 flex-1 rounded-xl bg-cyan-400 text-slate-950 font-bold">Restaurar {pendingImport.length} treinos</button>
            <button type="button" onClick={() => setPendingImport(null)} className="min-h-11 flex-1 rounded-xl border border-white/20 text-slate-100 font-semibold">Cancelar</button>
          </div>
        </div>
      )}
      {isBackupReminderDue && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 glow-amber animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-100">
                Lembrete de Segurança: Faça seu backup mensal
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Seus {history.length} treinos estão salvos no aparelho. Baixe o JSON para nunca perder seu histórico.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition active:scale-95 shadow-md flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Baixar Backup
            </button>
            <button
              type="button"
              onClick={() => setBackupDismissed(true)}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 text-xs font-semibold transition"
            >
              Lembrar depois
            </button>
          </div>
        </div>
      )}

      {/* Tabs de Navegação: Sessões, Evolução, Recordes Pessoais, Diário, Progressão */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-950/70 border border-white/10 glass-panel overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setActiveTab('sessoes');
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center justify-center gap-1.5 ${
            activeTab === 'sessoes'
              ? 'bg-emerald-500 text-slate-950 font-black shadow-md glow-emerald'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Sessões ({history.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setActiveTab('evolucao');
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center justify-center gap-1.5 ${
            activeTab === 'evolucao'
              ? 'bg-cyan-400 text-slate-950 font-black shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Evolução</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setActiveTab('recordes');
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center justify-center gap-1.5 ${
            activeTab === 'recordes'
              ? 'bg-amber-400 text-slate-950 font-black shadow-md glow-amber'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>PRs ({Object.keys(personalRecords).length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setActiveTab('diario');
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center justify-center gap-1.5 ${
            activeTab === 'diario'
              ? 'bg-teal-400 text-slate-950 font-black shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Diário ({diaryEntries.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.triggerHaptic([15]);
            setActiveTab('progressoes');
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center justify-center gap-1.5 relative ${
            activeTab === 'progressoes'
              ? 'bg-slate-200 text-slate-950 font-black shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Progressão</span>
          {adaptiveSuggestions.filter(s => !s.accepted && !s.dismissed).length > 0 && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* ================= ABA 1: SESSÕES REALIZADAS ================= */}
      {activeTab === 'sessoes' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Aggregate Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {/* Streak */}
            <div className="glass-card border border-amber-500/25 rounded-3xl p-5 flex flex-col justify-between shadow-xl glow-amber">
              <div className="flex items-center justify-between text-amber-400 mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Streak Ativo</span>
                <Flame className="w-5 h-5 fill-current animate-bounce" />
              </div>
              <div>
                <div className="text-3xl font-black text-amber-300 font-mono tracking-tight">
                  {stats.currentStreakDays} {stats.currentStreakDays === 1 ? 'dia' : 'dias'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 font-semibold">Consistência diária</div>
              </div>
            </div>

            {/* Total Workouts */}
            <div className="glass-card border border-emerald-500/20 rounded-3xl p-5 flex flex-col justify-between shadow-xl glow-emerald">
              <div className="flex items-center justify-between text-emerald-400 mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Treinos</span>
                <Target className="w-5 h-5" />
              </div>
              <div>
                <div className="text-3xl font-black text-slate-100 font-mono tracking-tight">{stats.totalWorkouts}</div>
                <div className="text-[11px] text-slate-400 mt-1 font-semibold">Sessões concluídas</div>
              </div>
            </div>

            {/* Total Time */}
            <div className="glass-card border border-cyan-500/20 rounded-3xl p-5 flex flex-col justify-between shadow-xl glow-cyan">
              <div className="flex items-center justify-between text-cyan-400 mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Tempo Total</span>
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-3xl font-black text-slate-100 font-mono tracking-tight">
                  {Math.floor(stats.totalMinutes / 60) > 0
                    ? `${Math.floor(stats.totalMinutes / 60)}h ${stats.totalMinutes % 60}m`
                    : `${stats.totalMinutes}m`}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 font-semibold">Tempo sob treino</div>
              </div>
            </div>

            {/* Total Sets */}
            <div className="glass-card border border-purple-500/20 rounded-3xl p-5 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between text-purple-400 mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Séries</span>
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-3xl font-black text-slate-100 font-mono tracking-tight">{stats.totalSets}</div>
                <div className="text-[11px] text-slate-400 mt-1 font-semibold">Séries executadas</div>
              </div>
            </div>
          </div>

          {/* Calendário de Constância (Últimos 28 Dias) & Metas */}
          <div className="glass-card rounded-3xl border border-white/10 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-black text-slate-100 tracking-tight">
                    Constância de Treinos (Últimas 4 Semanas)
                  </h2>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
                    {workoutsThisWeek} {workoutsThisWeek === 1 ? 'treino realizado' : 'treinos realizados'} nesta semana
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 glow-emerald" /> Treinado
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-white/10" /> Descanso
                </span>
              </div>
            </div>

            {/* 28-Day Heat Grid (4 rows of 7 days) */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-1">
              {calendarDays.map((cd) => (
                <div
                  key={cd.dateStr}
                  title={`${cd.date.toLocaleDateString('pt-BR')}: ${cd.trained ? 'Treino concluído!' : 'Descanso planejado'}`}
                  className={`flex flex-col items-center justify-center p-2 rounded-xl transition cursor-default ${
                    cd.trained
                      ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-black glow-emerald'
                      : cd.isToday
                      ? 'bg-white/10 border border-cyan-400 text-cyan-300 font-bold'
                      : 'bg-white/[0.03] border border-white/5 text-slate-400 font-medium hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="text-[11px] font-mono">{cd.dayNum}</span>
                  {cd.trained ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1 glow-emerald" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-transparent mt-1" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Muscle Volume Distribution Analytics */}
          {sortedMuscles.length > 0 && (
            <div className="glass-card rounded-3xl border border-white/10 p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" /> Volume Acumulado por Grupo Muscular
                </h3>
                <button
                  onClick={() => setShowVolumeAnalytics(!showVolumeAnalytics)}
                  className="tap-icon text-xs text-slate-400 hover:text-slate-200"
                  aria-label="Mostrar ou ocultar volume por grupo muscular"
                >
                  {showVolumeAnalytics ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {showVolumeAnalytics && (
                <div className="space-y-3 pt-1">
                  {sortedMuscles.map(([muscle, totalSets]) => {
                    const percent = Math.round((totalSets / maxMuscleSets) * 100);
                    return (
                      <div key={muscle} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-slate-300">{MUSCLE_LABELS[muscle as keyof typeof MUSCLE_LABELS] || muscle}</span>
                          <span className="text-emerald-400 font-mono">{totalSets} séries estimuladas</span>
                        </div>
                        <div className="w-full bg-slate-950/80 h-2.5 rounded-full overflow-hidden border border-white/5">
                          <div
                            className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 h-full rounded-full transition-all duration-500 glow-emerald"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Filtros de Consulta: Período e Exercício */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-3xl glass-card border border-white/5">
            {/* Filtro por Período */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              <span className="text-[11px] font-bold text-slate-400 mr-1 flex items-center gap-1 shrink-0">
                <Filter className="w-3.5 h-3.5 text-cyan-400" /> Período:
              </span>
              {[
                { id: 'todos', label: 'Todos' },
                { id: '7dias', label: '7 Dias' },
                { id: '30dias', label: '30 Dias' },
                { id: 'mes', label: 'Este Mês' },
              ].map(pf => (
                <button
                  key={pf.id}
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([15]);
                    setPeriodFilter(pf.id as any);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition whitespace-nowrap active:scale-95 ${
                    periodFilter === pf.id
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-sm'
                      : 'bg-white/5 text-slate-400 hover:text-white'
                  }`}
                >
                  {pf.label}
                </button>
              ))}
            </div>

            {/* Filtro por Exercício Específico */}
            {performedExercises.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">Exercício:</span>
                <select
                  value={exerciseFilter}
                  onChange={e => {
                    soundManager.triggerHaptic([15]);
                    setExerciseFilter(e.target.value);
                  }}
                  className="bg-slate-900 border border-white/10 text-slate-200 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-emerald-500 cursor-pointer max-w-[220px] truncate"
                >
                  <option value="todos">Todos os Exercícios</option>
                  {performedExercises.map(ex => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* History Log List */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Sessões Encontradas ({filteredHistory.length})
              </h3>
              {(periodFilter !== 'todos' || exerciseFilter !== 'todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setPeriodFilter('todos');
                    setExerciseFilter('todos');
                  }}
                  className="text-xs text-cyan-400 hover:underline font-bold"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            {filteredHistory.length > 0 ? (
              <div className="space-y-3.5">
                {filteredHistory.map(session => {
                  const isExpanded = expandedSessionId === session.id;

                  return (
                    <div
                      key={session.id}
                      className="glass-card rounded-3xl p-5 shadow-xl hover:border-white/15 transition-all duration-300 space-y-3"
                    >
                      {/* Session Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {formatDate(session.endTime || session.startTime)}
                            </span>
                            {session.perceivedEffort && (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/15 text-amber-300 border border-amber-500/30 glow-amber">
                                RPE {session.perceivedEffort}/10
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-black text-slate-100 tracking-tight">
                            {session.routineTitle}
                          </h4>
                        </div>

                        <button
                          onClick={() => setConfirmDeleteId(session.id)}
                          className="tap-icon p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition active:scale-95"
                          title="Excluir sessão"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {confirmDeleteId === session.id && (
                        <div className="mt-2 p-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-100 flex flex-col sm:flex-row items-start sm:items-center gap-2" role="alert">
                          <span className="flex-1">Excluir esta sessão do histórico?</span>
                          <button type="button" onClick={() => { onDeleteSession(session.id); setConfirmDeleteId(null); }} className="min-h-11 px-3 rounded-lg bg-rose-500 text-white font-bold">Excluir</button>
                          <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 px-3 rounded-lg border border-white/20 text-slate-200 font-semibold">Cancelar</button>
                        </div>
                      )}

                      {/* Quick stats pills */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-3 py-1 rounded-xl bg-slate-950/70 border border-white/5 text-slate-300 flex items-center gap-1.5 font-mono">
                          <Clock className="w-3.5 h-3.5 text-emerald-400" />
                          {formatDuration(session.durationSeconds)}
                        </span>
                        <span className="px-3 py-1 rounded-xl bg-slate-950/70 border border-white/5 text-slate-300 flex items-center gap-1.5 font-mono">
                          <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                          {session.totalSetsCompleted} séries
                        </span>
                        {session.totalRepsCompleted > 0 && (
                          <span className="px-3 py-1 rounded-xl bg-slate-950/70 border border-white/5 text-slate-300 flex items-center gap-1.5 font-mono">
                            <Dumbbell className="w-3.5 h-3.5 text-amber-400" />
                            {session.totalRepsCompleted} reps
                          </span>
                        )}
                        {session.totalIsometricSeconds > 0 && (
                          <span className="px-3 py-1 rounded-xl bg-slate-950/70 border border-white/5 text-slate-300 flex items-center gap-1.5 font-mono">
                            <Flame className="w-3.5 h-3.5 text-rose-400" />
                            {session.totalIsometricSeconds}s holds
                          </span>
                        )}
                      </div>

                      {/* Muscle badges */}
                      {session.musclesWorked && session.musclesWorked.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {session.musclesWorked.map(m => (
                            <span
                              key={m}
                              className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/[0.04] text-slate-300 border border-white/[0.06]"
                            >
                              {MUSCLE_LABELS[m] || m}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Personal notes */}
                      {session.userNotes && (
                        <p className="text-xs glass-card p-3 rounded-2xl border border-white/5 text-slate-300 italic font-medium">
                          "{session.userNotes}"
                        </p>
                      )}

                      {/* Detail toggle */}
                      <div className="pt-2 border-t border-white/[0.06]">
                        <button
                          onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
                          className="text-xs text-emerald-400 font-bold flex items-center gap-1 hover:underline"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" /> Ocultar exercícios
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" /> Ver detalhamento por exercício
                            </>
                          )}
                        </button>

                        {/* Drill-down of sets */}
                        {isExpanded && (
                          <div className="mt-3 space-y-2 pt-2 border-t border-white/[0.04] animate-in fade-in duration-150">
                            {session.exercises.map((ex, exIdx) => (
                              <div
                                key={exIdx}
                                className="glass-card p-3 rounded-2xl border border-white/5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <div className="font-bold text-slate-200">{ex.exerciseName}{ex.perSide ? ' · cada lado' : ''}</div>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedExercise({ id: ex.exerciseId, name: ex.exerciseName })}
                                    className="min-h-11 min-w-11 px-2 text-[11px] font-bold text-emerald-400"
                                  >
                                    Ver histórico
                                  </button>
                                </div>
                                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                                  {ex.sets.map((s, sIdx) => (
                                    <span
                                      key={sIdx}
                                      className={`px-2 py-0.5 rounded-lg ${
                                        s.completed
                                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                          : 'bg-slate-800 text-slate-500'
                                      }`}
                                    >
                                      Série {s.setNumber}:{' '}
                                      {s.completedReps
                                        ? `${s.completedReps} reps`
                                        : `${s.completedSeconds || 0}s`}
                                      {s.weightKg ? ` (+${formatWeightValue(s.weightKg, weightUnit)})` : ''}
                                      {s.rpe ? ` · RPE ${s.rpe}` : ' · RPE não registrado'}
                                      {s.restSeconds !== undefined ? ` · ${s.restSeconds}s descanso` : ''}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Empty state */
              <div className="p-10 text-center glass-card rounded-3xl border border-white/10 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto glow-emerald">
                  <Award className="w-7 h-7" />
                </div>
                <h4 className="text-base font-black text-slate-100">
                  Nenhum treino registrado neste período
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed font-medium">
                  Altere os filtros de período ou inicie uma nova rotina para preencher seu histórico.
                </p>
                <button
                  onClick={onNavigateToRoutines}
                  className="mt-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-xl shadow-emerald-500/25 hover:brightness-110 active:scale-95 transition glow-emerald"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Escolher uma Rotina
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ABA EVOLUÇÃO & COMPARAÇÃO DE PERÍODOS ================= */}
      {activeTab === 'evolucao' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                title: 'Comparativo Semanal (Últimos 7d vs 7d anteriores)',
                cur: evolutionAnalytics.weekCur,
                prev: evolutionAnalytics.weekPrev,
              },
              {
                title: 'Comparativo Mensal (Este mês vs Mês passado)',
                cur: evolutionAnalytics.monthCur,
                prev: evolutionAnalytics.monthPrev,
              },
            ].map(cmp => {
              const diffWorkouts = cmp.cur.workouts - cmp.prev.workouts;
              const diffSets = cmp.cur.sets - cmp.prev.sets;
              return (
                <div key={cmp.title} className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">{cmp.title}</h3>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-white/5">
                      <span className="text-[10px] text-slate-400 block">Treinos</span>
                      <span className="text-lg font-mono font-black text-white">{cmp.cur.workouts}</span>
                      <span className={`text-[10px] block font-bold ${diffWorkouts >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {diffWorkouts >= 0 ? `+${diffWorkouts}` : diffWorkouts} vs ant.
                      </span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-white/5">
                      <span className="text-[10px] text-slate-400 block">Séries</span>
                      <span className="text-lg font-mono font-black text-emerald-400">{cmp.cur.sets}</span>
                      <span className={`text-[10px] block font-bold ${diffSets >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {diffSets >= 0 ? `+${diffSets}` : diffSets} vs ant.
                      </span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-white/5">
                      <span className="text-[10px] text-slate-400 block">Tempo</span>
                      <span className="text-lg font-mono font-black text-cyan-300">{cmp.cur.minutes}m</span>
                      <span className="text-[10px] text-slate-400 block">ant: {cmp.prev.minutes}m</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="glass-card rounded-3xl p-5 border border-white/10 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" /> Gráfico de Volume Semanal (Últimas 6 Semanas)
            </h3>
            <div className="grid grid-cols-6 gap-2 items-end h-36 pt-4">
              {evolutionAnalytics.weeksChart.map(w => {
                const hPct = Math.max(8, Math.round((w.sets / evolutionAnalytics.maxChartSets) * 100));
                return (
                  <div key={w.label} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[10px] font-mono text-emerald-300 font-bold">{w.sets}s</span>
                    <div className="w-full max-w-[38px] bg-slate-900 rounded-t-xl h-full flex items-end overflow-hidden border border-white/5">
                      <div
                        className="w-full bg-gradient-to-t from-emerald-500 to-cyan-400 rounded-t-xl transition-all"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold">{w.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= ABA DIÁRIO DE TREINAMENTO ================= */}
      {activeTab === 'diario' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <form onSubmit={handleSaveDiary} className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 space-y-3">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-400" /> Novo Registro no Diário Pessoal
            </h3>

            <div className="flex flex-wrap gap-1.5">
              {([
                { id: 'otimo', label: 'Ótimo' },
                { id: 'bom', label: 'Bom' },
                { id: 'moderado', label: 'Moderado' },
                { id: 'cansado', label: 'Cansado' },
                { id: 'desconforto', label: 'Desconforto' },
              ] as const).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDiaryFeeling(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    diaryFeeling === f.id ? 'bg-teal-400 text-slate-950 font-black' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              required
              value={diaryObs}
              onChange={e => setDiaryObs(e.target.value)}
              placeholder="Observações e sensações do treino..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-900 border border-white/10 text-xs text-slate-100"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={diaryDiff}
                onChange={e => setDiaryDiff(e.target.value)}
                placeholder="Dificuldades encontradas"
                className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-100"
              />
              <input
                type="text"
                value={diaryImprov}
                onChange={e => setDiaryImprov(e.target.value)}
                placeholder="Melhorias percebidas"
                className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-100"
              />
              <input
                type="text"
                value={diaryGoals}
                onChange={e => setDiaryGoals(e.target.value)}
                placeholder="Objetivos pessoais"
                className="px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs min-h-[44px]"
            >
              Salvar Registro no Diário
            </button>
          </form>

          {diaryEntries.length > 0 ? (
            <div className="space-y-2.5">
              {diaryEntries.map(entry => (
                <div key={entry.id} className="glass-card rounded-2xl p-4 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-slate-400">{entry.date}</span>
                      <span className="px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-300 text-[10px] font-black uppercase">
                        {entry.feeling}
                      </span>
                      {entry.workoutTitle && (
                        <span className="text-xs font-bold text-slate-200">{entry.workoutTitle}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDiaryEntries(deleteDiaryEntry(entry.id))}
                      aria-label="Excluir registro do diário"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{entry.observations}</p>
                  {entry.difficulties && (
                    <p className="text-[11px] text-amber-300"><strong>Dificuldades:</strong> {entry.difficulties}</p>
                  )}
                  {entry.improvements && (
                    <p className="text-[11px] text-emerald-300"><strong>Melhorias:</strong> {entry.improvements}</p>
                  )}
                  {entry.personalGoals && (
                    <p className="text-[11px] text-cyan-300"><strong>Objetivo:</strong> {entry.personalGoals}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center glass-card rounded-3xl border border-white/10 text-xs text-slate-400">
              Seu diário pessoal ainda está vazio. Registre acima sensações, dificuldades e metas reais.
            </div>
          )}
        </div>
      )}

      {/* ================= ABA 2: RECORDES PESSOAIS (PRs) ================= */}
      {activeTab === 'recordes' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="glass-card rounded-3xl p-5 border border-amber-500/30 bg-amber-500/5 space-y-1">
            <h3 className="text-sm sm:text-base font-black text-slate-100 flex items-center gap-2">
              <Target className="w-5 h-5 text-amber-400" />
              Quadro de Recordes Pessoais (PRs)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Registros automáticos dos seus picos de repetições máximas e tempos de isometria conquistados em cada movimento individual de calistenia.
            </p>
          </div>

          {recordTimeline.length > 0 && (
            <div className="glass-card rounded-3xl border border-white/10 p-4 space-y-2">
              <h3 className="text-sm font-black text-slate-100">Linha do tempo de recordes</h3>
              <p className="text-[11px] text-slate-400">Fonte: registros de sessão. Sem troféu, sem contagem de dias.</p>
              {recordTimeline.map(entry => (
                <div key={entry.id} className="flex items-baseline justify-between gap-2 py-1.5 border-t border-white/5 text-xs">
                  <span className="min-w-0 truncate text-slate-200">{entry.exerciseName}</span>
                  <span className="font-mono font-bold text-slate-100 shrink-0">{entry.value} {entry.unit}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {new Date(entry.achievedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {entry.delta === null ? 'início' : `${entry.delta >= 0 ? '+' : ''}${entry.delta}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {Object.keys(personalRecords).length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Object.values(personalRecords).map(pr => {
                const isReps = pr.type === 'reps';
                const hasPrevious = pr.previousValue && pr.previousValue > 0;
                const delta = hasPrevious ? pr.value - pr.previousValue! : 0;
                const deltaPercent = hasPrevious ? Math.round((delta / pr.previousValue!) * 100) : 0;

                return (
                  <div
                    key={pr.exerciseId}
                    className="p-4 sm:p-5 rounded-3xl glass-card border border-white/10 hover:border-amber-400/40 transition space-y-3 shadow-lg"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
                          {isReps ? 'Recorde de Repetições' : 'Recorde de Isometria'}
                        </span>
                        <h4 className="text-sm sm:text-base font-black text-slate-100 mt-0.5">
                          {pr.exerciseName}
                        </h4>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
                        <Target className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-3xl sm:text-4xl font-black font-mono text-amber-300">
                        {pr.value}
                      </span>
                      <span className="text-xs font-bold text-slate-400 uppercase font-mono">
                        {isReps ? 'reps' : 'segundos'}
                      </span>
                      {hasPrevious && delta > 0 && (
                        <span className="ml-auto text-[11px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1 font-mono">
                          <TrendingUp className="w-3 h-3" /> +{delta} ({deltaPercent}%)
                        </span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Alcançado em:</span>
                      <span className="font-semibold text-slate-300">
                        {new Date(pr.achievedAt).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 text-center glass-card rounded-3xl border border-white/10 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto glow-amber">
                <Target className="w-7 h-7" />
              </div>
              <h4 className="text-base font-black text-slate-100">
                Nenhum recorde registrado ainda
              </h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Ao concluir suas séries no Modo de Treino, o CalisteFlow identifica e salva automaticamente seus recordes de repetições e tempos estáticos.
              </p>
            </div>
          )}
        </div>
      )}
      {activeTab === 'progressoes' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="glass-card rounded-3xl p-5 border border-white/10 bg-white/[0.03] space-y-1">
            <h3 className="text-sm sm:text-base font-black text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-slate-300" />
              Sugestões de Progressão Adaptativa
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              O CalisteFlow nunca altera a dificuldade do seu treino à força. Quando você domina um exercício em várias sessões com esforço controlado, sugerimos a próxima variação biomecânica para sua aprovação.
            </p>
          </div>

          {adaptiveSuggestions.length > 0 ? (
            <div className="space-y-3">
              {adaptiveSuggestions.map(sug => {
                const isDecided = sug.accepted || sug.dismissed;

                return (
                  <div
                    key={sug.id}
                    className={`p-4 sm:p-5 rounded-3xl glass-card border transition space-y-3 shadow-lg ${
                      sug.accepted
                        ? 'border-emerald-500/50 bg-emerald-500/5'
                        : sug.dismissed
                        ? 'border-white/5 opacity-60'
                        : 'border-white/10 bg-white/[0.03] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-slate-200">
                          {sug.fromExerciseName}
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-black text-sm text-slate-200 bg-white/5 px-2.5 py-0.5 rounded-xl border border-white/10">
                          {sug.toExerciseName}
                        </span>
                      </div>

                      {sug.accepted && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-black border border-emerald-500/40 flex items-center gap-1">
                          <Check className="w-3 h-3 stroke-[3]" /> Aceito
                        </span>
                      )}
                      {sug.dismissed && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-white/5 text-slate-400 text-[10px] font-bold">
                          Dispensado
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed font-medium">
                      {sug.reason}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Evidência: {sug.signals.adaptive ? 'RPE registrado nas sessões avaliadas' : 'sem RPE'} · confiança {sug.confidence}
                    </p>

                    <div className="p-2.5 rounded-xl bg-slate-950/70 border border-white/5 text-[11px] text-slate-400 flex items-center justify-between">
                      <span className="font-semibold text-slate-300">Evidência registrada:</span>
                      <span className="font-mono text-slate-200 font-bold">{sug.metric}</span>
                    </div>

                    {!isDecided && (
                      <div className="pt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleProgressionDecision(sug.id, true)}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs shadow-md hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>Aceitar Progressão</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleProgressionDecision(sug.id, false)}
                          className="py-2.5 px-4 rounded-xl glass-card text-slate-400 hover:text-white font-bold text-xs active:scale-95 transition"
                        >
                          Dispensar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 text-center glass-card rounded-3xl border border-white/10 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 text-slate-300 flex items-center justify-center mx-auto">
                <Sparkles className="w-7 h-7" />
              </div>
              <h4 className="text-base font-black text-slate-100">
                 Registre o esforço para receber sugestões
              </h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Sem RPE registrado não existe sugestão de progressão. Use Fácil, Ideal ou Pesado no descanso das próximas séries.
              </p>
            </div>
          )}

          {stagnationWarnings.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">Observações de treino</h3>
              {stagnationWarnings.map(item => (
                <div key={item.exerciseId} className="glass-card rounded-2xl border border-white/10 p-4 space-y-2">
                  <p className="text-sm font-bold text-slate-200">
                    {item.exerciseName}: {item.trigger === 'semanas' ? 'sem mudança em 3 semanas.' : `sem mudança em ${item.sessionCount} sessões.`}
                  </p>
                  <p className="text-xs text-slate-400">Pode ser hora de variar o estímulo.</p>
                  <button
                    type="button"
                    onClick={() => setSelectedExercise({ id: item.exerciseId, name: item.exerciseName })}
                    className="min-h-11 px-4 rounded-xl glass-card border border-white/10 text-xs font-bold text-emerald-400"
                  >
                    Ver opções
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedExercise && (
        <ExerciseHistorySheet
          exerciseId={selectedExercise.id}
          exerciseName={selectedExercise.name}
          history={history}
          records={recordEntries}
          suggestions={adaptiveSuggestions.filter(suggestion => suggestion.fromExerciseId === selectedExercise.id)}
          onClose={() => setSelectedExercise(null)}
          onDecision={handleProgressionDecision}
        />
      )}
    </div>
  );
};
