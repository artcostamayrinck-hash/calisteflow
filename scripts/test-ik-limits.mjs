import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { ik, MIN_JOINT_ANGLE_DEG, MAX_JOINT_ANGLE_DEG } = await import(
  '../src/components/visuals/figure/referenceEngine.ts'
);

console.log('=== IK: LIMITE DE ANGULO ARTICULAR 2C ===\n');

const angleAt = (A, B, P) => {
  const u = { x: A.x - P.x, y: A.y - P.y };
  const v = { x: B.x - P.x, y: B.y - P.y };
  const lu = Math.hypot(u.x, u.y) || 1;
  const lv = Math.hypot(v.x, v.y) || 1;
  const cos = Math.min(1, Math.max(-1, (u.x * v.x + u.y * v.y) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
};

const clampedAngle = (l1, l2, deg) =>
  Math.sqrt(Math.max(0, l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos((deg * Math.PI) / 180)));

const clampedTarget = (A, B, l1, l2) => {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const r = Math.hypot(dx, dy) || 1;
  const reachMin = Math.abs(l1 - l2);
  const reachMax = l1 + l2;
  const minD = Math.max(reachMin, clampedAngle(l1, l2, MIN_JOINT_ANGLE_DEG));
  const maxD = Math.min(reachMax, clampedAngle(l1, l2, MAX_JOINT_ANGLE_DEG));
  const d = Math.min(Math.max(r, minD), maxD);
  return { x: A.x + (dx / r) * d, y: A.y + (dy / r) * d };
};

const cases = [];
for (const [l1, l2] of [[38, 34], [34, 38], [56, 52], [30, 30], [70, 20]]) {
  for (const distance of [0.5, 2, 8, 20, 50, 90, 200]) {
    for (const bd of [-1, 1]) {
      const A = { x: 100, y: 200 };
      const B = { x: 100 + distance, y: 200 - distance / 3 };
      const P = ik(A, B, l1, l2, bd);
      assert.ok(Number.isFinite(P.x) && Number.isFinite(P.y), `Pose invalida em ${l1}/${l2} d=${distance}`);
      const effectiveB = clampedTarget(A, B, l1, l2);
      const angle = angleAt(A, effectiveB, P);
      cases.push({ l1, l2, distance, bd, angle });
      assert.ok(
        angle >= MIN_JOINT_ANGLE_DEG - 0.6,
        `Membro dobrou demais (${angle.toFixed(1)} graus) em ${l1}/${l2} d=${distance}`
      );
      assert.ok(
        angle <= MAX_JOINT_ANGLE_DEG + 0.6,
        `Membro esticou demais (${angle.toFixed(1)} graus) em ${l1}/${l2} d=${distance}`
      );
    }
  }
}

const tight = cases.filter(c => c.distance <= 2);
const minAngle = Math.min(...tight.map(c => c.angle));
const far = cases.filter(c => c.distance >= 200);
const maxAngle = Math.max(...far.map(c => c.angle));

console.log('Casos:', cases.length, '| bracos, pernas, lados e distancias extremas');
console.log('Alvo colado no ombro/quadril -> menor angulo:', minAngle.toFixed(1), 'graus');
console.log('Alvo fora do alcance -> maior angulo:', maxAngle.toFixed(1), 'graus');
console.log('Limites:', MIN_JOINT_ANGLE_DEG, 'a', MAX_JOINT_ANGLE_DEG, 'graus');

console.log('\nOK: IK nao deixa o membro dobrar sobre si nem esticar alem do limite.');