/**
 * Projeção 2.5D Multi-Ângulo (Frontal, Lateral e Posterior) do Modelo Anatômico Único.
 * Reutiliza exatamente os mesmos 208 esqueletos validados do referenceEngine,
 * projetando articulações, roupas, cabeça, mãos, tênis, props e grupos musculares clicáveis.
 */

import type { MuscleGroup } from '../../../types';
import type { CameraAngle, VisualMode } from './types';
import type { Vec2 } from './anatomyGeometry';
import {
  buildTaperedLimbPath,
  buildCalfPath,
  buildCoronalTorsoPath,
  buildTopHighlightPath,
  buildCoronalHeadSvg,
  buildHandSvg,
  buildCoronalShortsSvg,
  buildCoronalSneakerSvg,
  buildSneakerWithSoleSvg,
} from './anatomyGeometry.ts';

export interface LateralPoseInput {
  S: Vec2;
  W: Vec2;
  E: Vec2;
  H: Vec2;
  K: Vec2;
  A: Vec2;
  T: Vec2;
  hd: Vec2;
  fc: Vec2;
  far: [number, number];
  pb: string;
  farH?: Vec2;
  farK?: Vec2;
  farA?: Vec2;
  farT?: Vec2;
  farS?: Vec2;
  farE?: Vec2;
  farW?: Vec2;
}

export interface CoronalRenderOptions {
  safeId: string;
  model: string;
  params?: Record<string, any>;
  u: number;
  camera: Exclude<CameraAngle, 'lateral'>;
  visualMode: VisualMode;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  selectedMuscle?: MuscleGroup | null;
  interactiveMuscles?: boolean;
}

export interface ProjectedPoseOutput {
  guideJoints: {
    S: Vec2;
    E: Vec2;
    W: Vec2;
    H: Vec2;
    K: Vec2;
    A: Vec2;
    T: Vec2;
    hd: Vec2;
  };
  svg: string;
}

const G = 272;
const V = (x: number, y: number): Vec2 => ({ x, y });
const f = (n: number): string => n.toFixed(1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

const gripModels = new Set([
  'pull',
  'hanging_core',
  'front_lever_skill',
  'back_lever_skill',
  'skin_the_cat',
  'human_flag',
  'ab_wheel',
  'dragon_flag',
]);

const floorModels = new Set([
  'push',
  'plank',
  'side_plank',
  'pike',
  'handstand',
  'kick_up_handstand',
  'cat_cow',
  'mountain_climber',
  'planche_skill',
  'lsit_skill',
  'arm_balance',
]);

function resolveHandMode(
  model: string,
  params: Record<string, any> | undefined,
  u: number
): { left: 'open' | 'grip' | 'floor'; right: 'open' | 'grip' | 'floor' } {
  if (gripModels.has(model) || (model === 'dip' && !params?.isBench)) {
    return { left: 'grip', right: 'grip' };
  }
  if (floorModels.has(model) || (model === 'dip' && params?.isBench)) {
    if (model === 'side_plank') return { left: 'open', right: 'floor' };
    if (model === 'plank' && params?.isShoulderTap && u > 0.15) return { left: 'floor', right: 'open' };
    return { left: 'floor', right: 'floor' };
  }
  if (model === 'world_greatest_stretch') return { left: 'floor', right: 'open' };
  return { left: 'open', right: 'open' };
}

/**
 * Converte a pose lateral 2D em coordenadas bilaterais (L/R) na câmera frontal ou posterior,
 * preservando movimento vertical, abertura de braços/pernas e assimetrias unilaterais.
 */
export function buildCoronalScene(
  p: LateralPoseInput,
  opts: CoronalRenderOptions
): ProjectedPoseOutput {
  const { safeId, model, params, u, camera, visualMode, primaryMuscles, secondaryMuscles, selectedMuscle, interactiveMuscles } = opts;

  const farS = p.farS ?? V(p.S.x + p.far[0], p.S.y + p.far[1]);
  const farE = p.farE ?? V(p.E.x + p.far[0], p.E.y + p.far[1]);
  const farW = p.farW ?? V(p.W.x + p.far[0], p.W.y + p.far[1]);
  const farH = p.farH ?? V(p.H.x + p.far[0], p.H.y + p.far[1]);
  const farK = p.farK ?? V(p.K.x + p.far[0], p.K.y + p.far[1]);
  const farA = p.farA ?? V(p.A.x + p.far[0], p.A.y + p.far[1]);
  const farT = p.farT ?? V(p.T.x + p.far[0], p.T.y + p.far[1]);

  const torsoDx = Math.abs(p.H.x - p.S.x);
  const torsoDy = Math.abs(p.H.y - p.S.y);
  const isHorizontal = torsoDx > torsoDy * 1.15 && model !== 'human_flag' && model !== 'dip' && model !== 'row';
  const isInverted = p.S.y > p.H.y + 18;
  const handMode = resolveHandMode(model, params, u);

  // Larguras anatômicas conforme exercício
  const shHalf = model === 'pull' && params?.isWide ? 24 : 21;
  const hpHalf = 13.5;
  const stanceHalf =
    model === 'squat' || model === 'deep_squat_hold' ? 19
    : model === 'pistol' ? 12
    : model === 'lunge' || model === 'bulgarian' ? 14
    : 13;
  const handHalf =
    model === 'pull' && params?.isWide ? 35
    : model === 'pull' && params?.isChinup ? 15
    : model === 'dip' ? 27
    : model === 'push' && params?.isDiamond ? 10
    : model === 'push' && params?.isWide ? 34
    : model === 'push' || model === 'plank' || model === 'planche_skill' || model === 'pike' || model === 'cat_cow' ? 25
    : model === 'handstand' || model === 'kick_up_handstand' ? 21
    : 20;

  let sL: Vec2, sR: Vec2, eL: Vec2, eR: Vec2, wL: Vec2, wR: Vec2;
  let hL: Vec2, hR: Vec2, kL: Vec2, kR: Vec2, aL: Vec2, aR: Vec2, tL: Vec2, tR: Vec2;
  let hd: Vec2;
  let armsInFront = camera === 'front';
  let legsInFront = camera === 'front';
  let propSvg = '';

  const centerX = 200;

  if (isHorizontal) {
    // Projeção isométrica 3/4 anterior (frontal) ou 3/4 posterior (traseira)
    // para que pranchas, flexões, levers, ponte e abdominais sejam totalmente legíveis
    const xs = [p.S.x, p.H.x, p.K.x, p.A.x, p.W.x, p.hd.x];
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const faceSign = p.fc.x >= 0 ? 1 : -1;
    const kx = camera === 'front' ? 0.64 * faceSign : -0.64 * faceSign;
    const camShiftX = 200;

    // Separação bilateral esquerda/direita diagonal suave em profundidade alinhada ao ângulo da câmera
    const sepX = camera === 'front' ? 6.5 * faceSign : -6.5 * faceSign;
    const sepY = -10.5;

    const proj = (pt: Vec2, side: -1 | 1, widthScale = 1): Vec2 => {
      const rx = pt.x - midX;
      const depth = -rx * faceSign * (camera === 'front' ? 0.14 : -0.14);
      const baseX = clamp(camShiftX + rx * kx, 42, 358);
      const baseY = clamp(pt.y + depth - 10, 22, G - 4);
      return V(
        baseX + side * sepX * widthScale,
        baseY + side * sepY * widthScale
      );
    };

    const sideHand = handHalf / 22;
    sL = proj(farS, -1, 1.35);
    sR = proj(p.S, 1, 1.35);
    eL = proj(farE, -1, 1.45 * sideHand);
    eR = proj(p.E, 1, 1.45 * sideHand);
    wL = proj(farW, -1, 1.3 * sideHand);
    wR = proj(p.W, 1, 1.3 * sideHand);

    hL = proj(farH, -1, 0.95);
    hR = proj(p.H, 1, 0.95);
    kL = proj(farK, -1, 1.05);
    kR = proj(p.K, 1, 1.05);
    aL = proj(farA, -1, 0.95);
    aR = proj(p.A, 1, 0.95);
    tL = proj(farT, -1, 0.95);
    tR = proj(p.T, 1, 0.95);
    hd = proj(p.hd, 1, 0);

    armsInFront = true;
    legsInFront = true;

    // Props 3/4 coerentes sob as mãos/quadris
    if (model === 'ab_wheel') {
      const wx = (wL.x + wR.x) / 2;
      const wy = Math.max(wL.y, wR.y);
      propSvg =
        `<line x1="${f(wL.x)}" y1="${f(wL.y)}" x2="${f(wR.x)}" y2="${f(wR.y)}" stroke="#94a3b8" stroke-width="3.5" stroke-linecap="round"/>` +
        `<circle cx="${f(wx)}" cy="${f(wy)}" r="11" fill="#334155"/><circle cx="${f(wx)}" cy="${f(wy)}" r="3.5" fill="#cbd5e1"/>`;
    } else if (model === 'planche_skill' && params?.type !== 'lean') {
      propSvg =
        `<path d="M${f(wL.x - 10)} ${f(wL.y)}H${f(wL.x + 10)}M${f(wR.x - 10)} ${f(wR.y)}H${f(wR.x + 10)}" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>` +
        `<rect x="${f(wL.x - 3)}" y="${f(wL.y)}" width="5" height="${f(Math.max(4, G - wL.y))}" fill="#334155"/>` +
        `<rect x="${f(wR.x - 3)}" y="${f(wR.y)}" width="5" height="${f(Math.max(4, G - wR.y))}" fill="#334155"/>`;
    } else if (model === 'front_lever_skill' || model === 'back_lever_skill') {
      const bx1 = Math.min(wL.x, wR.x) - 18;
      const bx2 = Math.max(wL.x, wR.x) + 18;
      const by = (wL.y + wR.y) / 2;
      propSvg =
        `<line x1="${f(bx1)}" y1="${f(wL.y)}" x2="${f(bx2)}" y2="${f(wR.y)}" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/>` +
        `<rect x="${f(bx1)}" y="${f(by)}" width="8" height="${f(Math.max(8, G - by))}" fill="#334155"/>` +
        `<rect x="${f(bx2 - 8)}" y="${f(by)}" width="8" height="${f(Math.max(8, G - by))}" fill="#334155"/>`;
    } else if (model === 'dragon_flag') {
      const topY = Math.min(wL.y, wR.y);
      propSvg = `<rect x="115" y="${f(topY + 12)}" width="170" height="8" rx="3" fill="#475569"/>`;
    }
  } else if (model === 'human_flag') {
    // Bandeira humana mantém alinhamento lateral com visualização anterior ou posterior
    const flipX = camera === 'back' ? -1 : 1;
    const poleX = camera === 'back' ? 260 : 140;
    const mapX = (x: number) => centerX + (x - centerX) * flipX;
    sL = V(mapX(farS.x), farS.y - 6);
    sR = V(mapX(p.S.x), p.S.y + 6);
    eL = V(mapX(farE.x), farE.y - 4);
    eR = V(mapX(p.E.x), p.E.y + 4);
    wL = V(mapX(farW.x), farW.y);
    wR = V(mapX(p.W.x), p.W.y);
    hL = V(mapX(farH.x), farH.y - 5);
    hR = V(mapX(p.H.x), p.H.y + 5);
    kL = V(mapX(farK.x), farK.y - 5);
    kR = V(mapX(p.K.x), p.K.y + 5);
    aL = V(mapX(farA.x), farA.y - 4);
    aR = V(mapX(p.A.x), p.A.y + 4);
    tL = V(mapX(farT.x), farT.y - 4);
    tR = V(mapX(p.T.x), p.T.y + 4);
    hd = V(mapX(p.hd.x), p.hd.y);
    propSvg = `<rect x="${poleX - 3}" y="${G - 220}" width="6" height="220" fill="#475569"/>`;
  } else {
    // Vista coronal simétrica/assimétrica verdadeira para exercícios verticais, suspensos, agachamentos, afundos, dips e parada de mãos
    const refX = (p.S.x + p.H.x) / 2;
    const depthSign = camera === 'front' ? 1 : -1;
    const mirrorSign = camera === 'front' ? 1 : -1;

    const zLift = (pt: Vec2) => clamp((pt.x - refX) * 0.12 * depthSign, -10, 12);

    sL = V(centerX - shHalf, p.S.y);
    sR = V(centerX + shHalf, p.S.y);
    hL = V(centerX - hpHalf, p.H.y);
    hR = V(centerX + hpHalf, p.H.y);
    hd = V(centerX, p.hd.y);

    // Assimetria natural de braços quando farS/farW difere (archer, shoulder tap, biceps unilateral, lunge/squat alcance frontal)
    const armLenFactorL = clamp(Math.hypot(farW.x - farS.x, farW.y - farS.y) / 72, 0.35, 1);
    const armLenFactorR = clamp(Math.hypot(p.W.x - p.S.x, p.W.y - p.S.y) / 72, 0.35, 1);

    const spreadW = model === 'squat' || model === 'deep_squat_hold' || model === 'pistol'
      ? 15
      : handHalf;

    const eSpreadR = model === 'pull' || model === 'hanging_core' || model === 'skin_the_cat'
      ? handHalf + (1 - armLenFactorR) * 18
      : model === 'dip'
      ? handHalf + (1 - armLenFactorR) * 8
      : spreadW + (1 - armLenFactorR) * 10;

    const eSpreadL = model === 'pull' || model === 'hanging_core' || model === 'skin_the_cat'
      ? handHalf + (1 - armLenFactorL) * 18
      : model === 'dip'
      ? handHalf + (1 - armLenFactorL) * 8
      : spreadW + (1 - armLenFactorL) * 10;

    wL = V(centerX - spreadW * mirrorSign, p.W.y - zLift(p.W) * 0.45);
    wR = V(centerX + spreadW * mirrorSign, (p.farW ? farW.y : p.W.y) - zLift(farW) * 0.45);
    eL = V(centerX - eSpreadL * mirrorSign, p.E.y - zLift(p.E) * 0.35);
    eR = V(centerX + eSpreadR * mirrorSign, (p.farE ? farE.y : p.E.y) - zLift(farE) * 0.35);

    // Garante L à esquerda e R à direita na tela mesmo no espelho
    if (wL.x > wR.x) {
      [wL, wR] = [wR, wL];
      [eL, eR] = [eR, eL];
    }

    // Pernas (preserva perna levantada em pistol / chute parado de mãos / afundo)
    const kneeOpen = model === 'squat' || model === 'deep_squat_hold' ? 23 : stanceHalf + 3;
    const isAsymLeg = Boolean(p.farA && Math.hypot(farA.x - p.A.x, farA.y - p.A.y) > 16);

    const kLY = isAsymLeg ? farK.y : p.K.y;
    const kRY = p.K.y;
    const aLY = isAsymLeg ? farA.y : p.A.y;
    const aRY = p.A.y;

    const kLSpan = model === 'pistol' ? 14 : kneeOpen;
    const kRSpan = model === 'pistol' ? 10 : kneeOpen;
    const aLSpan = model === 'pistol' ? 13 : stanceHalf;
    const aRSpan = model === 'pistol' ? 8 : stanceHalf;

    kL = V(centerX - kLSpan, clamp(kLY - (isAsymLeg ? zLift(farK) * 0.3 : 0), 18, G - 5));
    kR = V(centerX + kRSpan, clamp(kRY - zLift(p.K) * 0.3, 18, G - 5));
    aL = V(centerX - aLSpan, clamp(aLY - (isAsymLeg ? zLift(farA) * 0.4 : 0), 16, G - 4));
    aR = V(centerX + aRSpan, clamp(aRY - zLift(p.A) * 0.4, 16, G - 4));
    tL = V(aL.x - 4, clamp(aL.y + 5, 16, G - 1));
    tR = V(aR.x + 4, clamp(aR.y + 5, 16, G - 1));

    const reachZ = (p.W.x - p.S.x) * depthSign;
    armsInFront = reachZ >= -4;
    const legReachZ = (p.K.x - p.H.x) * depthSign;
    legsInFront = legReachZ >= -8;

    // Equipamentos em vista frontal/posterior
    if (model === 'pull' || model === 'hanging_core' || model === 'skin_the_cat') {
      const barY = Math.min(wL.y, wR.y) - 4;
      propSvg =
        `<path d="M124 ${f(barY)}H276" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>` +
        `<rect x="120" y="${f(barY - 6)}" width="9" height="${f(G - barY + 6)}" fill="#334155"/>` +
        `<rect x="271" y="${f(barY - 6)}" width="9" height="${f(G - barY + 6)}" fill="#334155"/>`;
    } else if (model === 'dip') {
      if (params?.isBench) {
        propSvg = `<rect x="148" y="180" width="104" height="${G - 180}" rx="3" fill="#475569"/>`;
      } else if (params?.isRings) {
        const ringY = (wL.y + wR.y) / 2;
        propSvg =
          `<line x1="${f(wL.x)}" y1="0" x2="${f(wL.x)}" y2="${f(ringY)}" stroke="#64748b" stroke-width="2.5"/>` +
          `<line x1="${f(wR.x)}" y1="0" x2="${f(wR.x)}" y2="${f(ringY)}" stroke="#64748b" stroke-width="2.5"/>` +
          `<circle cx="${f(wL.x)}" cy="${f(ringY)}" r="8" fill="none" stroke="#cbd5e1" stroke-width="3"/>` +
          `<circle cx="${f(wR.x)}" cy="${f(ringY)}" r="8" fill="none" stroke="#cbd5e1" stroke-width="3"/>`;
      } else {
        const barY = (wL.y + wR.y) / 2;
        propSvg =
          `<rect x="${f(wL.x - 4)}" y="${f(barY)}" width="8" height="${f(G - barY)}" fill="#334155"/>` +
          `<rect x="${f(wR.x - 4)}" y="${f(barY)}" width="8" height="${f(G - barY)}" fill="#334155"/>` +
          `<circle cx="${f(wL.x)}" cy="${f(barY)}" r="5" fill="#94a3b8"/>` +
          `<circle cx="${f(wR.x)}" cy="${f(barY)}" r="5" fill="#94a3b8"/>`;
      }
    } else if (model === 'row') {
      const barY = (wL.y + wR.y) / 2;
      propSvg =
        `<path d="M136 ${f(barY)}H264" stroke="#64748b" stroke-width="4.5" stroke-linecap="round"/>` +
        `<rect x="132" y="${f(barY)}" width="8" height="${f(G - barY)}" fill="#334155"/>` +
        `<rect x="260" y="${f(barY)}" width="8" height="${f(G - barY)}" fill="#334155"/>`;
    } else if (model === 'bulgarian' || (model === 'pike' && params?.feetHeight)) {
      propSvg = `<rect x="155" y="${G - 46}" width="90" height="46" rx="3" fill="#334155"/>`;
    } else if (model === 'handstand' && params?.isWall) {
      propSvg = `<rect x="145" y="0" width="110" height="${G}" fill="#1e293b" fill-opacity="0.45"/>`;
    } else if (model === 'lsit_skill') {
      const py = (wL.y + wR.y) / 2;
      propSvg =
        `<rect x="${f(wL.x - 4)}" y="${f(py)}" width="7" height="${f(G - py)}" fill="#334155"/>` +
        `<rect x="${f(wR.x - 3)}" y="${f(py)}" width="7" height="${f(G - py)}" fill="#334155"/>`;
    }
  }

  const sMid = V((sL.x + sR.x) / 2, (sL.y + sR.y) / 2);
  const hMid = V((hL.x + hR.x) / 2, (hL.y + hR.y) / 2);
  const sk = `url(#sk${safeId})`;
  const sf = `url(#sf${safeId})`;
  const sh = `url(#sh${safeId})`;

  const hl = (h: { d: string; opacity: number }) =>
    h.d ? `<path d="${h.d}" fill="#ffe4d0" fill-opacity="${h.opacity}"/>` : '';

  // Caminhos dos segmentos L e R
  const legPath = (H: Vec2, K: Vec2, A: Vec2, fill: string, facing: Vec2) =>
    `<path d="${buildTaperedLimbPath(H, K, 21.5, 15)}" fill="${fill}"/>` +
    hl(buildTopHighlightPath(H, K, 21.5, 15)) +
    `<path d="${buildCalfPath(K, A, facing, 0.94)}" fill="${fill}"/>` +
    hl(buildTopHighlightPath(K, A, 15, 9));

  const armPath = (S: Vec2, E: Vec2, W: Vec2, fill: string, mode: 'open' | 'grip' | 'floor') =>
    `<path d="${buildTaperedLimbPath(S, E, 13.5, 10.5)}" fill="${fill}"/>` +
    hl(buildTopHighlightPath(S, E, 13.5, 10.5)) +
    `<path d="${buildTaperedLimbPath(E, W, 10.5, 7.6)}" fill="${fill}"/>` +
    hl(buildTopHighlightPath(E, W, 10.5, 7.6)) +
    buildHandSvg(E, W, fill, mode, { x: 0, y: 1 }, 0.96);

  const torsoD = buildCoronalTorsoPath(sL, sR, hL, hR);
  const neckD = buildTaperedLimbPath(sMid, hd, 12, 10);
  const facingLeg = { x: camera === 'front' ? 0 : 1, y: 0.2 };

  // Zonas musculares anatômicas bilaterais clicáveis (Modo Muscular = verde principal / azul secundário / neutro)
  const renderCoronalMuscles = (): string => {
    if (visualMode !== 'muscular') return '';

    const activeMap = new Map<MuscleGroup, 'p' | 's'>();
    secondaryMuscles.forEach(m => activeMap.set(m, 's'));
    primaryMuscles.forEach(m => activeMap.set(m, 'p'));

    const allGroups: MuscleGroup[] =
      camera === 'front'
        ? ['peito', 'ombros', 'biceps', 'antebraco', 'abdomen', 'quadriceps', 'panturrilhas']
        : ['costas', 'ombros', 'triceps', 'antebraco', 'lombar', 'gluteos', 'posteriores', 'panturrilhas'];

    const ptBody = (sx: number, dyT: number): Vec2 => {
      const mx = lerp(sMid.x, hMid.x, dyT);
      const my = lerp(sMid.y, hMid.y, dyT);
      const dxS = sR.x - sL.x;
      const dyS = sR.y - sL.y;
      return V(mx + dxS * sx, my + dyS * sx);
    };

    const drawMuscleGlow = (m: MuscleGroup, shapes: string): string => {
      const role = activeMap.get(m);
      const isSelected = selectedMuscle === m;
      if (!role && !isSelected) {
        if (!interactiveMuscles) return '';
        // Área clicável invisível para permitir inspeção de qualquer músculo no modo Muscular
        return `<g data-muscle="${m}" style="cursor:pointer" opacity="0.01">${shapes}</g>`;
      }
      const grad = role === 'p' ? `url(#mp${safeId})` : role === 's' ? `url(#ms${safeId})` : `url(#mp${safeId})`;
      const op = role === 'p' ? (0.58 + 0.36 * u).toFixed(2) : role === 's' ? (0.48 + 0.32 * u).toFixed(2) : '0.45';
      const cursor = interactiveMuscles ? ' style="cursor:pointer"' : '';
      const ring = isSelected ? ' stroke="#f8fafc" stroke-width="1.6" stroke-opacity="0.85"' : '';
      return `<g data-muscle="${m}"${cursor} fill="${grad}" fill-opacity="${op}"${ring}>${shapes}</g>`;
    };

    const e = (pt: Vec2, rx: number, ry: number, segFrom?: Vec2, segTo?: Vec2) => {
      const deg = segFrom && segTo ? (Math.atan2(segTo.y - segFrom.y, segTo.x - segFrom.x) * 180) / Math.PI - 90 : 0;
      return `<ellipse cx="${f(pt.x)}" cy="${f(pt.y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(deg)} ${f(pt.x)} ${f(pt.y)})"/>`;
    };

    const segPt = (a: Vec2, b: Vec2, t: number) => V(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
    const parts: string[] = [];

    for (const m of allGroups) {
      if (m === 'peito' && camera === 'front') {
        parts.push(
          drawMuscleGlow(m, e(ptBody(-0.24, 0.25), 9.5, 8.2, sMid, hMid) + e(ptBody(0.24, 0.25), 9.5, 8.2, sMid, hMid))
        );
      } else if (m === 'costas' && camera === 'back') {
        parts.push(
          drawMuscleGlow(
            m,
            e(ptBody(0, 0.12), 11, 7.5, sMid, hMid) +
              e(ptBody(-0.28, 0.34), 9, 14, sMid, hMid) +
              e(ptBody(0.28, 0.34), 9, 14, sMid, hMid)
          )
        );
      } else if (m === 'ombros') {
        parts.push(drawMuscleGlow(m, e(sL, 8, 7.5) + e(sR, 8, 7.5)));
      } else if (m === 'biceps' && camera === 'front') {
        parts.push(
          drawMuscleGlow(m, e(segPt(sL, eL, 0.52), 5.5, 11, sL, eL) + e(segPt(sR, eR, 0.52), 5.5, 11, sR, eR))
        );
      } else if (m === 'triceps' && camera === 'back') {
        parts.push(
          drawMuscleGlow(m, e(segPt(sL, eL, 0.52), 5.5, 11, sL, eL) + e(segPt(sR, eR, 0.52), 5.5, 11, sR, eR))
        );
      } else if (m === 'antebraco') {
        parts.push(
          drawMuscleGlow(m, e(segPt(eL, wL, 0.45), 4.5, 10, eL, wL) + e(segPt(eR, wR, 0.45), 4.5, 10, eR, wR))
        );
      } else if (m === 'abdomen' && camera === 'front') {
        parts.push(
          drawMuscleGlow(
            m,
            e(ptBody(0, 0.65), 8.5, 15, sMid, hMid) +
              e(ptBody(-0.25, 0.68), 4.5, 11, sMid, hMid) +
              e(ptBody(0.25, 0.68), 4.5, 11, sMid, hMid)
          )
        );
      } else if (m === 'lombar' && camera === 'back') {
        parts.push(drawMuscleGlow(m, e(ptBody(0, 0.78), 9, 11, sMid, hMid)));
      } else if (m === 'gluteos' && camera === 'back') {
        parts.push(drawMuscleGlow(m, e(hL, 9.5, 10) + e(hR, 9.5, 10)));
      } else if (m === 'quadriceps' && camera === 'front') {
        parts.push(
          drawMuscleGlow(m, e(segPt(hL, kL, 0.55), 8, 15, hL, kL) + e(segPt(hR, kR, 0.55), 8, 15, hR, kR))
        );
      } else if (m === 'posteriores' && camera === 'back') {
        parts.push(
          drawMuscleGlow(m, e(segPt(hL, kL, 0.55), 7.8, 14, hL, kL) + e(segPt(hR, kR, 0.55), 7.8, 14, hR, kR))
        );
      } else if (m === 'panturrilhas') {
        parts.push(
          drawMuscleGlow(m, e(segPt(kL, aL, 0.4), 6.2, 12, kL, aL) + e(segPt(kR, aR, 0.4), 6.2, 12, kR, aR))
        );
      }
    }

    return parts.join('');
  };

  // Sombra dinâmica no chão
  const allX = [sL.x, sR.x, wL.x, wR.x, kL.x, kR.x, aL.x, aR.x];
  const minX = Math.min(...allX);
  const maxX = Math.max(...allX);
  const shadowCx = clamp((minX + maxX) / 2, 70, 330);
  const shadowRx = clamp((maxX - minX) * 0.58 + 18, 46, 130);
  const maxY = Math.max(aL.y, aR.y, wL.y, wR.y, kL.y, kR.y);
  const elevation = Math.max(0, G - maxY);
  const shadowOp = Math.max(0.18, 0.44 - elevation * 0.0022);

  const headSvg = buildCoronalHeadSvg(
    sMid,
    hd,
    camera,
    {
      skinFill: sk,
      skinHighlight: '#ffe4d0',
      hairFill: '#1e293b',
      eyeFill: '#0f172a',
      earStroke: '#9a6044',
    },
    1.04
  );

  const shortsSvg = buildCoronalShortsSvg(
    sMid,
    hL,
    hR,
    kL,
    kR,
    { fabric: sh, waistband: '#334155', highlight: '#64748b' }
  );

  const sneakersSvg = isHorizontal || isInverted
    ? buildSneakerWithSoleSvg(kL, aL, tL, { upper: '#cbd5e1', sole: '#64748b', accent: '#38bdf8' }, 0.94) +
      buildSneakerWithSoleSvg(kR, aR, tR, { upper: '#e2e8f0', sole: '#94a3b8', accent: '#38bdf8' }, 0.96)
    : buildCoronalSneakerSvg(aL, tL, { upper: '#e2e8f0', sole: '#94a3b8', accent: '#38bdf8' }, 0.98) +
      buildCoronalSneakerSvg(aR, tR, { upper: '#e2e8f0', sole: '#94a3b8', accent: '#38bdf8' }, 0.98);

  const armsBlock =
    armPath(sL, eL, wL, isHorizontal ? sf : sk, handMode.left) +
    armPath(sR, eR, wR, sk, handMode.right);

  const legsBlock =
    legPath(hL, kL, aL, isHorizontal ? sf : sk, facingLeg) +
    legPath(hR, kR, aR, sk, facingLeg);

  const svg =
    `<defs>` +
    `<linearGradient id="sk${safeId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="300"><stop offset="0" stop-color="#f5cbb0"/><stop offset="1" stop-color="#c98867"/></linearGradient>` +
    `<linearGradient id="sf${safeId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="300"><stop offset="0" stop-color="#b88062"/><stop offset="1" stop-color="#784934"/></linearGradient>` +
    `<linearGradient id="sh${safeId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="300"><stop offset="0" stop-color="#1e293b"/><stop offset="1" stop-color="#0f172a"/></linearGradient>` +
    `<linearGradient id="bg${safeId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1b33"/><stop offset="1" stop-color="#050b18"/></linearGradient>` +
    `<radialGradient id="mp${safeId}" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#34d399" stop-opacity="0.92"/><stop offset="55%" stop-color="#10b981" stop-opacity="0.46"/><stop offset="100%" stop-color="#10b981" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="ms${safeId}" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.88"/><stop offset="55%" stop-color="#0ea5e9" stop-opacity="0.42"/><stop offset="100%" stop-color="#0ea5e9" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect width="400" height="300" fill="url(#bg${safeId})"/>` +
    `<rect y="${G}" width="400" height="${300 - G}" fill="#0a1222"/>` +
    `<path d="M0 ${G}H400" stroke="#1f3b5c"/>` +
    `<ellipse cx="${f(shadowCx)}" cy="${G + 4}" rx="${f(shadowRx)}" ry="6.5" fill="#000" fill-opacity="${f(shadowOp)}"/>` +
    propSvg +
    (!armsInFront ? armsBlock : '') +
    (!legsInFront ? legsBlock + sneakersSvg : '') +
    `<path d="${neckD}" fill="${sk}"/>` +
    `<path d="${torsoD}" fill="${sk}"/>` +
    (legsInFront ? legsBlock : '') +
    (armsInFront ? armsBlock : '') +
    shortsSvg +
    renderCoronalMuscles() +
    (legsInFront ? sneakersSvg : '') +
    headSvg;

  return {
    guideJoints: {
      S: sR,
      E: eR,
      W: wR,
      H: hR,
      K: kR,
      A: aR,
      T: tR,
      hd,
    },
    svg,
  };
}
