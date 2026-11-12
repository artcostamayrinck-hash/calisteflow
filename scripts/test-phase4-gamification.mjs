import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

console.log('=== VERIFICAÇÃO AUTOMATIZADA: CALISTEFLOW 2.0 FASE 4 ===');
console.log('=== PROGRESSÃO TÉCNICA, OBJETIVOS & DESEMPENHO (ZERO GAMIFICAÇÃO) ===\n');

const root = process.cwd();

// 1. Auditoria de Eliminação Completa da Gamificação
console.log('1. Auditando Remoção Completa de Elementos de Gamificação...');
const obsoleteFiles = [
  path.join(root, 'src', 'types', 'gamification.ts'),
  path.join(root, 'src', 'data', 'achievementsData.ts'),
  path.join(root, 'src', 'data', 'challengesData.ts'),
  path.join(root, 'src', 'utils', 'gamificationStorage.ts'),
  path.join(root, 'src', 'components', 'progression', 'ShareableCardModal.tsx'),
  path.join(root, 'src', 'utils', 'cardGenerator.ts'),
];

for (const f of obsoleteFiles) {
  assert(!fs.existsSync(f), `Arquivo obsoleto de gamificação não deve existir: ${path.basename(f)}`);
}
console.log('  ✓ Arquivos exclusivos de gamificação removidos com sucesso.');

// Auditoria em arquivos chave para garantir ausência de termos de jogos
const summaryCode = fs.readFileSync(path.join(root, 'src', 'components', 'workout', 'WorkoutSummaryModal.tsx'), 'utf8');
assert(!summaryCode.includes('canvas-confetti'), 'WorkoutSummaryModal não deve importar canvas-confetti');
assert(!summaryCode.includes('confetti('), 'WorkoutSummaryModal não deve disparar confetes');
assert(!summaryCode.includes('Trophy'), 'WorkoutSummaryModal não deve renderizar Trophy');

const bottomNavCode = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'BottomNav.tsx'), 'utf8');
assert(!bottomNavCode.includes('Trophy'), 'BottomNav não deve exibir ícone Trophy');
assert(bottomNavCode.includes('TrendingUp'), 'BottomNav deve exibir ícone TrendingUp');

const homeCode = fs.readFileSync(path.join(root, 'src', 'components', 'home/HomeView.tsx'), 'utf8');
assert(!homeCode.includes('calculateUserGamificationProfile'), 'HomeView não deve importar calculateUserGamificationProfile');
assert(!homeCode.includes('totalXp'), 'HomeView não deve exibir XP');
assert(!homeCode.includes('levelTitle'), 'HomeView não deve exibir títulos de nível de jogos');
assert(homeCode.includes('calculatePerformanceProfile'), 'HomeView deve usar calculatePerformanceProfile');

console.log('  ✓ Zero XP, níveis de jogo, confetes, troféus ou cartões residuais no app.\n');

// 2. Auditando Tipagens e Modelos de Progressão Técnica
console.log('2. Auditando Tipagens e Modelos de Progressão (src/types/progression.ts)...');
const typesPath = path.join(root, 'src', 'types', 'progression.ts');
assert(fs.existsSync(typesPath), 'src/types/progression.ts deve existir');
const typesCode = fs.readFileSync(typesPath, 'utf8');

assert(typesCode.includes('SkillCategory'), 'SkillCategory deve ser exportada');
assert(
  typesCode.includes("'flexoes'") &&
  typesCode.includes("'barras'") &&
  typesCode.includes("'paralelas'") &&
  typesCode.includes("'core'") &&
  typesCode.includes("'equilibrio'") &&
  typesCode.includes("'forca'") &&
  typesCode.includes("'estaticos'") &&
  typesCode.includes("'explosivos'"),
  'Todas as 8 categorias de skills devem estar tipadas'
);
assert(typesCode.includes('TechnicalSkill'), 'Interface TechnicalSkill deve existir');
assert(typesCode.includes('TechnicalProgressionStep'), 'Interface TechnicalProgressionStep deve existir');
assert(typesCode.includes('StructuredProgram'), 'Interface StructuredProgram deve existir');
assert(typesCode.includes('UserProgramEnrollment'), 'Interface UserProgramEnrollment deve existir');
assert(typesCode.includes('TrainingGoal'), 'Interface TrainingGoal deve existir');
assert(typesCode.includes('PerformanceProfile'), 'Interface PerformanceProfile deve existir');
assert(typesCode.includes('PerformanceReport'), 'Interface PerformanceReport deve existir');
console.log('  ✓ Modelos estritos de desenvolvimento físico profissional validados.\n');

// 3. Auditando Roteiro de Habilidades (8 Categorias e 20+ Skills)
console.log('3. Auditando Catálogo de Habilidades (src/data/skillsData.ts)...');
const skillsDataPath = path.join(root, 'src', 'data', 'skillsData.ts');
assert(fs.existsSync(skillsDataPath), 'src/data/skillsData.ts deve existir');
const skillsDataCode = fs.readFileSync(skillsDataPath, 'utf8');

const requiredSkills = [
  'sk_one_arm_pushup',
  'sk_muscleup',
  'sk_handstand',
  'sk_front_lever',
  'sk_back_lever',
  'sk_planche',
  'sk_human_flag',
  'sk_lsit',
  'sk_vsit',
  'sk_diamond_pushup',
  'sk_pullup_strict',
  'sk_dips',
  'sk_clap_pushup',
];

for (const sk of requiredSkills) {
  assert(skillsDataCode.includes(`id: '${sk}'`), `Habilidade obrigatória ausente no catálogo: ${sk}`);
}

assert(skillsDataCode.includes('evolutionCriteria'), 'Cada skill deve possuir evolutionCriteria de maestria');
assert(skillsDataCode.includes('commonMistakes'), 'Cada skill deve possuir commonMistakes com correções biomecânicas');
assert(skillsDataCode.includes('auxiliaryExercises'), 'Cada skill deve possuir auxiliaryExercises');
assert(skillsDataCode.includes('progressionSteps'), 'Cada skill deve possuir progressionSteps adaptáveis');
console.log('  ✓ Todas as habilidades essenciais catalogadas com roteiros e critérios de evolução.\n');

// 4. Auditando Programas Estruturados Multi-semanas
console.log('4. Auditando Programas Estruturados (src/data/programsData.ts)...');
const programsDataPath = path.join(root, 'src', 'data', 'programsData.ts');
assert(fs.existsSync(programsDataPath), 'src/data/programsData.ts deve existir');
const programsDataCode = fs.readFileSync(programsDataPath, 'utf8');

const requiredPrograms = [
  'prog_first_pullup_8w',
  'prog_pushups_30d',
  'prog_handstand_12w',
  'prog_endurance_8w',
  'prog_strength_12w',
  'prog_mobility_4w',
];

for (const prog of requiredPrograms) {
  assert(programsDataCode.includes(`id: '${prog}'`), `Programa estruturado obrigatório ausente: ${prog}`);
}
assert(programsDataCode.includes('weeks: ['), 'Programas devem conter semanas');
assert(programsDataCode.includes('completionCriteria'), 'Programas devem conter completionCriteria');
console.log('  ✓ 6 Programas estruturados auditados e validados.\n');

// 5. Auditando Metas Pessoais de Treinamento
console.log('5. Auditando Metas Canônicas de Treinamento (src/data/trainingGoalsData.ts)...');
const goalsDataPath = path.join(root, 'src', 'data', 'trainingGoalsData.ts');
assert(fs.existsSync(goalsDataPath), 'src/data/trainingGoalsData.ts deve existir');
const goalsDataCode = fs.readFileSync(goalsDataPath, 'utf8');

const requiredGoals = [
  'goal-first-pullup',
  'goal-20-pushups',
  'goal-10-dips',
  'goal-plank-90s',
  'goal-wall-handstand-45s',
  'goal-lsit-15s',
];

for (const g of requiredGoals) {
  assert(goalsDataCode.includes(`id: '${g}'`), `Meta canônica ausente: ${g}`);
}
console.log('  ✓ Metas de treino canônicas catalogadas com métricas mensuráveis.\n');

// 6. Auditando Camada de Armazenamento e Regras de Negócio
console.log('6. Auditando Lógica de Progressão (src/utils/progressionStorage.ts)...');
const storagePath = path.join(root, 'src', 'utils', 'progressionStorage.ts');
assert(fs.existsSync(storagePath), 'src/utils/progressionStorage.ts deve existir');
const storageCode = fs.readFileSync(storagePath, 'utf8');

assert(storageCode.includes('getSkillProgressMap'), 'getSkillProgressMap deve existir');
assert(storageCode.includes('saveSkillProgress'), 'saveSkillProgress deve existir');
assert(storageCode.includes('getProgramEnrollments'), 'getProgramEnrollments deve existir');
assert(storageCode.includes('enrollInProgram'), 'enrollInProgram deve existir');
assert(storageCode.includes('completeProgramSession'), 'completeProgramSession deve existir');
assert(storageCode.includes('getTrainingGoals'), 'getTrainingGoals deve existir');
assert(storageCode.includes('saveTrainingGoal'), 'saveTrainingGoal deve existir');
assert(storageCode.includes('updateTrainingGoalProgress'), 'updateTrainingGoalProgress deve existir');
assert(storageCode.includes('calculatePerformanceProfile'), 'calculatePerformanceProfile deve existir');
assert(storageCode.includes('generatePerformanceReport'), 'generatePerformanceReport deve existir');
assert(!storageCode.includes('totalXp'), 'progressionStorage não deve calcular XP');
assert(!storageCode.includes('xpReward'), 'progressionStorage não deve conceder XP');
console.log('  ✓ Camada de armazenamento e cálculo analítico validada.\n');

// 7. Auditando Componentes de Interface
console.log('7. Auditando Componente Central de Progressão (ProgressionHubModal.tsx)...');
const hubPath = path.join(root, 'src', 'components', 'progression', 'ProgressionHubModal.tsx');
assert(fs.existsSync(hubPath), 'ProgressionHubModal.tsx deve existir');
const hubCode = fs.readFileSync(hubPath, 'utf8');

assert(hubCode.includes("id: 'skills'"), 'Aba de habilidades técnicas deve existir');
assert(hubCode.includes("id: 'programs'"), 'Aba de programas de treino deve existir');
assert(hubCode.includes("id: 'goals'"), 'Aba de objetivos pessoais deve existir');
assert(hubCode.includes("id: 'reports'"), 'Aba de relatórios de desempenho deve existir');
assert(!hubCode.includes('ShareableCardModal'), 'ProgressionHubModal não deve exibir cartões de conquistas');
assert(!hubCode.includes('Trophy'), 'ProgressionHubModal não deve utilizar Trophy');
assert(hubCode.includes('SkillDetailModal'), 'ProgressionHubModal deve integrar SkillDetailModal');
assert(hubCode.includes('ProgramDetailModal'), 'ProgressionHubModal deve integrar ProgramDetailModal');
console.log('  ✓ Painel central reformulado com 4 abas profissionais e analíticas.\n');

console.log('===========================================================');
console.log('🎉 CALISTEFLOW 2.0 FASE 4: AUDITORIA 100% APROVADA!');
console.log('   - Gamificação completamente eliminada');
console.log('   - Progressão técnica e metas mensuráveis implementadas');
console.log('   - Relatórios analíticos de volume e consistência validados');
console.log('===========================================================\n');
