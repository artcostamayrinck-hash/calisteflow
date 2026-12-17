import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiaryFeeling, RecordEntry, Routine, TrainingDiaryEntry, WeeklyPlan, WorkoutSession } from '../../types';
import { MUSCLE_LABELS } from '../../utils/muscleLabels';
import { computeProgressionSuggestions, progressionKey, type ProgressionSuggestion } from '../../utils/progressionSuggestion';
import { getPersonalExercise } from '../../data/personalExercises';
import { routineDays } from '../../utils/personalPlan';
import { getRecordEntries, getWellnessLogs } from '../../utils/healthStorage';
import { ExerciseHistorySheet } from './ExerciseHistorySheet';
import {
  getDiaryEntries,
  saveDiaryEntry,
  deleteDiaryEntry,
} from '../../utils/storage';
import { getAppSettings, formatWeightValue } from '../../utils/appSettings';
import {
  Calendar,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Upload,
  Filter,
  Trash2,
  BookOpen,
  AlertCircle,
  LineChart,
} from 'lucide-react';

interface HistoryViewProps {
  history: WorkoutSession[];
  routines: Routine[];
  weeklyPlan: WeeklyPlan;
  onSaveRoutine: (routine: Routine) => void;
  onDeleteSession: (sessionId: string) => void;
  onNavigateToRoutines: () => void;
  onImportBackup?: (importedHistory: WorkoutSession[]) => void;
}

const DISMISSED_KEY = 'calisteflow_progression_dismissed_v1';

function loadDismissed(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed as Record<string, number> : {};
  } catch {
    return {};
  }
}

type PeriodFilter = 'todos' | '7dias' | '30dias' | 'mes';

const FEELINGS: Array<{ id: DiaryFeeling; label: string }> = [
  { id: 'otimo', label: 'Ótimo' },
  { id: 'bom', label: 'Bom' },
  { id: 'moderado', label: 'Moderado' },
  { id: 'cansado', label: 'Cansado' },
  { id: 'desconforto', label: 'Desconforto' },
];

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function localDateKey(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export const HistoryView = ({ history, routines, weeklyPlan, onSaveRoutine, onDeleteSession, onNavigateToRoutines, onImportBackup }: HistoryViewProps) => {
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('todos');
  const [exerciseFilter, setExerciseFilter] = useState('todos');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<WorkoutSession[] | null>(null);
  const [importNotice, setImportNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [diaryEntries, setDiaryEntries] = useState<TrainingDiaryEntry[]>(getDiaryEntries);
  const [diaryFor, setDiaryFor] = useState<string | null>(null);
  const [diaryFeeling, setDiaryFeeling] = useState<DiaryFeeling | ''>('');
  const [diaryObs, setDiaryObs] = useState('');
  const [diaryDiff, setDiaryDiff] = useState('');
  const [diaryImprov, setDiaryImprov] = useState('');
  const [diaryGoals, setDiaryGoals] = useState('');
  const [wellness, setWellness] = useState<Awaited<ReturnType<typeof getWellnessLogs>>>([]);
  const [dismissed, setDismissed] = useState<Record<string, number>>(loadDismissed);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string>('');
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [historyExercise, setHistoryExercise] = useState<{ id: string; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const weightUnit = getAppSettings().weightUnit || 'kg';

  useEffect(() => {
    let alive = true;
    getWellnessLogs().then(logs => { if (alive) setWellness(logs); }).catch(() => {});
    getRecordEntries().then(list => { if (alive) setRecords(list); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const progression = useMemo(() => {
    const daysUsing: Record<string, number> = {};
    routines.forEach(routine => { daysUsing[routine.id] = routineDays(weeklyPlan, routine.id).length; });
    return computeProgressionSuggestions({ history, routines, wellness, dismissed, daysUsing });
  }, [history, routines, wellness, dismissed, weeklyPlan]);

  const performedExercises = useMemo(() => {
    const map = new Map<string, string>();
    history.forEach(session => session.exercises.forEach(ex => {
      if (!map.has(ex.exerciseId)) map.set(ex.exerciseId, ex.exerciseName);
    }));
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [history]);

  const filteredHistory = useMemo(() => {
    const now = Date.now();
    return history.filter(session => {
      const time = new Date(session.endTime || session.startTime).getTime();
      if (periodFilter === '7dias' && now - time > 7 * 86400000) return false;
      if (periodFilter === '30dias' && now - time > 30 * 86400000) return false;
      if (periodFilter === 'mes') {
        const d = new Date(time);
        const cur = new Date();
        if (d.getMonth() !== cur.getMonth() || d.getFullYear() !== cur.getFullYear()) return false;
      }
      if (exerciseFilter !== 'todos' && !session.exercises.some(ex => ex.exerciseId === exerciseFilter)) return false;
      return true;
    });
  }, [history, periodFilter, exerciseFilter]);

  const workoutsThisWeek = useMemo(() => {
    const now = new Date();
    const offset = now.getDay() === 0 ? 6 : now.getDay() - 1;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    return history.filter(s => new Date(s.endTime || s.startTime).getTime() >= monday.getTime()).length;
  }, [history]);

  const exportBackup = () => {
    try { localStorage.setItem('calistheflow_last_backup_date', new Date().toISOString()); } catch {}
    const data = { version: '1.2.0', exportedAt: new Date().toISOString(), history };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calisteflow-sessoes-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        if (Array.isArray(parsed.history)) {
          setPendingImport(parsed.history as WorkoutSession[]);
          setImportNotice(null);
        } else {
          setPendingImport(null);
          setImportNotice({ type: 'error', text: 'Arquivo inválido: não contém a lista de sessões.' });
        }
      } catch {
        setPendingImport(null);
        setImportNotice({ type: 'error', text: 'Não foi possível ler o arquivo JSON.' });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    if (onImportBackup) onImportBackup(pendingImport);
    setImportNotice({ type: 'success', text: `Backup restaurado: ${pendingImport.length} sessões carregadas.` });
    setPendingImport(null);
  };

  const entriesForDate = (date: string) => diaryEntries.filter(entry => entry.date === date);

  const resetDiaryForm = () => {
    setDiaryFeeling('');
    setDiaryObs('');
    setDiaryDiff('');
    setDiaryImprov('');
    setDiaryGoals('');
  };

  const saveSessionDiary = (event: React.FormEvent, date: string) => {
    event.preventDefault();
    if (!diaryObs.trim() || !diaryFeeling) return;
    const now = new Date().toISOString();
    const next = saveDiaryEntry({
      id: `diary-${Date.now()}`,
      date,
      feeling: diaryFeeling,
      observations: diaryObs.trim(),
      difficulties: diaryDiff.trim() || undefined,
      improvements: diaryImprov.trim() || undefined,
      personalGoals: diaryGoals.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
    setDiaryEntries(next);
    resetDiaryForm();
    setDiaryFor(null);
  };

  const removeDiary = (id: string) => {
    setDiaryEntries(deleteDiaryEntry(id));
  };

  const exerciseName = (exerciseId: string) => getPersonalExercise(exerciseId)?.name ?? exerciseId;

  const dismissSuggestion = (suggestion: ProgressionSuggestion) => {
    const key = progressionKey(suggestion.routineId, suggestion.exerciseId);
    const next = { ...dismissed, [key]: suggestion.qualifiedCount };
    setDismissed(next);
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* segue sem persistir */ }
  };

  const applySuggestion = (suggestion: ProgressionSuggestion) => {
    const routine = routines.find(item => item.id === suggestion.routineId);
    if (!routine) return;
    const rangeText = suggestion.kind === 'reps'
      ? `${suggestion.toMin}-${suggestion.toMax}`
      : `${suggestion.toMin}-${suggestion.toMax} s`;
    const updated: Routine = {
      ...routine,
      updatedAt: new Date().toISOString(),
      exercises: routine.exercises.map(item => {
        if (item.exerciseId !== suggestion.exerciseId) return item;
        return suggestion.kind === 'reps'
          ? { ...item, repsMin: suggestion.toMin, repsMax: suggestion.toMax, targetReps: suggestion.toMax, targetText: rangeText }
          : { ...item, secondsMin: suggestion.toMin, secondsMax: suggestion.toMax, targetHoldSeconds: suggestion.toMax, targetText: rangeText };
      }),
    };
    onSaveRoutine(updated);
    setAppliedNotice(`${exerciseName(suggestion.exerciseId)}: novo alvo ${rangeText} em ${suggestion.daysUsing} ${suggestion.daysUsing === 1 ? 'dia' : 'dias'}.`);
  };

  return (
    <div data-view="history" className="cf-body space-y-4 safe-dock-pb">
      <header className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
        <h1 className="cf-display text-[1.5rem] leading-tight font-bold text-[var(--cf-text)] flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[var(--cf-accent)]" aria-hidden="true" /> Histórico
        </h1>
        <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">
          Sessões registradas. {workoutsThisWeek} {workoutsThisWeek === 1 ? 'treino' : 'treinos'} nesta semana.
        </p>
        <div className="flex gap-2 mt-3">
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileChange} className="hidden" />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)] flex items-center justify-center gap-1.5">
            <Upload className="w-4 h-4" aria-hidden="true" /> Importar
          </button>
          <button type="button" onClick={exportBackup} disabled={history.length === 0} className="flex-1 min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)] disabled:opacity-40 flex items-center justify-center gap-1.5">
            <Download className="w-4 h-4" aria-hidden="true" /> Exportar
          </button>
        </div>
      </header>

      {importNotice && (
        importNotice.type === 'error' ? (
          <div role="alert" className="flex items-start gap-2 rounded-[var(--cf-radius-md)] border border-[var(--cf-danger)] bg-[var(--cf-danger-bg)] p-3 text-[0.8125rem] text-[var(--cf-danger)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> <span>{importNotice.text}</span>
          </div>
        ) : (
          <div role="status" className="flex items-start gap-2 rounded-[var(--cf-radius-md)] border border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] p-3 text-[0.8125rem] text-[var(--cf-accent)]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> <span>{importNotice.text}</span>
          </div>
        )
      )}

      {pendingImport && (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 text-[0.8125rem]" role="dialog" aria-label="Confirmar restauração de backup">
          <p>Restaurar substitui o histórico atual ({history.length}) por {pendingImport.length} sessões do arquivo.</p>
          <div className="flex gap-2 mt-2">
            <button type="button" onClick={confirmImport} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold">Restaurar</button>
            <button type="button" onClick={() => setPendingImport(null)} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] font-semibold">Cancelar</button>
          </div>
        </div>
      )}

      <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[0.75rem] font-bold text-[var(--cf-muted)] mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" aria-hidden="true" /> Período:
          </span>
          {([
            ['todos', 'Todos'], ['7dias', '7 dias'], ['30dias', '30 dias'], ['mes', 'Este mês'],
          ] as Array<[PeriodFilter, string]>).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setPeriodFilter(id)} aria-pressed={periodFilter === id}
              className={`min-h-11 px-3 rounded-[10px] text-[0.75rem] font-semibold whitespace-nowrap ${periodFilter === id ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'text-[var(--cf-muted)]'}`}>
              {label}
            </button>
          ))}
        </div>
        {performedExercises.length > 0 && (
          <label className="flex items-center gap-2">
            <span className="text-[0.75rem] font-semibold text-[var(--cf-muted)] whitespace-nowrap">Exercício:</span>
            <select value={exerciseFilter} onChange={e => setExerciseFilter(e.target.value)} className="flex-1 min-h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-3 text-[0.8125rem] text-[var(--cf-text)]">
              <option value="todos">Todos os exercícios</option>
              {performedExercises.map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {filteredHistory.length === 0 ? (
        <div className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-6 text-center">
          <Calendar className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
          <h2 className="cf-display text-[1rem] font-bold text-[var(--cf-text)] mt-2">Nenhuma sessão registrada</h2>
          <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-1">Conclua um treino para ele aparecer aqui.</p>
          <button type="button" onClick={onNavigateToRoutines} className="min-h-11 mt-3 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
            Ir para Hoje
          </button>
        </div>
      ) : (
        <ul data-layout="history-grid" className="list-none p-0 m-0 grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {filteredHistory.map(session => {
            const isExpanded = expandedSessionId === session.id;
            const date = localDateKey(session.endTime || session.startTime);
            const entries = entriesForDate(date);
            const isCircuitSession = Boolean(session.userNotes?.startsWith('Circuito:'));
            return (
              <li key={session.id} className="rounded-[var(--cf-radius-lg)] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[0.75rem] text-[var(--cf-muted)] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> {formatDate(session.endTime || session.startTime)}
                      {session.perceivedEffort ? ` · RPE ${session.perceivedEffort}/10` : ''}
                    </p>
                    <h2 className="cf-display text-[1rem] font-bold text-[var(--cf-text)] break-words mt-0.5">{session.routineTitle}</h2>
                    {session.sourceDay !== undefined && (
                      <p className="text-[0.75rem] text-[var(--cf-muted)]">Rotina: {session.routineTitle} ({WEEKDAY_NAMES[session.sourceDay]})</p>
                    )}
                  </div>
                  <button type="button" onClick={() => setConfirmDeleteId(session.id)} aria-label="Excluir sessão" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 mt-2 text-[0.75rem]">
                  <span className="rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] px-2 py-0.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" /> {formatDuration(session.durationSeconds)}
                  </span>
                  <span className="rounded-[var(--cf-radius-sm)] bg-[var(--cf-surface-2)] px-2 py-0.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> {session.totalSetsCompleted} séries
                  </span>
                </div>

                {confirmDeleteId === session.id && (
                  <div className="mt-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] p-3 text-[0.8125rem] text-[var(--cf-danger)] flex items-start gap-2" role="alert">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p>Excluir esta sessão do histórico?</p>
                      <div className="flex gap-2 mt-2">
                        <button type="button" onClick={() => { onDeleteSession(session.id); setConfirmDeleteId(null); }} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold">Excluir</button>
                        <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] text-[var(--cf-text)] font-semibold">Cancelar</button>
                      </div>
                    </div>
                  </div>
                )}

                {session.userNotes && <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2 break-words">{session.userNotes}</p>}

                {session.musclesWorked && session.musclesWorked.length > 0 && (
                  <p className="text-[0.75rem] text-[var(--cf-muted)] mt-1 break-words">
                    {session.musclesWorked.map(m => MUSCLE_LABELS[m] || m).join(' · ')}
                  </p>
                )}

                <button type="button" onClick={() => setExpandedSessionId(isExpanded ? null : session.id)} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)] flex items-center gap-1">
                  {isExpanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
                  {isExpanded ? 'Ocultar detalhes' : 'Ver séries e anotações'}
                </button>

                {isExpanded && (
                  <div className="mt-2 border-t border-[var(--cf-border)] pt-3 space-y-2.5">
                    {session.exercises.map((ex, exIdx) => (
                      <div key={`${ex.exerciseId}-${exIdx}`} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3">
                        <button
                          type="button"
                          data-action="abrir-historico-exercicio"
                          onClick={() => setHistoryExercise({ id: ex.exerciseId, name: ex.exerciseName || exerciseName(ex.exerciseId) })}
                          className="w-full min-h-11 flex items-center justify-between gap-2 text-left"
                          aria-label={`Ver histórico de ${ex.exerciseName || exerciseName(ex.exerciseId)}`}
                        >
                          <span className="text-[0.8125rem] font-semibold text-[var(--cf-text)] break-words">
                            {ex.exerciseName}{ex.perSide ? ' · cada lado' : ''}
                          </span>
                          <span className="shrink-0 inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--cf-accent)]">
                            <LineChart className="w-3.5 h-3.5" aria-hidden="true" /> Comparar
                          </span>
                        </button>
                        <div className="flex flex-wrap gap-1 mt-1.5 text-[0.75rem]">
                          {ex.sets.map((s, sIdx) => (
                            <span key={sIdx} className="rounded-[var(--cf-radius-sm)] bg-[var(--cf-bg)] px-1.5 py-0.5">
                              {s.setNumber}: {s.completedReps ? `${s.completedReps} reps` : `${s.completedSeconds || 0}s`}
                              {s.weightKg ? ` (+${formatWeightValue(s.weightKg, weightUnit)})` : ''}
                              {s.rpe ? ` · RPE ${s.rpe}` : isCircuitSession ? '' : ' · RPE não registrado'}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}

                    {(progression.suggestions.length > 0 || progression.blocked.length > 0 || appliedNotice) && (
                      <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3" data-block="progressao-sugerida">
                        <h3 className="cf-display text-[0.875rem] font-bold text-[var(--cf-text)]">Progressão sugerida</h3>
                        <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">Neutra e opcional. Nada muda sem o seu toque.</p>
                        {appliedNotice && (
                          <p className="flex items-center gap-1.5 text-[0.78125rem] text-[var(--cf-accent)] mt-1" role="status">
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> {appliedNotice}
                          </p>
                        )}
                        {progression.suggestions.length === 0 && (
                          <p className="text-[0.78125rem] text-[var(--cf-muted)] mt-1">
                            {progression.blocked.length > 0
                              ? 'Sem sugestão de aumento: recuperação ruim nos últimos dias ou dor na última sessão.'
                              : 'Sem sugestão agora. São necessárias 2 sessões seguidas no topo da faixa.'}
                          </p>
                        )}
                        <ul className="list-none p-0 m-0 mt-2 space-y-2">
                          {(showAllSuggestions ? progression.suggestions : progression.suggestions.slice(0, 3)).map(suggestion => (
                            <li key={progressionKey(suggestion.routineId, suggestion.exerciseId)} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-bg)] p-3">
                              <p className="text-[0.8125rem] font-semibold text-[var(--cf-text)] break-words">{exerciseName(suggestion.exerciseId)}</p>
                              <p className="text-[0.75rem] text-[var(--cf-muted)] mt-0.5">
                                {suggestion.fromText} → {suggestion.toText} · muda a rotina em {suggestion.daysUsing} {suggestion.daysUsing === 1 ? 'dia' : 'dias'}
                              </p>
                              <div className="flex gap-2 mt-1.5">
                                <button type="button" onClick={() => applySuggestion(suggestion)} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">Aplicar</button>
                                <button type="button" onClick={() => dismissSuggestion(suggestion)} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Deixar como está</button>
                              </div>
                            </li>
                          ))}
                        </ul>
                        {progression.suggestions.length > 3 && (
                          <button type="button" onClick={() => setShowAllSuggestions(value => !value)} className="min-h-11 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                            {showAllSuggestions ? 'Ver menos sugestões' : `Ver outras sugestões (${progression.suggestions.length - 3})`}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] p-3">
                      <h3 className="cf-display text-[0.875rem] font-bold text-[var(--cf-text)] flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" /> Anotações da sessão
                      </h3>
                      {entries.length > 0 ? (
                        <ul className="list-none p-0 m-0 mt-2 space-y-2">
                          {entries.map(entry => (
                            <li key={entry.id} className="text-[0.78125rem] text-[var(--cf-text)] border-t border-[var(--cf-border)] pt-2 first:border-t-0 first:pt-0">
                              {entry.feeling && (
                                <p className="text-[0.75rem] text-[var(--cf-muted)]">Sensação: {entry.feeling}</p>
                              )}
                              <p className="break-words mt-0.5">{entry.observations}</p>
                              {entry.difficulties && <p className="text-[var(--cf-muted)] break-words">Dificuldades: {entry.difficulties}</p>}
                              {entry.improvements && <p className="text-[var(--cf-muted)] break-words">Melhorias: {entry.improvements}</p>}
                              {entry.personalGoals && <p className="text-[var(--cf-muted)] break-words">Objetivos: {entry.personalGoals}</p>}
                              <button type="button" onClick={() => removeDiary(entry.id)} className="min-h-11 text-[0.75rem] font-semibold text-[var(--cf-accent)]">Apagar registro</button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[0.78125rem] text-[var(--cf-muted)] mt-1">Sem anotações para esta sessão.</p>
                      )}

                      {diaryFor === session.id ? (
                        <form onSubmit={e => saveSessionDiary(e, date)} className="mt-2 space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {FEELINGS.map(f => (
                              <button key={f.id} type="button" onClick={() => setDiaryFeeling(f.id)} aria-pressed={diaryFeeling === f.id}
                                className={`min-h-11 px-3 rounded-[var(--cf-radius-sm)] text-[0.75rem] font-semibold ${diaryFeeling === f.id ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]' : 'bg-[var(--cf-bg)] text-[var(--cf-muted)]'}`}>
                                {f.label}
                              </button>
                            ))}
                          </div>
                          <textarea rows={2} required value={diaryObs} onChange={e => setDiaryObs(e.target.value)} placeholder="Observações e sensações do treino" className="w-full rounded-[var(--cf-radius-sm)] border border-[var(--cf-border)] bg-[var(--cf-bg)] p-2 text-[0.8125rem] text-[var(--cf-text)]" />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input value={diaryDiff} onChange={e => setDiaryDiff(e.target.value)} placeholder="Dificuldades" className="min-h-11 rounded-[var(--cf-radius-sm)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.8125rem] text-[var(--cf-text)]" />
                            <input value={diaryImprov} onChange={e => setDiaryImprov(e.target.value)} placeholder="Melhorias" className="min-h-11 rounded-[var(--cf-radius-sm)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.8125rem] text-[var(--cf-text)]" />
                            <input value={diaryGoals} onChange={e => setDiaryGoals(e.target.value)} placeholder="Objetivos pessoais" className="min-h-11 rounded-[var(--cf-radius-sm)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.8125rem] text-[var(--cf-text)]" />
                          </div>
                          <div className="flex gap-2">
                            <button type="submit" disabled={!diaryFeeling} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold disabled:opacity-50">Salvar anotações</button>
                            <button type="button" onClick={() => { setDiaryFor(null); resetDiaryForm(); }} className="min-h-11 flex-1 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold">Cancelar</button>
                          </div>
                        </form>
                      ) : (
                        <button type="button" onClick={() => setDiaryFor(session.id)} className="min-h-11 mt-1 text-[0.8125rem] font-semibold text-[var(--cf-accent)]">
                          Registrar anotações
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {historyExercise && (
        <ExerciseHistorySheet
          exerciseId={historyExercise.id}
          exerciseName={historyExercise.name}
          history={history}
          records={records}
          onClose={() => setHistoryExercise(null)}
        />
      )}
    </div>
  );
};