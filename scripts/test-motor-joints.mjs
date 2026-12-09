import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { MOTOR_PATTERN_MOTION } = await import(
  '../src/components/visuals/figure/motorMotion.ts'
);
const { getProjectedPoseJoints, getReferenceExerciseDef, MIN_JOINT_ANGLE_DEG, MAX_JOINT_ANGLE_DEG } =
  await import('../src/components/visuals/figure/referenceEngine.ts');
const { JOINT_LIMITS, jointAngle } = await import(
  '../src/components/visuals/figure/jointLimits.ts'
);

console.log('=== 2C: LIMITES ARTICULARES NOS 30 QUADROS ===\n');

const joints = Object.keys(JOINT_LIMITS);
for (const joint of joints) {
  const { min, max } = JOINT_LIMITS[joint];
  assert.ok(min > 0 && max <= 180 && min < max, `Limite invalido para ${joint}: ${min}-${max}`);
}

assert.equal(
  MIN_JOINT_ANGLE_DEG,
  Math.max(JOINT_LIMITS.elbow.min, JOINT_LIMITS.knee.min),
  'ik() deve usar o menor limite dos membros que controla'
);
assert.equal(
  MAX_JOINT_ANGLE_DEG,
  Math.min(JOINT_LIMITS.elbow.max, JOINT_LIMITS.knee.max),
  'ik() deve usar o maior limite dos membros que controla'
);

const measured = [];
let frameCount = 0;

for (const [patternId, motion] of Object.entries(MOTOR_PATTERN_MOTION)) {
  const def = getReferenceExerciseDef(motion.exerciseId);
  for (const u of motion.frames) {
    frameCount += 1;
    const pose = getProjectedPoseJoints(def, u, 'lateral');
    let measuredInFrame = 0;

    for (const joint of joints) {
      const angle = jointAngle(pose, joint);
      assert.ok(angle !== null, `${patternId}@${u}: articulacao ${joint} sem pontos no esqueleto`);
      const { min, max } = JOINT_LIMITS[joint];
      assert.ok(
        angle >= min - 0.5,
        `${patternId}@${u}: ${joint} em ${angle.toFixed(1)} graus, abaixo do limite ${min}`
      );
      assert.ok(
        angle <= max + 0.5,
        `${patternId}@${u}: ${joint} em ${angle.toFixed(1)} graus, acima do limite ${max}`
      );
      measured.push({ patternId, u, joint, angle });
      measuredInFrame += 1;
    }

    assert.ok(measuredInFrame >= 3, `${patternId}@${u}: poucas articulacoes mensuraveis`);
  }
}

assert.equal(frameCount, 30, `Esperados 30 quadros (10 padroes x 3), obtidos ${frameCount}`);

const byJoint = Object.fromEntries(
  joints.map(joint => {
    const values = measured.filter(item => item.joint === joint).map(item => item.angle);
    return [joint, { min: Math.min(...values), max: Math.max(...values) }];
  })
);

console.log('Quadros medidos:', frameCount);
console.log('Articulacoes por quadro:', joints.length);
for (const [joint, range] of Object.entries(byJoint)) {
  const limit = JOINT_LIMITS[joint];
  console.log(
    `${joint.padEnd(8)} ${range.min.toFixed(1).padStart(6)} a ${range.max
      .toFixed(1)
      .padStart(6)} graus | limite ${limit.min} a ${limit.max}`
  );
}

console.log(
  '\nNenhum padrao precisou de ajuste no desenho: os limites declarados sao os fisiologicos e todos os 30 quadros cabem neles.'
);
console.log('\nOK: 30 quadros com limite articular declarado e respeitado.');