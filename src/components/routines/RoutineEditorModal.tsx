import { useEffect, useState } from 'react';
import type { Routine, RoutineExercise } from '../../types';
import { getVisiblePersonalExercises, hasRealPersonalExercises, PERSONAL_MUSCLE_LABELS } from '../../data/personalExercises';
import { validatePersonalRoutine } from '../../utils/personalPlan';
import { CIRCUIT_DEFAULTS, circuitEstimatedSeconds, normalizeCircuitExercises, validateCircuit } from '../../utils/circuit';
import type { CircuitConfig } from '../../types';
import { soundManager } from '../../utils/audio';
import { SwitchControl } from '../ui/Toggle';
import { X, Plus, Trash2, ArrowUp, ArrowDown, Save, Dumbbell, Search, Repeat, Check, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface RoutineEditorModalProps {
  routineToEdit: Routine | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (routine: Routine) => void;
}

export const RoutineEditorModal = ({ routineToEdit, isOpen, onClose, onSave }: RoutineEditorModalProps) => {
  useBodyScrollLock(isOpen, onClose);

  const [title, setTitle] = useState(routineToEdit?.title || '');
  const [description, setDescription] = useState(routineToEdit?.description || '');
  const [exercises, setExercises] = useState<RoutineExercise[]>(routineToEdit?.exercises || []);
  const [showAdd, setShowAdd] = useState(false);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('todos');
  const [errors, setErrors] = useState<string[]>([]);
  const [restErrors, setRestErrors] = useState<Record<number, string>>({});
  const [circuitEnabled, setCircuitEnabled] = useState(false);
  const [circuit, setCircuit] = useState<CircuitConfig>(CIRCUIT_DEFAULTS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(routineToEdit?.title || '');
    setDescription(routineToEdit?.description || '');
    setExercises(routineToEdit?.exercises || []);
    setCircuitEnabled(Boolean(routineToEdit?.circuit));
    setCircuit(routineToEdit?.circuit ?? CIRCUIT_DEFAULTS);
    setErrors([]);
    setSaved(false);
    setShowAdd(false);
    setQuery('');
  }, [isOpen, routineToEdit]);

  if (!isOpen) return null;

  const base = getVisiblePersonalExercises();
  const groups = Array.from(new Set(base.map(item => item.muscleGroup).filter(Boolean))) as string[];
  const filtered = base.filter(item => {
    const matchesQuery = item.name.toLowerCase().includes(query.trim().toLowerCase());
    const matchesGroup = group === 'todos' || item.muscleGroup === group;
    return matchesQuery && matchesGroup;
  });

  const update = (index: number, patch: Partial<RoutineExercise>) => {
    setExercises(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
    setSaved(false);
  };

  const add = (exerciseId: string) => {
    const exercise = base.find(item => item.id === exerciseId);
    if (exercises.some(item => item.exerciseId === exerciseId)) return;
    setExercises(current => [...current, {
      exerciseId,
      sets: 3,
      ...(exercise?.measurement === 'seconds'
        ? { targetHoldSeconds: 30 }
        : { targetReps: 10 }),
      restSeconds: 60,
    }]);
    setErrors([]);
  };

  const circuitPreviewSeconds = circuitEnabled && exercises.length > 0 && validateCircuit(circuit).length === 0
    ? circuitEstimatedSeconds(exercises.length, circuit)
    : null;
  // Previa de duracao tambem para rotina normal: mesma regra de routineMinutes.
  const normalPreviewSeconds = !circuitEnabled && exercises.length > 0
    ? exercises.reduce((sum, item) => {
        const work = item.targetHoldSeconds ?? (item.targetReps ?? 10) * 4;
        return sum + item.sets * (work + (item.restSeconds || 60));
      }, 0)
    : null;
  const durationPreviewMinutes = normalPreviewSeconds !== null ? Math.max(1, Math.round(normalPreviewSeconds / 60)) : null;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validatePersonalRoutine(title, exercises);
    const circuitErrors = circuitEnabled ? validateCircuit(circuit) : [];
    if (!validation.valid || circuitErrors.length > 0) {
      setErrors([...validation.errors, ...circuitErrors]);
      return;
    }
    const finalExercises = circuitEnabled ? normalizeCircuitExercises(exercises, circuit.workSeconds) : exercises;
    const savedRoutine: Routine = {
      id: routineToEdit?.id || `custom-${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      category: routineToEdit?.category || 'Full Body',
      difficulty: routineToEdit?.difficulty || 'Intermediário',
      estimatedMinutes: 30,
      exercises: finalExercises,
      ...(circuitEnabled ? { circuit: { ...circuit } } : {}),
      isCustom: true,
      createdAt: routineToEdit?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    soundManager.triggerHaptic([40]);
    onSave(savedRoutine);
    setSaved(true);
    setErrors([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={routineToEdit ? 'Editar rotina' : 'Criar rotina'}
        className="w-full max-w-[560px] max-h-[94dvh] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-bg)] text-[var(--cf-text)] shadow-[var(--cf-shadow-overlay)] flex flex-col overflow-hidden"
        onClick={event => event.stopPropagation()}
      >
        <div className="p-4 border-b border-[var(--cf-border)] flex items-center justify-between">
          <h2 className="cf-display text-[1.125rem] font-bold flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-[var(--cf-accent)]" aria-hidden="true" />
            {routineToEdit ? 'Editar rotina' : 'Nova rotina'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fechar editor" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={save} noValidate className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div>
              <label htmlFor="routine-name" className="block text-[0.75rem] font-bold uppercase tracking-wide text-[var(--cf-muted)] mb-1">Nome da rotina</label>
              <input
                id="routine-name"
                value={title}
                onChange={event => { setTitle(event.target.value); setSaved(false); }}
                maxLength={40}
                className="w-full min-h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 text-[0.875rem] text-[var(--cf-text)]"
              />
            </div>
            <div>
              <label htmlFor="routine-description" className="block text-[0.75rem] font-bold uppercase tracking-wide text-[var(--cf-muted)] mb-1">Descrição (opcional)</label>
              <textarea
                id="routine-description"
                value={description}
                onChange={event => setDescription(event.target.value)}
                rows={2}
                className="w-full rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[0.875rem] text-[var(--cf-text)]"
              />
            </div>

            <div data-block="circuito" className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] p-3">
              <label className="flex items-center justify-between gap-2 min-h-11 text-[0.8125rem] font-semibold text-[var(--cf-text)] cursor-pointer">
                <span className="flex items-center gap-1.5"><Repeat className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" /> Modo circuito</span>
                <SwitchControl
                  checked={circuitEnabled}
                  onChange={checked => {
                    setCircuitEnabled(checked);
                    setCircuit(routineToEdit?.circuit ?? CIRCUIT_DEFAULTS);
                    if (!checked) {
                      // R2: ao desligar o circuito, blocos normalizados (1 série, só segundos)
                      // voltam ao padrão editável de séries x reps/segundos.
                      const previousWork = routineToEdit?.circuit?.workSeconds ?? circuit.workSeconds;
                      setExercises(current => current.map(item => {
                        const normalized = item.sets === 1 && (item.restSeconds === 0 || item.restSeconds === undefined) && item.targetHoldSeconds === previousWork;
                        if (!normalized) return item;
                        const exercise = base.find(entry => entry.id === item.exerciseId);
                        return exercise?.measurement === 'seconds'
                          ? { ...item, sets: 3, targetHoldSeconds: 30, restSeconds: 60 }
                          : { ...item, sets: 3, targetReps: 10, targetHoldSeconds: undefined, restSeconds: 60 };
                      }));
                    }
                  }}
                  ariaLabel="Ativar modo circuito"
                />
              </label>
              {circuitEnabled && (
                <>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    <label className="text-[0.75rem] text-[var(--cf-muted)]">
                      Esforço (s)
                      <input type="number" min={5} max={300} step={5} value={circuit.workSeconds} aria-label="Esforço do circuito em segundos" onChange={event => setCircuit(current => ({ ...current, workSeconds: parseInt(event.target.value) || 0 }))} className="mt-1 block w-full min-h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                    </label>
                    <label className="text-[0.75rem] text-[var(--cf-muted)]">
                      Descanso (s)
                      <input type="number" min={0} max={300} step={5} value={circuit.restSeconds} aria-label="Descanso do circuito em segundos" onChange={event => setCircuit(current => ({ ...current, restSeconds: parseInt(event.target.value) || 0 }))} className="mt-1 block w-full min-h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                    </label>
                    <label className="text-[0.75rem] text-[var(--cf-muted)]">
                      Voltas
                      <input type="number" min={1} max={20} value={circuit.rounds} aria-label="Voltas do circuito" onChange={event => setCircuit(current => ({ ...current, rounds: parseInt(event.target.value) || 0 }))} className="mt-1 block w-full min-h-11 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                    </label>
                  </div>
                  <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2">Cada exercício vira um bloco cronometrado em segundos; a rotina inteira repete o número de voltas.</p>
                  {circuitPreviewSeconds !== null && (
                    <p data-block="circuito-previa" className="text-[0.8125rem] font-semibold text-[var(--cf-text)] mt-2">
                      Duração estimada: {Math.floor(circuitPreviewSeconds / 60)} min {circuitPreviewSeconds % 60} s
                      <span className="block text-[0.75rem] font-normal text-[var(--cf-muted)]">
                        {circuit.rounds} volta(s) × {exercises.length} exercícios × {circuit.workSeconds} s de esforço + {circuit.restSeconds} s de descanso entre blocos.
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>

            {!circuitEnabled && durationPreviewMinutes !== null && (
              <p data-block="duracao-previa" className="text-[0.8125rem] font-semibold text-[var(--cf-text)] rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] px-3 py-2">
                Duração estimada: {durationPreviewMinutes} min
                <span className="block text-[0.75rem] font-normal text-[var(--cf-muted)]">
                  {exercises.length} exercício(s), com séries, execução e descanso entre séries.
                </span>
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.8125rem] font-semibold text-[var(--cf-text)]">Exercícios ({exercises.length})</p>
              <button type="button" onClick={() => setShowAdd(true)} className="min-h-11 px-3 rounded-[12px] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-accent)] flex items-center gap-1.5">
                <Plus className="w-4 h-4" aria-hidden="true" /> Adicionar
              </button>
            </div>

            {exercises.length === 0 && (
              <p className="text-[0.8125rem] text-[var(--cf-muted)]">Nenhum exercício ainda. Toque em Adicionar para escolher.</p>
            )}

            <div className="space-y-2">
              {exercises.map((item, index) => {
                const exercise = base.find(entry => entry.id === item.exerciseId);
                const isTimed = Boolean(item.targetHoldSeconds);
                return (
                  <div key={item.exerciseId} className="rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] p-3" data-block="editor-exercicio">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[0.875rem] font-semibold text-[var(--cf-text)] break-words">{exercise?.name ?? item.exerciseId}{exercise?.perSide ? ' · cada lado' : ''}</p>
                      <div className="flex items-center">
                        <button type="button" onClick={() => { const next = [...exercises]; if (index > 0) { [next[index - 1], next[index]] = [next[index], next[index - 1]]; setExercises(next); } }} disabled={index === 0} aria-label="Subir" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)] disabled:opacity-30"><ArrowUp className="w-4 h-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => { const next = [...exercises]; if (index < next.length - 1) { [next[index + 1], next[index]] = [next[index], next[index + 1]]; setExercises(next); } }} disabled={index === exercises.length - 1} aria-label="Descer" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)] disabled:opacity-30"><ArrowDown className="w-4 h-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => setExercises(current => current.filter((_, i) => i !== index))} aria-label="Remover exercício" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-accent)]"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                      </div>
                    </div>

                    {circuitEnabled ? (
                      <p className="text-[0.75rem] text-[var(--cf-muted)] mt-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] px-3 py-2">
                        Bloco de <span className="cf-mono font-bold text-[var(--cf-text)]">{circuit.workSeconds} s</span> por volta · descanso de <span className="cf-mono font-bold text-[var(--cf-text)]">{circuit.restSeconds} s</span> entre blocos.
                      </p>
                    ) : (
                    <>
                    <div className="grid grid-cols-2 gap-2 mt-2" role="group" aria-label="Tipo de alvo">
                      <button type="button" onClick={() => update(index, { targetReps: item.targetReps ?? 10, targetHoldSeconds: undefined })} aria-pressed={!isTimed} className={`min-h-11 rounded-[var(--cf-radius-md)] text-[0.8125rem] font-semibold ${!isTimed ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'bg-[var(--cf-bg)] text-[var(--cf-muted)]'}`}>Repetições</button>
                      <button type="button" onClick={() => update(index, { targetHoldSeconds: item.targetHoldSeconds ?? 30, targetReps: undefined })} aria-pressed={isTimed} className={`min-h-11 rounded-[var(--cf-radius-md)] text-[0.8125rem] font-semibold ${isTimed ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'bg-[var(--cf-bg)] text-[var(--cf-muted)]'}`}>Segundos</button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-2" data-block="alvos">
                      <label className="text-[0.75rem] text-[var(--cf-muted)]">
                        Séries
                        <input type="number" min={1} max={20} value={item.sets} onChange={event => update(index, { sets: Math.max(1, Math.min(20, parseInt(event.target.value) || 1)) })} className="mt-1 block w-full min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                      </label>
                      {isTimed ? (
                        <label className="text-[0.75rem] text-[var(--cf-muted)]">
                          Tempo alvo (s)
                          <input type="number" min={1} max={600} value={item.targetHoldSeconds ?? 30} onChange={event => update(index, { targetHoldSeconds: Math.max(1, Math.min(600, parseInt(event.target.value) || 1)) })} className="mt-1 block w-full min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                        </label>
                      ) : (
                        <label className="text-[0.75rem] text-[var(--cf-muted)]">
                          Repetições alvo
                          <input type="number" min={1} max={100} value={item.targetReps ?? 10} onChange={event => update(index, { targetReps: Math.max(1, Math.min(100, parseInt(event.target.value) || 1)) })} className="mt-1 block w-full min-h-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)]" />
                        </label>
                      )}
                    </div>

                    <div className="mt-2">
                      <p className="text-[0.75rem] text-[var(--cf-muted)]">Descanso entre séries</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <button type="button" onClick={() => update(index, { restSeconds: Math.max(0, item.restSeconds - 15) })} aria-label="Diminuir descanso em 15 segundos" className="min-h-11 min-w-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.875rem] font-bold text-[var(--cf-text)]">−</button>
                        <input
                          type="number"
                          min={0}
                          max={300}
                          value={item.restSeconds}
                          onChange={event => {
                            const raw = parseInt(event.target.value) || 0;
                            setRestErrors(current => ({ ...current, [index]: raw < 0 || raw > 300 ? 'Use um valor entre 0 e 300 segundos' : '' }));
                            update(index, { restSeconds: Math.max(0, Math.min(300, raw)) });
                          }}
                          aria-label="Descanso entre séries em segundos"
                          className="min-h-11 w-20 max-w-full rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-bg)] px-2 text-[0.875rem] text-[var(--cf-text)] text-center"
                        />
                        <button type="button" onClick={() => update(index, { restSeconds: Math.min(300, item.restSeconds + 15) })} aria-label="Aumentar descanso em 15 segundos" className="min-h-11 min-w-11 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.875rem] font-bold text-[var(--cf-text)]">+</button>
                        <span className="text-[0.75rem] text-[var(--cf-muted)]">{item.restSeconds === 0 ? 'Sem descanso' : 'segundos'}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {[30, 60, 90, 120].map(seconds => (
                          <button
                            key={seconds}
                            type="button"
                            onClick={() => { setRestErrors(current => ({ ...current, [index]: '' })); update(index, { restSeconds: seconds }); }}
                            aria-pressed={item.restSeconds === seconds}
                            className={`min-h-11 px-3 rounded-[var(--cf-radius-sm)] text-[0.75rem] font-semibold ${item.restSeconds === seconds ? 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)]' : 'bg-[var(--cf-bg)] text-[var(--cf-muted)]'}`}
                          >
                            {seconds} s
                          </button>
                        ))}
                      </div>
                      {restErrors[index] && <p className="flex items-start gap-1.5 text-[0.75rem] text-[var(--cf-danger)] mt-1" role="alert"><AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />{restErrors[index]}</p>}
                    </div>
                    </>
                    )}
                  </div>
                );
              })}
            </div>

            {errors.length > 0 && (
              <div className="flex items-start gap-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-danger-bg)] px-3 py-2 text-[0.8125rem] text-[var(--cf-danger)]" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <ul className="space-y-1 list-none p-0 m-0">
                  {errors.map(error => <li key={error}>{error}</li>)}
                </ul>
              </div>
            )}
            {saved && (
              <p className="flex items-center gap-1.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-green-bg)] px-3 py-2 text-[0.8125rem] text-[var(--cf-accent)]" role="status">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> Rotina salva.
              </p>
            )}
          </div>

          <div className="p-4 border-t border-[var(--cf-border)] flex justify-end gap-2 pb-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))]">
            <button type="button" onClick={onClose} className="min-h-11 px-4 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] text-[0.8125rem] font-semibold text-[var(--cf-text)]">Cancelar</button>
            <button type="submit" className="min-h-11 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold flex items-center gap-1.5 active:scale-[0.98] transition"><Save className="w-4 h-4" aria-hidden="true" /> Salvar rotina</button>
          </div>
        </form>

        {showAdd && (
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[var(--cf-overlay)] p-0 sm:p-4" onClick={() => setShowAdd(false)}>
            <div role="dialog" aria-modal="true" aria-label="Escolher exercício" className="w-full max-w-[520px] max-h-[85dvh] rounded-t-[var(--cf-radius-xl)] sm:rounded-[var(--cf-radius-xl)] border border-[var(--cf-border)] bg-[var(--cf-bg)] text-[var(--cf-text)] shadow-[var(--cf-shadow-overlay)] p-4 flex flex-col" onClick={event => event.stopPropagation()}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="cf-display text-[1rem] font-bold">Escolher exercício</h3>
                <button type="button" onClick={() => setShowAdd(false)} aria-label="Fechar" className="min-h-11 min-w-11 flex items-center justify-center text-[var(--cf-muted)]"><X className="w-5 h-5" /></button>
              </div>
              <label className="relative block">
                <Search className="w-4 h-4 text-[var(--cf-muted)] absolute left-3 top-3.5" aria-hidden="true" />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nome" aria-label="Buscar exercício" className="w-full min-h-11 pl-9 pr-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[0.875rem] text-[var(--cf-text)]" />
              </label>
              {groups.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto cf-chip-row py-2">
                  {['todos', ...groups].map(item => (
                    <button key={item} type="button" onClick={() => setGroup(item)} aria-pressed={group === item} className={`min-h-11 px-3 rounded-[10px] border text-[0.75rem] font-semibold whitespace-nowrap ${group === item ? 'border-[var(--cf-accent)] text-[var(--cf-accent)]' : 'border-[var(--cf-border)] text-[var(--cf-muted)]'}`}>
                      {item === 'todos' ? 'Todos' : PERSONAL_MUSCLE_LABELS[item as keyof typeof PERSONAL_MUSCLE_LABELS] ?? item}
                    </button>
                  ))}
                </div>
              )}
              {!hasRealPersonalExercises() && (
                <p className="text-[0.75rem] text-[var(--cf-muted)] mb-2">A lista real do diretor ainda não chegou. Os itens abaixo são placeholders rotulados.</p>
              )}
              <p className="text-[0.75rem] text-[var(--cf-muted)] pb-1">Marque quantos quiser; o seletor continua aberto.</p>
              <div className="flex-1 overflow-y-auto space-y-1">
                {filtered.map(exercise => {
                  const added = exercises.some(item => item.exerciseId === exercise.id);
                  return (
                    <button key={exercise.id} type="button" disabled={added} onClick={() => add(exercise.id)} aria-pressed={added} className={`w-full min-h-11 text-left rounded-[10px] border px-3 py-2 flex items-center justify-between gap-2 ${added ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)]' : 'border-[var(--cf-border)] bg-[var(--cf-surface)]'}`}>
                      <span className="min-w-0">
                        <span className="block text-[0.875rem] text-[var(--cf-text)] break-words">{exercise.name}</span>
                        {exercise.muscleGroup && <span className="block text-[0.75rem] text-[var(--cf-muted)]">{PERSONAL_MUSCLE_LABELS[exercise.muscleGroup]}</span>}
                      </span>
                      {added
                        ? <span className="text-[0.75rem] font-bold text-[var(--cf-accent)] flex items-center gap-1 shrink-0"><Check className="w-4 h-4" aria-hidden="true" /> Adicionado</span>
                        : <Plus className="w-4 h-4 text-[var(--cf-accent)] shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="py-4 text-center">
                    <Search className="w-6 h-6 text-[var(--cf-muted)] mx-auto" aria-hidden="true" />
                    <p className="text-[0.8125rem] text-[var(--cf-muted)] mt-2">Nenhum exercício encontrado.</p>
                  </div>
                )}
              </div>
              <button type="button" onClick={() => setShowAdd(false)} className="min-h-11 mt-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] text-[0.8125rem] font-bold">
                Concluir seleção ({exercises.length})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};