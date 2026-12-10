import assert from 'node:assert/strict';
import { computeConsistency, bandFor } from '../src/utils/physiqueAttributes.ts';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const DAY = 86400000;

function session(id, daysAgo, durationSeconds = 1800) {
  const t = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  return {
    id,
    routineId: 'r1',
    routineTitle: 'Teste',
    startTime: t,
    endTime: t,
    durationSeconds,
    exercises: [],
    totalSetsCompleted: 3,
    totalRepsCompleted: 20,
    totalIsometricSeconds: 0,
    musclesWorked: ['peito'],
  };
}

const plan = (activeDays) => ({
  id: 'p',
  version: 1,
  title: 'Plano',
  userLevel: 'Iniciante',
  equipments: ['nenhum'],
  days: Array.from({ length: 7 }, (_, i) => ({
    dayOfWeek: i,
    dayName: String(i),
    shortName: String(i),
    isActive: i < activeDays,
    name: 'Dia',
    focuses: [],
    targetDurationMinutes: 30,
    goal: 'forca',
    blocks: i < activeDays ? [{ id: 'b', title: 'b', type: 'treino', exercises: [] }] : [],
  })),
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
});

// Sem sessões e com menos de 3: não avaliado.
assert.equal(computeConsistency([], plan(4), 0, NOW).valor, null);
assert.equal(computeConsistency([session('a', 20)], plan(4), 0, NOW).valor, null);
assert.equal(computeConsistency([session('a', 20), session('b', 19)], plan(4), 0, NOW).valor, null);

// Conta nova (< 14 dias desde a primeira sessão): ainda coletando.
assert.equal(computeConsistency([session('a', 5), session('b', 4), session('c', 3)], plan(4), 3, NOW).valor, null);

// 8 sessões em 4 semanas, plano com 4 dias ativos, sequência 21 => 92.5.
const eight = [
  session('a', 27), session('b', 24), session('c', 20), session('d', 17),
  session('e', 13), session('f', 10), session('g', 6), session('h', 1),
];
const full = computeConsistency(eight, plan(4), 21, NOW);
assert.equal(full.valor, 92.5);
assert.equal(bandFor(full.valor).palavra, 'Avançado');

// Sem plano, o peso da adesão cai na frequência: 40+25+20+15 = 100.
assert.equal(computeConsistency(eight, null, 21, NOW).valor, 100);

// Duplicata por id, sessão futura e duração 0 não contam.
const dirty = [...eight, session('a', 27), session('futura', -2), session('zero', 30, 0)];
assert.equal(computeConsistency(dirty, plan(4), 21, NOW).valor, 92.5);

// Caso real: 4 sessões recentes, plano de 3 dias ativos, streak 2.
const four = [session('a', 20), session('b', 12), session('c', 5), session('d', 1)];
const r = computeConsistency(four, plan(3), 2, NOW);
// sFreq 50, sSemanas 100 (as 4 sessões caem em 4 semanas seg–dom), sStreak 9.52, adesão 4/12=33.3
const expected = Math.round((0.4 * 50 + 0.25 * 100 + 0.2 * (2 / 21 * 100) + 0.15 * (4 / 12 * 100)) * 10) / 10;
assert.equal(r.valor, expected);

console.log('Consistência: 10 verificações passaram. Fingerprint 92.5 / 100 / ' + expected);