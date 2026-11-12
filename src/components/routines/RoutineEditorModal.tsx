import { useState, useRef } from 'react';
import type { Routine, RoutineExercise, ExerciseCategory, ExerciseDifficulty } from '../../types';
import { EXERCISES_DATABASE, getExerciseById, sortRoutineExercisesByPhase } from '../../data/exercisesData';
import { soundManager } from '../../utils/audio';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Save, Dumbbell, Undo2, GripVertical } from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface RoutineEditorModalProps {
  routineToEdit: Routine | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (routine: Routine) => void;
}

export const RoutineEditorModal = ({
  routineToEdit,
  isOpen,
  onClose,
  onSave,
}: RoutineEditorModalProps) => {
  useBodyScrollLock(isOpen, onClose);

  const [title, setTitle] = useState(routineToEdit?.title || '');
  const [description, setDescription] = useState(routineToEdit?.description || '');
  const [category, setCategory] = useState<ExerciseCategory>(routineToEdit?.category || 'Push');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>(routineToEdit?.difficulty || 'Intermediário');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(routineToEdit?.estimatedMinutes || 30);
  const [exercises, setExercises] = useState<RoutineExercise[]>(
    routineToEdit?.exercises || [
      { exerciseId: 'pushup', sets: 3, targetReps: 12, restSeconds: 60, notes: '' },
    ]
  );
  const [undoStack, setUndoStack] = useState<RoutineExercise[][]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const dragIndexRef = useRef<number | null>(null);
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [pickerPhaseFilter, setPickerPhaseFilter] = useState<'todos' | 'aquecimento' | 'treino' | 'alongamento'>('todos');

  if (!isOpen) return null;

  const commitExercises = (nextList: RoutineExercise[], pushSnapshot = true) => {
    if (pushSnapshot) {
      setUndoStack(prev => [...prev.slice(-19), exercises]);
    }
    setExercises(nextList);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    soundManager.triggerHaptic([15]);
    const previous = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    setExercises(previous);
  };

  const handleAddExercise = (exerciseId: string) => {
    const exData = getExerciseById(exerciseId);
    if (!exData) return;

    const newExercise: RoutineExercise = {
      exerciseId,
      sets: exData.defaultSets || 3,
      targetReps: exData.type === 'reps' ? exData.defaultReps || 10 : undefined,
      targetHoldSeconds: exData.type === 'isometric' ? exData.defaultHoldSeconds || 30 : undefined,
      restSeconds: exData.defaultRestSeconds || 60,
      notes: '',
    };

    commitExercises(sortRoutineExercisesByPhase([...exercises, newExercise]));
    setShowAddDrawer(false);
  };

  const handleRemoveExercise = (index: number) => {
    soundManager.triggerHaptic([20]);
    commitExercises(exercises.filter((_, i) => i !== index));
  };

  const handleMoveExercise = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= exercises.length) return;

    soundManager.triggerHaptic([15]);
    const updated = [...exercises];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    commitExercises(updated);
  };

  const handleReorderToIndex = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= exercises.length || toIdx >= exercises.length) {
      return;
    }
    soundManager.triggerHaptic([20]);
    const updated = [...exercises];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    commitExercises(updated);
  };

  const handleUpdateExercise = (index: number, patch: Partial<RoutineExercise>) => {
    const updated = [...exercises];
    updated[index] = { ...updated[index], ...patch };
    commitExercises(updated);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Por favor, informe o título da rotina.');
      return;
    }
    if (exercises.length === 0) {
      alert('Adicione pelo menos um exercício na rotina.');
      return;
    }

    const savedRoutine: Routine = {
      id: routineToEdit?.id || `custom-${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      category,
      difficulty,
      estimatedMinutes: Number(estimatedMinutes) || 30,
      exercises,
      isCustom: true,
      createdAt: routineToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    soundManager.triggerHaptic([40]);
    onSave(savedRoutine);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[min(94dvh,calc(100dvh-1.5rem))] sm:max-h-[90dvh] glass-panel border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 glass-panel">
          <h2 className="text-lg font-black text-slate-100 flex items-center gap-2.5 tracking-tight">
            <Dumbbell className="w-5 h-5 text-emerald-400" />
            {routineToEdit ? 'Editar Rotina' : 'Criar Nova Rotina'}
          </h2>
          <div className="flex items-center gap-1.5">
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 hover:bg-amber-500/25 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
                title="Desfazer última alteração nos exercícios"
              >
                <Undo2 className="w-4 h-4" /> Desfazer ({undoStack.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar editor de rotina"
              className="min-w-[48px] min-h-[48px] p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Title & Description */}
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Nome da Rotina *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Ex: Treino de Peito & Ombros Calistênico"
                className="w-full px-4 py-3 rounded-2xl glass-card border border-white/10 text-slate-100 text-sm focus:outline-none focus:border-emerald-500 shadow-md font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Descrição ou Objetivo
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Objetivo principal, orientações de intensidade ou aquecimento..."
                className="w-full px-4 py-2.5 rounded-2xl glass-card border border-white/10 text-slate-100 text-sm focus:outline-none focus:border-emerald-500 shadow-md font-medium"
              />
            </div>
          </div>

          {/* Category, Difficulty & Estimated Time Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Categoria
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as ExerciseCategory)}
                className="w-full px-3.5 py-2.5 rounded-2xl glass-card border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500 font-semibold"
              >
                <option value="Push">Push (Empurrar)</option>
                <option value="Pull">Pull (Puxar)</option>
                <option value="Legs">Legs (Pernas)</option>
                <option value="Core">Core (Abdômen)</option>
                <option value="Skill">Skill (Habilidades)</option>
                <option value="Full Body">Full Body (Total)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Dificuldade
              </label>
              <select
                value={difficulty}
                onChange={e => setDifficulty(e.target.value as ExerciseDifficulty)}
                className="w-full px-3.5 py-2.5 rounded-2xl glass-card border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500 font-semibold"
              >
                <option value="Iniciante">Iniciante</option>
                <option value="Intermediário">Intermediário</option>
                <option value="Avançado">Avançado</option>
                <option value="Elite">Elite</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Duração (min)
              </label>
              <input
                type="number"
                min="5"
                max="180"
                value={estimatedMinutes}
                onChange={e => setEstimatedMinutes(Math.max(5, parseInt(e.target.value) || 30))}
                className="w-full px-3.5 py-2.5 rounded-2xl glass-card border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500 font-mono font-bold"
              />
            </div>
          </div>

          {/* Exercises List Editor */}
          <div className="space-y-3.5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-400">
                Exercícios da Rotina ({exercises.length})
              </label>
              <button
                type="button"
                onClick={() => setShowAddDrawer(true)}
                className="min-h-[48px] px-3.5 py-2 rounded-2xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-500/25 transition active:scale-95 glow-emerald"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Exercício
              </button>
            </div>

            {/* List of configured exercises */}
            <div className="space-y-3">
              {exercises.map((re, index) => {
                const exData = getExerciseById(re.exerciseId);
                const isIsometric = exData?.type === 'isometric';
                const isDragging = dragIndex === index;
                const isDragTarget = dragOverIndex === index && dragIndex !== null && dragIndex !== index;

                return (
                  <div
                    key={index}
                    data-ex-index={index}
                    className={`p-4 glass-card rounded-2xl border space-y-3 shadow-md transition ${
                      isDragging
                        ? 'border-emerald-400 bg-emerald-500/10 opacity-90 scale-[1.01]'
                        : isDragTarget
                          ? 'border-cyan-400 ring-2 ring-cyan-400/30'
                          : 'border-white/5'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          aria-label={`Arrastar para reordenar ${exData ? exData.name : re.exerciseId}`}
                          style={{ touchAction: 'none' }}
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId);
                            dragIndexRef.current = index;
                            setDragIndex(index);
                            setDragOverIndex(index);
                          }}
                          onPointerMove={(e) => {
                            if (dragIndexRef.current === null) return;
                            const el = document.elementFromPoint(e.clientX, e.clientY);
                            const row = el?.closest('[data-ex-index]') as HTMLElement | null;
                            if (row && row.dataset.exIndex !== undefined) {
                              const target = Number(row.dataset.exIndex);
                              if (!Number.isNaN(target)) setDragOverIndex(target);
                            }
                          }}
                          onPointerUp={() => {
                            const from = dragIndexRef.current;
                            const to = dragOverIndex;
                            dragIndexRef.current = null;
                            setDragIndex(null);
                            setDragOverIndex(null);
                            if (from !== null && to !== null && from !== to) {
                              handleReorderToIndex(from, to);
                            }
                          }}
                          onPointerCancel={() => {
                            dragIndexRef.current = null;
                            setDragIndex(null);
                            setDragOverIndex(null);
                          }}
                          className="min-w-[48px] min-h-[48px] rounded-xl bg-white/[0.06] text-slate-300 hover:text-white flex items-center justify-center cursor-grab active:cursor-grabbing shrink-0"
                          title="Segure e arraste para reordenar"
                        >
                          <GripVertical className="w-4 h-4" />
                        </button>
                        <span className="w-7 h-7 rounded-xl bg-white/[0.08] text-slate-300 font-black text-xs flex items-center justify-center font-mono shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-sm text-slate-100 block truncate">
                            {exData ? exData.name : re.exerciseId}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 font-medium inline-block mt-0.5">
                            {isIsometric ? 'Isometria' : 'Repetições'}
                          </span>
                        </div>
                      </div>

                      {/* Move & Remove Controls */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveExercise(index, 'up')}
                          className="min-w-[48px] min-h-[48px] p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition"
                          title="Subir"
                          aria-label="Mover exercício para cima"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={index === exercises.length - 1}
                          onClick={() => handleMoveExercise(index, 'down')}
                          className="min-w-[48px] min-h-[48px] p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition"
                          title="Descer"
                          aria-label="Mover exercício para baixo"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveExercise(index)}
                          className="min-w-[48px] min-h-[48px] p-2 rounded-xl text-rose-400 hover:bg-rose-500/20 flex items-center justify-center transition"
                          title="Remover"
                          aria-label="Remover exercício"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Exercise settings grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Séries</label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={re.sets}
                          onChange={e => handleUpdateExercise(index, { sets: Math.max(1, parseInt(e.target.value) || 1) })}
                          className="w-full min-h-[48px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/5 text-slate-100 text-center font-bold"
                        />
                      </div>

                      {isIsometric ? (
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Tempo (s)</label>
                          <input
                            type="number"
                            min="5"
                            max="300"
                            step="5"
                            value={re.targetHoldSeconds || 30}
                            onChange={e => handleUpdateExercise(index, { targetHoldSeconds: Math.max(5, parseInt(e.target.value) || 5) })}
                            className="w-full min-h-[48px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/5 text-slate-100 text-center font-bold"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Reps</label>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={re.targetReps || 10}
                            onChange={e => handleUpdateExercise(index, { targetReps: Math.max(1, parseInt(e.target.value) || 1) })}
                            className="w-full min-h-[48px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/5 text-slate-100 text-center font-bold"
                          />
                        </div>
                      )}

                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Descanso (s)</label>
                        <input
                          type="number"
                          min="10"
                          max="300"
                          step="5"
                          value={re.restSeconds}
                          onChange={e => handleUpdateExercise(index, { restSeconds: Math.max(10, parseInt(e.target.value) || 60) })}
                          className="w-full min-h-[48px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/5 text-slate-100 text-center font-bold"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Carga Alvo (kg)</label>
                        <input
                          type="number"
                          min="0"
                          max="300"
                          step="0.5"
                          placeholder="0"
                          value={re.targetWeightKg ?? ''}
                          onChange={e => {
                            const val = e.target.value;
                            handleUpdateExercise(index, {
                              targetWeightKg: val === '' ? undefined : Math.max(0, parseFloat(val) || 0),
                            });
                          }}
                          className="w-full min-h-[48px] px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/5 text-slate-100 text-center font-bold"
                        />
                      </div>
                    </div>

                    {/* Bloco opcional + Nota técnica */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Bloco/Circuito (ex: Circuito A)"
                        value={re.blockLabel || ''}
                        onChange={e => handleUpdateExercise(index, { blockLabel: e.target.value })}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-200 text-xs placeholder:text-slate-600 font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="Nota técnica (ex: cotovelos fechados, pausar 1s embaixo...)"
                        value={re.notes || ''}
                        onChange={e => handleUpdateExercise(index, { notes: e.target.value })}
                        className="sm:col-span-2 w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950/60 border border-white/5 text-slate-300 text-xs placeholder:text-slate-600 font-medium"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Exercise Picker Modal / Drawer */}
          {showAddDrawer && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
              onClick={() => setShowAddDrawer(false)}
            >
              <div
                className="w-full max-w-lg max-h-[min(80dvh,calc(100dvh-3rem))] glass-panel border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col overflow-hidden"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3.5 border-b border-white/10 shrink-0">
                  <div>
                    <h3 className="font-black text-slate-100 text-sm">Biblioteca por Fases</h3>
                    <p className="text-[10px] text-slate-400">O exercício será inserido no bloco correto automaticamente</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddDrawer(false)}
                    aria-label="Fechar biblioteca"
                    className="min-w-[48px] min-h-[48px] p-2 rounded-full text-slate-400 hover:text-white flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Filtro de Fases dentro do Picker */}
                <div className="flex items-center gap-1.5 pt-2 pb-1 overflow-x-auto no-scrollbar shrink-0">
                  {(['todos', 'aquecimento', 'treino', 'alongamento'] as const).map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPickerPhaseFilter(f)}
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold capitalize transition ${
                        pickerPhaseFilter === f
                          ? 'bg-emerald-500 text-slate-950 font-black'
                          : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'
                      }`}
                    >
                      {f === 'todos' ? 'Todos' : f}
                    </button>
                  ))}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 py-3 pr-1">
                  {EXERCISES_DATABASE.filter(ex => {
                    if (pickerPhaseFilter === 'todos') return true;
                    return ex.fase === pickerPhaseFilter || ex.fasesSecundarias?.includes(pickerPhaseFilter);
                  }).map(ex => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => handleAddExercise(ex.id)}
                      className="w-full text-left p-3.5 rounded-2xl glass-card hover:bg-white/[0.08] border border-white/5 transition flex items-center justify-between active:scale-98"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-xs text-slate-200">{ex.name}</span>
                          <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                            ex.fase === 'aquecimento'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : ex.fase === 'alongamento'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}>
                            {ex.fase === 'aquecimento' ? 'Aquec.' : ex.fase === 'alongamento' ? 'Along.' : 'Treino'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-medium">
                          {ex.category} • {ex.difficulty} • {ex.type === 'isometric' ? 'Isométrico' : 'Repetições'}
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-emerald-400 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Footer Save Actions com Safe Area */}
          <div className="pt-4 pb-[max(0.75rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))] border-t border-white/10 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl glass-card text-slate-300 text-xs font-bold hover:bg-white/[0.08] transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 text-slate-950 text-xs font-black flex items-center gap-2 shadow-xl shadow-emerald-500/25 hover:brightness-110 active:scale-95 transition glow-emerald"
            >
              <Save className="w-4 h-4" /> Salvar Rotina
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
