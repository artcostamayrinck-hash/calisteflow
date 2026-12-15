import React, { useState } from 'react';
import type { WorkoutSession, MuscleGroup } from '../../types';
import { MUSCLE_LABELS } from '../../utils/muscleLabels';
import { CheckCircle2, Clock, Award, ArrowRight, ShieldAlert } from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { saveDiaryEntry } from '../../utils/storage';

interface WorkoutSummaryModalProps {
  session: WorkoutSession;
  onSaveAndClose: (updatedSession: WorkoutSession) => void;
}

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = ({
  session,
  onSaveAndClose,
}) => {
  const [perceivedEffort, setPerceivedEffort] = useState<number>(session.perceivedEffort ?? 0);
  const [notes, setNotes] = useState<string>(session.userNotes || '');
  const [improvements, setImprovements] = useState<string>('');
  const [jointDiscomfort, setJointDiscomfort] = useState<string[]>(
    (session.jointPainFeedback as string[]) || []
  );

  useBodyScrollLock(true);

  const restValues = session.exercises
    .flatMap(exercise => exercise.sets)
    .map(set => set.restSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  const avgRest = restValues.length > 0 ? Math.round(restValues.reduce((a, b) => a + b, 0) / restValues.length) : null;

  const toggleJoint = (joint: string) => {
    if (joint === 'nenhum') {
      setJointDiscomfort([]);
      return;
    }
    setJointDiscomfort(prev => {
      const exists = prev.includes(joint);
      const next = exists
        ? prev.filter(j => j !== joint)
        : [...prev.filter(j => j !== 'nenhum'), joint];
      return next;
    });
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${secs.toString().padStart(2, '0')}s`;
  };

  const handleFinish = () => {
    const trimmedNotes = notes.trim();
    const trimmedImprovements = improvements.trim();
    if (trimmedNotes || trimmedImprovements || jointDiscomfort.length > 0) {
      const nowIso = new Date().toISOString();
      saveDiaryEntry({
        id: `diary-${session.id}`,
        date: nowIso.split('T')[0],
        workoutSessionId: session.id,
        workoutTitle: session.routineTitle,
        // R3: so grava sensacao quando o usuario escolheu desconforto articular.
        ...(jointDiscomfort.length > 0 ? { feeling: 'desconforto' as const } : {}),
        observations: trimmedNotes || (perceivedEffort > 0 ? `Treino concluído (RPE ${perceivedEffort}/10).` : 'Treino concluído.'),
        difficulties: jointDiscomfort.length > 0 ? `Desconforto citado: ${jointDiscomfort.join(', ')}` : undefined,
        improvements: trimmedImprovements || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    const rpe = perceivedEffort > 0 ? perceivedEffort : undefined;
    onSaveAndClose({
      ...session,
      perceivedEffort: rpe,
      sessionRpe: rpe,
      userNotes: trimmedNotes,
      jointPainFeedback: jointDiscomfort.length > 0 ? (jointDiscomfort as any) : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--cf-overlay)] backdrop-blur-md animate-in fade-in duration-300">
      <div role="dialog" aria-modal="true" aria-label="Resumo do treino" className="w-full max-w-lg bg-[var(--cf-bg)] text-[var(--cf-text)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)] p-5 sm:p-8 flex flex-col space-y-5 max-h-[min(92dvh,calc(100dvh-2rem))] overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto space-y-5 pr-1">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-[var(--cf-radius-xl)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="cf-display text-2xl sm:text-3xl font-bold text-[var(--cf-text)] tracking-tight">Treino Concluído!</h2>
            <p className="text-xs text-[var(--cf-muted)] font-semibold">
              Excelente trabalho! Você completou sua rotina com sucesso.
            </p>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[var(--cf-green-bg)] text-[var(--cf-accent)]">
              {session.routineTitle}
            </div>
          </div>

          {session.newPRs && session.newPRs.length > 0 && (
            <div data-block="prs" className="rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[var(--cf-accent)] font-bold text-xs uppercase tracking-wider">
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>Novos Recordes Pessoais (PRs) Batidos!</span>
              </div>
              <div className="space-y-1.5">
                {session.newPRs.map(pr => (
                  <div key={pr.exerciseId} className="flex items-center justify-between p-2.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface-2)] text-xs">
                    <span className="text-[var(--cf-text)] font-bold">{pr.exerciseName}</span>
                    <span className="font-mono font-bold text-[var(--cf-accent)] px-2.5 py-0.5 rounded-[var(--cf-radius-sm)] bg-[var(--cf-green-bg)]">
                      {pr.type === 'isometric_seconds' ? `${pr.value}s` : `${pr.value} reps`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] p-3.5 text-center">
              <div className="flex items-center justify-center text-[var(--cf-muted)] mb-1"><Clock className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" /></div>
              <div className="text-base font-bold font-mono text-[var(--cf-text)]">{formatTime(session.durationSeconds)}</div>
              <div className="text-[0.75rem] text-[var(--cf-muted)] font-semibold">Duração Total</div>
            </div>
            <div className="rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] p-3.5 text-center">
              <div className="flex items-center justify-center text-[var(--cf-muted)] mb-1"><CheckCircle2 className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" /></div>
              <div className="text-base font-bold font-mono text-[var(--cf-text)]">{session.totalSetsCompleted}</div>
              <div className="text-[0.75rem] text-[var(--cf-muted)] font-semibold">Séries Concluídas</div>
            </div>
            <div className="rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] p-3.5 text-center col-span-2 sm:col-span-1">
              <div className="flex items-center justify-center text-[var(--cf-muted)] mb-1"><Award className="w-4 h-4 text-[var(--cf-accent)]" aria-hidden="true" /></div>
              <div className="text-base font-bold font-mono text-[var(--cf-text)]">
                {session.totalRepsCompleted > 0 ? `${session.totalRepsCompleted} reps` : `${session.totalIsometricSeconds}s`}
              </div>
              <div className="text-[0.75rem] text-[var(--cf-muted)] font-semibold">Volume Total</div>
            </div>
          </div>

          {avgRest !== null && (
            <p className="text-[0.75rem] text-[var(--cf-muted)]">
              Descanso médio <span className="font-mono font-bold text-[var(--cf-text)]">{avgRest} s</span> · {restValues.length} série{restValues.length === 1 ? '' : 's'} com descanso medido
            </p>
          )}

          {session.musclesWorked && session.musclesWorked.length > 0 && (
            <div className="rounded-[var(--cf-radius-lg)] bg-[var(--cf-surface)] p-4">
              <div className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--cf-muted)] mb-2">Músculos Estimulados</div>
              <div className="flex flex-wrap gap-1.5">
                {session.musclesWorked.map((m: MuscleGroup) => (
                  <span key={m} className="px-2.5 py-0.5 rounded-[var(--cf-radius-sm)] text-[0.75rem] font-bold bg-[var(--cf-green-bg)] text-[var(--cf-accent)]">
                    {MUSCLE_LABELS[m] || m}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--cf-text)] mb-2 flex items-center justify-between">
              <span>Esforço percebido ao concluir (RPE):</span>
              <span className="text-[var(--cf-accent)] font-bold">{perceivedEffort > 0 ? `${perceivedEffort} / 10` : 'Não informado'}</span>
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(level => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={perceivedEffort === level}
                  onClick={() => setPerceivedEffort(level)}
                  className={`min-h-11 rounded-[var(--cf-radius-md)] text-xs font-bold transition ${
                    perceivedEffort === level
                      ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)]'
                      : 'bg-[var(--cf-surface)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] border border-[var(--cf-border)]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
            {perceivedEffort > 0 && (
              <button
                type="button"
                onClick={() => setPerceivedEffort(0)}
                className="mt-2 min-h-11 px-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[0.75rem] font-semibold text-[var(--cf-muted)]"
              >
                Não informar
              </button>
            )}
            <div className="flex justify-between text-[0.75rem] text-[var(--cf-muted)] mt-1 font-semibold">
              <span>Leve / Fácil</span>
              <span>Moderado</span>
              <span>Exaustão Total</span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--cf-text)]">
              Sentiu algum desconforto articular hoje?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'nenhum', label: 'Nenhum (tudo bem)' },
                { id: 'punho', label: 'Punho' },
                { id: 'ombro', label: 'Ombro' },
                { id: 'cotovelo', label: 'Cotovelo' },
                { id: 'joelho', label: 'Joelho' },
                { id: 'lombar', label: 'Lombar' },
              ].map(item => {
                const isSelected = item.id === 'nenhum' ? jointDiscomfort.length === 0 : jointDiscomfort.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleJoint(item.id)}
                    className={`min-h-11 px-3 rounded-[var(--cf-radius-md)] text-xs font-bold transition active:scale-95 border ${
                      isSelected
                        ? item.id === 'nenhum'
                          ? 'bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] border-[var(--cf-accent)]'
                          : 'bg-[var(--cf-warn)] text-[var(--cf-accent-ink)] border-[var(--cf-warn)]'
                        : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-muted)] hover:text-[var(--cf-text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {jointDiscomfort.length > 0 && (
              <div className="p-3 rounded-[var(--cf-radius-md)] bg-[var(--cf-warn-bg)] flex items-start gap-2.5" role="status">
                <ShieldAlert className="w-4 h-4 text-[var(--cf-warn)] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-[0.75rem] text-[var(--cf-text)] leading-relaxed font-semibold">
                  <strong>Orientações de Proteção:</strong> Pare se houver dor aguda. Para a sua próxima sessão, sugerimos regredir exercícios que sobrecarreguem {jointDiscomfort.join(', ')} e intensificar o aquecimento de mobilidade.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-bold text-[var(--cf-text)] mb-1">Anotações do Treino (opcional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Como foi a sensação? Algum ponto técnico observado?"
                className="w-full min-h-11 px-3.5 py-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] text-xs focus:outline-none focus:border-[var(--cf-accent)]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--cf-text)] mb-1">
                Melhoria percebida ou foco futuro (salvo nas anotações da sessão)
              </label>
              <input
                type="text"
                value={improvements}
                onChange={e => setImprovements(e.target.value)}
                placeholder="Ex: Cotovelos mais estáveis na última série"
                className="w-full min-h-11 px-3.5 py-2 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-text)] text-xs focus:outline-none focus:border-[var(--cf-accent)]"
              />
            </div>
          </div>
        </div>

        <div className="pt-2 pb-[max(0.75rem,calc(env(safe-area-inset-bottom,0px)+0.5rem))] shrink-0">
          <button
            onClick={handleFinish}
            className="w-full min-h-12 py-3.5 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold text-sm tracking-wide flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            Salvar no Histórico &amp; Continuar <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
