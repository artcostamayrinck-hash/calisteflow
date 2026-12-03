import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

console.log('=== VERIFICACAO DE REFERENCIAS DE DADOS ===\n');

const root = process.cwd();
const exercisesDir = path.join(root, 'src', 'data', 'exercises');

const exerciseIds = new Set();
for (const file of fs.readdirSync(exercisesDir)) {
  if (!file.endsWith('.ts')) continue;
  const code = fs.readFileSync(path.join(exercisesDir, file), 'utf8');
  for (const match of code.matchAll(/^\s*id:\s*'([^']+)'/gm)) {
    exerciseIds.add(match[1]);
  }
}

const readSource = rel => fs.readFileSync(path.join(root, 'src', 'data', rel), 'utf8');
const programsCode = readSource('programsData.ts');
const mobilityCode = readSource('mobilityRoutinesData.ts');

let missing = 0;
let referenceCount = 0;

const check = (label, id) => {
  referenceCount += 1;
  if (!exerciseIds.has(id)) {
    console.error(`  FALTA ${label}: ${id}`);
    missing += 1;
  }
};

console.log('1. Programas estruturados -> exercicios');
for (const match of programsCode.matchAll(/exerciseId:\s*'([^']+)'/g)) {
  check('programa', match[1]);
}

console.log('2. Rotinas de mobilidade -> exercicios');
for (const block of mobilityCode.match(/MOBILITY_ROUTINES[\s\S]*?\n\];/)?.[0].matchAll(/exerciseId:\s*'([^']+)'/g) ?? []) {
  check('mobilidade', block[1]);
}

console.log('3. Guia postural -> exercicio recomendado');
for (const match of mobilityCode.matchAll(/recommendedExerciseId:\s*'([^']+)'/g)) {
  check('postura', match[1]);
}

assert.ok(exerciseIds.size >= 200, `Catalogo inesperadamente pequeno: ${exerciseIds.size}`);
assert.strictEqual(missing, 0, `${missing} referencia(s) de exercicio invalida(s)`);
console.log(`\nOK: ${exerciseIds.size} exercicios no catalogo e ${referenceCount} referencias validas.`);
