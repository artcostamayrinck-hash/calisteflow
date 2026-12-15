import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const circuit = await import('../src/utils/circuit.ts');
const plan = await import('../src/utils/personalPlan.ts');

const C = { workSeconds: 30, restSeconds: 30, rounds: 2 };
const exercises = [
  { exerciseId: 'ex-009', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
  { exerciseId: 'ex-036', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
];

// 1. Padrão e validação.
assert.deepEqual(circuit.CIRCUIT_DEFAULTS, { workSeconds: 30, restSeconds: 30, rounds: 2 });
assert.equal(circuit.isValidCircuit(C), true);
assert.equal(circuit.isValidCircuit(undefined), false);
assert.deepEqual(circuit.validateCircuit(C), []);
assert.ok(circuit.validateCircuit({ workSeconds: 0, restSeconds: 301, rounds: 21 }).length === 3, 'limites fora da faixa geram 3 erros');
assert.ok(circuit.validateCircuit({ workSeconds: 4, restSeconds: -1, rounds: 0 }).length === 3);
assert.ok(circuit.validateCircuit({ workSeconds: 30.5, restSeconds: 30, rounds: 2 }).length === 1, 'segundos fracionados não passam');

// 2. Normalização: tudo em segundos, 1 bloco por exercício.
const mixed = [
  { exerciseId: 'ex-036', sets: 3, targetReps: 10, repsMin: 8, repsMax: 12, restSeconds: 60 },
  { exerciseId: 'ex-009', sets: 2, targetHoldSeconds: 20, restSeconds: 45 },
];
const normalized = circuit.normalizeCircuitExercises(mixed, 30);
assert.equal(normalized.length, 2);
for (const item of normalized) {
  assert.equal(item.sets, 1);
  assert.equal(item.targetHoldSeconds, 30);
  assert.equal(item.targetReps, undefined);
  assert.equal(item.repsMin, undefined);
  assert.equal(item.restSeconds, 0);
}

// 3. Duração estimada: sem descanso depois do último bloco.
assert.equal(circuit.circuitEstimatedSeconds(5, { workSeconds: 30, restSeconds: 30, rounds: 1 }), 270, '5 exercícios, 1 volta = 5x30 + 4x30');
assert.equal(circuit.circuitEstimatedSeconds(2, C), 210, '2 exercícios, 2 voltas = 4x30 + 3x30');
assert.equal(circuit.circuitEstimatedSeconds(0, C), 0);
assert.equal(plan.routineMinutes({ exercises: normalized, circuit: { workSeconds: 30, restSeconds: 30, rounds: 4 } }), 8, '4 voltas de 2 exercícios com 30/30 = 8 min');
assert.equal(plan.routineMinutes({ exercises: [{ exerciseId: 'ex-001', sets: 3, targetReps: 10, restSeconds: 60 }] }), 5, 'rotina normal mantém o cálculo antigo');

// 4. Sequência de transições: 2 exercícios, 2 voltas, descanso 30.
const seq = [];
let step = { round: 0, exerciseIndex: 0, phase: 'work' };
let guard = 0;
while (step && guard++ < 100) {
  seq.push(`${step.phase}:${step.round}:${step.exerciseIndex}`);
  const tr = step.phase === 'work' ? circuit.circuitAfterWork(step, C, 2) : circuit.circuitAfterRest(step, C, 2);
  step = tr.done ? null : tr.step;
}
assert.deepEqual(seq, [
  'work:0:0', 'rest:0:0', 'work:0:1', 'rest:0:1',
  'work:1:0', 'rest:1:0', 'work:1:1',
]);
assert.equal(seq.filter(s => s.startsWith('work')).length, 4);
assert.equal(seq.filter(s => s.startsWith('rest')).length, 3, 'descanso também entre a última estação de uma volta e a primeira da próxima, sem sobrar depois do último esforço');
assert.deepEqual(circuit.circuitAfterWork({ round: 1, exerciseIndex: 1, phase: 'work' }, C, 2), { done: true }, 'termina sem descanso sobrando');

// 5. Descanso zero: troca direta, sem fase rest.
let s0 = { round: 0, exerciseIndex: 0, phase: 'work' };
const zero = [];
for (let i = 0; i < 6 && s0; i++) {
  zero.push(`${s0.phase}:${s0.round}:${s0.exerciseIndex}`);
  const tr = s0.phase === 'work' ? circuit.circuitAfterWork(s0, { ...C, restSeconds: 0 }, 2) : circuit.circuitAfterRest(s0, { ...C, restSeconds: 0 }, 2);
  s0 = tr.done ? null : tr.step;
}
assert.deepEqual(zero, ['work:0:0', 'work:0:1', 'work:1:0', 'work:1:1']);

// 6. Uma volta só: 5 exercícios terminam no último esforço.
let s1 = { round: 0, exerciseIndex: 0, phase: 'work' };
let last = null;
for (let i = 0; i < 50; i++) {
  last = s1;
  const tr = s1.phase === 'work' ? circuit.circuitAfterWork(s1, { workSeconds: 30, restSeconds: 30, rounds: 1 }, 5) : circuit.circuitAfterRest(s1, { workSeconds: 30, restSeconds: 30, rounds: 1 }, 5);
  if (tr.done) break;
  s1 = tr.step;
}
assert.deepEqual(last, { round: 0, exerciseIndex: 4, phase: 'work' }, 'circuito de abdômen de 5 exercícios e 1 volta termina no quinto esforço');

// 7. Registro por volta e sessão salva.
let records = circuit.createCircuitRecords(exercises, 2);
assert.equal(records[0].sets.length, 2);
assert.equal(records[0].completed, false);
records = circuit.recordCircuitWork(records, 0, 0, 30);
records = circuit.recordCircuitWork(records, 0, 1, 30);
assert.equal(records[0].completed, true);
assert.equal(records[0].sets[0].completedSeconds, 30);
assert.equal(records[1].sets[0].completed, false, 'outro exercício não é afetado');
records = circuit.recordCircuitWork(records, 1, 0, 30);
records = circuit.recordCircuitWork(records, 1, 1, 30);
const session = circuit.buildCircuitSession({
  routineId: 'r-circ', routineTitle: 'Abdômen', circuit: C,
  startTime: '2026-12-15T10:00:00.000Z', endTime: '2026-12-15T10:03:30.000Z', durationSeconds: 210,
  records, exercises,
});
assert.equal(session.totalSetsCompleted, 4);
assert.equal(session.totalIsometricSeconds, 120);
assert.equal(session.totalRepsCompleted, 0);
assert.equal(session.exercises.every(ex => ex.completed), true);
assert.match(session.userNotes, /Circuito: 2 volta/);
assert.equal(session.routineId, 'r-circ');

// 8. Sessão parcial: só o que foi concluído entra nos totais.
let partial = circuit.createCircuitRecords(exercises, 2);
partial = circuit.recordCircuitWork(partial, 0, 0, 30);
const partialSession = circuit.buildCircuitSession({
  routineId: 'r-circ', routineTitle: 'Abdômen', circuit: C,
  startTime: '2026-12-15T10:00:00.000Z', endTime: '2026-12-15T10:00:30.000Z', durationSeconds: 30,
  records: partial, exercises,
});
assert.equal(partialSession.totalSetsCompleted, 1);
assert.equal(partialSession.totalIsometricSeconds, 30);
assert.equal(partialSession.exercises[0].completed, false);

// 9. Rotina normal continua sem circuito e validação antiga intacta.
const normal = { id: 'r', title: 'Normal', exercises: [{ exerciseId: 'ex-001', sets: 3, targetReps: 10, restSeconds: 60 }] };
assert.equal(normal.circuit, undefined);
assert.equal(plan.validatePersonalRoutine('Normal', normal.exercises).valid, true);
assert.equal(plan.validatePersonalRoutine('Circuito', normalized).valid, true, 'itens normalizados são aceitos pela validação de rotina');

console.log('F7 I6 modo circuito: todos os checks passaram');
