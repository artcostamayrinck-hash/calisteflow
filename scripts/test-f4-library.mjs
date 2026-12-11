import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { rankSubstitutes, substituteContextsFor, contextLabel } = await import('../src/utils/exerciseSubstitutes.ts');
const { resolveDemonstration, hasAuditedFrames, sameDemonstrationVisual } = await import('../src/utils/exerciseDemo.ts');
const { EXERCISES_DATABASE } = await import('../src/data/exercisesData.ts');

const base = {
  id: 'base', name: 'Base', category: 'Push', difficulty: 'Iniciante', type: 'reps',
  primaryMuscles: ['peito'], secondaryMuscles: [], defaultSets: 3, defaultReps: 10, defaultRestSeconds: 60,
  description: '', executionSteps: [{ step: 1, title: 'Passo', description: 'Faça' }], commonMistakes: [], breathingTip: '', animationType: 'pushup',
  fase: 'treino', padrao: 'empurrar-horizontal', equipamento: ['nenhum'],
};

const all = [
  { ...base, id: 'base' },
  { ...base, id: 'reg', name: 'Regressão', difficulty: 'Iniciante', adaptacoes: {} },
  { ...base, id: 'same', name: 'Mesmo padrão', difficulty: 'Intermediário' },
  { ...base, id: 'other', name: 'Outro padrão', padrao: 'puxar-horizontal', primaryMuscles: ['costas'] },
  { ...base, id: 'registered', name: 'Registrada', difficulty: 'Avançado' },
  { ...base, id: 'extra1', name: 'Extra 1' },
  { ...base, id: 'extra2', name: 'Extra 2' },
];

const source = {
  ...base,
  adaptacoes: { punho: ['registered'], 'sem-barra': [] },
  equipamento: ['barra'],
};

const ranked = rankSubstitutes('punho', source, all);
assert.equal(ranked.length, 3, 'teto de 3 substitutos');
assert.equal(ranked[0].exercise.id, 'registered', 'adaptação registrada vem primeiro');
assert.equal(ranked[0].explicitlyRegistered, true);
assert.ok(ranked.every(item => item.exercise.id !== source.id), 'não sugere o próprio exercício');
assert.equal(new Set(ranked.map(item => item.exercise.id)).size, ranked.length, 'sem duplicados');

const noData = rankSubstitutes('nanico', source, all);
assert.equal(noData.length, 0, 'contexto sem dado não inventa substituto');

const contexts = substituteContextsFor(source, all);
assert.ok(contexts.some(item => item.context === 'punho'), 'contexto registrado aparece');
assert.ok(contexts.some(item => item.context === 'sem-barra'), 'contexto de equipamento derivado aparece');
assert.ok(contexts.every(item => item.matches.length > 0), 'contexto exibido sempre tem substituto real');
assert.equal(contextLabel('punho'), 'Desconforto no punho');

// Demo própria: exercício com quadro auditado e desenho distinto do base.
const own = EXERCISES_DATABASE.find(item => item.id === 'flexao-aberta');
const ownResolved = resolveDemonstration(own, EXERCISES_DATABASE);
assert.equal(hasAuditedFrames(own.id), true, 'flexão aberta tem quadro próprio auditado');
assert.equal(ownResolved.inheritedFrom, null, 'exercício com desenho próprio não herda');
assert.equal(ownResolved.mediaExercise.id, own.id, 'demo própria desenha o próprio exercício');

// B7: quadro próprio idêntico ao base não é demo própria; herda e rotula.
for (const id of ['barra-com-elastico', 'dead-hang-toalha', 'hip-thrust-banco', 'remada-argolas']) {
  const item = EXERCISES_DATABASE.find(ex => ex.id === id);
  const resolved = resolveDemonstration(item, EXERCISES_DATABASE);
  assert.ok(resolved.inheritedFrom, `${id}: desenho igual ao base precisa herdar e rotular`);
  assert.equal(resolved.mediaExercise.id, resolved.inheritedFrom.id, `${id}: desenha o base`);
  assert.equal(sameDemonstrationVisual(id, resolved.inheritedFrom.id), true, `${id}: quadro é o mesmo do base`);
}

// Regra de honestidade: todo exercício sem quadro próprio audita a herança, nunca a demo própria.
const unlabeled = EXERCISES_DATABASE.filter(item => !hasAuditedFrames(item.id)
  && resolveDemonstration(item, EXERCISES_DATABASE).inheritedFrom === null);
assert.deepEqual(unlabeled.map(item => item.id), [], 'nenhum exercício sem quadro auditado exibe demo sem rótulo');

// Toda demo herdada aponta para um exercício com quadro auditado.
const badInheritance = EXERCISES_DATABASE
  .map(item => resolveDemonstration(item, EXERCISES_DATABASE))
  .filter(resolved => resolved.inheritedFrom && !hasAuditedFrames(resolved.inheritedFrom.id));
assert.equal(badInheritance.length, 0, 'herança sempre vem de quadro auditado');

console.log('F4 biblioteca: substitutos, contextos e resolução de demonstração verificados.');