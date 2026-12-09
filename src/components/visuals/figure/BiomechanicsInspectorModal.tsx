import React, { useState, useMemo } from 'react';
import type { Exercise, MuscleGroup } from '../../../types';
import type { CameraAngle, VisualMode } from './types';
import {
  generateBiomechanicalAnalysis,
  computeLiveBiomechanicalTelemetry,
  type BiomechanicalAnalysisData,
} from './biomechanicsEngine';
import { ReferenceFigure } from './ReferenceFigure';
import { FigureControlsBar } from './FigureControlsBar';
import { MuscleInspectorModal } from './MuscleInspectorModal';
import { getAnimationDefForExercise } from './poseDatabase';
import { soundManager } from '../../../utils/audio';
import {
  Compass,
  Zap,
  ShieldAlert,
  Copy,
  Check,
  X,
  Activity,
} from 'lucide-react';

interface BiomechanicsInspectorModalProps {
  exercise: Exercise;
  isOpen: boolean;
  onClose: () => void;
}

export const BiomechanicsInspectorModal: React.FC<BiomechanicsInspectorModalProps> = ({
  exercise,
  isOpen,
  onClose,
}) => {
  const [selectedPhase, setSelectedPhase] = useState<1 | 2 | 3>(2);
  const [visualMode, setVisualMode] = useState<VisualMode>('biomechanical');
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('lateral');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [manualFrame, setManualFrame] = useState<number | null>(0.5);
  const [liveProgress, setLiveProgress] = useState<number>(0.5);
  const [deviatePosture, setDeviatePosture] = useState<boolean>(false);
  const [inspectedMuscle, setInspectedMuscle] = useState<MuscleGroup | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const analysis: BiomechanicalAnalysisData = useMemo(
    () => generateBiomechanicalAnalysis(exercise),
    [exercise]
  );
  const animDef = useMemo(
    () => getAnimationDefForExercise(exercise.id, exercise.name),
    [exercise.id, exercise.name]
  );

  const activeU = manualFrame ?? liveProgress;
  const telemetry = useMemo(
    () => computeLiveBiomechanicalTelemetry(exercise.id, activeU, cameraAngle, deviatePosture),
    [exercise.id, activeU, cameraAngle, deviatePosture]
  );

  if (!isOpen) return null;

  const activeKeyframe =
    selectedPhase === 1
      ? analysis.keyframes.fase1_setup
      : selectedPhase === 2
      ? analysis.keyframes.fase2_pico
      : analysis.keyframes.fase3_retorno;

  const handleTogglePlay = () => {
    setIsPlaying(prev => {
      const next = !prev;
      if (next) setManualFrame(null);
      return next;
    });
  };

  const handleScrub = (u: number) => {
    const clamped = Math.max(0, Math.min(1, u));
    setIsPlaying(false);
    setManualFrame(clamped);
    setLiveProgress(clamped);
  };

  const handleCopyJSON = () => {
    soundManager.triggerHaptic([30]);
    const jsonStr = JSON.stringify(analysis, null, 2);
    navigator.clipboard?.writeText(jsonStr).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div
      className="light-scope fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[min(92dvh,calc(100dvh-2rem))] bg-slate-900 border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-white">{exercise.name}</h2>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950/50 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                  {exercise.difficulty}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Parâmetros Cinemáticos, Ângulos Articulares & Vetores de Torque
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyJSON}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
              title="Copiar estrutura JSON completa de biomecânica"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span className="hidden sm:inline">{copied ? 'Copiado!' : 'JSON'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Conteúdo Rolável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Palco Visual Biomecânico Unificado com Poses e Controles */}
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 shadow-xl relative">
            <div className="w-full aspect-[16/10] sm:aspect-[16/9] flex items-center justify-center relative">
              <ReferenceFigure
                exerciseId={exercise.id}
                isPaused={!isPlaying || manualFrame !== null}
                playbackRate={playbackRate}
                staticFrame={manualFrame ?? undefined}
                cameraAngle={cameraAngle}
                visualMode={visualMode}
                showGuides={visualMode === 'biomechanical'}
                showMotionArrows={visualMode === 'biomechanical'}
                selectedMuscle={inspectedMuscle}
                onSelectMuscle={m => {
                  setVisualMode('muscular');
                  setInspectedMuscle(m);
                }}
                deviatePosture={visualMode === 'biomechanical' && deviatePosture}
                onFrameChange={setLiveProgress}
                onTogglePlay={handleTogglePlay}
                className="w-full h-full"
              />
              <span
                className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border backdrop-blur-md ${
                  telemetry.alignmentStatus === 'warning'
                    ? 'bg-amber-950/85 border-amber-500/50 text-amber-300'
                    : 'bg-emerald-950/85 border-emerald-500/40 text-emerald-300'
                }`}
              >
                {telemetry.alignmentStatus === 'warning' ? '⚠ Desvio Detectado' : '✓ Alinhamento Seguro'}
              </span>
            </div>

            <FigureControlsBar
              isPlaying={isPlaying && manualFrame === null}
              onTogglePlay={handleTogglePlay}
              onRestart={() => {
                setSelectedPhase(1);
                setManualFrame(0);
                setLiveProgress(0);
                setIsPlaying(true);
                setManualFrame(null);
              }}
              playbackRate={playbackRate}
              onChangePlaybackRate={setPlaybackRate}
              progress={activeU}
              onScrub={handleScrub}
              onStepFrame={d => handleScrub(activeU + d)}
              cameraAngle={cameraAngle}
              onChangeCamera={setCameraAngle}
              visualMode={visualMode}
              onChangeVisualMode={m => {
                setVisualMode(m);
                if (m !== 'biomechanical') setDeviatePosture(false);
              }}
              deviatePosture={deviatePosture}
              onToggleDeviatePosture={() => setDeviatePosture(prev => !prev)}
            />

            {/* Seletor de Fases / Keyframes */}
            <div className="p-2.5 bg-slate-950/90 border-t border-white/10 flex items-center justify-between gap-1.5 overflow-x-auto">
              {(
                [
                  { fase: 1, label: '1. Setup / Preparação', desc: 'u = 0.0', u: 0.0 },
                  { fase: 2, label: '2. Pico / Torque Máximo', desc: 'u = 1.0', u: 1.0 },
                  { fase: 3, label: '3. Retorno / Controle', desc: 'u = 0.5', u: 0.5 },
                ] as const
              ).map(item => (
                <button
                  key={item.fase}
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([20]);
                    setSelectedPhase(item.fase);
                    handleScrub(item.u);
                  }}
                  className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl text-left transition active:scale-95 border ${
                    selectedPhase === item.fase
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow'
                      : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-black truncate">{item.label}</div>
                  <div className="text-[9px] opacity-75">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Dados Cinemáticos da Fase Ativa */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Activity className="w-4 h-4" />
                {activeKeyframe.nome}
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                Duração: {activeKeyframe.duracaoMs} ms
              </span>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              {activeKeyframe.instrucaoCurta}
            </p>

            {/* Grade de Ângulos Articulares Medidos ao Vivo do Esqueleto */}
            <div className="grid grid-cols-5 gap-2 pt-1 text-center">
              <div className={`p-2 rounded-xl bg-slate-950/60 border ${telemetry.flagJoints.shoulder === 'warn' ? 'border-amber-500/60' : 'border-white/5'}`}>
                <span className="text-xs font-black text-sky-300 font-mono">
                  {telemetry.angles.shoulder}°
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Ombro</span>
              </div>
              <div className={`p-2 rounded-xl bg-slate-950/60 border ${telemetry.flagJoints.elbow === 'warn' ? 'border-amber-500/60' : 'border-white/5'}`}>
                <span className="text-xs font-black text-emerald-300 font-mono">
                  {telemetry.angles.elbow}°
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Cotovelo</span>
              </div>
              <div className={`p-2 rounded-xl bg-slate-950/60 border ${telemetry.flagJoints.hip === 'warn' ? 'border-amber-500/60' : 'border-white/5'}`}>
                <span className="text-xs font-black text-sky-300 font-mono">
                  {telemetry.angles.hip}°
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Quadril</span>
              </div>
              <div className={`p-2 rounded-xl bg-slate-950/60 border ${telemetry.flagJoints.knee === 'warn' ? 'border-amber-500/60' : 'border-white/5'}`}>
                <span className="text-xs font-black text-emerald-300 font-mono">
                  {telemetry.angles.knee}°
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Joelho</span>
              </div>
              <div className="p-2 rounded-xl bg-slate-950/60 border border-white/5">
                <span className="text-xs font-black text-slate-200 font-mono">
                  {telemetry.angles.torsoTilt}°
                </span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Tronco</span>
              </div>
            </div>

            <div className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
              telemetry.alignmentStatus === 'warning'
                ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
            }`}>
              {telemetry.alignmentMessage}
            </div>

            <div className="p-2.5 rounded-xl bg-slate-950/50 border border-white/5 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="font-bold text-slate-400">Padrão Motor:</span>
                <span className="text-slate-200">{animDef.familyName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="font-bold text-slate-400">Torque Escapular:</span>
                <span className="text-slate-200">{activeKeyframe.torqueEscapular}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span className="font-bold text-slate-400">Apoio Fixo:</span>
                <span className="text-slate-200 capitalize">
                  {activeKeyframe.apoioFixo.membro} (X: {activeKeyframe.apoioFixo.x}, Y: {activeKeyframe.apoioFixo.y})
                </span>
              </div>
              <div className="text-[11px] text-emerald-300/90 pt-0.5">
                <strong>Foco Postural: </strong>
                {activeKeyframe.focoPostural}
              </div>
            </div>
          </div>

          {/* Mapeamento de Ativação Muscular (Verde Principal / Azul Secundário) */}
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Zap className="w-4 h-4" />
                Mapeamento de Ativação Muscular
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                  Verde: Principal
                </span>
                <span className="text-[10px] font-bold text-sky-300 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-400/30">
                  Azul: Secundário
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {analysis.mapeamentoAtivacaoMuscular.map(act => {
                const isPrimary = act.intensidade >= 0.9;
                const dotCls = isPrimary ? 'bg-emerald-400' : 'bg-sky-400';
                const textCls = isPrimary ? 'text-emerald-300' : 'text-sky-300';
                return (
                  <div
                    key={act.musculo}
                    className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${dotCls} shrink-0`} />
                        <span className="text-xs font-black text-slate-100 capitalize">{act.musculo}</span>
                        <span className="text-[10px] text-slate-400 font-mono">({act.segmento})</span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{act.papel}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-20 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`${dotCls} h-full`}
                          style={{ width: `${Math.round(act.intensidade * 100)}%` }}
                        />
                      </div>
                      <span className={`text-[10px] font-black ${textCls} font-mono w-9 text-right`}>
                        {Math.round(act.intensidade * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pontos de Atenção & Estresse Articular */}
          {analysis.pontosAtencaoStressArticular.length > 0 && (
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Pontos de Atenção & Estresse Articular
              </span>

              <div className="space-y-2">
                {analysis.pontosAtencaoStressArticular.map(point => (
                  <div
                    key={point.articulacao}
                    className="p-3 rounded-xl bg-slate-950/60 border border-amber-500/20 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-100 capitalize flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            point.nivelStress === 'critico'
                              ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                              : point.nivelStress === 'alto'
                              ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]'
                              : 'bg-cyan-400'
                          }`}
                        />
                        {point.articulacao}
                      </span>
                      <span
                        className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${
                          point.nivelStress === 'critico'
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                            : point.nivelStress === 'alto'
                            ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                            : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                        }`}
                      >
                        Stress: {point.nivelStress}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-300">
                      <strong>Carga: </strong>
                      {point.tipoCarga}
                    </div>

                    <div className="text-[11px] text-emerald-300 bg-emerald-950/30 p-2 rounded-lg border border-emerald-500/20">
                      <strong>Alinhamento Seguro: </strong>
                      {point.alinhamentoCritico}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Erros Críticos Biomecânicos a Evitar */}
          {analysis.errosCriticos.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-2.5">
              <span className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                Erros Críticos de Alavanca a Evitar
              </span>

              <div className="space-y-2">
                {analysis.errosCriticos.map((err, i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-950/60 border border-rose-500/20 text-xs space-y-1">
                    <div className="text-rose-300 font-black">❌ {err.erro}</div>
                    <div className="text-emerald-400">✓ Correção: {err.correcao}</div>
                    <div className="text-[10px] text-slate-400 italic">Risco: {err.riscoLesao}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <MuscleInspectorModal
        muscle={inspectedMuscle}
        exercise={exercise}
        onSelectMuscle={setInspectedMuscle}
        onClose={() => setInspectedMuscle(null)}
      />
    </div>
  );
};
