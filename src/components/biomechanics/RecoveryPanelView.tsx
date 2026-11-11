import React, { useState } from 'react';
import { getWorkoutHistory } from '../../utils/storage';
import {
  calculateMuscularRecoveryReport,
  getLatestPerceivedRecovery,
  savePerceivedRecovery,
} from '../../utils/biomechanicsStorage';
import { MUSCLE_LABELS } from '../../data/exercisesData';
import { soundManager } from '../../utils/audio';
import {
  HeartPulse,
  Sparkles,
  CheckCircle2,
  Zap,
  Info,
} from 'lucide-react';

export const RecoveryPanelView: React.FC = () => {
  const history = getWorkoutHistory();
  const report = calculateMuscularRecoveryReport(history);

  const [savedRecord, setSavedRecord] = useState(() => getLatestPerceivedRecovery());
  const [psrScore, setPsrScore] = useState<number>(savedRecord?.overallScore || 7);
  const [sleepQuality, setSleepQuality] = useState<'baixo' | 'moderado' | 'otimo'>(savedRecord?.sleepQuality || 'moderado');
  const [sorenessLevel, setSorenessLevel] = useState<'nenhuma' | 'leve' | 'moderada' | 'alta'>(savedRecord?.sorenessLevel || 'leve');
  const [notes, setNotes] = useState<string>(savedRecord?.notes || '');
  const [justSaved, setJustSaved] = useState<boolean>(false);

  const handleSavePsr = (e: React.FormEvent) => {
    e.preventDefault();
    soundManager.triggerHaptic([35]);
    const record = savePerceivedRecovery({
      overallScore: psrScore,
      sleepQuality,
      sorenessLevel,
      notes: notes.trim(),
    });
    setSavedRecord(record);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <div className="w-full flex flex-col space-y-5 text-slate-100">
      {/* ── BANNER DA SUGESTÃO DE TREINO PARA HOJE ── */}
      <div className="p-4 sm:p-5 rounded-3xl glass-card border border-teal-500/30 bg-teal-500/10 flex items-start gap-3.5 shadow-xl">
        <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0 glow-teal mt-0.5">
          <Zap className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-teal-300">
            Recomendação de Organização de Sessão
          </span>
          <p className="text-sm font-bold text-white leading-relaxed">
            {report.recommendedFocus}
          </p>
          <p className="text-xs text-slate-300">
            Baseado no volume de séries e intervalos dos treinos completados nas últimas 72 horas.
          </p>
        </div>
      </div>

      {/* ── PAINEL DE STATUS POR GRUPO MUSCULAR ── */}
      <div className="glass-card p-5 rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <HeartPulse className="w-4 h-4 text-emerald-400" />
            Mapeamento Neuromuscular das Últimas 72 Horas
          </span>
          <span className="text-xs text-slate-400">
            {report.recoveryStatuses.filter(s => s.recoveryStage === 'totalmente_recuperado').length}/12 grupos descansados
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {report.recoveryStatuses.map(status => {
            const label = MUSCLE_LABELS[status.muscleGroup] || status.muscleGroup;
            const isRecent = status.recoveryStage === 'fadiga_recente';
            const isRestoring = status.recoveryStage === 'restauracao_ativa';

            return (
              <div
                key={status.muscleGroup}
                className={`p-3.5 rounded-2xl border transition flex flex-col justify-between ${
                  isRecent
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : isRestoring
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-white/5 bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black text-white">{label}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                      isRecent
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : isRestoring
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {isRecent ? 'Fadiga (<24h)' : isRestoring ? 'Restaurando' : 'Descansado'}
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-tight">
                  {status.suggestion}
                </p>

                {status.volumeTrainedLast72h > 0 && (
                  <span className="text-[10px] font-mono text-slate-400 block mt-2">
                    Volume recente: {status.volumeTrainedLast72h} séries
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── REGISTRO DE PERCEPÇÃO SUBJETIVA DE RECUPERAÇÃO (PSR 1-10) ── */}
      <form onSubmit={handleSavePsr} className="glass-card p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-black uppercase text-teal-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              Escala de Percepção de Recuperação (PSR)
            </span>
            <h3 className="text-base font-black text-white mt-0.5">
              Como seu corpo se sente hoje para treinar?
            </h3>
            <p className="text-xs text-slate-400">
              A percepção subjetiva é um dos melhores indicadores práticos de prontidão neuromotora.
            </p>
          </div>

          <div className="text-2xl font-black font-mono text-teal-400 bg-teal-500/10 px-3 py-1 rounded-2xl border border-teal-500/20">
            {psrScore}/10
          </div>
        </div>

        {/* Slider 1 a 10 */}
        <div className="space-y-1.5">
          <input
            type="range"
            min="1"
            max="10"
            value={psrScore}
            onChange={e => setPsrScore(Number(e.target.value))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
          />
          <div className="flex justify-between text-[10px] font-bold text-slate-400">
            <span>1 (Extremamente Exausto)</span>
            <span>5 (Neutro / Moderado)</span>
            <span>10 (100% Vigoroso & Pronto)</span>
          </div>
        </div>

        {/* Qualidade do Sono e Dor Muscular */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 space-y-1.5">
            <span className="text-xs font-bold text-slate-300 block">Qualidade do Sono Recente:</span>
            <div className="flex gap-2">
              {(['baixo', 'moderado', 'otimo'] as const).map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setSleepQuality(q)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                    sleepQuality === q
                      ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                      : 'bg-black/30 text-slate-400 border border-white/5 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 space-y-1.5">
            <span className="text-xs font-bold text-slate-300 block">Sensação de Dor Muscular (DOMS):</span>
            <div className="flex gap-2">
              {(['nenhuma', 'leve', 'moderada', 'alta'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSorenessLevel(s)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                    sorenessLevel === s
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-black/30 text-slate-400 border border-white/5 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Notas Opcionais */}
        <div>
          <label htmlFor="psr-notes" className="text-xs font-bold text-slate-300 block mb-1">
            Observações adicionais (fadiga, estresse, dor):
          </label>
          <input
            id="psr-notes"
            type="text"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Ex: Dormi menos de 6h, ombro direito um pouco rígido..."
            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-400"
          />
        </div>

        {/* Botão de Salvar */}
        <button
          type="submit"
          className="w-full py-3 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 hover:brightness-110 active:scale-98 transition shadow-lg shadow-teal-500/20"
        >
          {justSaved ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> Percepção de Recuperação Registrada!
            </>
          ) : (
            'Salvar Avaliação de Prontidão'
          )}
        </button>

        {/* Salvaguarda Científica Expressa */}
        <div className="pt-2 text-[10px] text-slate-500 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
          <span>{report.ethicalNote}</span>
        </div>
      </form>
    </div>
  );
};
