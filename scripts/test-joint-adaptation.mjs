import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const {
  getRecentDiscomfort,
  buildJointSafeRoutine,
  countAdaptableExercises,
  findJointAlternative,
} = await import('../src/utils/jointAdaptation.ts');

const now = new Date('2026-12-03T12:00:00.000Z').getTime();
const daysAgo = days => new Date(now - days * 86400000).toISOString();

const routine = {
  id: 'teste-adaptacao',
  title: 'Teste',
  description: '',
  category: 'Full Body',
  difficulty: 'Iniciante',
  estimatedMinutes: 20,
  exercises: [
    { exerciseId: 'pushup', sets: 3, targetReps: 10, restSeconds: 60 },
    { exerciseId: 'plank', sets: 3, targetHoldSeconds: 30, restSeconds: 45 },
  ],
};

assert.equal(getRecentDiscomfort([], [], now), null, 'sem registros nao ha desconforto');

const recentHistory = [
  {
    id: 'sessao-1',
    routineId: 'r',
    routineTitle: 'Treino',
    startTime: daysAgo(2),
    endTime: daysAgo(2),
    durationSeconds: 1200,
    exercises: [],
    totalSetsCompleted: 6,
    totalRepsCompleted: 60,
    totalIsometricSeconds: 0,
    musclesWorked: [],
    jointPainFeedback: ['punho'],
  },
];

const summary = getRecentDiscomfort(recentHistory, [], now);
assert.ok(summary, 'treino recente com dor deve ser detectado');
assert.deepEqual(summary.joints, ['punho']);
assert.deepEqual(summary.labels, ['punho']);

const oldHistory = [{ ...recentHistory[0], id: 'antiga', endTime: daysAgo(30), startTime: daysAgo(30) }];
assert.equal(getRecentDiscomfort(oldHistory, [], now), null, 'registro antigo deve ser ignorado');

const diary = [
  {
    id: 'diary-1',
    date: '2026-12-02',
    workoutSessionId: 'sessao-1',
    feeling: 'desconforto',
    observations: 'Treino concluido',
    difficulties: 'Desconforto citado: joelho',
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
  },
];
const diarySummary = getRecentDiscomfort([], diary, now);
assert.ok(diarySummary, 'diario com desconforto deve ser detectado');
assert.deepEqual(diarySummary.joints.sort(), ['joelho']);
assert.equal(diarySummary.fromDiary, true);

const combined = getRecentDiscomfort(recentHistory, diary, now);
assert.deepEqual(combined.joints.sort(), ['joelho', 'punho'], 'treino e diario se somam');

const alternative = findJointAlternative('pushup', ['punho']);
assert.ok(alternative, 'pushup deve ter alternativa para punho');
assert.notEqual(alternative.exercise.id, 'pushup');
assert.equal(alternative.joint, 'punho');

assert.equal(countAdaptableExercises(routine, ['punho']), 1, 'apenas um exercicio carrega o punho');

const adapted = buildJointSafeRoutine(routine, ['punho']);
assert.equal(adapted.swaps.length, 1);
assert.equal(adapted.swaps[0].fromId, 'pushup');
assert.equal(adapted.routine.exercises[0].exerciseId, adapted.swaps[0].toId);
assert.match(adapted.routine.exercises[0].notes, /punho/);
assert.equal(adapted.routine.exercises[1].exerciseId, 'plank', 'exercicio sem carga no punho permanece');

const untouched = buildJointSafeRoutine(routine, ['joelho']);
assert.equal(untouched.swaps.length, 0, 'sem articulacao correspondente nada muda');

console.log('OK: adaptacao por desconforto articular (6 verificacoes)');
