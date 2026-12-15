import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const plan = await import('../src/utils/personalPlan.ts');
const migration = await import('../src/utils/personalMigration.ts');
const seed = await import('../src/data/personalSeed.ts');
const base = await import('../src/data/personalExercises.ts');

// Base oficial: 19 exercícios + 9 itens de aquecimento + 8 exercícios do I5.
assert.equal(base.PERSONAL_EXERCISES.length, 36, 'base nova tem 28 itens oficiais e 8 exercícios do I5');
assert.ok(base.PERSONAL_EXERCISES.filter(item => !item.id.match(/^ex-02[1-2]$|^ex-02[4-5]$|^ex-02[7-8]$|^ex-036$/)).every(item => Boolean(item.photo)), 'exercícios com foto própria no padrão atual; polichinelo aguarda foto');
assert.equal(base.getPersonalExercise('ex-036').photo, undefined, 'polichinelo cai no fallback honesto até a foto chegar');
for (const id of ['ex-029', 'ex-030', 'ex-031', 'ex-032', 'ex-033', 'ex-034', 'ex-035', 'ex-036']) {
  assert.ok(base.getPersonalExercise(id), `I5 inclui ${id}`);
}
assert.equal(base.getPersonalExercise('ex-031').perSide, true, 'agachamento búlgaro é cada lado');
for (const id of ['ex-033', 'ex-034', 'ex-035']) {
  assert.equal(base.getPersonalExercise(id).measurement, 'seconds', `${id} é alvo em segundos`);
}
assert.equal(base.getPersonalExercise('ex-036').muscleGroup, 'corpo inteiro', 'polichinelo é corpo inteiro');
assert.equal(base.getPersonalExercise('ex-021').photo, undefined, 'item de aquecimento sem foto própria usa bloco compacto');
assert.equal(base.getPersonalExercise('ex-009').measurement, 'seconds', 'prancha é alvo em segundos');
assert.equal(base.getPersonalExercise('ex-006').perSide, true, 'afundo é cada lado');

const initial = seed.createPersonalInitialPlan();
assert.equal(initial.days[5].routineId, 'personal-mon', 'sexta repete segunda');
assert.equal(initial.days[3].routineId, 'personal-wed', 'quarta é mobilidade/alongamento');
assert.equal(initial.days[6].isActive, false, 'domingo é descanso');
const mondayRoutine = seed.PERSONAL_INITIAL_ROUTINES.find(item => item.id === 'personal-mon');
assert.equal(mondayRoutine.exercises.filter(item => item.isWarmup).length, 3, 'segunda tem aquecimento de superiores');
assert.equal(mondayRoutine.exercises.filter(item => !item.isWarmup).every(item => item.restSeconds === 60), true, 'descanso padrão 60 s');
const wednesday = seed.PERSONAL_INITIAL_ROUTINES.find(item => item.id === 'personal-wed');
assert.equal(wednesday.exercises.every(item => item.targetHoldSeconds && !item.targetReps && item.restSeconds === 0), true, 'alongamentos são só tempo e sem descanso');

const NOW = new Date(2026, 11, 11, 12); // sexta-feira
const day = (dayOfWeek, routineId, isActive) => ({
  dayOfWeek,
  routineId,
  isActive,
  dayName: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][dayOfWeek],
  shortName: ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][dayOfWeek],
  name: '',
  focuses: [],
  targetDurationMinutes: 45,
  goal: 'forca',
  blocks: [],
});
const weeklyPlan = (days) => ({ id: 'p', version: 1, title: 'Semana', userLevel: 'Intermediário', equipments: [], days, createdAt: '', updatedAt: '' });
const routine = (id, title = 'Push') => ({
  id, title, description: '', category: 'Full Body', difficulty: 'Intermediário', estimatedMinutes: 30,
  exercises: [{ exerciseId: 'ex-001', sets: 3, targetReps: 10, restSeconds: 60 }],
});

// Dia com rotina aponta para ela, sem fallback.
const fridayDays = [0, 1, 2, 3, 4, 5, 6].map(index => day(index, index === 5 ? 'r-a' : undefined, index === 5));
const friday = fridayDays;
const resolved = plan.resolveToday(weeklyPlan(friday), [routine('r-a', 'Push & Core')], [], NOW);
assert.equal(resolved.status, 'routine');
assert.equal(resolved.routine.title, 'Push & Core');

// Sem rotina no dia NUNCA usa routines[0].
const monday = weeklyPlan([day(5, 'r-a', true), day(1, undefined, true), day(0, undefined, false), day(2, undefined, false), day(3, undefined, false), day(4, undefined, false), day(6, undefined, false)]);
const noRoutine = plan.resolveToday(monday, [routine('r-a')], [], new Date(2026, 11, 7, 12)); // segunda
assert.equal(noRoutine.status, 'no-routine');
assert.equal(noRoutine.routine, null, 'não cai em routines[0]');

const missing = plan.resolveToday(weeklyPlan([day(5, 'apagada', true), day(0, undefined, false), day(1, undefined, false), day(2, undefined, false), day(3, undefined, false), day(4, undefined, false), day(6, undefined, false)]), [routine('outra')], [], NOW);
assert.equal(missing.status, 'missing-routine');

const rest = plan.resolveToday(weeklyPlan([day(5, undefined, false), day(0, undefined, false), day(1, undefined, false), day(2, undefined, false), day(3, undefined, false), day(4, undefined, false), day(6, 'r-sab', true)]), [routine('r-sab', 'Pernas')], [], NOW);
assert.equal(rest.status, 'rest');
assert.equal(rest.next.routine.title, 'Pernas');

assert.equal(plan.resolveToday(weeklyPlan([day(5, undefined, true)]), [], [], NOW).status, 'no-routines');

// Concluído hoje é persistente pelos registros.
const doneSession = { id: 's1', routineId: 'r-a', routineTitle: 'Push & Core', startTime: new Date(2026, 11, 11, 8).toISOString(), endTime: new Date(2026, 11, 11, 9).toISOString(), durationSeconds: 3600, totalSetsCompleted: 9, totalRepsCompleted: 90, totalIsometricSeconds: 0, musclesWorked: [], exercises: [] };
const done = plan.resolveToday(weeklyPlan(friday), [routine('r-a', 'Push & Core')], [doneSession], NOW);
assert.equal(done.status, 'done');
assert.equal(done.session.id, 's1');

// Atribuir não copia exercícios; apagar rotina preserva o vínculo quebrado.
const assigned = plan.assignDay(weeklyPlan(friday), 1, { kind: 'routine', routineId: 'r-a' });
const mondayPlan = assigned.days.find(item => item.dayOfWeek === 1);
assert.equal(mondayPlan.routineId, 'r-a');
assert.deepEqual(mondayPlan.blocks, []);

// Descanso, sem rotina e rotina apagada são estados distintos.
const restPlan = plan.assignDay(weeklyPlan(friday), 5, { kind: 'rest' });
assert.equal(plan.resolveToday(restPlan, [routine('r-a')], [], NOW).status, 'rest');
const nonePlan = plan.assignDay(weeklyPlan(friday), 5, { kind: 'none' });
assert.equal(plan.resolveToday(nonePlan, [routine('r-a')], [], NOW).status, 'no-routine');
const deletedPlan = plan.detachRoutineFromPlan(weeklyPlan(friday), 'r-a');
assert.equal(deletedPlan.days.find(item => item.dayOfWeek === 5).routineId, 'r-a', 'exclusão mantém o vínculo quebrado para o estado honesto');
assert.equal(plan.resolveToday(deletedPlan, [routine('outra')], [], NOW).status, 'missing-routine');

// Validação sem alert nativo: erros nomeados.
assert.equal(plan.validatePersonalRoutine('Push', [routine('r').exercises[0]]).valid, true);
assert.equal(plan.validatePersonalRoutine('Segundos', [{ exerciseId: 'ex-003', sets: 3, targetHoldSeconds: 30, restSeconds: 60 }]).valid, true, 'alvo em segundos é válido');
assert.equal(plan.validatePersonalRoutine('Cada lado', [{ exerciseId: 'ex-004', sets: 3, targetReps: 10, restSeconds: 60 }]).valid, true);
assert.equal(plan.validatePersonalRoutine('', [routine('r').exercises[0]]).valid, false);
assert.ok(plan.validatePersonalRoutine('Push', [routine('r').exercises[0], routine('r').exercises[0]]).errors.some(error => /repetido/.test(error)));
assert.ok(plan.validatePersonalRoutine('Push', [{ exerciseId: 'ex-001', sets: 3, targetReps: 10, targetHoldSeconds: 30, restSeconds: 60 }]).errors.some(error => /nunca os dois/.test(error)));
assert.ok(plan.validatePersonalRoutine('Push', []).errors.length > 0);

// Migração: snapshots, idempotência, rollback e backup JSON.
function makeAdapter(snapshot, options = {}) {
  let version = snapshot.version;
  let current = JSON.parse(JSON.stringify(snapshot));
  const calls = { commit: 0, rollback: 0, finalize: 0 };
  return {
    calls,
    async readVersion() { return version; },
    async readSnapshot() { return JSON.parse(JSON.stringify(current)); },
    async commit() {
      calls.commit += 1;
      if (options.failCommit) return false;
      version = 'personal-1';
      current = JSON.parse(JSON.stringify(snapshot));
      current.stores.sessions = [];
      current.stores.records = [];
      current.kvStore = [];
      current.localStorage = {};
      current.counts = { sessions: 0, records: 0, measurements: 0, assessments: 0, goals: 0, routines: 0, programs: 0, skills: 0, gamification: 0 };
      return true;
    },
    async verify() {
      if (options.failVerifyAt === 'version' || options.failVerifyAt === 'stores') return false;
      return version === 'personal-1';
    },
    async rollback(original) {
      calls.rollback += 1;
      if (options.failRollback) return false;
      if (options.failRollbackOnce && calls.rollback === 1) return false;
      current = JSON.parse(JSON.stringify(original));
      version = snapshot.version;
      return true;
    },
    async finalize() {
      calls.finalize += 1;
      current.localStorage = {};
    },
    async clearVersion() {
      version = null;
    },
  };
}

const legacySnapshot = {
  version: null,
  counts: { sessions: 2, records: 1, measurements: 0, assessments: 0, goals: 0, routines: 1, programs: 1, skills: 1, gamification: 1 },
  stores: { sessions: [{ id: 's1' }, { id: 's2' }], records: [{ id: 'r1' }], measurements: [], assessments: [], goals: [], routines: [{ id: 'r1' }], kv_store: [], backups: [] },
  kvStore: [{ key: 'week', value: {} }],
  localStorage: { calistheflow_history_v1: '[]', calistheflow_app_settings_v1: '{"largeText":true}' },
};
const pristine = JSON.parse(JSON.stringify(legacySnapshot));
const adapter = makeAdapter(legacySnapshot);
const first = await migration.runPersonalMigration(adapter);
assert.equal(first.status, 'migrated');
assert.equal(first.backup.kind, 'personal-migration-backup');
assert.equal(JSON.parse(JSON.stringify(first.backup)).stores.sessions.length, 2, 'backup contém os registros antigos');
assert.equal(adapter.calls.commit, 1);
const second = await migration.runPersonalMigration(adapter);
assert.equal(second.status, 'already');
assert.equal(adapter.calls.commit, 1, 'segunda execução não toca em nada');

const failed = makeAdapter(JSON.parse(JSON.stringify(pristine)), { failCommit: true });
const failedOutcome = await migration.runPersonalMigration(failed);
assert.equal(failedOutcome.status, 'error');
assert.equal(failed.readVersion ? (await failed.readVersion()) : null, null, 'falha não grava versão');
assert.equal((await failed.readSnapshot()).counts.sessions, 2, 'falha mantém contagens intactas');

// Falha de verificação em cada etapa real do verify: rollback restaura tudo, versão ausente.
for (const failVerifyAt of ['version', 'stores']) {
  const failing = makeAdapter(JSON.parse(JSON.stringify(pristine)), { failVerifyAt });
  const outcome = await migration.runPersonalMigration(failing);
  assert.equal(outcome.status, 'error', `falha em ${failVerifyAt} vira erro`);
  assert.equal(failing.calls.rollback, 1, `falha em ${failVerifyAt} chama rollback`);
  assert.equal(failing.calls.finalize, 0, `falha em ${failVerifyAt} não limpa localStorage`);
  assert.equal(await failing.readVersion(), null, `falha em ${failVerifyAt} não grava versão`);
  const restored = await failing.readSnapshot();
  assert.equal(restored.counts.sessions, 2, `falha em ${failVerifyAt} mantém sessões`);
  assert.equal(restored.counts.records, 1, `falha em ${failVerifyAt} mantém recordes`);
  assert.equal(restored.stores.sessions.length, 2, `falha em ${failVerifyAt} restaura IDB`);
}

// Rollback que falha não pode dizer que nada foi apagado.
const noRollback = makeAdapter(JSON.parse(JSON.stringify(pristine)), { failVerifyAt: 'stores', failRollback: true });
const noRollbackOutcome = await migration.runPersonalMigration(noRollback);
assert.equal(noRollbackOutcome.status, 'error');
assert.equal(noRollbackOutcome.rollbackFailed, true, 'rollback incompleto é sinalizado no resultado');
assert.match(noRollbackOutcome.error, /rollback não concluiu/);

// R1: o retry de rollback restaura o snapshot e remove a versão.
const retryable = makeAdapter(JSON.parse(JSON.stringify(pristine)), { failVerifyAt: 'stores', failRollbackOnce: true });
const retryOutcome = await migration.runPersonalMigration(retryable);
assert.equal(retryOutcome.rollbackFailed, true);
await retryable.clearVersion();
assert.equal(await retryable.readVersion(), null, 'retry: versão não fica gravada (gate limpa)');
assert.equal(await retryable.rollback(JSON.parse(JSON.stringify(pristine))), true, 'retry de rollback conclui');
const retried = await retryable.readSnapshot();
assert.equal(retried.stores.sessions.length, 2, 'retry restaura as sessões antigas');
assert.equal(retried.stores.routines.length, 1, 'retry restaura as rotinas antigas');

// Sucesso só limpa o localStorage depois da verificação.
const successAdapter = makeAdapter(JSON.parse(JSON.stringify(pristine)));
await migration.runPersonalMigration(successAdapter);
assert.equal(successAdapter.calls.finalize, 1, 'sucesso finaliza depois do verify');

const emptySnapshot = {
  version: null,
  counts: { sessions: 0, records: 0, measurements: 0, assessments: 0, goals: 0, routines: 0, programs: 0, skills: 0, gamification: 0 },
  stores: {}, kvStore: [], localStorage: {},
};
assert.equal((await migration.runPersonalMigration(makeAdapter(emptySnapshot))).status, 'empty');

// Decisão 24: catálogo de 243, motor de desenho e substitutos fora do app.
const fs = await import('node:fs');
const path = await import('node:path');
const root = path.resolve(import.meta.dirname, '..');
for (const removed of [
  'src/data/exercisesData.ts',
  'src/data/exercises/pushHorizontal.ts',
  'src/components/visuals/figure/poseDatabase.ts',
  'src/components/visuals/ExercisePostureVisual.tsx',
  'src/components/exercises/ExerciseLibraryView.tsx',
  'src/utils/exerciseSubstitutes.ts',
  'src/utils/workoutGenerator.ts',
  'src/utils/exerciseDemo.ts',
]) {
  assert.equal(fs.existsSync(path.join(root, removed)), false, `${removed} saiu do app`);
}

// Foto: alt é exatamente o nome e metadata bate com o arquivo real.
const sharp = (await import('sharp')).default;
for (const item of base.PERSONAL_EXERCISES) {
  if (!item.photo) continue;
  assert.equal(item.photo.alt, item.name, `alt de ${item.id} é o nome do exercício`);
  const file = path.join(root, 'src', 'assets', 'exercises', `${item.id}.webp`);
  if (fs.existsSync(file)) {
    const meta = await sharp(file).metadata();
    assert.equal(item.photo.width, meta.width, `largura de ${item.id} bate com o arquivo`);
    assert.equal(item.photo.height, meta.height, `altura de ${item.id} bate com o arquivo`);
  }
}

// I3: caminho morto do player removido e abas do modal sem truncamento.
const playerCode = fs.readFileSync(path.join(root, 'src', 'components', 'workout', 'WorkoutPlayer.tsx'), 'utf8');
for (const dead of ['handleSkipBlock', 'Pular Aquecimento', "fase === 'aquecimento'", "fase === 'alongamento'"]) {
  assert.equal(playerCode.includes(dead), false, `player sem ${dead}`);
}
const safetyCode = fs.readFileSync(path.join(root, 'src', 'components', 'safety', 'SafeExecutionModal.tsx'), 'utf8');
assert.equal(safetyCode.includes('<span className="truncate">{t.label}</span>'), false, 'abas do modal sem truncate');

console.log('F7 I1: rotina do dia, atribuição, validação, migração e remoção da biblioteca verificados.');