import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { rankSubstitutes, substituteContextsFor, contextLabel } = await import('../src/utils/exerciseSubstitutes.ts');
const { resolveDemonstration } = await import('../src/utils/exerciseDemo.ts');
const { EXERCISES_DATABASE } = await import('../src/data/exercisesData.ts');
const { REFERENCE_POSES_DATA } = await import('../src/components/visuals/figure/referencePoseData.ts');
const { drawReferenceSvg, getReferenceExerciseDef } = await import('../src/components/visuals/figure/referenceEngine.ts');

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

// ===== Demonstração: verificada contra a SAÍDA do renderer real da ficha =====
// Não usa a assinatura do poseDatabase: extrai a geometria do SVG que a ficha desenha
// (getReferenceExerciseDef -> drawReferenceSvg). Assim a asserção não é tautológica.
const FRAMES = [0, 0.25, 0.5, 0.75, 1];
const renderedSignature = id => FRAMES.map(u => {
  const svg = drawReferenceSvg(getReferenceExerciseDef(id), u);
  const tags = svg.match(/<(?:path|rect|circle|ellipse|line|polygon|polyline)\b[^>]*>/g) ?? [];
  return tags.map(tag => (tag.match(/\b(?:d|cx|cy|r|rx|ry|x1|y1|x2|y2|x|y|width|height|points)="[^"]*"/g) ?? [])
    .join(';').replace(/url\(#[^)]*\)/g, 'url(#id)')).join('||');
}).join('|');

const byId = new Map(EXERCISES_DATABASE.map(item => [item.id, item]));
const refCount = new Map();
for (const item of EXERCISES_DATABASE) {
  for (const id of [...(item.regressoes ?? []), ...(item.progressoes ?? []), ...(item.variacoes ?? [])]) {
    refCount.set(id, (refCount.get(id) ?? 0) + 1);
  }
}
const moreFundamental = (candidate, exercise) => {
  const diff = (refCount.get(candidate.id) ?? 0) - (refCount.get(exercise.id) ?? 0);
  return diff > 0 || (diff === 0 && candidate.id.localeCompare(exercise.id) < 0);
};
const relationCandidates = exercise => {
  const ids = new Set([...(exercise.regressoes ?? []), ...(exercise.progressoes ?? []), ...(exercise.variacoes ?? [])]);
  for (const other of EXERCISES_DATABASE) {
    if (other.id !== exercise.id && [...(other.progressoes ?? []), ...(other.variacoes ?? [])].includes(exercise.id)) ids.add(other.id);
  }
  return [...ids].map(id => byId.get(id))
    .filter(item => item && item.id !== exercise.id && REFERENCE_POSES_DATA[item.id]);
};

const resolutions = new Map(EXERCISES_DATABASE.map(item => [item.id, resolveDemonstration(item, EXERCISES_DATABASE)]));

let own = 0;
let inherited = 0;
const failures = [];
for (const exercise of EXERCISES_DATABASE) {
  const resolved = resolutions.get(exercise.id);
  const ownFrame = renderedSignature(exercise.id);
  if (!resolved.inheritedFrom) {
    own++;
    // Regra 1: demo própria exige quadro próprio auditado.
    if (!REFERENCE_POSES_DATA[exercise.id]) failures.push(`${exercise.id}: demo própria sem quadro auditado`);
    // Própria só é honesta se o desenho difere de todo parente mais fundamental.
    for (const candidate of relationCandidates(exercise)) {
      if (moreFundamental(candidate, exercise) && renderedSignature(candidate.id) === ownFrame) {
        failures.push(`${exercise.id}: própria mas desenho igual ao parente mais fundamental ${candidate.id}`);
      }
    }
    continue;
  }
  inherited++;
  const target = resolved.inheritedFrom;
  if (target.id === exercise.id) failures.push(`${exercise.id}: auto-herança`);
  if (!REFERENCE_POSES_DATA[target.id]) failures.push(`${exercise.id}: herda de ${target.id} sem quadro auditado`);
  if (resolutions.get(target.id)?.inheritedFrom) failures.push(`${exercise.id}: herança em cadeia/ciclo via ${target.id}`);
  // A ficha desenha o quadro do alvo (mediaExercise), nunca outro.
  if (renderedSignature(resolved.mediaExercise.id) !== renderedSignature(target.id)) {
    failures.push(`${exercise.id}: render não é o do alvo ${target.id}`);
  }
  // Se o exercício tem quadro próprio auditado, ele tem que ser idêntico ao alvo;
  // caso contrário herdar esconderia um desenho próprio distinto.
  if (REFERENCE_POSES_DATA[exercise.id] && ownFrame !== renderedSignature(target.id)) {
    failures.push(`${exercise.id}: herda ${target.id} mas seu quadro próprio difere`);
  }
}
assert.deepEqual(failures, [], 'herança auditada sem ciclo, auto-herança ou quadro divergente');
assert.equal(own + inherited, EXERCISES_DATABASE.length, 'partição cobre os 243 exercícios');

// Provas nomeadas da reauditoria.
for (const id of ['pullup', 'dip', 'hspu-livre', 'dead-hang-toalha']) {
  assert.equal(resolutions.get(id).inheritedFrom, null, `${id}: tem quadro próprio distinto e deve ser demo própria`);
}
const remada = resolutions.get('remada-argolas');
assert.equal(remada.inheritedFrom?.id, 'australianpullup', 'remada-argolas herda a remada australiana');
assert.equal(renderedSignature('remada-argolas'), renderedSignature('australianpullup'),
  'remada-argolas desenha idêntico à australiana (por isso herda, não é própria)');
assert.notEqual(renderedSignature('dead-hang-toalha'), renderedSignature('dead-hang'),
  'dead-hang-toalha desenha diferente do dead-hang (toalha)');
const barra = resolutions.get('barra-com-elastico');
assert.equal(barra.inheritedFrom?.id, 'pullup', 'barra-com-elastico herda pull-up');
const hip = resolutions.get('hip-thrust-banco');
assert.equal(hip.inheritedFrom?.id, 'ponte-gluteo', 'hip-thrust-banco herda ponte de glúteo');
const slider = resolutions.get('slider-leg-curl');
assert.equal(slider.inheritedFrom?.id, 'ponte-gluteo', 'slider-leg-curl desenha igual à ponte e herda com rótulo');
const diamond = resolutions.get('diamond_pushup');
assert.ok(diamond.inheritedFrom && REFERENCE_POSES_DATA[diamond.inheritedFrom.id], 'sem quadro próprio herda base auditado');

console.log(`F4 demonstração: ${own} próprios + ${inherited} herdados = ${EXERCISES_DATABASE.length}; 0 ciclos, 0 auto-herança.`);
console.log('F4 biblioteca: substitutos, contextos e resolução de demonstração verificados.');