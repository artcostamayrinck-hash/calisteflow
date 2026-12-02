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
}

/**
 * Sobreposição vetorial leve para destacar articulações, eixo da coluna e setas sutis de direção.
 */
export const FigureGuidesOverlay: React.FC<FigureGuidesOverlayProps> = ({
  current,
  start,
  peak,
  showJoints = true,
  showMotionArrows = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId = `cfArrow-${uid}`;

  const arrows =
    showMotionArrows && start && peak ? computeMotionArrows(start, peak) : [];

  const hasSpine =
    isValidPoint(current.hip) && isValidPoint(current.shoulder) && isValidPoint(current.head);

  const articulationDots: Array<{ key: string; pt: Point2D; r: number; color: string }> = [
    { key: 'shoulder', pt: current.shoulder, r: 3.6, color: '#34d399' },
    { key: 'elbow', pt: current.elbow, r: 3.0, color: '#34d399' },
    { key: 'hip', pt: current.hip, r: 3.8, color: '#34d399' },
    { key: 'knee', pt: current.knee, r: 3.2, color: '#34d399' },
    { key: 'ankle', pt: current.ankle, r: 2.8, color: '#34d399' },
    { key: 'wrist', pt: current.wrist, r: 2.8, color: '#22d3ee' },
    { key: 'toe', pt: current.toe, r: 2.6, color: '#22d3ee' },
  ].filter(item => isValidPoint(item.pt));

  if (!showJoints && arrows.length === 0) return null;

  return (
    <g pointerEvents="none" aria-hidden="true">
      {arrows.length > 0 && (
        <defs>
          <marker
            id={markerId}
            markerWidth="6"
            markerHeight="6"
            refX="4.8"
            refY="3"
            orient="auto"
          >
            <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#22d3ee" />
          </marker>
        </defs>
      )}

      {showJoints && hasSpine && (
        <polyline
          points={`${current.hip.x.toFixed(1)},${current.hip.y.toFixed(1)} ${current.shoulder.x.toFixed(1)},${current.shoulder.y.toFixed(1)} ${current.head.x.toFixed(1)},${current.head.y.toFixed(1)}`}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="1.4"
          strokeDasharray="3 3"
          strokeOpacity="0.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {arrows.map(arrow => {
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
              fill="#22d3ee"
              fillOpacity="0.65"
            />
            <line
              x1={x1.toFixed(1)}
              y1={y1.toFixed(1)}
              x2={x2.toFixed(1)}
              y2={y2.toFixed(1)}
              stroke="#22d3ee"
              strokeWidth="1.75"
              strokeDasharray="3.5 2.5"
              strokeLinecap="round"
              strokeOpacity="0.85"
              markerEnd={`url(#${markerId})`}
            />
          </g>
        );
      })}

      {showJoints &&
        articulationDots.map(dot => (
          <circle
            key={dot.key}
            cx={dot.pt.x.toFixed(1)}
            cy={dot.pt.y.toFixed(1)}
            r={dot.r}
            fill="#0f172a"
            fillOpacity="0.85"
            stroke={dot.color}
            strokeWidth="1.4"
          />
        ))}
    </g>
  );
};
