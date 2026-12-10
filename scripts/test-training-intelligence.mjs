import assert from 'node:assert/strict';
import {
  applySetRest,
  applySetRpe,
  computeProgressionSuggestions,
  compareExerciseSessions,
  compareLatestExerciseSessions,
  detectExerciseStagnation,
  detectStagnation,
  exercisePerformance,
  normalizeSetPerformance,
  sessionRpe,
} from '../src/utils/trainingIntelligence.ts';
import { normalizeSessionV3 } from '../src/utils/schemaV3.ts';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const DAY = 86400000;

function iso(daysAgo) {
  return new Date(NOW.getTime() - daysAgo * DAY).toISOString();
}

function set(setNumber, overrides = {}) {
  return { setNumber, completed: true, ...overrides };
}

function session(id, daysAgo, exerciseId, sets, overrides = {}) {
  const at = iso(daysAgo);
  return {
    id,
    routineId: 'r1',
    routineTitle: 'Treino',
    startTime: at,
    endTime: at,
    durationSeconds: 1800,
    exercises: [{ exerciseId, exerciseName: exerciseId, completed: sets.every(s => s.completed), sets }],
    totalSetsCompleted: sets.filter(s => s.completed).length,
    totalRepsCompleted: sets.reduce((sum, s) => sum + (s.completedReps || 0), 0),
    totalIsometricSeconds: sets.reduce((sum, s) => sum + (s.completedSeconds || 0), 0),
    musclesWorked: ['peito'],
    ...overrides,
  };
}

// ---------- Extensão de série ----------
const legacySet = { setNumber: 1, completedReps: 10, completed: true };
assert.deepEqual(normalizeSetPerformance(legacySet), {
  setNumber: 1, reps: 10, seconds: null, weightKg: null, rpe: null, restSeconds: null, completed: true,
});
assert.equal(normalizeSetPerformance(set(1, { rpe: 7.6, restSeconds: 61.4 })).rpe, 8);
assert.equal(normalizeSetPerformance(set(1, { rpe: 11 })).rpe, null, 'RPE fora de 1-10 vira ausência');
assert.equal(normalizeSetPerformance(set(1, { restSeconds: -1 })).restSeconds, null, 'descanso negativo vira ausência');

const legacySession = session('legacy', 2, 'pushup', [legacySet]);
const normalized = normalizeSessionV3(legacySession);
assert.equal(normalized.schemaVersion, 3);
assert.equal(normalized.exercises[0].sets[0].rpe, undefined, 'sessão antiga continua sem RPE');
assert.equal(normalized.exercises[0].sets[0].restSeconds, undefined, 'sessão antiga continua sem descanso');
assert.equal(normalized.exercises[0].sets[0].completedReps, 10);

const fixed = normalizeSessionV3(session('fixed', 1, 'pushup', [set(1, { completedReps: 8, rpe: 7.6, restSeconds: 90.2 })]));
assert.equal(fixed.exercises[0].sets[0].rpe, 8);
assert.equal(fixed.exercises[0].sets[0].restSeconds, 90);

const roundedRpe = exercisePerformance(
  session('round', 1, 'pushup', [set(1, { completedReps: 10, rpe: 6 }), set(2, { completedReps: 10, rpe: 7 }), set(3, { completedReps: 10, rpe: 7 })]),
  'pushup'
);
assert.equal(roundedRpe.setRpe, 6.7, 'média de RPE por série arredonda a 1 casa');

// RPE da sessão tem prioridade quando a série não traz RPE.
assert.equal(sessionRpe(session('rpe', 1, 'pushup', [legacySet], { sessionRpe: 8, perceivedEffort: 5 })), 8);

// Applicação do feedback: só a série avaliada muda; original não é mutado.
const setRecords = [{ exerciseId: 'pushup', exerciseName: 'Flexão', completed: false, sets: [
  { setNumber: 1, completedReps: 10, completed: true },
  { setNumber: 2, completedReps: 9, completed: true },
] }];
const withRpe = applySetRpe(setRecords, 0, 1, 4);
assert.equal(withRpe[0].sets[1].rpe, 4);
assert.equal(withRpe[0].sets[0].rpe, undefined, 'RPE não copia para outras séries');
assert.equal(setRecords[0].sets[1].rpe, undefined, 'original permanece intacto');
assert.equal(applySetRpe(setRecords, 0, 0, 11), setRecords, 'RPE inválido não grava');
const withRest = applySetRest(withRpe, 0, 0, 62.4);
assert.equal(withRest[0].sets[0].restSeconds, 62);
assert.equal(withRest[0].sets[1].restSeconds, undefined);
assert.equal(applySetRest(setRecords, 0, 0, -1), setRecords, 'descanso inválido não grava');

// ---------- Estagnação ----------
const sixDays = [11, 9, 7, 5, 3, 1];
const stagnantHistory = sixDays.map((d, i) =>
  session(`s${i}`, d, 'pushup', [set(1, { completedReps: 10, rpe: 8 })])
);
const stagnant = detectExerciseStagnation(stagnantHistory, 'pushup', { now: NOW });
assert.equal(stagnant.stagnated, true);
assert.equal(stagnant.sessionCount, 6);
assert.equal(stagnant.trigger, 'sessoes');
assert.equal(stagnant.basis, 'reps');
assert.equal(stagnant.rpeAvg, 8);
const allStagnant = detectStagnation(stagnantHistory, { now: NOW });
assert.equal(allStagnant.length, 1);
assert.equal(allStagnant[0].exerciseId, 'pushup');

const sixWeeks = [35, 29, 23, 17, 11, 5].map((d, i) =>
  session(`w${i}`, d, 'pushup', [set(1, { completedReps: 10, rpe: 8 })])
);
assert.equal(detectExerciseStagnation(sixWeeks, 'pushup', { now: NOW }).trigger, 'semanas');

const evolving = sixDays.map((d, i) =>
  session(`e${i}`, d, 'pushup', [set(1, { completedReps: 10 + i, rpe: 8 })])
);
assert.equal(detectExerciseStagnation(evolving, 'pushup', { now: NOW }).stagnated, false);

const lowEffort = sixDays.map((d, i) =>
  session(`l${i}`, d, 'pushup', [set(1, { completedReps: 10, rpe: 5 })])
);
assert.equal(detectExerciseStagnation(lowEffort, 'pushup', { now: NOW }).stagnated, false, 'RPE baixo não vira estagnação');

const sameLoadLessEffort = sixDays.map((d, i) =>
  session(`r${i}`, d, 'pushup', [set(1, { completedReps: 10, rpe: i === 0 ? 8 : 6 })])
);
assert.equal(detectExerciseStagnation(sameLoadLessEffort, 'pushup', { now: NOW }).stagnated, false, 'mesma carga com RPE menor é evolução');

const noRpe = sixDays.map((d, i) =>
  session(`n${i}`, d, 'pushup', [legacySet])
);
const noRpeResult = detectExerciseStagnation(noRpe, 'pushup', { now: NOW });
assert.equal(noRpeResult.stagnated, true);
assert.equal(noRpeResult.rpeAvg, null, 'ausência de RPE não vira nota');

const insufficient = sixDays.slice(0, 5).map((d, i) => session(`i${i}`, d, 'pushup', [set(1, { completedReps: 10, rpe: 9 })]));
assert.equal(detectExerciseStagnation(insufficient, 'pushup', { now: NOW }).stagnated, false);
assert.match(detectExerciseStagnation(insufficient, 'pushup', { now: NOW }).reason, /histórico insuficiente/);

// Base antes das 6: 12 reps há 6 semanas, últimas 6 sem melhorar de 10.
const beforeWindow = [session('b0', 42, 'pushup', [set(1, { completedReps: 12, rpe: 8 })]), ...sixDays.map((d, i) => session(`b${i + 1}`, d, 'pushup', [set(1, { completedReps: 10, rpe: 8 })]))];
const regressed = detectExerciseStagnation(beforeWindow, 'pushup', { now: NOW });
assert.equal(regressed.stagnated, true);
assert.equal(regressed.baselineValue, 12);
assert.equal(regressed.currentBest, 10);

// ---------- Progressão ----------
const catalog = [
  { id: 'pushup', name: 'Flexão', type: 'reps', progressions: ['pushup-plus'] },
  { id: 'pushup-plus', name: 'Flexão elevada', type: 'reps' },
];
const adaptiveHistory = [1, 2, 3].map((d, i) =>
  session(`a${i}`, d, 'pushup', [set(1, { completedReps: 12, rpe: 7 })])
);
const adaptive = computeProgressionSuggestions({ history: adaptiveHistory, catalog }, { now: NOW });
assert.equal(adaptive.length, 1);
assert.equal(adaptive[0].signals.adaptive, true);
assert.equal(adaptive[0].signals.record, false);
assert.equal(adaptive[0].confidence, 'media');

const hardHistory = [1, 2, 3].map((d, i) =>
  session(`h${i}`, d, 'pushup', [set(1, { completedReps: 12, rpe: 9 })])
);
assert.equal(computeProgressionSuggestions({ history: hardHistory, catalog }, { now: NOW }).length, 0, 'RPE alto não sugere progressão');

const incompleteHistory = [1, 2, 3].map((d, i) =>
  session(`inc${i}`, d, 'pushup', [set(1, { completedReps: 12, rpe: 7, completed: i === 2 })])
);
assert.equal(computeProgressionSuggestions({ history: incompleteHistory, catalog }, { now: NOW }).length, 0, 'série incompleta bloqueia');

const record = {
  id: 'rec1', exerciseId: 'pushup', exerciseName: 'Flexão', type: 'reps', value: 15, unit: 'reps',
  achievedAt: iso(3), source: 'session', createdAt: iso(3), updatedAt: iso(3), schemaVersion: 3,
};
const noRpeHistory = [1, 2].map((d, i) => session(`nr${i}`, d, 'pushup', [legacySet]));
const recordOnly = computeProgressionSuggestions({ history: noRpeHistory, records: [record], catalog }, { now: NOW });
assert.equal(recordOnly.length, 0, 'sem RPE registrado não existe sugestão, mesmo com recorde');

// Sessão legada com esforço percebido da sessão NÃO conta como RPE de série.
const legacySessionRpeHistory = [1, 2, 3].map((d, i) =>
  session(`ls${i}`, d, 'pushup', [set(1, { completedReps: 12 })], { perceivedEffort: 7 })
);
assert.equal(
  computeProgressionSuggestions({ history: legacySessionRpeHistory, catalog }, { now: NOW }).length,
  0,
  'perceivedEffort legado nunca gera sugestão sem RPE por série'
);

const mixedRpeHistory = [
  session('mx0', 3, 'pushup', [legacySet]),
  session('mx1', 2, 'pushup', [set(1, { completedReps: 12, rpe: 6 })]),
  session('mx2', 1, 'pushup', [set(1, { completedReps: 12, rpe: 6 })]),
];
assert.equal(
  computeProgressionSuggestions({ history: mixedRpeHistory, catalog }, { now: NOW }).length,
  0,
  'sessão avaliada sem RPE bloqueia a sugestão'
);

const both = computeProgressionSuggestions(
  { history: adaptiveHistory, records: [record], catalog },
  { now: NOW, recovery: { readinessScore: 80, source: 'f5-stub' } }
);
assert.equal(both[0].signals.record, true);
assert.equal(both[0].signals.recovery, 80);
assert.equal(both[0].confidence, 'alta');

assert.deepEqual(
  computeProgressionSuggestions({ history: adaptiveHistory, catalog }, { now: NOW, recovery: { readinessScore: 40 } }),
  [],
  'recuperação baixa bloqueia sugestão'
);

const dismissed = computeProgressionSuggestions(
  { history: adaptiveHistory, catalog },
  { now: NOW, decisions: { 'prog-pushup-pushup-plus': { dismissed: true } } }
);
assert.deepEqual(dismissed, []);

const oldRecord = { ...record, id: 'rec-old', value: 10, achievedAt: iso(60), createdAt: iso(60), updatedAt: iso(60) };
const sameOrWorse = computeProgressionSuggestions({ history: adaptiveHistory, records: [record, oldRecord], catalog }, { now: NOW });
assert.equal(sameOrWorse.length, 1, 'recorde recente melhora a evidência');
assert.equal(sameOrWorse[0].signals.record, true);

const flatRecord = { ...record, id: 'rec-flat', value: 15, achievedAt: iso(2), createdAt: iso(2), updatedAt: iso(2) };
const notImproved = { ...record, id: 'rec-equal', value: 15, achievedAt: iso(1), createdAt: iso(1), updatedAt: iso(1) };
const noRecordBoost = computeProgressionSuggestions({ history: adaptiveHistory, records: [notImproved, flatRecord], catalog }, { now: NOW });
assert.equal(noRecordBoost.length, 1);
assert.equal(noRecordBoost[0].signals.record, false, 'recorde sem melhora não vira sinal');

// ---------- Comparação lado a lado ----------
const previous = session('prev', 10, 'pushup', [
  set(1, { completedReps: 10, rpe: 8, restSeconds: 90 }),
  set(2, { completedReps: 9, rpe: 9, restSeconds: 120 }),
]);
const current = session('cur', 1, 'pushup', [
  set(1, { completedReps: 12, rpe: 7, restSeconds: 60 }),
  set(2, { completedReps: 10, rpe: 8, restSeconds: 90 }),
]);
const comparison = compareExerciseSessions(current, previous, 'pushup');
assert.equal(comparison.sets.length, 2);
assert.equal(comparison.sets[0].deltaReps, 2);
assert.equal(comparison.sets[0].current.restSeconds, 60);
assert.equal(comparison.sets[0].previous.restSeconds, 90);
assert.equal(comparison.totals.deltaReps, 3);
assert.equal(comparison.currentRpe, 7.5);

const latest = compareLatestExerciseSessions([previous, current], 'pushup');
assert.equal(latest.currentSessionId, 'cur');
assert.equal(latest.previousSessionId, 'prev');

const missingRpe = session('cur2', 1, 'pushup', [set(1, { completedReps: 11 })]);
const partial = compareExerciseSessions(missingRpe, previous, 'pushup');
assert.equal(partial.currentRpe, null);
assert.equal(partial.sets[0].deltaReps, 1);

const legacyPerceived = session('lp2', 1, 'pushup', [legacySet], { perceivedEffort: 7 });
assert.equal(compareExerciseSessions(legacyPerceived, previous, 'pushup').currentRpe, null, 'perceivedEffort legado não vira RPE por série');

const loadedCurrent = session('lc', 1, 'pushup', [set(1, { completedReps: 5, weightKg: 20 })]);
const loadedPrevious = session('lp', 10, 'pushup', [set(1, { completedReps: 5, weightKg: 15 })]);
assert.equal(exercisePerformance(loadedCurrent, 'pushup').basis, 'load');
assert.equal(compareExerciseSessions(loadedCurrent, loadedPrevious, 'pushup').totals.deltaLoadVolume, 25);

assert.equal(compareExerciseSessions(current, previous, 'pullup'), null);

console.log('Treino inteligente: extensões de série, estagnação, progressão e comparação verificados.');