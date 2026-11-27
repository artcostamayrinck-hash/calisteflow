import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, RefreshCw, ShieldCheck, Eye, EyeOff, Sparkles } from 'lucide-react';
import { soundManager } from '../../utils/audio';

interface BiomechanicMirrorModalProps {
  onClose: () => void;
  exerciseName?: string;
  postureCue?: string;
}

export const BiomechanicMirrorModal: React.FC<BiomechanicMirrorModalProps> = ({
  onClose,
  exerciseName,
  postureCue,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [gridMode, setGridMode] = useState<'plumb' | 'full' | 'angles'>('full');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const startCamera = async (facing: 'user' | 'environment') => {
    // Para stream anterior se houver
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    try {
      setErrorMsg(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Acesso à câmera não suportado neste dispositivo ou contexto de segurança.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsStreaming(true);
    } catch (err: any) {
      console.warn('[BiomechanicMirror] Falha ao iniciar câmera:', err);
      setIsStreaming(false);
      setErrorMsg(
        err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
          ? 'Permissão de acesso à câmera negada. Habilite nas configurações do navegador.'
          : 'Não foi possível iniciar a câmera local.'
      );
    }
  };

  useEffect(() => {
    startCamera(facingMode);

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  const toggleCameraFacing = () => {
    soundManager.triggerHaptic([30]);
    setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mirror-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-xl animate-in fade-in"
    >
      <div className="relative w-full max-w-xl bg-slate-950 border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-slate-900/60 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 id="mirror-modal-title" className="text-sm sm:text-base font-black text-slate-100 flex items-center gap-1.5">
                Espelho Biomecânico Local
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">
                {exerciseName ? `Alinhamento para: ${exerciseName}` : 'Guia visual de postura em tempo real'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              soundManager.triggerHaptic([30]);
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition active:scale-95"
            aria-label="Fechar espelho"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Viewport with Alignment Overlay */}
        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden min-h-[320px] sm:min-h-[420px]">
          {errorMsg ? (
            <div className="p-6 text-center max-w-sm space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-xs text-amber-200 font-medium leading-relaxed">{errorMsg}</p>
              <button
                onClick={() => startCamera(facingMode)}
                className="px-4 py-2 rounded-xl bg-white/10 text-white font-bold text-xs hover:bg-white/20 transition"
              >
                Tentar Novamente
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />

              {/* SVG Alignment Grid Overlay */}
              {showGrid && isStreaming && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {/* Linha de Prumo Central (Eixo Axial Cabeça-Pelve-Tornozelos) */}
                  <line
                    x1="50"
                    y1="5"
                    x2="50"
                    y2="95"
                    stroke="#10b981"
                    strokeWidth="0.75"
                    strokeDasharray="2,2"
                    opacity="0.85"
                  />

                  {/* Guias Horizontais de Ombros e Pelve */}
                  {(gridMode === 'full' || gridMode === 'plumb') && (
                    <>
                      {/* Nível de Ombros */}
                      <line
                        x1="15"
                        y1="32"
                        x2="85"
                        y2="32"
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                        strokeDasharray="3,3"
                        opacity="0.75"
                      />
                      {/* Nível de Quadril / Pelve */}
                      <line
                        x1="20"
                        y1="58"
                        x2="80"
                        y2="58"
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                        strokeDasharray="3,3"
                        opacity="0.75"
                      />
                      {/* Nível do Chão / Pés */}
                      <line
                        x1="10"
                        y1="88"
                        x2="90"
                        y2="88"
                        stroke="#f59e0b"
                        strokeWidth="0.75"
                        opacity="0.65"
                      />
                    </>
                  )}

                  {/* Guias Angulares 45º e 90º (Flexão de Cotovelos e Agachamentos) */}
                  {(gridMode === 'full' || gridMode === 'angles') && (
                    <>
                      <line x1="50" y1="50" x2="25" y2="75" stroke="#a855f7" strokeWidth="0.5" strokeDasharray="1.5,1.5" opacity="0.6" />
                      <line x1="50" y1="50" x2="75" y2="75" stroke="#a855f7" strokeWidth="0.5" strokeDasharray="1.5,1.5" opacity="0.6" />
                      <circle cx="50" cy="50" r="1.5" fill="#10b981" />
                    </>
                  )}
                </svg>
              )}

              {/* Privacy Badge Flutuante */}
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 backdrop-blur-md">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>100% Local • Zero gravação ou envio</span>
              </div>
            </>
          )}
        </div>

        {/* Posture Cue Banner */}
        {postureCue && (
          <div className="px-5 py-2.5 bg-emerald-500/10 border-t border-emerald-500/20 text-xs text-emerald-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{postureCue}</span>
          </div>
        )}

        {/* Bottom Control Bar */}
        <div className="flex items-center justify-between p-4 bg-slate-900 border-t border-white/10 gap-3">
          {/* Toggle Grade */}
          <button
            onClick={() => {
              soundManager.triggerHaptic([30]);
              setShowGrid(prev => !prev);
            }}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 border ${
              showGrid
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-slate-400 border-white/10'
            }`}
          >
            {showGrid ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{showGrid ? 'Grade Ativa' : 'Grade Oculta'}</span>
          </button>

          {/* Seletor de Modo de Grade */}
          {showGrid && (
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-white/10">
              <button
                onClick={() => setGridMode('plumb')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  gridMode === 'plumb' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Prumo
              </button>
              <button
                onClick={() => setGridMode('full')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  gridMode === 'full' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Completa
              </button>
              <button
                onClick={() => setGridMode('angles')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  gridMode === 'angles' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Ângulos
              </button>
            </div>
          )}

          {/* Trocar Câmera */}
          <button
            onClick={toggleCameraFacing}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
            title="Alternar Câmera Frontal / Traseira"
          >
            <RefreshCw className="w-4 h-4" />
            <span className="hidden sm:inline">Virar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
