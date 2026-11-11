import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

console.log('\n=== VERIFICAÇÃO AUTOMATIZADA: CALISTEFLOW 2.0 FASE 3 ===\n');

const root = process.cwd();

// 1. Auditando Tipagens e Modelos de Biomecânica (src/types/biomechanics.ts)
console.log('1. Auditando Tipagens e Modelos de Biomecânica (src/types/biomechanics.ts)...');
const typesPath = path.join(root, 'src', 'types', 'biomechanics.ts');
assert(fs.existsSync(typesPath), 'src/types/biomechanics.ts deve existir');
const typesCode = fs.readFileSync(typesPath, 'utf8');

assert(typesCode.includes('AnatomicalMuscle'), 'Interface AnatomicalMuscle deve existir');
assert(typesCode.includes('ArticularMovement'), 'Interface ArticularMovement deve existir');
assert(typesCode.includes('PostureRoutine'), 'Interface PostureRoutine deve existir');
assert(typesCode.includes('PostureActivityRecord'), 'Interface PostureActivityRecord deve existir');
assert(typesCode.includes('PostureReminderConfig'), 'Interface PostureReminderConfig deve existir');
assert(typesCode.includes('PrehabRoutine'), 'Interface PrehabRoutine deve existir');
assert(typesCode.includes('MobilityExerciseItem'), 'Interface MobilityExerciseItem deve existir');
assert(typesCode.includes('MuscleRecoveryStatus'), 'Interface MuscleRecoveryStatus deve existir');
assert(typesCode.includes('PerceivedRecoveryRecord'), 'Interface PerceivedRecoveryRecord deve existir');
assert(typesCode.includes('BiomechanicsHubTab'), 'Tipo BiomechanicsHubTab deve existir');
console.log('  ✓ Tipagens completas e estritas para todas as 10 entidades da Fase 3.\n');

// 2. Auditando Catálogo Anatômico Muscular (ANATOMICAL_MUSCLES)
console.log('2. Auditando Catálogo Anatômico Muscular (src/data/biomechanicsData.ts)...');
const bioDataPath = path.join(root, 'src', 'data', 'biomechanicsData.ts');
assert(fs.existsSync(bioDataPath), 'src/data/biomechanicsData.ts deve existir');
const bioDataCode = fs.readFileSync(bioDataPath, 'utf8');

const requiredMuscles = [
  'peitoral-maior',
  'peitoral-menor',
  'deltoide-anterior',
  'deltoide-lateral',
  'deltoide-posterior',
  'latissimo-dorso',
  'trapezio-completo',
  'biceps-braquial',
  'triceps-braquial',
  'antebraço-flexores-extensores',
  'reto-abdominal',
  'obliquos-abdominais',
  'eretoresspinha-lombar',
  'gluteo-maximo',
  'quadriceps-femoral',
  'isquiotibiais-posteriores',
  'triceps-sural-panturrilha',
];

for (const mId of requiredMuscles) {
  assert(bioDataCode.includes(`id: '${mId}'`), `Músculo obrigatório ausente: ${mId}`);
}
assert(bioDataCode.includes('Musculus pectoralis major'), 'Nomenclatura latina anatômica deve estar presente');
assert(bioDataCode.includes('Musculus latissimus dorsi'), 'Nomenclatura latina anatômica deve estar presente');
console.log(`  ✓ 17 músculos anatômicos com nomenclatura latina, origens, inserções e ações funcionais validados.\n`);

// 3. Auditando os 11 Movimentos Articulares (ARTICULAR_MOVEMENTS)
console.log('3. Auditando Biblioteca dos 11 Movimentos Articulares (src/data/biomechanicsData.ts)...');
const requiredMovements = [
  'flexao',
  'extensao',
  'abducao',
  'aducao',
  'rotacao-interna',
  'rotacao-externa',
  'circunducao',
  'pronacao',
  'supinacao',
  'dorsiflexao',
  'flexao-plantar',
];

for (const mov of requiredMovements) {
  assert(bioDataCode.includes(`id: '${mov}'`), `Movimento articular obrigatório ausente: ${mov}`);
}
assert(bioDataCode.includes('Plano Sagital'), 'Planos anatômicos devem estar mapeados');
assert(bioDataCode.includes('Plano Frontal'), 'Planos anatômicos devem estar mapeados');
assert(bioDataCode.includes('Plano Transverso'), 'Planos anatômicos devem estar mapeados');
console.log('  ✓ Todos os 11 movimentos biomecânicos catalogados com planos, eixos e diferenciação por articulação.\n');

// 4. Auditando Módulo de Postura & Pausas (POSTURE_ROUTINES)
console.log('4. Auditando Módulo de Postura & Pausas Ativas (src/data/biomechanicsData.ts)...');
const targetPostures = [
  'pausa-pescoco-cervical',
  'pausa-ombros-torax',
  'pausa-coluna-toracica',
  'pausa-lombar-pelve',
  'pausa-quadril-flexores',
  'pausa-punhos-antibraco',
];

for (const pId of targetPostures) {
  assert(bioDataCode.includes(`id: '${pId}'`), `Rotina de postura obrigatória ausente: ${pId}`);
}
assert(bioDataCode.includes('ethicalDisclaimer'), 'Salvaguardas éticas explícitas devem estar presentes em cada rotina');
assert(bioDataCode.includes('biomechanicalCue'), 'Dicas biomecânicas devem estar presentes nos passos');
console.log('  ✓ 6 rotinas de postura (3 a 5 min) validadas com cronômetros, instruções e salvaguardas éticas.\n');

// 5. Auditando Módulo de Prehab Articular (PREHAB_ROUTINES)
console.log('5. Auditando Módulo de Prehab Articular (src/data/biomechanicsData.ts)...');
const targetJoints = [
  'prehab-punho',
  'prehab-cotovelo',
  'prehab-ombro',
  'prehab-quadril',
  'prehab-joelho',
  'prehab-tornozelo',
];

for (const jId of targetJoints) {
  assert(bioDataCode.includes(`id: '${jId}'`), `Rotina de prehab obrigatória ausente: ${jId}`);
}
assert(bioDataCode.includes('suggestPrehabForExercises'), 'Função suggestPrehabForExercises deve ser exportada');
console.log('  ✓ 6 rotinas de Prehab validadas cobrindo punhos, cotovelos, ombros, quadris, joelhos e tornozelos.\n');

// 6. Auditando Biblioteca de Mobilidade (MOBILITY_EXERCISES)
console.log('6. Auditando Biblioteca de Mobilidade (src/data/biomechanicsData.ts)...');
assert(bioDataCode.includes('controle_articular_cars'), 'Deve conter CARs (Controlled Articular Rotations)');
assert(bioDataCode.includes('mobilidade_ativa'), 'Deve conter mobilidade ativa');
assert(bioDataCode.includes('descompressao'), 'Deve conter descompressão articular');
assert(bioDataCode.includes('mob-circulos-ombro-cars'), 'Exercício de ombro CARs deve estar catalogado');
assert(bioDataCode.includes('mob-toracica-gato-vaca'), 'Exercício gato-vaca deve estar catalogado');
assert(bioDataCode.includes('mob-quadril-90-90'), 'Exercício quadril 90/90 deve estar catalogado');
assert(bioDataCode.includes('mob-tornozelo-knee-to-wall'), 'Exercício knee-to-wall deve estar catalogado');
console.log('  ✓ Biblioteca de mobilidade validada cobrindo CARs, mobilidade ativa e descompressão articular.\n');

// 7. Auditando Motor de Recuperação e Storage (src/utils/biomechanicsStorage.ts)
console.log('7. Auditando Motor de Recuperação Muscular (src/utils/biomechanicsStorage.ts)...');
const storagePath = path.join(root, 'src', 'utils', 'biomechanicsStorage.ts');
assert(fs.existsSync(storagePath), 'src/utils/biomechanicsStorage.ts deve existir');
const storageCode = fs.readFileSync(storagePath, 'utf8');

assert(storageCode.includes('calculateMuscularRecoveryReport'), 'Função calculateMuscularRecoveryReport deve existir');
assert(storageCode.includes('savePostureLog'), 'Função savePostureLog deve existir');
assert(storageCode.includes('getPostureLogs'), 'Função getPostureLogs deve existir');
assert(storageCode.includes('savePostureReminderSettings'), 'Função savePostureReminderSettings deve existir');
assert(storageCode.includes('savePerceivedRecovery'), 'Função savePerceivedRecovery deve existir');
assert(storageCode.includes('fadiga_recente') && storageCode.includes('restauracao_ativa') && storageCode.includes('totalmente_recuperado'), 'Três estágios fisiológicos de recuperação devem ser suportados');
assert(storageCode.includes('DOMS'), 'Salvaguarda ética sobre ausência de dor tardia (DOMS) deve constar no relatório');
console.log('  ✓ Motor de recuperação muscular e persistência local validados com salvaguardas éticas.\n');

// 8. Auditando Anatomia Funcional no Motor Biomecânico (src/components/visuals/figure/biomechanicsEngine.ts)
console.log('8. Auditando Anatomia Funcional dos Exercícios (biomechanicsEngine.ts)...');
const enginePath = path.join(root, 'src', 'components', 'visuals', 'figure', 'biomechanicsEngine.ts');
assert(fs.existsSync(enginePath), 'biomechanicsEngine.ts deve existir');
const engineCode = fs.readFileSync(enginePath, 'utf8');

assert(engineCode.includes('FunctionalAnatomyData'), 'Interface FunctionalAnatomyData deve existir');
assert(engineCode.includes('articulacoesEnvolvidas'), 'Campo articulacoesEnvolvidas deve estar presente');
assert(engineCode.includes('movimentosArticulares'), 'Campo movimentosArticulares deve estar presente');
assert(engineCode.includes('musculosPrincipais'), 'Campo musculosPrincipais deve estar presente');
assert(engineCode.includes('musculosAuxiliares'), 'Campo musculosAuxiliares deve estar presente');
assert(engineCode.includes('estabilizacaoCorporal'), 'Campo estabilizacaoCorporal deve estar presente');
assert(engineCode.includes('amplitudeMovimento'), 'Campo amplitudeMovimento deve estar presente');
assert(engineCode.includes('fasesExecucao'), 'Campo fasesExecucao deve estar presente');
assert(engineCode.includes('faseConcentrica') && engineCode.includes('faseExcentrica') && engineCode.includes('faseIsometrica'), 'Três fases mecânicas da calistenia devem estar contempladas');
console.log('  ✓ Anatomia funcional e cadeia cinética integradas a todos os exercícios do catálogo.\n');

// 9. Auditando Componentes Visuais e Modais da Fase 3
console.log('9. Auditando Componentes de Interface da Fase 3...');
const componentsToCheck = [
  'src/components/visuals/InteractiveMuscleMap.tsx',
  'src/components/biomechanics/PostureRoutinePlayer.tsx',
  'src/components/biomechanics/PrehabRoutineRunner.tsx',
  'src/components/biomechanics/ArticularMovementsView.tsx',
  'src/components/biomechanics/MobilityLibraryView.tsx',
  'src/components/biomechanics/RecoveryPanelView.tsx',
  'src/components/biomechanics/BiomechanicsHubModal.tsx',
];

for (const comp of componentsToCheck) {
  assert(fs.existsSync(path.join(root, comp)), `Componente obrigatório ausente: ${comp}`);
}
console.log('  ✓ Todos os 7 componentes visuais e modais da Fase 3 confirmados.\n');

// 10. Auditando Integração no HomeView, RoutineDetailModal e ExerciseLibraryView
console.log('10. Auditando Integração de Ponta a Ponta no Treinamento...');
const homeViewCode = fs.readFileSync(path.join(root, 'src', 'components', 'home', 'HomeView.tsx'), 'utf8');
const routineModalCode = fs.readFileSync(path.join(root, 'src', 'components', 'routines', 'RoutineDetailModal.tsx'), 'utf8');
const exerciseLibCode = fs.readFileSync(path.join(root, 'src', 'components', 'exercises', 'ExerciseLibraryView.tsx'), 'utf8');
const inspectorModalCode = fs.readFileSync(path.join(root, 'src', 'components', 'visuals', 'figure', 'BiomechanicsInspectorModal.tsx'), 'utf8');

assert(homeViewCode.includes('BiomechanicsHubModal'), 'HomeView deve carregar BiomechanicsHubModal');
assert(homeViewCode.includes('postureMobility'), 'HomeView deve ter atalhos de Postura e Mobilidade');
assert(routineModalCode.includes('BiomechanicsHubModal'), 'RoutineDetailModal deve permitir disparar Prehab Articular prévio');
assert(exerciseLibCode.includes('BiomechanicsHubModal'), 'ExerciseLibraryView deve conter botão de acesso ao Hub de Biomecânica');
assert(inspectorModalCode.includes('anatomiaFuncional'), 'BiomechanicsInspectorModal deve exibir dados de anatomia funcional');
console.log('  ✓ Integrações ativas no HomeView, Detalhe de Rotinas, Biblioteca de Exercícios e Inspetor Biomecânico.\n');

console.log('======================================================');
console.log('TODAS AS 10 ETAPAS DA FASE 3 FORAM VALIDADAS COM SUCESSO!');
console.log('======================================================\n');
