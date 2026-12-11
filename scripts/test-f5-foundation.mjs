import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { assessOverload } = await import('../src/utils/recoveryEngine.ts');
const { evaluateGoals, evaluateGoal } = await import('../src/utils/goalEngine.ts');
const { preventiveMobilityForExercises, jointsForExercise } = await import('../src/utils/preventiveMobility.ts');
const { validateWellnessLog } = await import('../src/utils/wellnessValidation.ts');
const { validateGoal } = await import('../src/utils/goalValidation.ts');
const { validateBackupBundle } = await import('../src/utils/backupValidation.ts');

const DAY = 86400000;
const NOW = Date.parse('2026-12-10T12:00:00.000Z');
const iso = ms => new Date(ms).toISOString();

function workout(daysAgo, sets, rpe) {
  const end = NOW - daysAgo * DAY;
  return {
    id: `s-${daysAgo}-${sets}-${rpe}`,
    routineId: 'r',
    routineTitle: 'Treino',
    startTime: iso(end - 1800000),
    endTime: iso(end),
    durationSeconds: 1800,
    totalSetsCompleted: sets,
    totalRepsCompleted: sets * 8,
    totalIsometricSeconds: 0,
    musclesWorked: [],
    exercises: [{
      exerciseId: 'pushup',
      exerciseName: 'Flexão',
      completed: true,
      sets: Array.from({ length: sets }, (_, i) => ({
        setNumber: i + 1,
        completedReps: 8,
        rpe,
        completed: true,
      })),
    }],
  };
}

function wellness(overrides) {
  return {
    id: `w-${overrides.date}`,
    date: overrides.date,
    createdAt: overrides.date,
    updatedAt: overrides.date,
    schemaVersion: 3,
    ...overrides,
  };
}

function goal(overrides) {
  return {
    id: overrides.id || 'g1',
    kind: overrides.kind || 'strength',
    title: overrides.title || 'Meta',
    target: overrides.target ?? 30,
    status: overrides.status || 'active',
    criteria: overrides.criteria,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 3,
    ...overrides,
  };
}

// ===== Validação de bem-estar: ausência não é zero, campo inválido não passa =====
assert.equal(validateWellnessLog(null).valid, false);
assert.equal(validateWellnessLog({ id: 'w', date: '2026-12-10', sleepQuality: 4 }).valid, true, 'log válido');
assert.equal(validateWellnessLog({ id: 'w', date: '2026-12-10' }).valid, false, 'log sem sinal é recusado');
assert.equal(validateWellnessLog({ id: 'w', date: '2026-12-10', sleepHours: 30 }).valid, false, 'sono fora da faixa');
assert.equal(validateWellnessLog({ id: 'w', date: '2026-12-10', fatigue: 9 }).valid, false, 'fadiga fora da faixa');

// ===== Validação de objetivo =====
const recordCriteria = { type: 'record', exerciseId: 'pushup', recordType: 'reps', comparator: 'gte', target: 30, unit: 'reps' };
assert.equal(validateGoal(goal({ criteria: recordCriteria })).valid, true, 'objetivo válido');
assert.equal(validateGoal(goal({ kind: 'x', criteria: recordCriteria })).valid, false, 'kind inválido');
assert.equal(validateGoal(goal({ target: NaN, criteria: recordCriteria })).valid, false, 'meta inválida');
assert.equal(validateGoal(goal({ criteria: { type: 'record', comparator: 'gte', target: 30 } })).valid, false, 'record sem exercício');

// ===== Sobrecarga: limiares aprovados e regra dura de volume =====
const badWellness = [wellness({ date: iso(NOW - DAY), sleepHours: 5, fatigue: 5, recovery: 1 })];
const goodWellness = [wellness({ date: iso(NOW - DAY), sleepHours: 8, sleepQuality: 5, fatigue: 1, recovery: 5 })];
const painLogs = [
  wellness({ date: iso(NOW - DAY), painAreas: ['ombro'], fatigue: 2 }),
  wellness({ date: iso(NOW - 3 * DAY), painAreas: ['ombro'] }),
];
const fatigueLogs = [1, 2, 3].map(daysAgo => wellness({ date: iso(NOW - daysAgo * DAY), fatigue: 5 }));
const highLoadSessions = [0, 1, 2, 3, 5].map((d, i) => workout(d, 4, 8));
const baselineSessions = [10, 17, 24].map(d => workout(d, 4, 6));
const lowLoadSessions = [workout(1, 1, undefined)];

const overloadCases = [
  ['dor recorrente + carga', highLoadSessions, painLogs],
  ['bom + carga', highLoadSessions, goodWellness],
  ['ausente + carga', highLoadSessions, []],
  ['ruim isolado + pouca carga', lowLoadSessions, badWellness],
  ['vazio', [], []],
  ['fadiga 3 dias', lowLoadSessions, fatigueLogs],
  ['pico de volume', [...highLoadSessions, ...baselineSessions], []],
];
for (const [label, sessions, logs] of overloadCases) {
  const result = assessOverload(sessions, logs, NOW);
  assert.notEqual(result.volumeChange, 'increase', `${label}: nunca aumenta volume`);
}

const painHigh = assessOverload(highLoadSessions, painLogs, NOW);
assert.equal(painHigh.signals.painRecurrence.count, 2);
assert.equal(painHigh.signals.painRecurrence.region, 'ombro');
assert.equal(painHigh.signals.painRecurrence.triggered, true, '2 dores na mesma região em 14 dias');
assert.equal(painHigh.deloadSuggested, true);
assert.equal(painHigh.volumeChange, 'reduce');

const goodHigh = assessOverload(highLoadSessions, goodWellness, NOW);
assert.equal(goodHigh.overload, false, 'bem-estar bom e sem limiar não sugere deload');
assert.equal(goodHigh.volumeChange, 'maintain');

const unknownHigh = assessOverload(highLoadSessions, [], NOW);
assert.equal(unknownHigh.wellness.known, false, 'ausência de wellness é unknown');
assert.equal(unknownHigh.wellness.compromised, false, 'ausência não é mal');
assert.equal(unknownHigh.overload, false, 'ausência não gera alerta sozinha');
assert.equal(unknownHigh.volumeChange, 'maintain', 'ausência é neutra');

const badLow = assessOverload(lowLoadSessions, badWellness, NOW);
assert.equal(badLow.overload, false, 'bem-estar ruim isolado não inventa sobrecarga');
assert.equal(badLow.deloadSuggested, false);
assert.equal(badLow.volumeChange, 'maintain', 'nunca aumenta volume');

const fatigue = assessOverload(lowLoadSessions, fatigueLogs, NOW);
assert.equal(fatigue.signals.fatigueStreak.days, 3);
assert.equal(fatigue.signals.fatigueStreak.triggered, true, '3 dias seguidos de fadiga alta');
assert.equal(fatigue.deloadSuggested, true);

const spike = assessOverload([...highLoadSessions, ...baselineSessions], [], NOW);
assert.equal(spike.signals.volumeSpike.recentWeekSets, 20);
assert.equal(spike.signals.volumeSpike.baselineWeeklySets, 3);
assert.ok((spike.signals.volumeSpike.ratio ?? 0) > 1.5);
assert.equal(spike.signals.volumeSpike.triggered, true, 'volume semanal > 1,5x média de 4 semanas');
assert.equal(spike.deloadSuggested, true);
assert.equal(spike.volumeChange, 'reduce');

// ===== Objetivos: nível atual a partir dos dados, ausência não é zero =====
const records = [
  { id: 'r1', exerciseId: 'pushup', exerciseName: 'Flexão', type: 'reps', value: 15, unit: 'reps', achievedAt: '2026-11-01T00:00:00.000Z', source: 'session', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', schemaVersion: 3 },
  { id: 'r2', exerciseId: 'pushup', exerciseName: 'Flexão', type: 'reps', value: 25, unit: 'reps', achievedAt: '2026-11-20T00:00:00.000Z', source: 'session', createdAt: '2026-11-20T00:00:00.000Z', updatedAt: '2026-11-20T00:00:00.000Z', schemaVersion: 3 },
];
const recordGoal = goal({ id: 'g-record', baseline: 10, criteria: recordCriteria });
const recordEval = evaluateGoal(recordGoal, { records, assessments: [] });
assert.equal(recordEval.currentValue, 25);
assert.equal(recordEval.baseline, 10);
assert.equal(recordEval.percent, 75, 'progresso real com baseline declarado');
assert.equal(recordEval.met, false);
assert.equal(recordEval.evidenceCount, 2);

const emptyEval = evaluateGoal(recordGoal, { records: [], assessments: [] });
assert.equal(emptyEval.currentValue, null, 'sem recorde não vira zero');
assert.equal(emptyEval.percent, null);
assert.equal(emptyEval.met, null);
assert.equal(emptyEval.reason, 'no_data');

const noBaselineGoal = goal({ id: 'g-nb', criteria: recordCriteria });
const noBaselineEval = evaluateGoal(noBaselineGoal, { records: [records[0]], assessments: [] });
assert.equal(noBaselineEval.currentValue, 15);
assert.equal(noBaselineEval.baseline, null);
assert.equal(noBaselineEval.percent, null, 'sem baseline não inventa percentual');
assert.equal(noBaselineEval.met, false);

const reachedEval = evaluateGoal(
  goal({ id: 'g-reached', baseline: 10, criteria: { ...recordCriteria, target: 20 } }),
  { records, assessments: [] }
);
assert.equal(reachedEval.met, true);
assert.equal(reachedEval.percent, 100);

// Habilidade: ausência de status é desconhecida, não 0.
const skillGoal = goal({
  id: 'g-skill', kind: 'skill', target: 1,
  criteria: { type: 'skill', skillId: 'pullup-skill', comparator: 'gte', target: 1 },
});
const mastered = evaluateGoal(skillGoal, { records: [], assessments: [], skillProgress: { 'pullup-skill': 'mastered' } });
assert.equal(mastered.currentValue, 1);
assert.equal(mastered.met, true);
assert.equal(mastered.percent, 100);
const unknownSkill = evaluateGoal(skillGoal, { records: [], assessments: [], skillProgress: {} });
assert.equal(unknownSkill.currentValue, null, 'skill sem status é desconhecida');
assert.equal(unknownSkill.met, null);

// Avaliação: lê métrica crua do protocolo correspondente.
const assessments = [{
  id: 'a1', date: '2026-11-15', kind: 'mobility', protocol: 'mobility-sit-reach-v1',
  raw: { sitReach: 25 }, createdAt: '2026-11-15T00:00:00.000Z', updatedAt: '2026-11-15T00:00:00.000Z', schemaVersion: 3,
}];
const assessmentGoal = goal({
  id: 'g-assess', kind: 'body', target: 30, baseline: 20,
  criteria: { type: 'assessment', assessmentKind: 'mobility', protocol: 'mobility-sit-reach-v1', metric: 'sitReach', comparator: 'gte', target: 30 },
});
const assessmentEval = evaluateGoal(assessmentGoal, { records: [], assessments });
assert.equal(assessmentEval.currentValue, 25);
assert.equal(assessmentEval.percent, 50);
assert.equal(assessmentEval.met, false);

// Vários objetivos simultâneos, independentes.
const multiple = evaluateGoals([recordGoal, skillGoal, assessmentGoal], { records, assessments, skillProgress: { 'pullup-skill': 'mastered' } });
assert.equal(multiple.length, 3);
assert.deepEqual(multiple.map(item => item.goalId), ['g-record', 'g-skill', 'g-assess']);

// ===== Link preventivo: treino do dia -> rotinas existentes =====
const pushDay = [{ id: 'flexao', padrao: 'empurrar-horizontal', adaptacoes: {} }];
const pushJoints = jointsForExercise(pushDay[0]);
assert.deepEqual(pushJoints, ['punho', 'ombro', 'cotovelo']);
const push = preventiveMobilityForExercises(pushDay);
assert.deepEqual(push.joints, ['punho', 'ombro', 'cotovelo']);
const pushRoutineIds = push.routines.map(item => item.routine.id);
assert.ok(pushRoutineIds.includes('prep-punhos-flexoes'), 'punho mapeia para preparação de punhos');
assert.ok(pushRoutineIds.includes('prep-ombros-barras'), 'ombro mapeia para preparação de ombros');
assert.ok(pushRoutineIds.includes('prep-cotovelos-empurrar'), 'cotovelo mapeia para preparação de cotovelos');
assert.equal(push.unmatchedJoints.length, 0);

const legDay = [{ id: 'agachamento', padrao: 'agachamento-pernas', adaptacoes: {} }];
const legs = preventiveMobilityForExercises(legDay);
assert.deepEqual(legs.joints, ['joelho', 'tornozelo', 'quadril']);
const legRoutineIds = legs.routines.map(item => item.routine.id);
assert.ok(legRoutineIds.includes('prep-quadril-joelhos-pernas'), 'pernas mapeiam para preparação de quadril/joelhos');

const empty = preventiveMobilityForExercises([]);
assert.deepEqual(empty.joints, []);
assert.deepEqual(empty.routines, []);

const declaredOnly = [{ id: 'custom', adaptacoes: { punho: ['reg'] } }];
assert.deepEqual(jointsForExercise(declaredOnly[0]), ['punho'], 'adaptação declarada também conta');

// ===== Backup: novas seções aceitas e inválidas recusadas =====
const baseBundle = { version: '3.0.0', schemaVersion: 3, exportedAt: '2026-12-10T00:00:00.000Z', routines: [], history: [], weeklyPlan: {} };
assert.equal(validateBackupBundle(baseBundle).valid, true, 'bundle antigo sem novas seções segue válido');
assert.equal(validateBackupBundle({ ...baseBundle, wellnessLogs: [wellness({ date: '2026-12-10', sleepQuality: 4 })], goals: [recordGoal] }).valid, true, 'bundle com wellness e metas é válido');
assert.equal(validateBackupBundle({ ...baseBundle, wellnessLogs: [wellness({ date: '2026-12-10', sleepHours: 30 })] }).valid, false, 'wellness inválido no backup é recusado');
assert.equal(validateBackupBundle({ ...baseBundle, goals: [goal({ target: NaN, criteria: recordCriteria })] }).valid, false, 'meta inválida no backup é recusada');

console.log('F5 fundação: wellness, objetivos, sobrecarga e link preventivo verificados.');
console.log(`F5 sobrecarga: deload=${painHigh.deloadSuggested} em dor recorrente; ausência known=${unknownHigh.wellness.known} e volume=${unknownHigh.volumeChange}.`);