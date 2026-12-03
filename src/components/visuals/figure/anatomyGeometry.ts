/**
 * Geometria Anatômica Estilizada Compartilhada — CalisteFlow
 * Gera silhuetas cônicas, panturrilha com volume, tronco em V (peito -> cintura -> quadril),
 * faixas de luz superior, cabeça com perfil orientado, mãos e tênis com solado.
 */

export interface Vec2 {
  x: number;
  y: number;
}

const f = (n: number): string => n.toFixed(1);

const norm = (dx: number, dy: number): Vec2 => {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};

/**
 * Escolhe a flag `sweep` (0 ou 1) para que o arco SVG seja convexo na direção `outward`.
 * Em coordenadas SVG (+x direita, +y baixo), sweep=0 abaula para (-dy, dx).
 */
const arcSweep = (from: Vec2, to: Vec2, outward: Vec2): 0 | 1 => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return -dy * outward.x + dx * outward.y >= 0 ? 0 : 1;
};

/**
 * Escolhe o vetor normal que aponta mais para cima (y menor = luz vinda de cima).
 */
export const getTopNormal = (a: Vec2, b: Vec2): { nx: number; ny: number; strength: number } => {
  const u = norm(b.x - a.x, b.y - a.y);
  const n1 = { x: -u.y, y: u.x };
  const n2 = { x: u.y, y: -u.x };
  const chosen = n1.y <= n2.y ? n1 : n2;
  const strength = Math.max(0.28, Math.min(1, -chosen.y * 0.9 + 0.25));
  return { nx: chosen.x, ny: chosen.y, strength };
};

/**
 * Segmento cônico com pontas arredondadas (braço, antebraço, coxa).
 */
export const buildTaperedLimbPath = (
  a: Vec2,
  b: Vec2,
  wStart: number,
  wEnd: number
): string => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) {
    const r = wStart / 2;
    return `M${f(a.x - r)} ${f(a.y)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 -${f(r * 2)} 0Z`;
  }
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const r1 = wStart / 2;
  const r2 = wEnd / 2;

  const p1a = { x: a.x + nx * r1, y: a.y + ny * r1 };
  const p2a = { x: b.x + nx * r2, y: b.y + ny * r2 };
  const p2b = { x: b.x - nx * r2, y: b.y - ny * r2 };
  const p1b = { x: a.x - nx * r1, y: a.y - ny * r1 };

  const sweepB = arcSweep(p2a, p2b, { x: ux, y: uy });
  const sweepA = arcSweep(p1b, p1a, { x: -ux, y: -uy });

  return (
    `M${f(p1a.x)} ${f(p1a.y)}` +
    `L${f(p2a.x)} ${f(p2a.y)}` +
    `A${f(r2)} ${f(r2)} 0 0 ${sweepB} ${f(p2b.x)} ${f(p2b.y)}` +
    `L${f(p1b.x)} ${f(p1b.y)}` +
    `A${f(r1)} ${f(r1)} 0 0 ${sweepA} ${f(p1a.x)} ${f(p1a.y)}Z`
  );
};

/**
 * Canela anatômica com volume muscular na panturrilha (~32% abaixo do joelho) e tornozelo fino.
 */
export const buildCalfPath = (
  knee: Vec2,
  ankle: Vec2,
  facingDir: Vec2 = { x: 1, y: 0 },
  scale: number = 1
): string => {
  const dx = ankle.x - knee.x;
  const dy = ankle.y - knee.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return buildTaperedLimbPath(knee, ankle, 15 * scale, 9 * scale);

  const ux = dx / len;
  const uy = dy / len;
  const nA = { x: -uy, y: ux };
  const nB = { x: uy, y: -ux };
  const fNorm = norm(facingDir.x, facingDir.y);
  const frontDotA = nA.x * fNorm.x + nA.y * fNorm.y;
  const front = frontDotA >= 0 ? nA : nB;

  const rKnee = 7.6 * scale;
  const rShinMid = 7.2 * scale;
  const rCalfBulge = 11.2 * scale;
  const rAnkle = 4.6 * scale;

  const pKneeFront = { x: knee.x + front.x * rKnee, y: knee.y + front.y * rKnee };
  const pKneeBack = { x: knee.x - front.x * rKnee, y: knee.y - front.y * rKnee };
  const pAnkleFront = { x: ankle.x + front.x * rAnkle, y: ankle.y + front.y * rAnkle };
  const pAnkleBack = { x: ankle.x - front.x * rAnkle, y: ankle.y - front.y * rAnkle };

  const cFront = {
    x: knee.x + dx * 0.42 + front.x * rShinMid,
    y: knee.y + dy * 0.42 + front.y * rShinMid,
  };
  const cCalf = {
    x: knee.x + dx * 0.34 - front.x * rCalfBulge,
    y: knee.y + dy * 0.34 - front.y * rCalfBulge,
  };
  const cAchilles = {
    x: knee.x + dx * 0.72 - front.x * (rAnkle * 1.15),
    y: knee.y + dy * 0.72 - front.y * (rAnkle * 1.15),
  };

  const sweepAnkle = arcSweep(pAnkleFront, pAnkleBack, { x: ux, y: uy });
  const sweepKnee = arcSweep(pKneeBack, pKneeFront, { x: -ux, y: -uy });

  return (
    `M${f(pKneeFront.x)} ${f(pKneeFront.y)}` +
    `Q${f(cFront.x)} ${f(cFront.y)} ${f(pAnkleFront.x)} ${f(pAnkleFront.y)}` +
    `A${f(rAnkle)} ${f(rAnkle)} 0 0 ${sweepAnkle} ${f(pAnkleBack.x)} ${f(pAnkleBack.y)}` +
    `Q${f(cAchilles.x)} ${f(cAchilles.y)} ${f(cCalf.x)} ${f(cCalf.y)}` +
    `Q${f(knee.x + dx * 0.14 - front.x * (rKnee * 1.2))} ${f(knee.y + dy * 0.14 - front.y * (rKnee * 1.2))} ${f(pKneeBack.x)} ${f(pKneeBack.y)}` +
    `A${f(rKnee)} ${f(rKnee)} 0 0 ${sweepKnee} ${f(pKneeFront.x)} ${f(pKneeFront.y)}Z`
  );
};

/**
 * Tronco atlético: mais largo no peito/ombros, afunilado na cintura (~68%) e estruturado no quadril.
 */
export const buildAthleticTorsoPath = (
  shoulder: Vec2,
  hip: Vec2,
  chestWidth: number = 33,
  waistWidth: number = 22.5,
  hipWidth: number = 25.5
): string => {
  const dx = hip.x - shoulder.x;
  const dy = hip.y - shoulder.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return buildTaperedLimbPath(shoulder, hip, chestWidth, hipWidth);

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const rS = chestWidth / 2;
  const rW = waistWidth / 2;
  const rH = hipWidth / 2;

  const s1 = { x: shoulder.x + nx * rS, y: shoulder.y + ny * rS };
  const s2 = { x: shoulder.x - nx * rS, y: shoulder.y - ny * rS };
  const h1 = { x: hip.x + nx * rH, y: hip.y + ny * rH };
  const h2 = { x: hip.x - nx * rH, y: hip.y - ny * rH };

  const chestPt1 = {
    x: shoulder.x + dx * 0.16 + nx * (rS * 1.04),
    y: shoulder.y + dy * 0.16 + ny * (rS * 1.04),
  };
  const chestPt2 = {
    x: shoulder.x + dx * 0.16 - nx * (rS * 1.04),
    y: shoulder.y + dy * 0.16 - ny * (rS * 1.04),
  };
  const waistPt1 = {
    x: shoulder.x + dx * 0.68 + nx * rW,
    y: shoulder.y + dy * 0.68 + ny * rW,
  };
  const waistPt2 = {
    x: shoulder.x + dx * 0.68 - nx * rW,
    y: shoulder.y + dy * 0.68 - ny * rW,
  };

  const sweepH = arcSweep(h1, h2, { x: ux, y: uy });
  const sweepS = arcSweep(s2, s1, { x: -ux, y: -uy });

  return (
    `M${f(s1.x)} ${f(s1.y)}` +
    `C${f(chestPt1.x)} ${f(chestPt1.y)} ${f(waistPt1.x)} ${f(waistPt1.y)} ${f(h1.x)} ${f(h1.y)}` +
    `A${f(rH)} ${f(rH)} 0 0 ${sweepH} ${f(h2.x)} ${f(h2.y)}` +
    `C${f(waistPt2.x)} ${f(waistPt2.y)} ${f(chestPt2.x)} ${f(chestPt2.y)} ${f(s2.x)} ${f(s2.y)}` +
    `A${f(rS)} ${f(rS)} 0 0 ${sweepS} ${f(s1.x)} ${f(s1.y)}Z`
  );
};

/**
 * Faixa mais clara na face superior do membro para sugerir luz vinda de cima.
 */
export const buildTopHighlightPath = (
  a: Vec2,
  b: Vec2,
  wStart: number,
  wEnd: number
): { d: string; opacity: number } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) return { d: '', opacity: 0 };

  const { nx, ny, strength } = getTopNormal(a, b);
  const ux = dx / len;
  const uy = dy / len;
  const trim = Math.min(len * 0.14, 5);
  const p1 = { x: a.x + ux * trim + nx * (wStart * 0.34), y: a.y + uy * trim + ny * (wStart * 0.34) };
  const p2 = { x: b.x - ux * trim + nx * (wEnd * 0.34), y: b.y - uy * trim + ny * (wEnd * 0.34) };
  const rimW = Math.max(1.8, (wStart + wEnd) * 0.11);

  return {
    d: buildTaperedLimbPath(p1, p2, rimW * 1.15, rimW * 0.85),
    opacity: Number((0.42 * strength).toFixed(2)),
  };
};

export interface ProfileHeadGeometry {
  headPath: string;
  hairPath: string;
  longHairPath: string;
  bunCenter: Vec2;
  ear: { cx: number; cy: number; r: number };
  eye: { cx: number; cy: number; r: number };
  brow: { x1: number; y1: number; x2: number; y2: number };
  topHighlight: { cx: number; cy: number; rx: number; ry: number };
}

export const getProfileHeadGeometry = (
  shoulder: Vec2,
  head: Vec2,
  facing: Vec2,
  scale: number = 1
): ProfileHeadGeometry => {
  const fwd = norm(facing.x, facing.y);
  const neckDir = norm(head.x - shoulder.x, head.y - shoulder.y);
  const perpA = { x: -fwd.y, y: fwd.x };
  const perpB = { x: fwd.y, y: -fwd.x };
  const top =
    perpA.x * neckDir.x + perpA.y * neckDir.y >= perpB.x * neckDir.x + perpB.y * neckDir.y
      ? perpA
      : perpB;

  const pt = (fx: number, ty: number): Vec2 => ({
    x: head.x + (fwd.x * fx + top.x * ty) * scale,
    y: head.y + (fwd.y * fx + top.y * ty) * scale,
  });

  const crown = pt(-1.5, 11.8);
  const backCrown = pt(-10.5, 8.5);
  const backSkull = pt(-11.8, -1.5);
  const nape = pt(-6.8, -10.5);
  const jawBack = pt(0.5, -10.2);
  const chin = pt(7.8, -9.2);
  const mouth = pt(8.4, -4.8);
  const noseTip = pt(12.2, -1.6);
  const noseBridge = pt(9.2, 2.5);
  const forehead = pt(7.6, 8.8);

  const headPath =
    `M${f(crown.x)} ${f(crown.y)}` +
    `Q${f(backCrown.x)} ${f(backCrown.y)} ${f(backSkull.x)} ${f(backSkull.y)}` +
    `Q${f(nape.x)} ${f(nape.y)} ${f(jawBack.x)} ${f(jawBack.y)}` +
    `Q${f(chin.x * 0.5 + jawBack.x * 0.5)} ${f(chin.y * 0.5 + jawBack.y * 0.5)} ${f(chin.x)} ${f(chin.y)}` +
    `L${f(mouth.x)} ${f(mouth.y)}` +
    `L${f(noseTip.x)} ${f(noseTip.y)}` +
    `L${f(noseBridge.x)} ${f(noseBridge.y)}` +
    `Q${f(forehead.x)} ${f(forehead.y)} ${f(crown.x)} ${f(crown.y)}Z`;

  const hFront = pt(7.2, 8.4);
  const hTop = pt(-1.0, 14.0);
  const hBack = pt(-13.2, 8.0);
  const hNape = pt(-9.5, -8.5);
  const hTemple = pt(-3.5, 1.5);
  const hairPath =
    `M${f(hFront.x)} ${f(hFront.y)}` +
    `Q${f(hTop.x)} ${f(hTop.y)} ${f(hBack.x)} ${f(hBack.y)}` +
    `Q${f(pt(-13.5, -2.5).x)} ${f(pt(-13.5, -2.5).y)} ${f(hNape.x)} ${f(hNape.y)}` +
    `Q${f(pt(-6.8, -5.0).x)} ${f(pt(-6.8, -5.0).y)} ${f(hTemple.x)} ${f(hTemple.y)}` +
    `Q${f(pt(2.5, 7.2).x)} ${f(pt(2.5, 7.2).y)} ${f(hFront.x)} ${f(hFront.y)}Z`;

  const longHairPath =
    `M${f(pt(-9.5, 1.5).x)} ${f(pt(-9.5, 1.5).y)}` +
    `Q${f(pt(-18, -6).x)} ${f(pt(-18, -6).y)} ${f(pt(-11, -21).x)} ${f(pt(-11, -21).y)}` +
    `L${f(pt(-5, -11).x)} ${f(pt(-5, -11).y)}Z`;

  const earPt = pt(-2.2, -1.6);
  const eyePt = pt(5.8, 1.8);
  const browPt = pt(6.2, 4.2);
  const topHighlightPt = pt(0.5, 10.6);

  return {
    headPath,
    hairPath,
    longHairPath,
    bunCenter: pt(-13.5, 3.0),
    ear: { cx: earPt.x, cy: earPt.y, r: 2.4 * scale },
    eye: { cx: eyePt.x, cy: eyePt.y, r: 1.15 * scale },
    brow: {
      x1: browPt.x - fwd.x * 1.4,
      y1: browPt.y - fwd.y * 1.4,
      x2: browPt.x + fwd.x * 1.4,
      y2: browPt.y + fwd.y * 1.4,
    },
    topHighlight: { cx: topHighlightPt.x, cy: topHighlightPt.y, rx: 4.8 * scale, ry: 1.8 * scale },
  };
};

export const buildProfileHeadSvg = (
  shoulder: Vec2,
  head: Vec2,
  facing: Vec2,
  colors: {
    skinFill: string;
    skinHighlight: string;
    hairFill: string;
    eyeFill: string;
    earStroke: string;
  },
  scale: number = 1
): string => {
  const g = getProfileHeadGeometry(shoulder, head, facing, scale);
  return (
    `<path d="${g.headPath}" fill="${colors.skinFill}"/>` +
    `<ellipse cx="${f(g.topHighlight.cx)}" cy="${f(g.topHighlight.cy)}" rx="${f(g.topHighlight.rx)}" ry="${f(g.topHighlight.ry)}" fill="${colors.skinHighlight}" fill-opacity="0.28"/>` +
    `<path d="${g.hairPath}" fill="${colors.hairFill}"/>` +
    `<circle cx="${f(g.ear.cx)}" cy="${f(g.ear.cy)}" r="${f(g.ear.r)}" fill="${colors.skinFill}" stroke="${colors.earStroke}" stroke-width="0.9"/>` +
    `<circle cx="${f(g.eye.cx)}" cy="${f(g.eye.cy)}" r="${f(g.eye.r)}" fill="${colors.eyeFill}"/>` +
    `<line x1="${f(g.brow.x1)}" y1="${f(g.brow.y1)}" x2="${f(g.brow.x2)}" y2="${f(g.brow.y2)}" stroke="${colors.hairFill}" stroke-width="1.2" stroke-linecap="round"/>`
  );
};

export interface HandGeometry {
  mode: 'open' | 'grip' | 'floor';
  palmPath?: string;
  thumb?: { cx: number; cy: number; r: number };
  knuckle?: { cx: number; cy: number; r: number };
}

export const getHandGeometry = (
  elbow: Vec2,
  wrist: Vec2,
  gripMode: 'open' | 'grip' | 'floor' = 'open',
  facingDir: Vec2 = { x: 1, y: 0 },
  scale: number = 1
): HandGeometry => {
  const dir = norm(wrist.x - elbow.x, wrist.y - elbow.y);
  if (gripMode === 'grip') {
    const knuckle = { x: wrist.x + dir.x * 3.5 * scale, y: wrist.y + dir.y * 3.5 * scale };
    return {
      mode: 'grip',
      knuckle: { cx: knuckle.x, cy: knuckle.y, r: 5.0 * scale },
      thumb: {
        cx: knuckle.x - dir.y * 2 * scale,
        cy: knuckle.y + dir.x * 2 * scale,
        r: 2.0 * scale,
      },
    };
  }
  if (gripMode === 'floor') {
    if (Math.abs(dir.x) > Math.abs(dir.y) * 1.15) {
      const palmStart = { x: wrist.x, y: wrist.y + 1.5 * scale };
      const fingerTip = {
        x: wrist.x + (dir.x >= 0 ? 1 : -1) * 1.5 * scale,
        y: wrist.y - 9.5 * scale,
      };
      return { mode: 'floor', palmPath: buildTaperedLimbPath(palmStart, fingerTip, 6.0 * scale, 3.6 * scale) };
    }
    const sign = facingDir.x >= 0 ? 1 : -1;
    const heel = { x: wrist.x - sign * 2 * scale, y: wrist.y };
    const fingers = { x: wrist.x + sign * 9.5 * scale, y: wrist.y + 1.2 * scale };
    return { mode: 'floor', palmPath: buildTaperedLimbPath(heel, fingers, 6.2 * scale, 3.8 * scale) };
  }

  const palmTip = { x: wrist.x + dir.x * 8.5 * scale, y: wrist.y + dir.y * 8.5 * scale };
  const n = { x: -dir.y, y: dir.x };
  return {
    mode: 'open',
    palmPath: buildTaperedLimbPath(wrist, palmTip, 6.4 * scale, 4.0 * scale),
    thumb: {
      cx: wrist.x + dir.x * 4.2 * scale + n.x * 3.6 * scale,
      cy: wrist.y + dir.y * 4.2 * scale + n.y * 3.6 * scale,
      r: 2.0 * scale,
    },
  };
};

export const buildHandSvg = (
  elbow: Vec2,
  wrist: Vec2,
  skinFill: string,
  gripMode: 'open' | 'grip' | 'floor' = 'open',
  facingDir: Vec2 = { x: 1, y: 0 },
  scale: number = 1
): string => {
  const g = getHandGeometry(elbow, wrist, gripMode, facingDir, scale);
  if (g.mode === 'grip' && g.knuckle && g.thumb) {
    return (
      `<circle cx="${f(g.knuckle.cx)}" cy="${f(g.knuckle.cy)}" r="${f(g.knuckle.r)}" fill="${skinFill}"/>` +
      `<circle cx="${f(g.thumb.cx)}" cy="${f(g.thumb.cy)}" r="${f(g.thumb.r)}" fill="${skinFill}" stroke="rgba(15,23,42,0.35)" stroke-width="0.8"/>`
    );
  }
  return (
    (g.palmPath ? `<path d="${g.palmPath}" fill="${skinFill}"/>` : '') +
    (g.thumb ? `<circle cx="${f(g.thumb.cx)}" cy="${f(g.thumb.cy)}" r="${f(g.thumb.r)}" fill="${skinFill}"/>` : '')
  );
};

export interface SneakerGeometry {
  upperPath: string;
  solePath: string;
  stripe: { x1: number; y1: number; x2: number; y2: number };
}

export const getSneakerGeometry = (
  knee: Vec2,
  ankle: Vec2,
  toe: Vec2,
  scale: number = 1
): SneakerGeometry => {
  const dx = toe.x - ankle.x;
  const dy = toe.y - ankle.y;
  const len = Math.max(8, Math.hypot(dx, dy));
  const fx = dx / len;
  const fy = dy / len;

  const shinDir = norm(ankle.x - knee.x, ankle.y - knee.y);
  const pA = { x: -fy, y: fx };
  const pB = { x: fy, y: -fx };
  const soleDown =
    pA.x * shinDir.x + pA.y * shinDir.y >= pB.x * shinDir.x + pB.y * shinDir.y ? pA : pB;

  const pt = (along: number, down: number): Vec2 => ({
    x: ankle.x + fx * along + soleDown.x * down,
    y: ankle.y + fy * along + soleDown.y * down,
  });

  const heelTop = pt(-4.5 * scale, -5.2 * scale);
  const collarFront = pt(3.2 * scale, -5.8 * scale);
  const toeTop = pt(len + 2.5 * scale, -1.8 * scale);
  const toeSoleTop = pt(len + 3.5 * scale, 2.2 * scale);
  const heelSoleTop = pt(-5.0 * scale, 2.4 * scale);

  const upperPath =
    `M${f(heelTop.x)} ${f(heelTop.y)}` +
    `L${f(collarFront.x)} ${f(collarFront.y)}` +
    `Q${f(pt(len * 0.65, -4.4 * scale).x)} ${f(pt(len * 0.65, -4.4 * scale).y)} ${f(toeTop.x)} ${f(toeTop.y)}` +
    `Q${f(pt(len + 4.8 * scale, 0.2 * scale).x)} ${f(pt(len + 4.8 * scale, 0.2 * scale).y)} ${f(toeSoleTop.x)} ${f(toeSoleTop.y)}` +
    `L${f(heelSoleTop.x)} ${f(heelSoleTop.y)}` +
    `Q${f(pt(-6.0 * scale, -1.5 * scale).x)} ${f(pt(-6.0 * scale, -1.5 * scale).y)} ${f(heelTop.x)} ${f(heelTop.y)}Z`;

  const heelSoleBot = pt(-5.2 * scale, 5.2 * scale);
  const toeSoleBot = pt(len + 3.8 * scale, 4.8 * scale);
  const solePath =
    `M${f(heelSoleTop.x)} ${f(heelSoleTop.y)}` +
    `L${f(toeSoleTop.x)} ${f(toeSoleTop.y)}` +
    `L${f(toeSoleBot.x)} ${f(toeSoleBot.y)}` +
    `L${f(heelSoleBot.x)} ${f(heelSoleBot.y)}Z`;

  const stripeA = pt(2.5 * scale, -1.8 * scale);
  const stripeB = pt(len * 0.62, 0.8 * scale);

  return {
    upperPath,
    solePath,
    stripe: { x1: stripeA.x, y1: stripeA.y, x2: stripeB.x, y2: stripeB.y },
  };
};

export const buildSneakerWithSoleSvg = (
  knee: Vec2,
  ankle: Vec2,
  toe: Vec2,
  colors: { upper: string; sole: string; accent: string },
  scale: number = 1
): string => {
  const g = getSneakerGeometry(knee, ankle, toe, scale);
  return (
    `<path d="${g.upperPath}" fill="${colors.upper}"/>` +
    `<path d="${g.solePath}" fill="${colors.sole}"/>` +
    `<line x1="${f(g.stripe.x1)}" y1="${f(g.stripe.y1)}" x2="${f(g.stripe.x2)}" y2="${f(g.stripe.y2)}" stroke="${colors.accent}" stroke-width="1.3" stroke-linecap="round"/>`
  );
};

export interface ShortsGeometry {
  bodyPath: string;
  waistLine: { x1: number; y1: number; x2: number; y2: number };
  highlightLine: { x1: number; y1: number; x2: number; y2: number; opacity: number };
}

export const getShortsGeometry = (
  shoulder: Vec2,
  hip: Vec2,
  knee: Vec2,
  hipWidth: number = 27.5,
  thighWidth: number = 25
): ShortsGeometry => {
  const torsoDir = norm(hip.x - shoulder.x, hip.y - shoulder.y);
  const legMid = {
    x: hip.x + (knee.x - hip.x) * 0.52,
    y: hip.y + (knee.y - hip.y) * 0.52,
  };
  const waistCenter = {
    x: hip.x - torsoDir.x * 9,
    y: hip.y - torsoDir.y * 9,
  };

  const tN = { x: -torsoDir.y, y: torsoDir.x };
  const rW = hipWidth / 2;
  const rL = thighWidth / 2;

  const w1 = { x: waistCenter.x + tN.x * rW, y: waistCenter.y + tN.y * rW };
  const w2 = { x: waistCenter.x - tN.x * rW, y: waistCenter.y - tN.y * rW };

  const bodyPath =
    buildTaperedLimbPath(waistCenter, hip, hipWidth, hipWidth * 0.96) +
    buildTaperedLimbPath(hip, legMid, hipWidth * 0.96, thighWidth);

  const topNorm = getTopNormal(hip, legMid);
  const hlA = { x: waistCenter.x + topNorm.nx * (rW * 0.72), y: waistCenter.y + topNorm.ny * (rW * 0.72) };
  const hlB = { x: legMid.x + topNorm.nx * (rL * 0.72), y: legMid.y + topNorm.ny * (rL * 0.72) };

  return {
    bodyPath,
    waistLine: { x1: w1.x, y1: w1.y, x2: w2.x, y2: w2.y },
    highlightLine: {
      x1: hlA.x,
      y1: hlA.y,
      x2: hlB.x,
      y2: hlB.y,
      opacity: Number((0.35 * topNorm.strength).toFixed(2)),
    },
  };
};

export const buildShortsSvg = (
  shoulder: Vec2,
  hip: Vec2,
  knee: Vec2,
  colors: { fabric: string; waistband: string; highlight: string },
  hipWidth: number = 27.5,
  thighWidth: number = 25
): string => {
  const g = getShortsGeometry(shoulder, hip, knee, hipWidth, thighWidth);
  return (
    `<path d="${g.bodyPath}" fill="${colors.fabric}"/>` +
    `<line x1="${f(g.waistLine.x1)}" y1="${f(g.waistLine.y1)}" x2="${f(g.waistLine.x2)}" y2="${f(g.waistLine.y2)}" stroke="${colors.waistband}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<line x1="${f(g.highlightLine.x1)}" y1="${f(g.highlightLine.y1)}" x2="${f(g.highlightLine.x2)}" y2="${f(g.highlightLine.y2)}" stroke="${colors.highlight}" stroke-width="2" stroke-opacity="${g.highlightLine.opacity}" stroke-linecap="round"/>`
  );
};

/**
 * Tronco anatômico coronal (vista frontal ou posterior) ligando ombros L/R e quadris L/R
 * comtrapézio suave, largura de ombro/dorsal, cintura afunilada e pelve estruturada.
 */
export const buildCoronalTorsoPath = (
  sL: Vec2,
  sR: Vec2,
  hL: Vec2,
  hR: Vec2
): string => {
  const sMid = { x: (sL.x + sR.x) / 2, y: (sL.y + sR.y) / 2 };
  const hMid = { x: (hL.x + hR.x) / 2, y: (hL.y + hR.y) / 2 };
  const sSpan = Math.max(24, Math.hypot(sR.x - sL.x, sR.y - sL.y));
  const down = norm(hMid.x - sMid.x, hMid.y - sMid.y);
  const side = norm(sR.x - sL.x, sR.y - sL.y);

  const pt = (mid: Vec2, sx: number, dy: number): Vec2 => ({
    x: mid.x + side.x * sx + down.x * dy,
    y: mid.y + side.y * sx + down.y * dy,
  });

  const tLen = Math.max(26, Math.hypot(hMid.x - sMid.x, hMid.y - sMid.y));
  const rSh = sSpan * 0.56;
  const rChest = sSpan * 0.52;
  const rWaist = sSpan * 0.36;
  const rHip = Math.max(sSpan * 0.44, Math.hypot(hR.x - hL.x, hR.y - hL.y) * 0.54 + 5);

  const topR = pt(sMid, rSh, -3);
  const chestR = pt(sMid, rChest, tLen * 0.25);
  const waistR = pt(sMid, rWaist, tLen * 0.68);
  const hipR = pt(hMid, rHip, 5);

  const hipL = pt(hMid, -rHip, 5);
  const waistL = pt(sMid, -rWaist, tLen * 0.68);
  const chestL = pt(sMid, -rChest, tLen * 0.25);
  const topL = pt(sMid, -rSh, -3);

  const neckBase = pt(sMid, 0, -7);

  return (
    `M${f(topL.x)} ${f(topL.y)}` +
    `Q${f(neckBase.x)} ${f(neckBase.y)} ${f(topR.x)} ${f(topR.y)}` +
    `C${f(chestR.x)} ${f(chestR.y)} ${f(waistR.x)} ${f(waistR.y)} ${f(hipR.x)} ${f(hipR.y)}` +
    `Q${f(hMid.x)} ${f(hMid.y + down.y * 10)} ${f(hipL.x)} ${f(hipL.y)}` +
    `C${f(waistL.x)} ${f(waistL.y)} ${f(chestL.x)} ${f(chestL.y)} ${f(topL.x)} ${f(topL.y)}Z`
  );
};

/**
 * Cabeça coronal (vista frontal com traços calmos e vista posterior com cabelo/orelhas).
 */
export const buildCoronalHeadSvg = (
  shoulderMid: Vec2,
  headCenter: Vec2,
  view: 'front' | 'back',
  colors: { skinFill: string; skinHighlight: string; hairFill: string; eyeFill: string; earStroke: string },
  scale: number = 1
): string => {
  const up = norm(headCenter.x - shoulderMid.x, headCenter.y - shoulderMid.y);
  const right = { x: -up.y, y: up.x };
  const angleDeg = (Math.atan2(right.y, right.x) * 180) / Math.PI;
  const rx = 10.6 * scale;
  const ry = 12.6 * scale;

  const pt = (rxOff: number, upOff: number): Vec2 => ({
    x: headCenter.x + right.x * rxOff * scale + up.x * upOff * scale,
    y: headCenter.y + right.y * rxOff * scale + up.y * upOff * scale,
  });

  const earL = pt(-rx * 0.96, -1.2);
  const earR = pt(rx * 0.96, -1.2);

  if (view === 'back') {
    const napeL = pt(-rx * 0.78, -ry * 0.54);
    const napeR = pt(rx * 0.78, -ry * 0.54);
    const napeDip = pt(0, -ry * 0.68);
    const sideL = pt(-rx * 1.08, ry * 0.08);
    const sideR = pt(rx * 1.08, ry * 0.08);
    const crownTop = pt(0, ry * 1.18);
    return (
      `<circle cx="${f(earL.x)}" cy="${f(earL.y)}" r="${f(2.3 * scale)}" fill="${colors.skinFill}" stroke="${colors.earStroke}" stroke-width="0.8"/>` +
      `<circle cx="${f(earR.x)}" cy="${f(earR.y)}" r="${f(2.3 * scale)}" fill="${colors.skinFill}" stroke="${colors.earStroke}" stroke-width="0.8"/>` +
      `<ellipse cx="${f(headCenter.x)}" cy="${f(headCenter.y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(angleDeg)} ${f(headCenter.x)} ${f(headCenter.y)})" fill="${colors.skinFill}"/>` +
      `<path d="M${f(napeL.x)} ${f(napeL.y)}Q${f(sideL.x)} ${f(sideL.y)} ${f(crownTop.x)} ${f(crownTop.y)}Q${f(sideR.x)} ${f(sideR.y)} ${f(napeR.x)} ${f(napeR.y)}Q${f(napeDip.x)} ${f(napeDip.y)} ${f(napeL.x)} ${f(napeL.y)}Z" fill="${colors.hairFill}"/>` +
      `<ellipse cx="${f(pt(0, ry * 0.66).x)}" cy="${f(pt(0, ry * 0.66).y)}" rx="${f(4.8 * scale)}" ry="${f(1.6 * scale)}" transform="rotate(${f(angleDeg)} ${f(pt(0, ry * 0.66).x)} ${f(pt(0, ry * 0.66).y)})" fill="${colors.skinHighlight}" fill-opacity="0.16"/>`
    );
  }

  const eyeL = pt(-3.8, 0.4);
  const eyeR = pt(3.8, 0.4);
  const hairL = pt(-rx * 0.98, 2.2);
  const hairR = pt(rx * 0.98, 2.2);
  const hairTop = pt(0, ry * 1.18);
  const browL1 = pt(-5.8, 2.8);
  const browL2 = pt(-1.8, 3.0);
  const browR1 = pt(1.8, 3.0);
  const browR2 = pt(5.8, 2.8);

  return (
    `<circle cx="${f(earL.x)}" cy="${f(earL.y)}" r="${f(2.3 * scale)}" fill="${colors.skinFill}" stroke="${colors.earStroke}" stroke-width="0.8"/>` +
    `<circle cx="${f(earR.x)}" cy="${f(earR.y)}" r="${f(2.3 * scale)}" fill="${colors.skinFill}" stroke="${colors.earStroke}" stroke-width="0.8"/>` +
    `<ellipse cx="${f(headCenter.x)}" cy="${f(headCenter.y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(angleDeg)} ${f(headCenter.x)} ${f(headCenter.y)})" fill="${colors.skinFill}"/>` +
    `<ellipse cx="${f(pt(0, ry * 0.72).x)}" cy="${f(pt(0, ry * 0.72).y)}" rx="${f(5 * scale)}" ry="${f(1.8 * scale)}" transform="rotate(${f(angleDeg)} ${f(pt(0, ry * 0.72).x)} ${f(pt(0, ry * 0.72).y)})" fill="${colors.skinHighlight}" fill-opacity="0.28"/>` +
    `<path d="M${f(hairL.x)} ${f(hairL.y)}Q${f(pt(-rx * 1.1, ry * 0.85).x)} ${f(pt(-rx * 1.1, ry * 0.85).y)} ${f(hairTop.x)} ${f(hairTop.y)}Q${f(pt(rx * 1.1, ry * 0.85).x)} ${f(pt(rx * 1.1, ry * 0.85).y)} ${f(hairR.x)} ${f(hairR.y)}Q${f(pt(0, 6.2).x)} ${f(pt(0, 6.2).y)} ${f(hairL.x)} ${f(hairL.y)}Z" fill="${colors.hairFill}"/>` +
    `<circle cx="${f(eyeL.x)}" cy="${f(eyeL.y)}" r="${f(1.1 * scale)}" fill="${colors.eyeFill}"/>` +
    `<circle cx="${f(eyeR.x)}" cy="${f(eyeR.y)}" r="${f(1.1 * scale)}" fill="${colors.eyeFill}"/>` +
    `<line x1="${f(browL1.x)}" y1="${f(browL1.y)}" x2="${f(browL2.x)}" y2="${f(browL2.y)}" stroke="${colors.hairFill}" stroke-width="1.15" stroke-linecap="round"/>` +
    `<line x1="${f(browR1.x)}" y1="${f(browR1.y)}" x2="${f(browR2.x)}" y2="${f(browR2.y)}" stroke="${colors.hairFill}" stroke-width="1.15" stroke-linecap="round"/>`
  );
};

/**
 * Shorts atlético bilateral para vista frontal ou posterior.
 */
export const buildCoronalShortsSvg = (
  sMid: Vec2,
  hL: Vec2,
  hR: Vec2,
  kL: Vec2,
  kR: Vec2,
  colors: { fabric: string; waistband: string; highlight: string }
): string => {
  const hMid = { x: (hL.x + hR.x) / 2, y: (hL.y + hR.y) / 2 };
  const down = norm(hMid.x - sMid.x, hMid.y - sMid.y);
  const wCenter = { x: hMid.x - down.x * 9, y: hMid.y - down.y * 9 };
  const side = norm(hR.x - hL.x, hR.y - hL.y);
  const halfHip = Math.max(15, Math.hypot(hR.x - hL.x, hR.y - hL.y) * 0.58 + 5);

  const waistL = { x: wCenter.x - side.x * halfHip, y: wCenter.y - side.y * halfHip };
  const waistR = { x: wCenter.x + side.x * halfHip, y: wCenter.y + side.y * halfHip };
  const thighMidL = { x: hL.x + (kL.x - hL.x) * 0.48, y: hL.y + (kL.y - hL.y) * 0.48 };
  const thighMidR = { x: hR.x + (kR.x - hR.x) * 0.48, y: hR.y + (kR.y - hR.y) * 0.48 };

  const pelvisBlock = buildTaperedLimbPath(waistL, waistR, 12, 12);
  const cuffL = buildTaperedLimbPath(hL, thighMidL, 21, 18.5);
  const cuffR = buildTaperedLimbPath(hR, thighMidR, 21, 18.5);
  const hipFill = buildTaperedLimbPath(hL, hR, 19, 19);

  return (
    `<path d="${pelvisBlock}${hipFill}${cuffL}${cuffR}" fill="${colors.fabric}"/>` +
    `<line x1="${f(waistL.x)}" y1="${f(waistL.y)}" x2="${f(waistR.x)}" y2="${f(waistR.y)}" stroke="${colors.waistband}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<line x1="${f(wCenter.x - side.x * 7)}" y1="${f(wCenter.y + 3)}" x2="${f(wCenter.x + side.x * 7)}" y2="${f(wCenter.y + 3)}" stroke="${colors.highlight}" stroke-width="1.6" stroke-opacity="0.35" stroke-linecap="round"/>`
  );
};

/**
 * Tênis com solado visto de frente ou de trás (borda do calcanhar ou ponta frontal arredondada).
 */
export const buildCoronalSneakerSvg = (
  ankle: Vec2,
  toe: Vec2,
  colors: { upper: string; sole: string; accent: string },
  scale: number = 1
): string => {
  const spreadX = Math.max(-7, Math.min(7, (toe.x - ankle.x) * 0.35));
  const w = 13.5 * scale;
  const h = 8.5 * scale;
  const cx = ankle.x + spreadX;
  const cy = ankle.y + 3 * scale;
  const xL = cx - w / 2;
  const xR = cx + w / 2;
  const yTop = cy - h / 2;
  const yMid = cy + 1.2 * scale;
  const yBot = cy + 4.4 * scale;

  return (
    `<path d="M${f(xL)} ${f(yMid)}Q${f(cx)} ${f(yTop - 3 * scale)} ${f(xR)} ${f(yMid)}Z" fill="${colors.upper}"/>` +
    `<rect x="${f(xL - 0.5)}" y="${f(yMid)}" width="${f(w + 1)}" height="${f(yBot - yMid)}" rx="1.6" fill="${colors.sole}"/>` +
    `<line x1="${f(xL + 2)}" y1="${f(yMid - 1)}" x2="${f(xR - 2)}" y2="${f(yMid - 1)}" stroke="${colors.accent}" stroke-width="1.2" stroke-linecap="round"/>`
  );
};
