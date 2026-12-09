import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { EXERCISES_DATABASE } = await import('../src/data/exercisesData.ts');
const { MOTOR_PATTERNS, getMotorPatternId } = await import('../src/components/visuals/figure/motorPatterns.ts');
const { MOTOR_PATTERN_MOTION, getMotorPatternFrames, getMotorPatternSignature, getArrowEndpoints, ARROW_MOTION_FLOOR, MIN_ARROW_UNITS } = await import(
  '../src/components/visuals/figure/motorMotion.ts'
);

console.log('=== PADROES MOTORES: QUADROS 2B ===\n');

const signatures = new Map();

for (const pattern of MOTOR_PATTERNS) {
  const motion = MOTOR_PATTERN_MOTION[pattern.id];
  assert.ok(motion, `Padrao sem quadros: ${pattern.id}`);
  assert.ok(motion.frames.length >= 2 && motion.frames.length <= 3, `${pattern.id} deve ter 2 ou 3 quadros`);
  assert.ok(motion.frames.every((u, i) => u > 0 && u < 1 && (i === 0 || u > motion.frames[i - 1])), `Fases fora de ordem em ${pattern.id}`);

  const exercise = EXERCISES_DATABASE.find(item => item.id === motion.exerciseId);
  assert.ok(exercise, `Exercicio canonico ausente em ${pattern.id}: ${motion.exerciseId}`);
  assert.equal(
    getMotorPatternId(exercise),
    pattern.id,
    `Exercicio canonico ${motion.exerciseId} nao pertence ao padrao ${pattern.id}`
  );

  const { frames, arrow, staticMarker } = getMotorPatternFrames(pattern.id);
  assert.equal(frames.length, motion.frames.length, `Quadros gerados divergem em ${pattern.id}`);
  for (const svg of frames) {
    assert.ok(svg.includes('<path'), `Quadro vazio em ${pattern.id}`);
    assert.ok(svg.length > 1000, `Quadro curto demais em ${pattern.id}`);
  }

  // Deriva a expectativa do proprio catalogo: deslocamento real medido nos quadros.
  const { start, end } = getArrowEndpoints(pattern.id);
  const displacement = Math.hypot(end.x - start.x, end.y - start.y);
  if (displacement < ARROW_MOTION_FLOOR) {
    assert.equal(arrow, null, `Padrao isometrico ${pattern.id} (${displacement.toFixed(1)} u) nao pode ter seta de movimento`);
    assert.ok(staticMarker, `Padrao isometrico ${pattern.id} precisa do marcador estatico`);
    assert.ok(staticMarker.x >= 0 && staticMarker.x <= 400 && staticMarker.y >= 0 && staticMarker.y <= 300,
      `Marcador de ${pattern.id} fora do quadro`);
  } else {
    assert.ok(arrow, `Padrao com deslocamento ${pattern.id} (${displacement.toFixed(1)} u) precisa de seta`);
    assert.equal(staticMarker, null, `Padrao em movimento ${pattern.id} nao usa marcador estatico`);
    const arrowLength = Math.hypot(arrow.x2 - arrow.x1, arrow.y2 - arrow.y1);
    assert.ok(
      arrowLength >= MIN_ARROW_UNITS - 0.5,
      `Seta ilegivel em ${pattern.id}: ${arrowLength.toFixed(1)} unidades, minimo ${MIN_ARROW_UNITS}`
    );
    for (const [key, value] of Object.entries(arrow)) {
      assert.ok(
        value >= 0 && value <= (key.startsWith('x') ? 400 : 300),
        `Seta de ${pattern.id} fora do quadro em ${key}=${value.toFixed(1)}`
      );
    }

    // A seta tem que apontar no mesmo sentido do deslocamento real da articulacao
    // que ela indica. Seta invertida (sinal trocado) passa calada sem este assert.
    const arrowDx = arrow.x2 - arrow.x1;
    const arrowDy = arrow.y2 - arrow.y1;
    const jointDx = end.x - start.x;
    const jointDy = end.y - start.y;
    const dot = arrowDx * jointDx + arrowDy * jointDy;
    const cross = arrowDx * jointDy - arrowDy * jointDx;
    assert.ok(
      dot > 0,
      `Seta de ${pattern.id} aponta contra o movimento da articulacao (sinal invertido)`
    );
    assert.ok(
      Math.abs(cross) <= Math.abs(dot) * 0.01,
      `Seta de ${pattern.id} nao e paralela ao deslocamento da articulacao`
    );
  }

  signatures.set(pattern.id, getMotorPatternSignature(pattern.id));
}

assert.equal(new Set(signatures.values()).size, MOTOR_PATTERNS.length, 'Dois padroes compartilham o mesmo desenho');

const crunch = getMotorPatternSignature('core-flexion');
const plank = getMotorPatternSignature('core-plank');
assert.notEqual(crunch, plank, 'Crunch e prancha nao podem ter o mesmo desenho');

const push = getMotorPatternSignature('push-horizontal');
const pull = getMotorPatternSignature('pull-vertical');
assert.notEqual(push, pull, 'Empurrar e puxar nao podem ter o mesmo desenho');

console.log('Padroes com quadros:', signatures.size);
console.log('Quadros por padrao:', Object.fromEntries(MOTOR_PATTERNS.map(p => [p.id, MOTOR_PATTERN_MOTION[p.id].frames.length])));
console.log('Assinaturas unicas:', new Set(signatures.values()).size);
console.log('\nOK: 10 padroes com desenhos distintos, seta e 2-3 quadros.');
