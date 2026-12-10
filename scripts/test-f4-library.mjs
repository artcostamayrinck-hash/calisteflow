import assert from 'node:assert/strict';
import { rankSubstitutes, substituteContextsFor, contextLabel } from '../src/utils/exerciseSubstitutes.ts';
import { resolveDemonstration } from '../src/utils/exerciseDemo.ts';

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

// Demo própria: exercício base.
const own = resolveDemonstration({ ...base, id: 'own', progressoes: ['child'] }, all);
assert.equal(own.inheritedFrom, null);
assert.equal(own.mediaExercise.id, 'own');

// Demo herdada: folha sem quadro próprio, mesmo caminho do pai.
const parent = { ...base, id: 'parent', variacoes: ['leaf'], animationType: 'pushup' };
const leaf = { ...base, id: 'leaf', name: 'Folha', difficulty: 'Intermediário', variacoes: [], progressoes: [], animationType: 'pushup' };
const inherited = resolveDemonstration(leaf, [parent, leaf]);
assert.equal(inherited.inheritedFrom?.id, 'parent', 'variação herda o movimento base');
assert.equal(inherited.mediaExercise.id, 'parent');

// Demo própria quando o caminho articular muda.
const changed = resolveDemonstration({ ...leaf, id: 'leaf2', padrao: 'puxar-horizontal' }, [{ ...parent, variacoes: ['leaf2'] }, { ...leaf, id: 'leaf2', padrao: 'puxar-horizontal' }]);
assert.equal(changed.inheritedFrom, null, 'mudança de padrão não herda');
assert.equal(changed.mediaExercise.id, 'leaf2');

// Sem ficha: sem demonstração específica, sem inventar quadro.
const noSteps = resolveDemonstration({ ...leaf, id: 'leaf3', executionSteps: [] }, [parent]);
assert.equal(noSteps.hasSpecific, false);

console.log('F4 biblioteca: substitutos, contextos e resolução de demonstração verificados.');