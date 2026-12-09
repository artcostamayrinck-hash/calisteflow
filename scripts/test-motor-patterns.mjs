import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const { EXERCISES_DATABASE } = await import('../src/data/exercisesData.ts');
const { MOTOR_PATTERNS, MOTOR_PATTERN_COUNTS, getMotorPatternId } = await import(
  '../src/components/visuals/figure/motorPatterns.ts'
);

console.log('=== PADROES MOTORES: CATALOGO 2A ===\n');

const valid = new Set(MOTOR_PATTERNS.map(p => p.id));
const counts = Object.fromEntries(MOTOR_PATTERNS.map(p => [p.id, 0]));
const byName = new Map();

for (const exercise of EXERCISES_DATABASE) {
  const pattern = getMotorPatternId(exercise);
  assert.ok(valid.has(pattern), `Padrao invalido em ${exercise.id}: ${pattern}`);
  counts[pattern] += 1;

  const previous = byName.get(exercise.name);
  if (previous) {
    assert.equal(previous, pattern, `Nome duplicado com padroes diferentes: ${exercise.name}`);
  } else {
    byName.set(exercise.name, pattern);
  }
}

assert.equal(EXERCISES_DATABASE.length, 243, 'Catalogo deve ter 243 itens');
assert.equal(byName.size, 208, 'Catalogo deve ter 208 nomes unicos');

const coreTotal = counts['core-flexion'] + counts['core-plank'] + counts['core-lever'];
const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
const catalogMap = EXERCISES_DATABASE.map(exercise => `${exercise.id}:${getMotorPatternId(exercise)}`).sort();
const fingerprint = catalogMap.reduce((hash, row) => {
  for (let i = 0; i < row.length; i++) hash = (hash * 31 + row.charCodeAt(i)) >>> 0;
  return hash;
}, 7);

console.log('Padroes validos:', MOTOR_PATTERNS.length);
console.log('Itens:', EXERCISES_DATABASE.length, '| nomes unicos:', byName.size);
console.log('Contagens:', counts);
console.log('Core:', coreTotal, '(flexao', counts['core-flexion'], '/ prancha', counts['core-plank'], '/ alavanca', counts['core-lever'], ')');
console.log('Soma:', total, '| fingerprint do catalogo:', fingerprint.toString(16));

// Fingerprint fixo: qualquer mudanca de classificacao quebra aqui de proposito.
// Atualize o valor somente depois de conferir que a troca de padrao foi intencional;
// sem essa conferencia o assert vira carimbo de qualquer regressao.
assert.equal(
  fingerprint.toString(16),
  '2dbe0962',
  `Fingerprint do catalogo mudou: ${fingerprint.toString(16)}. Se a mudanca de classificacao for intencional, atualize este valor apos conferir exercicio por exercicio.`
);

assert.equal(total, 243, 'Soma dos padroes deve ser 243');

for (const pattern of MOTOR_PATTERNS) {
  assert.equal(
    counts[pattern.id],
    MOTOR_PATTERN_COUNTS[pattern.id],
    `Contagem de ${pattern.id}: esperado ${MOTOR_PATTERN_COUNTS[pattern.id]}, recebido ${counts[pattern.id]}. Contagens: ${JSON.stringify(counts)}`
  );
}

assert.equal(coreTotal, 96, `Core deve somar 96 apos mover a remada para puxar, recebido ${coreTotal}. Contagens: ${JSON.stringify(counts)}`);

for (const id of ['greatest-stretch', 'spiderman-stretch', 'spiderman_stretch']) {
  const exercise = EXERCISES_DATABASE.find(item => item.id === id);
  assert.ok(exercise, `Alias ausente: ${id}`);
  const pattern = getMotorPatternId(exercise);
  assert.equal(pattern, 'mobility', `Alias ${id} deveria ser mobilidade, recebeu ${pattern}`);
  assert.ok(!pattern.startsWith('pull-'), `Alias ${id} nao pode cair em puxar`);
}

const pausedRow = EXERCISES_DATABASE.find(item => item.id === 'remada-invertida-pausa');
assert.ok(pausedRow, 'Remada invertida com pausa ausente do catalogo');
assert.equal(
  getMotorPatternId(pausedRow),
  'pull-horizontal',
  'Remada invertida com pausa deve ser puxar horizontal, nao prancha'
);

for (const exercise of EXERCISES_DATABASE) {
  if (exercise.padrao !== 'puxar-horizontal' && exercise.padrao !== 'puxar-vertical') continue;
  assert.match(
    getMotorPatternId(exercise),
    /^pull-/,
    `Exercicio de puxar caiu em padrao nao-pull: ${exercise.id} (${exercise.name})`
  );
}

assert.throws(
  () => getMotorPatternId({ id: 'sem-padrao-teste', name: 'Sem Padrao', padrao: 'inexistente' }),
  /sem padrao motor/i,
  'Exercicio com padrao desconhecido deve falhar alto, sem fallback silencioso'
);
assert.throws(
  () => getMotorPatternId({ id: 'sem-padrao-ausente', name: 'Sem Padrao Ausente' }),
  /sem padrao motor/i,
  'Exercicio sem padrao deve falhar alto, sem fallback silencioso'
);

console.log('\nOK: todo exercicio e todo nome unico tem padrao motor.');