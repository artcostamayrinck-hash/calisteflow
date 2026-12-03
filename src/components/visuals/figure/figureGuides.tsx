import React, { useId } from 'react';
import type { Point2D } from './types';
import type { GuideJoints } from './figureGuideUtils';

const isValidPoint = (pt: Point2D | undefined): pt is Point2D =>
  Boolean(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y));

interface MotionArrow {
  key: string;
  from: Point2D;
  to: Point2D;
  dist: number;
}

function computeMotionArrows(start: GuideJoints, peak: GuideJoints): MotionArrow[] {
  const candidates: Array<[keyof GuideJoints, Point2D, Point2D]> = [
    ['shoulder', start.shoulder, peak.shoulder],
    ['hip', start.hip, peak.hip],
    ['knee', start.knee, peak.knee],
    ['wrist', start.wrist, peak.wrist],
    ['ankle', start.ankle, peak.ankle],
  ];

  const moving = candidates
    .filter(([, a, b]) => isValidPoint(a) && isValidPoint(b))
    .map(([key, from, to]) => ({
      key,
      from,
      to,
      dist: Math.hypot(to.x - from.x, to.y - from.y),
    }))
    .filter(item => item.dist >= 14)
    .sort((a, b) => b.dist - a.dist);

  const selected: MotionArrow[] = [];
  for (const item of moving) {
    const farFromSelected = selected.every(
      prev => Math.hypot(item.from.x - prev.from.x, item.from.y - prev.from.y) >= 26
    );
    if (farFromSelected) {
      selected.push(item);
      if (selected.length >= 2) break;
    }
  }
  return selected;
}

export interface FigureGuidesOverlayProps {
  current: GuideJoints;
  start?: GuideJoints;
  peak?: GuideJoints;
  showJoints?: boolean;
  showMotionArrows?: boolean;
  showAngles?: boolean;
  angles?: { shoulder: number; elbow: number; hip: number; knee: number };
  flagJoints?: { shoulder: 'ok' | 'warn'; elbow: 'ok' | 'warn'; hip: 'ok' | 'warn'; knee: 'ok' | 'warn' };
  trajectories?: Point2D[][];
  alignmentStatus?: 'aligned' | 'warning';
  alignmentMessage?: string;
}

function buildAngleProtractor(
  a: Point2D,
  v: Point2D,
  b: Point2D,
  deg: number,
  color: string,
  key: string
) {
  if (!isValidPoint(a) || !isValidPoint(v) || !isValidPoint(b)) return null;
  const d1 = Math.hypot(a.x - v.x, a.y - v.y) || 1;
  const d2 = Math.hypot(b.x - v.x, b.y - v.y) || 1;
  const u1x = (a.x - v.x) / d1;
  const u1y = (a.y - v.y) / d1;
  const u2x = (b.x - v.x) / d2;
  const u2y = (b.y - v.y) / d2;
  const r = 11.5;
  const p1x = v.x + u1x * r;
  const p1y = v.y + u1y * r;
  const p2x = v.x + u2x * r;
  const p2y = v.y + u2y * r;
  const cross = u1x * u2y - u1y * u2x;
  const sweep = cross >= 0 ? 1 : 0;

  let bx = u1x + u2x;
  let by = u1y + u2y;
  const bm = Math.hypot(bx, by);
  if (bm < 0.15) {
    bx = -u1y;
    by = u1x;
  } else {
    bx /= bm;
    by /= bm;
  }
  const lx = Math.max(22, Math.min(378, v.x + bx * 20));
  const ly = Math.max(18, Math.min(266, v.y + by * 20));

  return (
    <g key={`ang-${key}`}>
      <path
        d={`M${p1x.toFixed(1)} ${p1y.toFixed(1)} A${r} ${r} 0 0 ${sweep} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`}
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        strokeOpacity="0.88"
      />
      <rect
        x={(lx - 13).toFixed(1)}
        y={(ly - 7).toFixed(1)}
        width="26"
        height="13"
        rx="4"
        fill="#020617"
        fillOpacity="0.82"
        stroke={color}
        strokeWidth="0.75"
        strokeOpacity="0.65"
      />
      <text
        x={lx.toFixed(1)}
        y={(ly + 2.5).toFixed(1)}
        textAnchor="middle"
        fontSize="8"
        fontFamily="monospace"
        fontWeight="700"
        fill={color}
      >
        {deg}°
      </text>
    </g>
  );
}

/**
 * Sobreposição vetorial leve para destacar articulações, eixo da coluna, ângulos e trajetórias.
 */
export const FigureGuidesOverlay: React.FC<FigureGuidesOverlayProps> = ({
  current,
  start,
  peak,
  showJoints = true,
  showMotionArrows = false,
  showAngles = false,
  angles,
  flagJoints,
  trajectories = [],
  alignmentStatus = 'aligned',
  alignmentMessage,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId = `cfArrow-${uid}`;

  const arrows =
    showMotionArrows && start && peak ? computeMotionArrows(start, peak) : [];

  const hasSpine =
    isValidPoint(current.hip) && isValidPoint(current.shoulder) && isValidPoint(current.head);

  const jointColor = (k: 'shoulder' | 'elbow' | 'hip' | 'knee', fallback: string) =>
    flagJoints?.[k] === 'warn' ? '#f59e0b' : fallback;

  const articulationDots: Array<{ key: string; pt: Point2D; r: number; color: string }> = [
    { key: 'shoulder', pt: current.shoulder, r: 4.0, color: jointColor('shoulder', '#10b981') },
    { key: 'elbow', pt: current.elbow, r: 3.2, color: jointColor('elbow', '#10b981') },
    { key: 'hip', pt: current.hip, r: 4.2, color: jointColor('hip', '#10b981') },
    { key: 'knee', pt: current.knee, r: 3.4, color: jointColor('knee', '#10b981') },
    { key: 'ankle', pt: current.ankle, r: 2.9, color: '#38bdf8' },
    { key: 'wrist', pt: current.wrist, r: 2.9, color: '#38bdf8' },
    { key: 'toe', pt: current.toe, r: 2.6, color: '#38bdf8' },
  ].filter(item => isValidPoint(item.pt));

  if (!showJoints && arrows.length === 0 && trajectories.length === 0 && !showAngles) return null;

  const comX = isValidPoint(current.hip) && isValidPoint(current.shoulder)
    ? (current.hip.x + current.shoulder.x) / 2
    : null;

  return (
    <g pointerEvents="none" aria-hidden="true">
      {(arrows.length > 0 || trajectories.length > 0) && (
        <defs>
          <marker
            id={markerId}
            markerWidth="6"
            markerHeight="6"
            refX="4.8"
            refY="3"
            orient="auto"
          >
            <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#38bdf8" />
          </marker>
        </defs>
      )}

      {/* Eixo de centro de gravidade no modo Biomecânico */}
      {showAngles && comX !== null && (
        <line
          x1={comX.toFixed(1)}
          y1="16"
          x2={comX.toFixed(1)}
          y2="272"
          stroke={alignmentStatus === 'warning' ? '#f59e0b' : '#10b981'}
          strokeWidth="1"
          strokeDasharray="2.5 3.5"
          strokeOpacity="0.45"
        />
      )}

      {/* Eixo postural coluna-cabeça */}
      {showJoints && hasSpine && (
        <polyline
          points={`${current.hip.x.toFixed(1)},${current.hip.y.toFixed(1)} ${current.shoulder.x.toFixed(1)},${current.shoulder.y.toFixed(1)} ${current.head.x.toFixed(1)},${current.head.y.toFixed(1)}`}
          fill="none"
          stroke={alignmentStatus === 'warning' ? '#fbbf24' : '#cbd5e1'}
          strokeWidth={showAngles ? '2' : '1.4'}
          strokeDasharray="3 3"
          strokeOpacity={showAngles ? '0.8' : '0.5'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Trajetórias curvas completas do ciclo u = 0..1 */}
      {trajectories.map((pts, idx) => {
        if (pts.length < 2) return null;
        const d = pts
          .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ');
        const first = pts[0];
        const last = pts[pts.length - 1];
        return (
          <g key={`traj-${idx}`}>
            <circle cx={first.x.toFixed(1)} cy={first.y.toFixed(1)} r="2.4" fill="#38bdf8" fillOpacity="0.7" />
            <path
              d={d}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              strokeLinecap="round"
              strokeOpacity="0.88"
              markerEnd={`url(#${markerId})`}
            />
            <circle cx={last.x.toFixed(1)} cy={last.y.toFixed(1)} r="2.2" fill="#10b981" fillOpacity="0.75" />
          </g>
        );
      })}

      {/* Setas simplificadas quando não houver trajetória completa */}
      {trajectories.length === 0 &&
        arrows.map(arrow => {
          const dx = arrow.to.x - arrow.from.x;
          const dy = arrow.to.y - arrow.from.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const x1 = arrow.from.x + ux * 5;
          const y1 = arrow.from.y + uy * 5;
          const x2 = arrow.to.x - ux * 6;
          const y2 = arrow.to.y - uy * 6;
          return (
            <g key={arrow.key}>
              <circle
                cx={arrow.from.x.toFixed(1)}
                cy={arrow.from.y.toFixed(1)}
                r="2.2"
                fill="#38bdf8"
                fillOpacity="0.65"
              />
              <line
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke="#38bdf8"
                strokeWidth="1.75"
                strokeDasharray="3.5 2.5"
                strokeLinecap="round"
                strokeOpacity="0.85"
                markerEnd={`url(#${markerId})`}
              />
            </g>
          );
        })}

      {/* Ângulos articulares medidos em tempo real */}
      {showAngles && angles && (
        <>
          {buildAngleProtractor(current.hip, current.shoulder, current.elbow, angles.shoulder, jointColor('shoulder', '#38bdf8'), 'sh')}
          {buildAngleProtractor(current.shoulder, current.elbow, current.wrist, angles.elbow, jointColor('elbow', '#10b981'), 'el')}
          {buildAngleProtractor(current.shoulder, current.hip, current.knee, angles.hip, jointColor('hip', '#38bdf8'), 'hp')}
          {buildAngleProtractor(current.hip, current.knee, current.ankle, angles.knee, jointColor('knee', '#10b981'), 'kn')}
        </>
      )}

      {/* Marcadores articulares */}
      {showJoints &&
        articulationDots.map(dot => (
          <circle
            key={dot.key}
            cx={dot.pt.x.toFixed(1)}
            cy={dot.pt.y.toFixed(1)}
            r={dot.r}
            fill="#0f172a"
            fillOpacity="0.9"
            stroke={dot.color}
            strokeWidth="1.6"
          />
        ))}

      {/* Selo sutil de alerta biomecânico se posição inadequada */}
      {showAngles && alignmentStatus === 'warning' && alignmentMessage && (
        <g transform="translate(10, 276)">
          <rect x="0" y="0" width="380" height="19" rx="5" fill="#451a03" fillOpacity="0.92" stroke="#f59e0b" strokeWidth="0.9" />
          <text x="190" y="12.5" textAnchor="middle" fontSize="8.5" fontFamily="sans-serif" fontWeight="700" fill="#fde68a">
            ⚠ {alignmentMessage.slice(0, 74)}
          </text>
        </g>
      )}
    </g>
  );
};
