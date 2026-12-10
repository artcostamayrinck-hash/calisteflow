import assert from 'node:assert/strict';
import {
  computeStrength,
  computeEndurance,
  computeMobility,
  computeControl,
} from '../src/utils/physiqueAttributes.ts';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const DAY = 86400000;

function iso(daysAgo) {
  return new Date(NOW.getTime() - daysAgo * DAY).toISOString();
}

function session(id, daysAgo, extra = {}) {
  return {
    id,
    routineId: 'r1',
    routineTitle: 'Teste',
    startTime: iso(daysAgo),
    endTime: iso(daysAgo),
    durationSeconds: 1800,
    exercises: [],
    totalSetsCompleted: 3,
    totalRepsCompleted: 20,
    totalIsometricSeconds: 0,
    musclesWorked: ['peito'],
    ...extra,
  };
}

function assessment(overrides) {
  return {
    id: 'a1',
    date: iso(10),
    kind: 'strength',
    protocol: 'strength-5-v1',
    raw: { pushups: 30, pullups: 8, dips: 12, squats: 40, plankSeconds: 120 },
    createdAt: iso(10),
    updatedAt: iso(10),
    schemaVersion: 3,
    ...overrides,
  };
}

// ---------- Força ----------
// Cada teste no K de referência satura em 50; média ponderada = 50.
const strength = computeStrength([assessment()], NOW);
assert.equal(strength.valor, 50);
assert.equal(strength.minimoAtingido, true);
assert.equal(strength.confianca, 'alta');

assert.equal(computeStrength([], NOW).valor, null);
assert.equal(
  computeStrength([assessment({ raw: { pushups: 30 } })], NOW).valor,
  null,
  'avaliação incompleta não vira número'
);

// Avaliação antiga (200 dias) não conta.
assert.equal(computeStrength([assessment({ date: iso(200), createdAt: iso(200) })], NOW).valor, null);

// ---------- Resistência ----------
const enduranceSessions = [0, 2, 4, 6].map((d, i) =>
  session(`e${i}`, d, {
    durationSeconds: 1200,
    totalRepsCompleted: 300,
    exercises: [{ exerciseId: 'plank', exerciseName: 'Prancha', completed: true, sets: [{ setNumber: 1, completedSeconds: 60, completed: true }] }],
  })
);
// hold 60 => 40; densidade 15 => 37.5; volume 3/semana => 25
const endurance = computeEndurance(enduranceSessions, NOW);
assert.equal(endurance.valor, 36.1);
assert.equal(endurance.minimoAtingido, true);

// Sem hold, o componente sai da média em vez de virar zero.
const noHold = enduranceSessions.map(s => ({
  ...s,
  exercises: [{ exerciseId: 'pushup', exerciseName: 'Flexão', completed: true, sets: [{ setNumber: 1, completedReps: 10, completed: true }] }],
}));
const withoutHold = computeEndurance(noHold, NOW);
assert.equal(withoutHold.minimoAtingido, true);
// Renormaliza entre densidade (37.5, peso .35) e volume (25, peso .20):
// (13.125 + 5) / 0.55 = 32.95, não zero por falta de hold.
assert.equal(withoutHold.valor, 33);

assert.equal(computeEndurance([session('x', 1, { durationSeconds: 300 })], NOW).valor, null);

// ---------- Mobilidade ----------
// Fase B: sentar 15 cm e ombro 0 cm => ambos 50.
const mobilityB = computeMobility(
  { assessments: [assessment({ kind: 'mobility', protocol: 'mobility-2-v1', raw: { sitReachCm: 15, shoulderReachCm: 0 } })], history: [] },
  NOW
);
assert.equal(mobilityB.valor, 50);
assert.equal(mobilityB.confianca, 'media', 'alta exige idade/sexo, que o app ainda não coleta');

// Fase A: 4 sessões de mobilidade, 120 min em 28 dias, 3 grupos => 85.
const mobilitySessions = [1, 5, 9, 13].map((d, i) =>
  session(`m${i}`, d, { routineTitle: 'Mobilidade da manhã', musclesWorked: ['ombros', 'quadriceps', 'lombar'] })
);
const mobilityA = computeMobility({ assessments: [], history: mobilitySessions }, NOW);
assert.equal(mobilityA.valor, 85);
assert.equal(mobilityA.minimoAtingido, true);
assert.equal(mobilityA.pratica, true, 'fase A é índice de prática');
assert.equal(mobilityB.pratica, undefined, 'bateria medida não é rotulada como prática');

assert.equal(computeMobility({ assessments: [], history: [] }, NOW).valor, null);

// ---------- Controle ----------
const controlSessions = [1, 3, 5].map((d, i) =>
  session(`c${i}`, d, {
    perceivedEffort: 6,
    exercises: [{ exerciseId: 'lsit', exerciseName: 'L-sit', completed: true, sets: [{ setNumber: 1, completedSeconds: 60, completed: true }] }],
  })
);
controlSessions.push(session('c3', 7, { perceivedEffort: 8 }));
controlSessions.push(session('c4', 9, { perceivedEffort: 7 }));
const skills = [
  { status: 'mastered', level: 'avancado' },
  { status: 'mastered', level: 'avancado' },
];
const control = computeControl(
  { history: controlSessions, skills, exerciseMeta: { lsit: { padrao: 'skills' } } },
  NOW
);
// skill 80, hold 50, sem dor 100, qualidade 100 => 75
assert.equal(control.valor, 75);
assert.equal(control.minimoAtingido, true);
assert.equal(control.confianca, 'media');

// Dor marcada no próprio teste formal reduz o componente sem dor (5 de 6 => 83,3).
const controlPain = computeControl(
  {
    history: controlSessions,
    skills,
    exerciseMeta: { lsit: { padrao: 'skills' } },
    assessments: [assessment({ id: 'a2', kind: 'control', protocol: 'control-3-holds-v1', raw: { hollowSeconds: 30, lsitSeconds: 20, shoulderTapSeconds: 10 }, note: 'dor: ombro' })],
  },
  NOW
);
assert.equal(controlPain.valor, 72.5);

assert.equal(computeControl({ history: [], skills: [], exerciseMeta: {} }, NOW).valor, null);

console.log('Atributos v3: Força, Resistência, Mobilidade A/B e Controle verificados.');