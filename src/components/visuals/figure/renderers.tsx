/**
 * Renderizadores de Estilo de Figura para CalisteFlow
 * Suporta os 4 estilos visuais:
 * 1. Manequim Neutro
 * 2. Anatômico Simplificado
 * 3. Silhueta Sólida
 * 4. Contorno (Neon 2px)
 */

import React from 'react';
import type { SkeletonJoints, Point2D, FigureStyle, AvatarSettings } from './types';
import type { RenderedMuscleEllipse } from './muscles';
import {
  SKIN_TONE_PALETTES,
  HAIR_COLORS,
  STYLE_THEMES,
  FIGURE_PALETTE,
} from './constants';
import {
  createTaperedLimbPath,
  createTankTopPath,
  createTShirtPath,
} from './geometry';
import {
  buildAthleticTorsoPath,
  buildCalfPath,
  buildTopHighlightPath,
  getProfileHeadGeometry,
  getHandGeometry,
  getSneakerGeometry,
  getShortsGeometry,
} from './anatomyGeometry';

export interface StyleRendererProps {
  style: FigureStyle;
  joints: SkeletonJoints;
  widths: ReturnType<typeof import('./constants').getLimbWidths>;
  avatar: AvatarSettings;
  activeMuscles: RenderedMuscleEllipse[];
  torsoAngle: number;
  gazeOffset: Point2D;
}

export const renderFigureStyle = ({
  style,
  joints,
  widths,
  avatar,
  activeMuscles,
  torsoAngle,
  gazeOffset,
}: StyleRendererProps): React.ReactNode => {
  const skin = SKIN_TONE_PALETTES[avatar.skinTone] || SKIN_TONE_PALETTES.claro;
  const hairColor = HAIR_COLORS.preto;

  // Lado oposto (profundidade / trás)
  const backOffset = {
    x: FIGURE_PALETTE.backLimbOffsetX,
    y: FIGURE_PALETTE.backLimbOffsetY,
  };

  const backShoulder = joints.backShoulder ?? {
    x: joints.shoulder.x + backOffset.x,
    y: joints.shoulder.y + backOffset.y,
  };
  const backElbow = joints.backElbow ?? {
    x: joints.elbow.x + backOffset.x,
    y: joints.elbow.y + backOffset.y,
  };
  const backWrist = joints.backWrist ?? {
    x: joints.wrist.x + backOffset.x,
    y: joints.wrist.y + backOffset.y,
  };
  const backHand = joints.backHand ?? {
    x: joints.hand.x + backOffset.x,
    y: joints.hand.y + backOffset.y,
  };
  const backHip = joints.backHip ?? {
    x: joints.hip.x + backOffset.x,
    y: joints.hip.y + backOffset.y,
  };
  const backKnee = joints.backKnee ?? {
    x: joints.knee.x + backOffset.x,
    y: joints.knee.y + backOffset.y,
  };
  const backAnkle = joints.backAnkle ?? {
    x: joints.ankle.x + backOffset.x,
    y: joints.ankle.y + backOffset.y,
  };
  const backToe = joints.backToe ?? {
    x: joints.toe.x + backOffset.x,
    y: joints.toe.y + backOffset.y,
  };

  const facing = {
    x: Math.cos(Math.atan2(gazeOffset.y, gazeOffset.x || 0.01)),
    y: Math.sin(Math.atan2(gazeOffset.y, gazeOffset.x || 0.01)),
  };
  const bodyTorsoPath = buildAthleticTorsoPath(
    joints.shoulder,
    joints.hip,
    widths.torso.start + 2,
    widths.torso.midWaist,
    widths.torso.end
  );
  const nearCalfPath = buildCalfPath(joints.knee, joints.ankle, facing, 1.0);
  const backCalfPath = buildCalfPath(backKnee, backAnkle, facing, 0.96);

  // ==========================================
  // ESTILO 1: MANEQUIM NEUTRO
  // ==========================================
  if (style === 'mannequin') {
    const { skinNearTop, skinNearBottom, skinBackTop, skinBackBottom, jointRing, jointStroke } = STYLE_THEMES.mannequin;
    const mHlTorso = buildTopHighlightPath(joints.shoulder, joints.hip, widths.torso.start, widths.torso.end);
    const mHlThigh = buildTopHighlightPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end);
    const mHlCalf = buildTopHighlightPath(joints.knee, joints.ankle, widths.shin.start, widths.shin.end);
    const mHlUa = buildTopHighlightPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end);
    const mHlFa = buildTopHighlightPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end);

    const renderJointBall = (pt: Point2D, r: number = 4.5) => (
      <g key={`joint-${pt.x}-${pt.y}`}>
        <circle cx={pt.x} cy={pt.y} r={r} fill={jointRing} stroke={jointStroke} strokeWidth="1.5" />
        <circle cx={pt.x} cy={pt.y} r={r * 0.45} fill="#475569" />
      </g>
    );

    return (
      <g id="style-mannequin">
        <defs>
          <linearGradient id="mannequinNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skinNearTop} />
            <stop offset="100%" stopColor={skinNearBottom} />
          </linearGradient>
          <linearGradient id="mannequinBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skinBackTop} />
            <stop offset="100%" stopColor={skinBackBottom} />
          </linearGradient>
        </defs>

        {/* Lado oposto */}
        <g id="mannequin-back" opacity="0.6">
          <path d={createTaperedLimbPath(backHip, backKnee, widths.thigh.start, widths.thigh.end)} fill="url(#mannequinBack)" />
          <path d={backCalfPath} fill="url(#mannequinBack)" />
          <path d={createTaperedLimbPath(backAnkle, backToe, widths.foot.start, widths.foot.end)} fill="url(#mannequinBack)" />
          <path d={createTaperedLimbPath(backShoulder, backElbow, widths.upperArm.start, widths.upperArm.end)} fill="url(#mannequinBack)" />
          <path d={createTaperedLimbPath(backElbow, backWrist, widths.forearm.start, widths.forearm.end)} fill="url(#mannequinBack)" />
          <circle cx={backHand.x} cy={backHand.y} r={widths.handRadius} fill="url(#mannequinBack)" />
        </g>

        {/* Tronco em V */}
        <path d={bodyTorsoPath} fill="url(#mannequinNear)" />
        {mHlTorso.d && <path d={mHlTorso.d} fill="#F8FAFC" opacity={mHlTorso.opacity * 0.65} />}

        {/* Cabeça sem rosto, com visor clean de manequim */}
        <path d={createTaperedLimbPath(joints.shoulder, joints.neck, widths.neck.start, widths.neck.end)} fill="url(#mannequinNear)" />
        <circle cx={joints.head.x} cy={joints.head.y} r={widths.headRadius + 1} fill="url(#mannequinNear)" stroke={jointStroke} strokeWidth="1" />
        {/* Anel equatorial suave / visor estilizado */}
        <ellipse cx={joints.head.x + gazeOffset.x * 1.5} cy={joints.head.y + gazeOffset.y * 1.5} rx={widths.headRadius * 0.75} ry={3.5} fill="#64748B" opacity="0.7" />

        {/* Lado próximo */}
        <g id="mannequin-near">
          <path d={createTaperedLimbPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end)} fill="url(#mannequinNear)" />
          {mHlThigh.d && <path d={mHlThigh.d} fill="#F8FAFC" opacity={mHlThigh.opacity * 0.65} />}
          <path d={nearCalfPath} fill="url(#mannequinNear)" />
          {mHlCalf.d && <path d={mHlCalf.d} fill="#F8FAFC" opacity={mHlCalf.opacity * 0.65} />}
          <path d={createTaperedLimbPath(joints.ankle, joints.toe, widths.foot.start, widths.foot.end)} fill="url(#mannequinNear)" />

          <path d={createTaperedLimbPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end)} fill="url(#mannequinNear)" />
          {mHlUa.d && <path d={mHlUa.d} fill="#F8FAFC" opacity={mHlUa.opacity * 0.65} />}
          <path d={createTaperedLimbPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end)} fill="url(#mannequinNear)" />
          {mHlFa.d && <path d={mHlFa.d} fill="#F8FAFC" opacity={mHlFa.opacity * 0.65} />}
          <circle cx={joints.hand.x} cy={joints.hand.y} r={widths.handRadius} fill="url(#mannequinNear)" />
        </g>

        {/* Articulações mecânicas proeminentes */}
        <g id="mannequin-joints">
          {renderJointBall(joints.shoulder, 5.5)}
          {renderJointBall(joints.elbow, 4.5)}
          {renderJointBall(joints.wrist, 4.0)}
          {renderJointBall(joints.hip, 6.0)}
          {renderJointBall(joints.knee, 5.0)}
          {renderJointBall(joints.ankle, 4.5)}
        </g>
      </g>
    );
  }

  // ==========================================
  // ESTILO 3: SILHUETA SÓLIDA
  // ==========================================
  if (style === 'silhouette') {
    const { fillNear, fillBack, backOpacity } = STYLE_THEMES.silhouette;

    return (
      <g id="style-silhouette">
        {/* Lado oposto */}
        <g id="silhouette-back" opacity={backOpacity} fill={fillBack}>
          <path d={createTaperedLimbPath(backHip, backKnee, widths.thigh.start, widths.thigh.end)} />
          <path d={backCalfPath} />
          <path d={createTaperedLimbPath(backAnkle, backToe, widths.foot.start, widths.foot.end)} />
          <path d={createTaperedLimbPath(backShoulder, backElbow, widths.upperArm.start, widths.upperArm.end)} />
          <path d={createTaperedLimbPath(backElbow, backWrist, widths.forearm.start, widths.forearm.end)} />
          <circle cx={backHand.x} cy={backHand.y} r={widths.handRadius} />
        </g>

        {/* Tronco, Pescoço e Cabeça */}
        <g id="silhouette-core" fill={fillNear}>
          <path d={bodyTorsoPath} />
          <path d={createTaperedLimbPath(joints.shoulder, joints.neck, widths.neck.start, widths.neck.end)} />
          <circle cx={joints.head.x} cy={joints.head.y} r={widths.headRadius + 1} />

          {/* Lado próximo */}
          <path d={createTaperedLimbPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end)} />
          <path d={nearCalfPath} />
          <path d={createTaperedLimbPath(joints.ankle, joints.toe, widths.foot.start, widths.foot.end)} />
          <path d={createTaperedLimbPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end)} />
          <path d={createTaperedLimbPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end)} />
          <circle cx={joints.hand.x} cy={joints.hand.y} r={widths.handRadius} />
        </g>

        {/* Destaque muscular de alto contraste para treino */}
        <g id="silhouette-muscles">
          {activeMuscles.map(m => (
            <ellipse
              key={m.muscleId}
              cx={m.cx}
              cy={m.cy}
              rx={m.rx * 0.9}
              ry={m.ry * 0.9}
              transform={`rotate(${m.angleDeg} ${m.cx} ${m.cy})`}
              fill={m.color}
              opacity={Math.min(1.0, m.opacity * 1.25)}
            />
          ))}
        </g>
      </g>
    );
  }

  // ==========================================
  // ESTILO 4: CONTORNO (NEON 2px)
  // ==========================================
  if (style === 'outline') {
    const { strokeNear, strokeWidth, strokeBack, backOpacity } = STYLE_THEMES.outline;

    return (
      <g id="style-outline">
        {/* Lado oposto em traço mais fino e sutil */}
        <g id="outline-back" stroke={strokeBack} strokeWidth={strokeWidth - 0.5} fill="none" opacity={backOpacity}>
          <path d={createTaperedLimbPath(backHip, backKnee, widths.thigh.start, widths.thigh.end)} />
          <path d={backCalfPath} />
          <path d={createTaperedLimbPath(backAnkle, backToe, widths.foot.start, widths.foot.end)} />
          <path d={createTaperedLimbPath(backShoulder, backElbow, widths.upperArm.start, widths.upperArm.end)} />
          <path d={createTaperedLimbPath(backElbow, backWrist, widths.forearm.start, widths.forearm.end)} />
          <circle cx={backHand.x} cy={backHand.y} r={widths.handRadius} />
        </g>

        {/* Corpo principal em contorno ciano neon 2px */}
        <g id="outline-main" stroke={strokeNear} strokeWidth={strokeWidth} fill="rgba(34, 211, 238, 0.04)">
          <path d={bodyTorsoPath} />
          <path d={createTaperedLimbPath(joints.shoulder, joints.neck, widths.neck.start, widths.neck.end)} />
          <circle cx={joints.head.x} cy={joints.head.y} r={widths.headRadius} />

          {/* Lado próximo */}
          <path d={createTaperedLimbPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end)} />
          <path d={nearCalfPath} />
          <path d={createTaperedLimbPath(joints.ankle, joints.toe, widths.foot.start, widths.foot.end)} />

          <path d={createTaperedLimbPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end)} />
          <path d={createTaperedLimbPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end)} />
          <circle cx={joints.hand.x} cy={joints.hand.y} r={widths.handRadius} />
        </g>

        {/* Nós articulares em anel neon */}
        <g id="outline-joints" stroke={strokeNear} strokeWidth="1.5" fill="#0A1222">
          <circle cx={joints.shoulder.x} cy={joints.shoulder.y} r="3.5" />
          <circle cx={joints.elbow.x} cy={joints.elbow.y} r="3.0" />
          <circle cx={joints.hip.x} cy={joints.hip.y} r="3.5" />
          <circle cx={joints.knee.x} cy={joints.knee.y} r="3.0" />
          <circle cx={joints.ankle.x} cy={joints.ankle.y} r="2.5" />
        </g>

        {/* Músculos destacados com preenchimento pontilhado/neon */}
        <g id="outline-muscles">
          {activeMuscles.map(m => (
            <ellipse
              key={m.muscleId}
              cx={m.cx}
              cy={m.cy}
              rx={m.rx}
              ry={m.ry}
              transform={`rotate(${m.angleDeg} ${m.cx} ${m.cy})`}
              fill={m.color}
              stroke={m.color}
              strokeWidth="1.5"
              strokeDasharray="4 2"
              opacity={m.opacity * 0.9}
            />
          ))}
        </g>
      </g>
    );
  }

  // ==========================================
  // ESTILO 2: ANATÔMICO ESTILIZADO (REDESENHADO)
  // ==========================================
  const backShoe = getSneakerGeometry(backKnee, backAnkle, backToe, 0.96);
  const nearShoe = getSneakerGeometry(joints.knee, joints.ankle, joints.toe, 1.0);
  const backHandGeo = getHandGeometry(backElbow, backWrist, 'open', facing, 0.94);
  const nearHandGeo = getHandGeometry(joints.elbow, joints.wrist, 'open', facing, 1.0);
  const headGeo = getProfileHeadGeometry(joints.shoulder, joints.head, facing, 1.0);
  const shortsGeo = getShortsGeometry(
    joints.shoulder,
    joints.hip,
    joints.knee,
    widths.torso.end + 2,
    widths.thigh.start + 1
  );
  const farShortsGeo = getShortsGeometry(
    backShoulder,
    backHip,
    backKnee,
    widths.torso.end,
    widths.thigh.start
  );

  const nearThighPath = createTaperedLimbPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end);
  const nearUpperArmPath = createTaperedLimbPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end);
  const nearForearmPath = createTaperedLimbPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end);

  const hlTorso = buildTopHighlightPath(joints.shoulder, joints.hip, widths.torso.start, widths.torso.end);
  const hlThigh = buildTopHighlightPath(joints.hip, joints.knee, widths.thigh.start, widths.thigh.end);
  const hlCalf = buildTopHighlightPath(joints.knee, joints.ankle, widths.shin.start, widths.shin.end);
  const hlUpperArm = buildTopHighlightPath(joints.shoulder, joints.elbow, widths.upperArm.start, widths.upperArm.end);
  const hlForearm = buildTopHighlightPath(joints.elbow, joints.wrist, widths.forearm.start, widths.forearm.end);

  const torsoLegMuscles = activeMuscles.filter(m => !['ombros', 'triceps', 'biceps', 'antebraco'].includes(m.muscleId));
  const armMuscles = activeMuscles.filter(m => ['ombros', 'triceps', 'biceps', 'antebraco'].includes(m.muscleId));

  return (
    <g id="style-anatomical">
      <defs>
        <linearGradient id="cfSkinNearCustom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skin.skinTop} />
          <stop offset="100%" stopColor={skin.skinBottom} />
        </linearGradient>

        <linearGradient id="cfSkinBackCustom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skin.skinBackTop} />
          <stop offset="100%" stopColor={skin.skinBackBottom} />
        </linearGradient>

        <radialGradient id="cfMuscleGlowPrimary" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#14B8A6" stopOpacity="0.50" />
          <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="cfMuscleGlowSecondary" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>

        <clipPath id="cfSkinBodyClip">
          <path d={bodyTorsoPath} />
          <path d={nearThighPath} />
          <path d={nearCalfPath} />
        </clipPath>

        <clipPath id="cfSkinArmClip">
          <path d={nearUpperArmPath} />
          <path d={nearForearmPath} />
        </clipPath>

        <pattern id="cf-colorblind-stripes" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#FFFFFF" strokeWidth="2" opacity="0.35" />
        </pattern>
      </defs>

      {/* 1. Lado Oposto (mais escuro para profundidade) */}
      <g id="opposite-side-limbs" opacity="0.86">
        <path d={createTaperedLimbPath(backHip, backKnee, widths.thigh.start, widths.thigh.end)} fill="url(#cfSkinBackCustom)" />
        <path d={buildCalfPath(backKnee, backAnkle, facing, 0.96)} fill="url(#cfSkinBackCustom)" />
        <path d={farShortsGeo.bodyPath} fill="#0F172A" />
        <path d={backShoe.upperPath} fill="#94A3B8" />
        <path d={backShoe.solePath} fill="#475569" />

        <path d={createTaperedLimbPath(backShoulder, backElbow, widths.upperArm.start, widths.upperArm.end)} fill="url(#cfSkinBackCustom)" />
        <path d={createTaperedLimbPath(backElbow, backWrist, widths.forearm.start, widths.forearm.end)} fill="url(#cfSkinBackCustom)" />
        {backHandGeo.palmPath && <path d={backHandGeo.palmPath} fill="url(#cfSkinBackCustom)" />}
        {backHandGeo.thumb && <circle cx={backHandGeo.thumb.cx} cy={backHandGeo.thumb.cy} r={backHandGeo.thumb.r} fill="url(#cfSkinBackCustom)" />}
      </g>

      {/* 2. Tronco em V + Perna Próxima + Brilho Muscular Suave na Pele */}
      <g id="torso-and-near-leg">
        <path d={bodyTorsoPath} fill="url(#cfSkinNearCustom)" />
        {hlTorso.d && <path d={hlTorso.d} fill="#FDE3D1" fillOpacity={hlTorso.opacity} />}

        <path d={nearThighPath} fill="url(#cfSkinNearCustom)" />
        {hlThigh.d && <path d={hlThigh.d} fill="#FDE3D1" fillOpacity={hlThigh.opacity} />}

        <path d={nearCalfPath} fill="url(#cfSkinNearCustom)" />
        {hlCalf.d && <path d={hlCalf.d} fill="#FDE3D1" fillOpacity={hlCalf.opacity} />}

        <g clipPath="url(#cfSkinBodyClip)">
          {torsoLegMuscles.map(m => (
            <g key={m.muscleId}>
              <ellipse
                cx={m.cx}
                cy={m.cy}
                rx={m.rx * 1.25}
                ry={m.ry * 1.25}
                transform={`rotate(${m.angleDeg} ${m.cx} ${m.cy})`}
                fill={
                  avatar.colorBlindMode
                    ? m.color
                    : m.isPrimary
                    ? 'url(#cfMuscleGlowPrimary)'
                    : 'url(#cfMuscleGlowSecondary)'
                }
                opacity={avatar.colorBlindMode ? m.opacity * 0.72 : m.opacity}
              />
              {avatar.colorBlindMode && (
                <ellipse
                  cx={m.cx}
                  cy={m.cy}
                  rx={m.rx}
                  ry={m.ry}
                  transform={`rotate(${m.angleDeg} ${m.cx} ${m.cy})`}
                  fill="url(#cf-colorblind-stripes)"
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                  opacity={m.opacity * 0.85}
                />
              )}
            </g>
          ))}
        </g>

        {/* Roupa Superior opcional */}
        {avatar.clothing === 'regata' && (
          <path
            d={createTankTopPath(joints.shoulder, joints.hip, torsoAngle, widths.torso.start, widths.torso.end)}
            fill="#1E293B"
            stroke="#334155"
            strokeWidth="0.8"
          />
        )}
        {avatar.clothing === 'camiseta' && (
          <g id="clothing-tshirt">
            {(() => {
              const { torso, sleeve } = createTShirtPath(
                joints.shoulder,
                joints.hip,
                joints.elbow,
                torsoAngle,
                widths.torso.start,
                widths.torso.end
              );
              return (
                <>
                  <path d={torso} fill="#1E293B" stroke="#334155" strokeWidth="0.8" />
                  <path d={sleeve} fill="#1E293B" />
                </>
              );
            })()}
          </g>
        )}

        {/* Short Atlética com cós */}
        <path d={shortsGeo.bodyPath} fill={FIGURE_PALETTE.shorts} />
        <line
          x1={shortsGeo.waistLine.x1}
          y1={shortsGeo.waistLine.y1}
          x2={shortsGeo.waistLine.x2}
          y2={shortsGeo.waistLine.y2}
          stroke={FIGURE_PALETTE.shortsWaistband}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1={shortsGeo.highlightLine.x1}
          y1={shortsGeo.highlightLine.y1}
          x2={shortsGeo.highlightLine.x2}
          y2={shortsGeo.highlightLine.y2}
          stroke="#64748B"
          strokeWidth="2"
          strokeOpacity={shortsGeo.highlightLine.opacity}
          strokeLinecap="round"
        />

        {/* Tênis Próximo com Solado */}
        <path d={nearShoe.upperPath} fill={FIGURE_PALETTE.sneaker} />
        <path d={nearShoe.solePath} fill={FIGURE_PALETTE.sneakerSole} />
        <line
          x1={nearShoe.stripe.x1}
          y1={nearShoe.stripe.y1}
          x2={nearShoe.stripe.x2}
          y2={nearShoe.stripe.y2}
          stroke="#2DD4BF"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </g>

      {/* 3. Pescoço e Cabeça com Perfil Orientado */}
      <g id="head-and-neck">
        <path d={createTaperedLimbPath(joints.shoulder, joints.neck, widths.neck.start, widths.neck.end)} fill="url(#cfSkinNearCustom)" />
        <path d={headGeo.headPath} fill="url(#cfSkinNearCustom)" />
        <ellipse
          cx={headGeo.topHighlight.cx}
          cy={headGeo.topHighlight.cy}
          rx={headGeo.topHighlight.rx}
          ry={headGeo.topHighlight.ry}
          fill="#FDE3D1"
          fillOpacity="0.28"
        />
        {avatar.hairStyle !== 'careca' && (
          <g id="avatar-hair">
            <path d={headGeo.hairPath} fill={hairColor} />
            {avatar.hairStyle === 'longo' && <path d={headGeo.longHairPath} fill={hairColor} />}
            {avatar.hairStyle === 'preso' && (
              <circle cx={headGeo.bunCenter.x} cy={headGeo.bunCenter.y} r="4.8" fill={hairColor} />
            )}
          </g>
        )}
        <circle cx={headGeo.ear.cx} cy={headGeo.ear.cy} r={headGeo.ear.r} fill="url(#cfSkinNearCustom)" stroke="rgba(15,23,42,0.28)" strokeWidth="0.9" />
        <circle cx={headGeo.eye.cx} cy={headGeo.eye.cy} r={headGeo.eye.r} fill={FIGURE_PALETTE.faceEye} />
        <line
          x1={headGeo.brow.x1}
          y1={headGeo.brow.y1}
          x2={headGeo.brow.x2}
          y2={headGeo.brow.y2}
          stroke={hairColor}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      {/* 4. Braço Próximo em Primeiro Plano + Brilho Muscular + Mão */}
      <g id="near-arm-foreground">
        <path d={nearUpperArmPath} fill="url(#cfSkinNearCustom)" />
        {hlUpperArm.d && <path d={hlUpperArm.d} fill="#FDE3D1" fillOpacity={hlUpperArm.opacity} />}

        <path d={nearForearmPath} fill="url(#cfSkinNearCustom)" />
        {hlForearm.d && <path d={hlForearm.d} fill="#FDE3D1" fillOpacity={hlForearm.opacity} />}

        <g clipPath="url(#cfSkinArmClip)">
          {armMuscles.map(m => (
            <ellipse
              key={m.muscleId}
              cx={m.cx}
              cy={m.cy}
              rx={m.rx * 1.25}
              ry={m.ry * 1.25}
              transform={`rotate(${m.angleDeg} ${m.cx} ${m.cy})`}
              fill={
                avatar.colorBlindMode
                  ? m.color
                  : m.isPrimary
                  ? 'url(#cfMuscleGlowPrimary)'
                  : 'url(#cfMuscleGlowSecondary)'
              }
              opacity={avatar.colorBlindMode ? m.opacity * 0.72 : m.opacity}
            />
          ))}
        </g>

        {nearHandGeo.palmPath && <path d={nearHandGeo.palmPath} fill="url(#cfSkinNearCustom)" />}
        {nearHandGeo.thumb && <circle cx={nearHandGeo.thumb.cx} cy={nearHandGeo.thumb.cy} r={nearHandGeo.thumb.r} fill="url(#cfSkinNearCustom)" />}
      </g>
    </g>
  );
};

