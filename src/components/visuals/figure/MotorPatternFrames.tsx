import React, { useMemo } from 'react';
import { getMotorPatternId, getMotorPattern, type MotorPatternId } from './motorPatterns';
import { MOTOR_PATTERN_MOTION, getMotorPatternFrames } from './motorMotion';
import type { Exercise } from '../../../types';

interface MotorPatternFramesProps {
  exercise?: Pick<Exercise, 'id' | 'name' | 'padrao' | 'category' | 'type' | 'primaryMuscles' | 'secondaryMuscles' | 'fase' | 'estatico'>;
  patternId?: MotorPatternId;
  compact?: boolean;
  className?: string;
}

/**
 * Tres quadros do movimento do padrao, com seta do inicio ao fim.
 * O desenho vem do mesmo motor SVG anatomico ja usado pelo app.
 */
export const MotorPatternFrames: React.FC<MotorPatternFramesProps> = ({
  exercise,
  patternId,
  compact = false,
  className = '',
}) => {
  const resolved = useMemo(() => {
    const id = patternId ?? (exercise ? getMotorPatternId(exercise as Exercise) : 'mobility');
    return { id, meta: getMotorPattern(id), motion: MOTOR_PATTERN_MOTION[id] };
  }, [patternId, exercise]);

  const { frames, arrow, staticMarker } = useMemo(() => getMotorPatternFrames(resolved.id), [resolved.id]);
  const markerId = `motor-arrow-${resolved.id}`;
  const middle = Math.floor(frames.length / 2);

  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className={`font-bold text-slate-300 ${compact ? 'text-[10px]' : 'text-xs'}`}>
          {resolved.meta.label}
        </span>
        <span className={`text-slate-400 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
          {resolved.motion.arrowLabel}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={`Movimento do padrao ${resolved.meta.label}`}>
        {frames.map((svg, index) => (
          <div
            key={index}
            className="relative rounded-lg overflow-hidden border border-white/10 bg-slate-950"
          >
            <svg
              viewBox="0 0 400 300"
              className="w-full h-auto block"
              role="img"
              aria-label={`Quadro ${index + 1} de ${frames.length}: ${resolved.meta.label}`}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            {index === middle && (
              <svg
                viewBox="0 0 400 300"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                {arrow ? (
                  <>
                    <defs>
                      <marker
                        id={`${markerId}-casing`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="10"
                        markerHeight="9"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#0b1220" />
                      </marker>
                      <marker
                        id={markerId}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#34d399" />
                      </marker>
                    </defs>
                    {/* Casing escuro: garante leitura do traco sobre pele, fundo claro e escuro. */}
                    <line
                      x1={arrow.x1}
                      y1={arrow.y1}
                      x2={arrow.x2}
                      y2={arrow.y2}
                      stroke="#0b1220"
                      strokeWidth="18"
                      strokeLinecap="round"
                      opacity="0.9"
                      markerEnd={`url(#${markerId}-casing)`}
                    />
                    <line
                      x1={arrow.x1}
                      y1={arrow.y1}
                      x2={arrow.x2}
                      y2={arrow.y2}
                      stroke="#34d399"
                      strokeWidth="7"
                      strokeLinecap="round"
                      opacity="0.9"
                      markerEnd={`url(#${markerId})`}
                    />
                  </>
                ) : (
                  staticMarker && (
                    <>
                      <circle
                        cx={staticMarker.x}
                        cy={staticMarker.y}
                        r="24"
                        fill="none"
                        stroke="#0b1220"
                        strokeWidth="18"
                        opacity="0.9"
                      />
                      <circle
                        cx={staticMarker.x}
                        cy={staticMarker.y}
                        r="24"
                        fill="none"
                        stroke="#34d399"
                        strokeWidth="7"
                        opacity="0.9"
                      />
                    </>
                  )
                )}
              </svg>
            )}
            <span className="motor-frame-number absolute bottom-0.5 left-1 text-[10px] font-black text-slate-300">
              {index + 1}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
