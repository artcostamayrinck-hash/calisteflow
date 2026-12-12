import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const progression = await import('../src/utils/progressionSuggestion.ts');
const reminder = await import('../src/utils/reminderEngine.ts');

const routine = {
  id: 'r1', title: 'Segunda', description: '', category: 'Full Body', difficulty: 'Intermediário',
  estimatedMinutes: 30, exercises: [
    { exerciseId: 'ex-001', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 60 },
    { exerciseId: 'ex-009', sets: 3, secondsMin: 20, secondsMax: 30, restSeconds: 60 },
    { exerciseId: 'ex-003', sets: 3, targetReps: 10, restSeconds: 60 },
  ],
};
const now = new Date('2026-12-12T12:00:00.000Z');
const day = offset => new Date(now.getTime() - offset * 86400000).toISOString();
const session = (id, offset, sets, extra = {}) => ({
  id, routineId: 'r1', routineTitle: 'Segunda', startTime: day(offset), endTime: day(offset),
  durationSeconds: 1200, exercises: sets.map(item => ({
    exerciseId: item.exerciseId, exerciseName: item.exerciseId, completed: true,
    sets: item.values.map((value, index) => ({ setNumber: index + 1, completed: true, ...(item.kind === 'reps' ? { completedReps: value } : { completedSeconds: value }) })),
  })), totalSetsCompleted: sets.length, totalRepsCompleted: 0, totalIsometricSeconds: 0, musclesWorked: [],
  ...extra,
});
const topReps = { exerciseId: 'ex-001', kind: 'reps', values: [12, 12, 12] };
const topSeconds = { exerciseId: 'ex-009', kind: 'seconds', values: [30, 30, 30] };
const normalReps = { exerciseId: 'ex-003', kind: 'reps', values: [10, 10, 10] };

// 1. Duas sessões seguidas no topo geram exatamente uma sugestão por exercício.
const base = [session('s2', 1, [topReps, topSeconds, normalReps]), session('s1', 2, [topReps, topSeconds, normalReps])];
const result = progression.computeProgressionSuggestions({ history: base, routines: [routine], wellness: [], now, daysUsing: { r1: 2 } });
assert.equal(result.suggestions.length, 3, 'três exercícios com faixa no topo geram três sugestões');
const reps = result.suggestions.find(item => item.exerciseId === 'ex-001');
assert.equal(reps.toMin, 10);
assert.equal(reps.toMax, 14);
assert.equal(reps.fromText, '8-12');
assert.equal(reps.daysUsing, 2);
const seconds = result.suggestions.find(item => item.exerciseId === 'ex-009');
assert.equal(seconds.toMin, 30);
assert.equal(seconds.toMax, 40);
const single = result.suggestions.find(item => item.exerciseId === 'ex-003');
assert.equal(single.fromText, '10', 'valor único vale como mínimo igual ao máximo');

// 2. Uma sessão só, série abaixo do topo ou faixa ausente não sugerem.
assert.equal(progression.computeProgressionSuggestions({ history: [base[0]], routines: [routine], wellness: [], now }).suggestions.length, 0);
const below = [session('s2', 1, [{ ...topReps, values: [12, 11, 12] }]), session('s1', 2, [topReps])];
assert.equal(progression.computeProgressionSuggestions({ history: below, routines: [routine], wellness: [], now }).suggestions.filter(item => item.exerciseId === 'ex-001').length, 0);
const noRange = [{ ...routine, exercises: [{ exerciseId: 'ex-001', sets: 3, restSeconds: 60 }] }];
assert.equal(progression.computeProgressionSuggestions({ history: base, routines: noRange, wellness: [], now }).suggestions.length, 0);

// 3. Regra dura da F5: recuperação ruim nos últimos 3 dias bloqueia.
const poorRecovery = [{ id: 'w1', date: day(1).slice(0, 10), recovery: 1, createdAt: day(1), updatedAt: day(1), schemaVersion: 3 }];
const blocked = progression.computeProgressionSuggestions({ history: base, routines: [routine], wellness: poorRecovery, now });
assert.equal(blocked.suggestions.length, 0, 'recuperação ruim suprime a sugestão');
assert.ok(blocked.blocked.length > 0 && blocked.blocked[0].reasons.includes('recuperacao_ruim'));

// 4. Dor na última sessão bloqueia mesmo com 2 sessões no topo.
const painSession = [session('s3', 0, [topReps], { jointPainFeedback: ['ombro'] }), ...base];
const withPain = progression.computeProgressionSuggestions({ history: painSession, routines: [routine], wellness: [], now });
assert.equal(withPain.suggestions.length, 0, 'dor na última sessão suprime a sugestão');
assert.ok(withPain.blocked.some(item => item.reasons.includes('dor_ultima_sessao')));

// 5. Deixar como está adia até 2 novas sessões qualificadas.
const key = progression.progressionKey('r1', 'ex-001');
const dismissedAtTwo = progression.computeProgressionSuggestions({ history: base, routines: [routine], wellness: [], now, dismissed: { [key]: 2 } });
assert.equal(dismissedAtTwo.suggestions.filter(item => item.exerciseId === 'ex-001').length, 0, 'adiada não volta na hora');
const threeQualified = [session('s3', 0, [topReps, topSeconds, normalReps]), ...base];
const afterOne = progression.computeProgressionSuggestions({ history: threeQualified, routines: [routine], wellness: [], now, dismissed: { [key]: 2 } });
assert.equal(afterOne.suggestions.filter(item => item.exerciseId === 'ex-001').length, 0, 'uma nova sessão ainda não traz de volta');
const fourQualified = [session('s4', 0, [topReps, topSeconds, normalReps]), ...threeQualified];
const afterTwo = progression.computeProgressionSuggestions({ history: fourQualified, routines: [routine], wellness: [], now, dismissed: { [key]: 2 } });
assert.equal(afterTwo.suggestions.filter(item => item.exerciseId === 'ex-001').length, 1, 'duas novas sessões trazem de volta');

// Lembrete: desligado por padrão, respeita descanso, dias e dia sem rotina.
const plan = {
  id: 'p', version: 1, title: 'Semana', userLevel: 'Iniciante', equipments: [], createdAt: '', updatedAt: '',
  days: [
    { dayOfWeek: 1, routineId: 'r1', isActive: true, state: 'routine', dayName: 'Segunda', shortName: 'SEG', name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [] },
    { dayOfWeek: 2, routineId: undefined, isActive: false, state: 'rest', dayName: 'Terça', shortName: 'TER', name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [] },
    { dayOfWeek: 3, routineId: undefined, isActive: false, state: 'none', dayName: 'Quarta', shortName: 'QUA', name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [] },
  ],
};
const monday = new Date(2026, 11, 14, 10, 0, 0);
const defaultSettings = reminder.defaultReminderSettings(plan);
assert.equal(defaultSettings.enabled, false, 'lembrete começa desligado');
assert.deepEqual(defaultSettings.days, [1], 'dias padrão são os dias ativos da Semana');

const mondayReminder = reminder.nextReminder({ ...defaultSettings, enabled: true, time: '18:00' }, plan, [routine], monday);
assert.equal(mondayReminder.kind, 'routine');
assert.equal(mondayReminder.text, 'Treino de hoje: Segunda');
assert.equal(mondayReminder.at.getDay(), 1);
assert.equal(mondayReminder.at.getHours(), 18);

const tuesday = new Date(2026, 11, 15, 10, 0, 0);
const restSkip = reminder.nextReminder({ ...defaultSettings, enabled: true, days: [2], time: '18:00' }, plan, [routine], tuesday);
assert.equal(restSkip.at, null, 'dia de descanso não gera lembrete');

const emptySkip = reminder.nextReminder({ ...defaultSettings, enabled: true, days: [3], time: '18:00' }, plan, [routine], new Date(2026, 11, 16, 10, 0, 0));
assert.equal(emptySkip.at, null, 'dia sem rotina não lembra por padrão');
const emptyWarn = reminder.nextReminder({ ...defaultSettings, enabled: true, days: [3], time: '18:00', notifyEmptyDay: true }, plan, [routine], new Date(2026, 11, 16, 10, 0, 0));
assert.equal(emptyWarn.text, 'Nenhuma rotina atribuída hoje');

const preview = reminder.reminderPreview({ ...defaultSettings, enabled: true, time: '18:00' }, plan, [routine], monday);
assert.match(preview, /segunda, 18:00: Treino de hoje: Segunda/);
assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(preview), false, 'texto sem emoji');
assert.equal(reminder.reminderPreview(defaultSettings, plan, [routine], monday), 'Lembrete desligado. Nada é agendado no aparelho.');

const fs = await import('node:fs');
const path = await import('node:path');
const root = path.resolve(import.meta.dirname, '..');
const playerCode = fs.readFileSync(path.join(root, 'src', 'components', 'workout', 'WorkoutPlayer.tsx'), 'utf8');
assert.ok(playerCode.includes('if (restTime <= 0)'), 'player pula a tela de cronômetro quando o descanso é 0');
assert.ok(playerCode.includes('handleAdjustRest(30)'), 'player estende o descanso em 30 s');
assert.ok(playerCode.includes('Pular descanso'), 'player tem pular descanso');
const editorCode = fs.readFileSync(path.join(root, 'src', 'components', 'routines', 'RoutineEditorModal.tsx'), 'utf8');
for (const marker of ['Descanso entre séries', 'Use um valor entre 0 e 300 segundos', '[30, 60, 90, 120]']) {
  assert.ok(editorCode.includes(marker), `editor cobre ${marker}`);
}
const gateCode = fs.readFileSync(path.join(root, 'src', 'components', 'pwa', 'PersonalMigrationGate.tsx'), 'utf8');
assert.ok(gateCode.includes('retryRollback') && gateCode.includes('clearVersion'), 'R1: retry de rollback e limpeza da versão no gate');
const swCode = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
assert.ok(swCode.includes('SCHEDULE_REMINDER') && swCode.includes('showNotification'), 'service worker agenda lembrete local');

console.log('F7 I4: progressão (2 sessões, bloqueio F5, adiamento) e lembrete local verificados.');