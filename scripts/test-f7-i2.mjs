import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';

register('./ts-extension-hook.mjs', import.meta.url);

const root = path.resolve(import.meta.dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. Dados e módulos da features removidas não voltam.
for (const removed of [
  'src/data/skillsData.ts',
  'src/data/programsData.ts',
  'src/data/goalPresets.ts',
  'src/data/achievementsData.ts',
  'src/data/challengesData.ts',
  'src/data/routinesData.ts',
  'src/utils/gamificationStorage.ts',
  'src/utils/physiqueAttributes.ts',
  'src/components/physique/AssessmentSheets.tsx',
  'src/components/physique/attributeMeta.ts',
  'src/components/assessment/StrengthRadarModal.tsx',
  'src/types/gamification.ts',
]) {
  assert.equal(fs.existsSync(path.join(root, removed)), false, `${removed} saiu do app`);
}

// 2. Nenhuma tela importa as bases removidas.
const sources = [];
const walk = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) sources.push(full);
  }
};
walk(path.join(root, 'src'));
for (const file of sources) {
  const code = fs.readFileSync(file, 'utf8');
  for (const forbidden of ['skillsData', 'programsData', 'goalPresets', 'physiqueAttributes', 'gamificationStorage', 'achievementsData', 'challengesData']) {
    assert.equal(code.includes(forbidden), false, `${path.relative(root, file)} não importa ${forbidden}`);
  }
}

// 3. Hub Treinos (I7): 5 linhas, Minhas rotinas primeiro, com Semana e Mobilidade.
const hub = read('src/components/treinos/TreinosHubView.tsx');
const rowsBlock = hub.slice(hub.indexOf('const ROWS'), hub.indexOf('];', hub.indexOf('const ROWS')));
assert.equal((rowsBlock.match(/id: '/g) || []).length, 5, 'hub Treinos tem 5 linhas (I7)');
assert.ok(rowsBlock.indexOf("title: 'Minhas rotinas'") < rowsBlock.indexOf("title: 'Exercícios'"), 'Minhas rotinas é a primeira linha');
assert.ok(rowsBlock.includes("title: 'Semana'") && rowsBlock.includes("title: 'Mobilidade'"), 'hub inclui Semana e Mobilidade');
assert.equal(hub.includes('Programas'), false, 'hub não oferece Programas');

// 4. Meu físico: ordem da spec e sem atributos/avaliações/habilidades.
const physique = read('src/components/physique/PhysiqueView.tsx');
const order = ['Recordes', 'Recuperação', 'Metas', 'Composição corporal'].map(label => physique.indexOf(label));
assert.ok(order.every(index => index >= 0), 'Meu físico tem as quatro seções');
assert.deepEqual([...order].sort((a, b) => a - b), order, 'ordem: Recordes, Recuperação, Metas, Composição');
for (const forbidden of ['Atributos', 'Avaliações', 'Habilidades', 'AssessmentSheets', 'Skill']) {
  assert.equal(physique.includes(forbidden), false, `Meu físico sem ${forbidden}`);
}

// 5. Histórico só sessões, com diário dentro da sessão.
const history = read('src/components/history/HistoryView.tsx');
for (const forbidden of ['evolucao', 'progressoes', 'Streak', 'Relatórios', 'setActiveTab']) {
  assert.equal(history.includes(forbidden), false, `Histórico sem ${forbidden}`);
}
for (const field of ['Anotações da sessão', 'difficulties', 'improvements', 'personalGoals', 'perceivedEffort', 'rpe']) {
  assert.ok(history.includes(field), `Histórico cobre ${field}`);
}

// 6. Rotas da Fase 6 não existem.
const app = read('src/App.tsx');
for (const route of ['jornada', 'relatorios', '/reports', '/journey']) {
  assert.equal(app.toLowerCase().includes(route), false, `App sem rota ${route}`);
}

// 7. Aquecimentos com os intervalos do diretor.
const seed = await import('../src/data/personalSeed.ts');
const monday = seed.PERSONAL_INITIAL_ROUTINES.find(item => item.id === 'personal-mon');
const byId = id => monday.exercises.find(item => item.exerciseId === id);
assert.equal(byId('ex-023').targetText, '10-15');
assert.match(byId('ex-023').notes, /frente e para trás/i);
assert.equal(byId('ex-024').targetText, '15-20 s');
assert.equal(byId('ex-024').targetHoldSeconds, 18);
assert.match(byId('ex-024').notes, /cada sentido/i);
assert.match(byId('ex-025').targetText, /série leve ou suspensão curta/i);
const thursday = seed.PERSONAL_INITIAL_ROUTINES.find(item => item.id === 'personal-thu');
assert.equal(thursday.exercises.find(item => item.exerciseId === 'ex-026').targetText, '6-10 ciclos');
assert.equal(thursday.exercises.find(item => item.exerciseId === 'ex-027').targetText, '5-8 respirações');
assert.equal(thursday.exercises.find(item => item.exerciseId === 'ex-028').targetText, '15-20 s');
const home = read('src/components/home/HomeView.tsx');
assert.ok(home.includes('item.targetText'), 'Home exibe o alvo em faixa do diretor');

console.log('F7 I2: remoções completas, hub com 5 linhas (I7), Meu físico e Histórico enxutos, aquecimentos com faixas do diretor.');

// 8. Modal de segurança sem a aba 'Por Público' e sem programas prog-*.
const safety = read('src/components/safety/SafeExecutionModal.tsx');
for (const removed of ['audiences', 'onSelectAudienceProgram', 'Por Público', 'Ver Treino', 'prog-']) {
  assert.equal(safety.includes(removed), false, `SafeExecutionModal sem ${removed}`);
}
assert.equal(safety.includes("'cref_checklist'"), true, 'abas restantes mantidas');
assert.equal(app.includes('handleSelectAudienceProgram'), false, 'App sem handleSelectAudienceProgram');
assert.equal(app.includes('onSelectAudienceProgram'), false, 'App não passa onSelectAudienceProgram');
console.log('F7 I2 fix: modal de segurança sem programas por público.');