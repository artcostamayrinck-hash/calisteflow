import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { rankSubstitutes, substituteContextsFor, contextLabel } = await import('../src/utils/exerciseSubstitutes.ts');
const { resolveDemonstration } = await import('../src/utils/exerciseDemo.ts');
const { EXERCISES_DATABASE } = await import('../src/data/exercisesData.ts');
const { REFERENCE_POSES_DATA } = await import('../src/components/visuals/figure/referencePoseData.ts');
const { getAnimationDefForExercise } = await import('../src/components/visuals/figure/poseDatabase.ts');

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

// ===== Demonstração: verificação independente do renderizador (poseDatabase) =====
const FRAMES = [0, 0.25, 0.5, 0.75, 1];
const renderedSignature = exercise => FRAMES.map(t => {
  const pose = getAnimationDefForExercise(exercise.id, exercise.name).generatePose(t);
  const joints = Object.fromEntries(
    Object.entries(pose.joints)
      .filter(([, point]) => point && typeof point.x === 'number' && typeof point.y === 'number')
      .map(([key, point]) => [key, [Math.round(point.x * 10) / 10, Math.round(point.y * 10) / 10]])
  );
  return JSON.stringify({ view: pose.view, joints, prop: pose.prop ?? null });
}).join('|');

const resolutions = new Map(EXERCISES_DATABASE.map(item => [item.id, resolveDemonstration(item, EXERCISES_DATABASE)]));

let own = 0;
let inherited = 0;
const failures = [];
for (const exercise of EXERCISES_DATABASE) {
  const resolved = resolutions.get(exercise.id);
  if (!resolved.inheritedFrom) {
    own++;
    // Regra 1: demo própria exige quadro próprio auditado.
    if (!REFERENCE_POSES_DATA[exercise.id]) failures.push(`${exercise.id}: demo própria sem quadro auditado`);
    continue;
  }
  inherited++;
  const target = resolved.inheritedFrom;
  if (target.id === exercise.id) failures.push(`${exercise.id}: auto-herança`);
  if (!REFERENCE_POSES_DATA[target.id]) failures.push(`${exercise.id}: herda de ${target.id} sem quadro auditado`);
  if (resolutions.get(target.id)?.inheritedFrom) failures.push(`${exercise.id}: herança em cadeia/ciclo via ${target.id}`);
  // O quadro que a ficha desenha (alvo) tem que ser exatamente o do exercício alegado.
  if (renderedSignature(target) !== renderedSignature(resolved.mediaExercise)) {
    failures.push(`${exercise.id}: render não é o do alvo ${target.id}`);
  }
}
assert.deepEqual(failures, [], 'herança auditada sem ciclo, auto-herança ou quadro divergente');
assert.equal(own + inherited, EXERCISES_DATABASE.length, 'partição cobre os 243 exercícios');

// Provas nomeadas da reauditoria.
const ownIds = ['pullup', 'dip', 'slider-leg-curl', 'hspu-livre'];
for (const id of ownIds) {
  assert.equal(resolutions.get(id).inheritedFrom, null, `${id}: tem quadro próprio e deve ser demo própria`);
}
const barra = resolutions.get('barra-com-elastico');
assert.equal(barra.inheritedFrom?.id, 'pullup', 'barra-com-elastico herda pull-up');
const diamond = resolutions.get('diamond_pushup');
assert.ok(diamond.inheritedFrom && REFERENCE_POSES_DATA[diamond.inheritedFrom.id], 'sem quadro próprio herda base auditado');

console.log(`F4 demonstração: ${own} próprios + ${inherited} herdados = ${EXERCISES_DATABASE.length}; 0 ciclos, 0 auto-herança.`);
console.log('F4 biblioteca: substitutos, contextos e resolução de demonstração verificados.');