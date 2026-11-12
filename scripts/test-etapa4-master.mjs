import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Lightweight browser/storage polyfill for Node verification of real TS business modules
function installStorageMock() {
  const store = new Map();
  const dispatched = [];

  globalThis.localStorage = {
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  globalThis.CustomEvent = MockCustomEvent;
  globalThis.document = {
    documentElement: {
      dataset: {},
      classList: {
        _set: new Set(),
        add(...c) { c.forEach(x => this._set.add(x)); },
        remove(...c) { c.forEach(x => this._set.delete(x)); },
        toggle(c, force) { force ? this._set.add(c) : this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
    },
  };
  globalThis.window = {
    location: { origin: 'https://calistenflow.vercel.app' },
    dispatchEvent(ev) {
      dispatched.push(ev.type);
      return true;
    },
    addEventListener() {},
    removeEventListener() {},
    __dispatchedEvents: dispatched,
  };
  globalThis.__APP_VERSION__ = '4.3.0';
  globalThis.__BUILD_TIMESTAMP__ = new Date().toISOString();
}

function resetStorage() {
  globalThis.localStorage.clear();
  globalThis.window.__dispatchedEvents.length = 0;
}

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

async function run() {
  installStorageMock();

  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    console.log('\n=== ETAPA 4: SUÍTE MESTRA DE TESTES AUTOMÁTICOS (CALISTEFLOW) ===\n');

    const [
      exercisesMod,
      storageMod,
      volumeMod,
      planValidatorMod,
      progressionMod,
      profileMod,
      shareCodecMod,
      generatorMod,
      idbMod,
      settingsMod,
    ] = await Promise.all([
      vite.ssrLoadModule('/src/data/exercisesData.ts'),
      vite.ssrLoadModule('/src/utils/storage.ts'),
      vite.ssrLoadModule('/src/utils/volumeAnalytics.ts'),
      vite.ssrLoadModule('/src/utils/planValidator.ts'),
      vite.ssrLoadModule('/src/utils/progressionStorage.ts'),
      vite.ssrLoadModule('/src/utils/profileManager.ts'),
      vite.ssrLoadModule('/src/utils/routineShareCodec.ts'),
      vite.ssrLoadModule('/src/utils/workoutGenerator.ts'),
      vite.ssrLoadModule('/src/utils/indexedDb.ts'),
      vite.ssrLoadModule('/src/utils/appSettings.ts'),
    ]);

    // ------------------------------------------------------------------
    // 1. DADOS DOS EXERCÍCIOS (208 únicos, 13 famílias, 3 fases, isometria em s)
    // ------------------------------------------------------------------
    const db = exercisesMod.EXERCISES_DATABASE;
    const validIdsAndAliases = new Set([...db.map(e => e.id), ...Object.keys(exercisesMod.LEGACY_ALIASES || {})]);
    assert.equal(db.length, 208, `Catálogo deve ter 208 exercícios únicos (recebido ${db.length})`);

    const idSet = new Set();
    const normNameSet = new Set();
    const familyCounts = {};
    const phaseCounts = {};

    for (const ex of db) {
      assert.ok(!idSet.has(ex.id), `ID duplicado: ${ex.id}`);
      idSet.add(ex.id);

      const normName = ex.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      assert.ok(!normNameSet.has(normName), `Nome duplicado: ${ex.name}`);
      normNameSet.add(normName);

      assert.ok(ex.padrao, `${ex.id} sem família biomecânica (padrao)`);
      assert.ok(exercisesMod.CANONICAL_MOVEMENT_PATTERNS.includes(ex.padrao), `${ex.id} padrao não canônico: ${ex.padrao}`);
      familyCounts[ex.padrao] = (familyCounts[ex.padrao] || 0) + 1;

      assert.ok(['aquecimento', 'treino', 'alongamento'].includes(ex.fase), `${ex.id} fase inválida: ${ex.fase}`);
      phaseCounts[ex.fase] = (phaseCounts[ex.fase] || 0) + 1;

      assert.ok(Array.isArray(ex.executionSteps) && ex.executionSteps.length > 0, `${ex.id} sem executionSteps`);
      assert.ok(Array.isArray(ex.commonMistakes) && ex.commonMistakes.length > 0, `${ex.id} sem commonMistakes`);
      assert.ok(Array.isArray(ex.primaryMuscles) && ex.primaryMuscles.length > 0, `${ex.id} sem primaryMuscles`);
      if (ex.type === 'isometric') {
        assert.ok((ex.defaultHoldSeconds || 0) > 0, `${ex.id} isométrico sem defaultHoldSeconds`);
      }
      for (const reg of ex.regressoes || []) {
        assert.ok(validIdsAndAliases.has(reg), `${ex.id} regressão inválida: ${reg}`);
      }
      for (const prog of ex.progressoes || []) {
        assert.ok(validIdsAndAliases.has(prog), `${ex.id} progressão inválida: ${prog}`);
      }
    }
    assert.equal(Object.keys(familyCounts).length, 13, `Esperadas 13 famílias, encontrado ${Object.keys(familyCounts).length}`);
    console.log(`✓ [Dados] 208 exercícios únicos validados em ${Object.keys(familyCounts).length} famílias (${JSON.stringify(phaseCounts)}).`);

    // ------------------------------------------------------------------
    // 2. VOLUME DE SÉRIES + VOLUME LOAD + ALERTA DE PICOS (6.4)
    // ------------------------------------------------------------------
    resetStorage();
    const mockWeeklyPlan = {
      id: 'plan-test',
      version: 1,
      title: 'Plano Teste Volume',
      userLevel: 'Intermediário',
      equipments: ['nenhum'],
      createdAt: daysAgoIso(10),
      updatedAt: daysAgoIso(1),
      days: [
        {
          dayOfWeek: 1,
          dayName: 'Segunda-feira',
          shortName: 'SEG',
          isActive: true,
          name: 'Pull & Core',
          focuses: ['costas', 'abdomen'],
          targetDurationMinutes: 30,
          goal: 'forca',
          blocks: [
            {
              id: 'b-warm',
              title: 'Aquecimento',
              type: 'warmup',
              exercises: [{ exerciseId: 'circulos-punho', sets: 5, targetReps: 15, restSeconds: 15, blockType: 'warmup' }],
            },
            {
              id: 'b-main',
              title: 'Treino',
              type: 'main',
              exercises: [{ exerciseId: 'pullup', sets: 4, targetReps: 8, restSeconds: 90, blockType: 'main' }],
            },
            {
              id: 'b-stretch',
              title: 'Alongamento',
              type: 'cooldown',
              exercises: [{ exerciseId: 'alongamento-peitoral-parede', sets: 3, targetHoldSeconds: 30, restSeconds: 15, blockType: 'cooldown' }],
            },
          ],
        },
        {
          dayOfWeek: 3,
          dayName: 'Quarta-feira',
          shortName: 'QUA',
          isActive: true,
          name: 'Costas II',
          focuses: ['costas'],
          targetDurationMinutes: 30,
          goal: 'forca',
          blocks: [
            {
              id: 'b-main2',
              title: 'Treino',
              type: 'main',
              exercises: [{ exerciseId: 'chinup-supinada', sets: 3, targetReps: 8, restSeconds: 90, blockType: 'main' }],
            },
          ],
        },
        {
          dayOfWeek: 5,
          dayName: 'Sexta-feira',
          shortName: 'SEX',
          isActive: true,
          name: 'Pernas',
          focuses: ['quadriceps'],
          targetDurationMinutes: 30,
          goal: 'forca',
          blocks: [
            {
              id: 'b-main3',
              title: 'Treino',
              type: 'main',
              exercises: [{ exerciseId: 'squat', sets: 4, targetReps: 12, restSeconds: 60, blockType: 'main' }],
            },
          ],
        },
      ],
    };

    const weeklyVol = planValidatorMod.calculateWeeklyMuscleVolume(mockWeeklyPlan);
    const costasVol = weeklyVol.find(v => v.muscle === 'costas');
    const peitoVol = weeklyVol.find(v => v.muscle === 'peito');
    assert.ok(costasVol && costasVol.totalSets === 7, `Costas deveria somar 7 séries (4 pullup + 3 chinup-supinada), recebeu ${costasVol?.totalSets}`);
    assert.equal(peitoVol?.totalSets, 0, 'Alongamento de peitoral não deve contar como volume semanal de peito');

    const notices = planValidatorMod.validateWeeklyPlan(mockWeeklyPlan);
    assert.ok(notices.some(n => n.id === 'missing-push'), 'Validador deve alertar falta de grupo Empurrar (missing-push)');
    assert.ok(notices.some(n => n.id === 'missing-core'), 'Validador deve alertar falta de Core (missing-core)');

    // Volume Load com pico >= 1.35x na semana atual vs média das 4 anteriores
    storageMod.saveUserProfile({
      goal: 'forca',
      level: 'Intermediário',
      equipments: ['barra'],
      daysPerWeek: 4,
      sessionDuration: 45,
      limitations: [],
      bodyWeightKg: 80,
      createdAt: daysAgoIso(40),
    });

    const loadHistory = [
      // Baseline: 4 sessões nas 4 semanas anteriores (~1 série x 5 reps de pullup)
      ...[10, 17, 24, 31].map((d, idx) => ({
        id: `base-${idx}`,
        routineId: 'r1',
        routineTitle: 'Base',
        startTime: daysAgoIso(d),
        endTime: daysAgoIso(d),
        durationSeconds: 900,
        totalSetsCompleted: 1,
        totalRepsCompleted: 5,
        totalIsometricSeconds: 0,
        musclesWorked: ['costas'],
        exercises: [
          {
            exerciseId: 'pullup',
            exerciseName: 'Barra Fixa Pronada',
            completed: true,
            sets: [{ setNumber: 1, completedReps: 5, completed: true }],
          },
        ],
      })),
      // Semana atual (2 dias atrás): 4 séries x 10 reps + 10kg extra + prancha 60s -> pico > 1.35x
      {
        id: 'spike-now',
        routineId: 'r1',
        routineTitle: 'Pico Semana',
        startTime: daysAgoIso(2),
        endTime: daysAgoIso(2),
        durationSeconds: 1800,
        totalSetsCompleted: 5,
        totalRepsCompleted: 40,
        totalIsometricSeconds: 60,
        musclesWorked: ['costas', 'abdomen'],
        exercises: [
          {
            exerciseId: 'pullup',
            exerciseName: 'Barra Fixa Pronada',
            completed: true,
            sets: [1, 2, 3, 4].map(n => ({ setNumber: n, completedReps: 10, weightKg: 10, completed: true })),
          },
          {
            exerciseId: 'plank',
            exerciseName: 'Prancha Frontal',
            completed: true,
            sets: [{ setNumber: 1, completedSeconds: 60, completed: true }],
          },
        ],
      },
    ];

    const vlAnalysis = volumeMod.analyzeWeeklyVolumeLoad(loadHistory);
    assert.equal(vlAnalysis.usedBodyWeightKg, 80, 'Volume load deve usar 80 kg do perfil');
    assert.equal(vlAnalysis.hasSpikeAlert, true, 'Volume load deve disparar alerta educativo de pico >= 35%');
    assert.ok(vlAnalysis.spikeMuscles.some(m => m.muscle === 'costas'), 'Costas deve constar em spikeMuscles');
    assert.ok(vlAnalysis.disclaimer.includes('CREF'), 'Disclaimer CREF obrigatório deve estar presente');
    console.log('✓ [Volume] Contagem por fase, alertas de plano e Volume Load + pico semanal (CREF) validados.');

    // ------------------------------------------------------------------
    // 3. RECORDES PESSOAIS (REPS, ISOMETRIA, CARGA) + RELATÓRIO
    // ------------------------------------------------------------------
    resetStorage();
    const prReps1 = storageMod.checkAndRecordPR('pullup', 'Barra Fixa', 10, 'reps', 's1');
    assert.equal(prReps1.isNewPR, true);
    const prRepsLower = storageMod.checkAndRecordPR('pullup', 'Barra Fixa', 8, 'reps', 's2');
    assert.equal(prRepsLower.isNewPR, false);
    const prWeight1 = storageMod.checkAndRecordPR('pullup', 'Barra Fixa', 16, 'weight_kg', 's2');
    assert.equal(prWeight1.isNewPR, true);
    const prWeight2 = storageMod.checkAndRecordPR('pullup', 'Barra Fixa', 20, 'weight_kg', 's3');
    assert.equal(prWeight2.isNewPR, true);
    assert.equal(prWeight2.record.previousValue, 16);

    const allPRs = storageMod.getPersonalRecords();
    assert.ok(allPRs['pullup']?.value === 10 && allPRs['pullup']?.type === 'reps', 'PR de reps preservado');
    assert.ok(allPRs['pullup__weight_kg']?.value === 20 && allPRs['pullup__weight_kg']?.type === 'weight_kg', 'PR de carga separado e atualizado para 20kg');

    const report = progressionMod.generatePerformanceReport('weekly', [], allPRs);
    assert.ok(report.prsList.some(p => p.valueText === '20 kg'), `Relatório deve exibir '20 kg', recebeu ${JSON.stringify(report.prsList)}`);
    console.log('✓ [Recordes] PRs de reps, isometria e carga externa coexistem e formatam corretamente.');

    // ------------------------------------------------------------------
    // 4. SOBRECARGA ADAPTATIVA + AUTO-APLICAÇÃO + STREAK CONGELADO
    // ------------------------------------------------------------------
    resetStorage();
    const routineSample = [
      {
        id: 'rot-prog',
        title: 'Rotina Teste',
        description: 'Teste',
        category: 'Pull',
        difficulty: 'Intermediário',
        estimatedMinutes: 20,
        exercises: [
          { exerciseId: 'pullup', sets: 3, targetReps: 8, targetWeightKg: 5, restSeconds: 90 },
        ],
      },
    ];
    storageMod.saveRoutines(routineSample);

    const easyHistory = [3, 1].map((d, i) => ({
      id: `easy-${i}`,
      routineId: 'rot-prog',
      routineTitle: 'Rotina Teste',
      startTime: daysAgoIso(d),
      endTime: daysAgoIso(d),
      durationSeconds: 1200,
      perceivedEffort: 5,
      totalSetsCompleted: 3,
      totalRepsCompleted: 24,
      totalIsometricSeconds: 0,
      musclesWorked: ['costas'],
      exercises: [
        {
          exerciseId: 'pullup',
          exerciseName: 'Barra Fixa Pronada Tradicional (Pull-up)',
          completed: true,
          sets: [
            { setNumber: 1, completedReps: 8, weightKg: 5, completed: true },
            { setNumber: 2, completedReps: 8, weightKg: 5, completed: true },
            { setNumber: 3, completedReps: 8, weightKg: 5, completed: true },
          ],
        },
      ],
    }));

    const sugs = storageMod.computeAdaptiveProgressionSuggestions(easyHistory);
    assert.ok(sugs.some(s => s.suggestionType === 'add_load'), 'Deve sugerir incremento de carga (+kg)');
    assert.ok(sugs.some(s => s.suggestionType === 'add_reps'), 'Deve sugerir incremento de reps');
    assert.ok(sugs.some(s => s.suggestionType === 'reduce_rest'), 'Deve sugerir redução de descanso (-15s)');
    assert.ok(sugs.some(s => s.suggestionType === 'next_exercise'), 'Deve sugerir próxima progressão biomecânica');

    const loadSug = sugs.find(s => s.suggestionType === 'add_load');
    const applyRes = storageMod.applyAdaptiveProgressionToPlans(loadSug);
    assert.equal(applyRes.updatedRoutines, 1, 'Aplicar progressão deve atualizar 1 rotina');
    const updatedRoutines = storageMod.getStoredRoutines();
    assert.ok((updatedRoutines[0].exercises[0].targetWeightKg || 0) > 5, 'Carga alvo da rotina deve aumentar após aprovação');

    settingsMod.saveAppSettings({ autoProgressionEnabled: false });
    assert.equal(storageMod.computeAdaptiveProgressionSuggestions(easyHistory).length, 0, 'Desligar autoProgressionEnabled deve silenciar sugestões');

    // Streak não punitivo com dia congelado
    storageMod.toggleFrozenRestDate(daysAgoIso(2).split('T')[0]);
    const statsRes = storageMod.calculateStats([easyHistory[1]]);
    assert.ok(statsRes.currentStreakDays >= 1, 'Streak calculado com sucesso');
    assert.ok((statsRes.bestStreakDays || 0) >= statsRes.currentStreakDays, 'bestStreakDays acompanhado');
    console.log('✓ [Sobrecarga & Streak] Progressão adaptativa aplicada, preferência respeitada e streak sem punição validados.');

    // ------------------------------------------------------------------
    // 5. NÍVEL, GERADOR (ELÁSTICO & LIMITAÇÕES) E MIGRAÇÃO / BACKUP / PERFIS / CONSULTORIA
    // ------------------------------------------------------------------
    resetStorage();
    assert.equal(idbMod.CURRENT_STORAGE_SCHEMA_VERSION, 3, 'Schema version deve ser 3');
    assert.ok(idbMod.TRACKED_KV_KEYS.includes('calistheflow_progress_photos_v1'), 'Photos key rastreada no esquema');
    const rbOk = idbMod.idbStorage.rollbackFromSnapshot({ calistheflow_history_v1: JSON.stringify([{ id: 'rb-1' }]) });
    assert.equal(rbOk, true, 'Rollback de snapshot de migração funciona');
    assert.equal(storageMod.getWorkoutHistory()[0]?.id, 'rb-1', 'Rollback restaura estado exato anterior');
    resetStorage();

    const withoutBand = generatorMod.filterExercises(db, 'Iniciante', ['barra'], []);
    assert.equal(withoutBand.some(e => e.id === 'barra-com-elastico'), false, 'barra-com-elastico não deve aparecer sem elástico');
    const withBand = generatorMod.filterExercises(db, 'Iniciante', ['barra', 'elastico'], []);
    assert.equal(withBand.some(e => e.id === 'barra-com-elastico'), true, 'barra-com-elastico deve aparecer com barra + elástico');

    const generatedElastic = generatorMod.createCustomWeeklyPlanFromProfile({
      goal: 'forca',
      level: 'Intermediário',
      equipments: ['barra', 'elastico'],
      daysSelected: [1, 3, 5],
      durationMinutes: 45,
      focusMode: 'auto',
      limitations: ['punho', 'ombro'],
    });
    assert.equal(generatedElastic.days.filter(d => d.isActive).length, 3, 'Plano gerado com 3 dias ativos');

    const punhoBanned = new Set(generatorMod.JOINT_RISK_MAP.punho);
    const ombroBanned = new Set(generatorMod.JOINT_RISK_MAP.ombro);
    for (const day of generatedElastic.days) {
      for (const blk of day.blocks) {
        for (const pe of blk.exercises) {
          assert.ok(!punhoBanned.has(pe.exerciseId) && !ombroBanned.has(pe.exerciseId), `Violação articular no plano: ${pe.exerciseId}`);
        }
      }
    }

    // Assessment & Nível
    storageMod.saveStrengthAssessment({
      id: 'ass-1',
      date: new Date().toISOString(),
      scores: { push: 72, pull: 68, core: 75, legs: 70, dip: 65 },
      rawValues: { pushups: 25, pullups: 10, plankSeconds: 75, squats: 40, dips: 12 },
      overallScore: 70,
      level: 'Avançado',
    });
    assert.equal(storageMod.getStrengthAssessments()[0].level, 'Avançado');

    // Backup export / validate / import + photosOverride
    storageMod.saveRoutines(routineSample);
    const fakePhoto = { id: 'photo-1', profileId: 'default', date: '2026-11-11', angle: 'frente', dataUrl: 'data:image/jpeg;base64,AAA', note: 'Início', createdAt: new Date().toISOString() };
    const bundle = storageMod.generateFullBackupBundle({ includePhotos: true, photosOverride: [fakePhoto] });
    const validation = storageMod.validateBackupBundle(bundle);
    assert.equal(validation.valid, true, 'Backup bundle válido');
    assert.equal(validation.summary.photosCount, 1, 'Preview de backup conta fotos IDB');

    resetStorage();
    const importRes = storageMod.importFullBackupBundle(bundle, { mode: 'replace', createSafetyBackup: true });
    assert.equal(importRes.success, true, 'Importação de backup bem-sucedida');
    assert.ok(storageMod.getStoredRoutines().some(r => r.id === 'rot-prog'), 'Rotina restaurada no replace');

    // Perfis múltiplos isolados + PIN
    const createRes = await profileMod.createLocalProfile({ name: 'Aluno João', role: 'aluno', avatarEmoji: '💪', pin: '1234', switchToNew: true });
    assert.equal(createRes.success, true, 'Perfil com PIN criado e ativado');
    assert.equal(profileMod.getActiveProfile().name, 'Aluno João');
    assert.equal(storageMod.getWorkoutHistory().length, 0, 'Novo perfil começa isolado com histórico vazio');

    const failSwitch = await profileMod.switchActiveProfile('default');
    assert.equal(failSwitch.success, true, 'Volta para Perfil Principal sem PIN');
    const badPin = await profileMod.switchActiveProfile(createRes.profile.id, '9999');
    assert.equal(badPin.success, false, 'PIN errado bloqueado');
    const goodPin = await profileMod.switchActiveProfile(createRes.profile.id, '1234');
    assert.equal(goodPin.success, true, 'PIN correto desbloqueado');

    // Consultoria Share Codec round-trip (com carga e bloco)
    const encoded = shareCodecMod.encodeSharedRoutine(
      {
        ...routineSample[0],
        exercises: [{ exerciseId: 'pushup', sets: 4, targetReps: 12, targetWeightKg: 10, blockLabel: 'Bloco Força', restSeconds: 90 }],
      },
      { coachName: 'Prof. Ricardo CREF', studentName: 'João', objectiveNotes: 'Foco em escápula', validUntil: '2026-12-31' }
    );
    const decoded = shareCodecMod.decodeSharedRoutine(encoded.url);
    assert.equal(decoded.valid, true, 'Link de consultoria decodificado com sucesso');
    assert.equal(decoded.routine.exercises[0].targetWeightKg, 10, 'Carga externa preservada no link de consultoria');
    assert.equal(decoded.routine.exercises[0].blockLabel, 'Bloco Força', 'Rótulo de bloco preservado no link');
    assert.equal(decoded.consultoria?.coachName, 'Prof. Ricardo CREF', 'Nome do profissional preservado');
    console.log('✓ [Nível, Migração, Perfis & Consultoria] Isolamento entre perfis, PIN, schema v3, backup e consultoria validados.\n');

    console.log('🎉 TODOS OS TESTES MESTRES DA ETAPA 4 FORAM APROVADOS COM 100% DE SUCESSO!');
  } finally {
    await vite.close();
  }
}

run().catch(err => {
  console.error('\n❌ FALHA NO TESTE MESTRE DA ETAPA 4:', err);
  process.exit(1);
});
