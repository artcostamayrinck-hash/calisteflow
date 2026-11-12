import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const STYLES = ['anatomical', 'mannequin', 'silhouette', 'outline'];

async function run() {
  const rootDir = path.resolve(import.meta.dirname, '..');
  const vite = await createServer({
    root: rootDir,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { BASE_EXERCISES } = await vite.ssrLoadModule('/src/data/exercisesData.ts');
    const {
      G,
      getReferenceExerciseDef,
      computeReferenceFramedViewBox,
      exportPoseSequenceAsJson,
      drawReferenceSvg,
    } = await vite.ssrLoadModule('/src/components/visuals/figure/referenceEngine.ts');

    assert.equal(BASE_EXERCISES.length, 208, `Esperado 208 exercícios, encontrado ${BASE_EXERCISES.length}`);

    // 1. Dead Bug biomecânica (quadril 90°, joelho 90° em u=0; braço atrás da cabeça + perna estendida no pico)
    const deadBugEx = getReferenceExerciseDef('dead-bug');
    const dbStart = deadBugEx.pose(0);
    const dbPeak = deadBugEx.pose(0.5);
    assert.ok(
      Math.abs(dbStart.K.x - dbStart.H.x) < 16 && dbStart.K.y < dbStart.H.y - 25,
      `Dead bug inicial deve começar em tabletop 90° (H=${JSON.stringify(dbStart.H)}, K=${JSON.stringify(dbStart.K)})`,
    );
    assert.ok(
      dbStart.A.x > dbStart.K.x + 25 && Math.abs(dbStart.A.y - dbStart.K.y) < 18,
      `Dead bug inicial deve manter canela paralela ao solo (K=${JSON.stringify(dbStart.K)}, A=${JSON.stringify(dbStart.A)})`,
    );
    const armBehindHead = (dbPeak.farW?.x ?? dbPeak.W.x) < dbPeak.S.x - 10 || dbPeak.W.x < dbPeak.S.x - 10;
    const legExtended = (dbPeak.farA?.x ?? dbPeak.A.x) > dbPeak.H.x + 60 || dbPeak.A.x > dbPeak.H.x + 60;
    assert.ok(armBehindHead && legExtended, 'Dead bug no pico deve estender braço atrás da cabeça e perna oposta');

    // 2. Superman arco para cima no pico
    const supermanEx = getReferenceExerciseDef('superman');
    const smStart = supermanEx.pose(0);
    const smPeak = supermanEx.pose(0.5);
    assert.ok(
      smPeak.A.y < smStart.A.y - 5 && smPeak.W.y < smStart.W.y - 5,
      `Superman no pico deve elevar pés e braços (start A.y=${smStart.A.y}, peak A.y=${smPeak.A.y})`,
    );

    // 3. Mountain climber dentro do solo
    const mcEx = getReferenceExerciseDef('mountain-climber');
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const p = mcEx.pose(u);
      const pts = [p.W, p.E, p.S, p.H, p.K, p.A, p.T, p.farK, p.farA, p.farT].filter(Boolean);
      for (const pt of pts) {
        assert.ok(pt.y <= G + 6, `Mountain climber u=${u} atravessou o chão (y=${pt.y}, G=${G})`);
      }
    }

    // 4. Varredura em todos os 208 exercícios x 4 estilos + variantes de acessibilidade
    let svgChecks = 0;
    let jsonChecks = 0;
    for (const exercise of BASE_EXERCISES) {
      const refEx = getReferenceExerciseDef(exercise.id);
      const vb = computeReferenceFramedViewBox(refEx, 9);
      const parts = vb.split(/\s+/).map(Number);
      assert.equal(parts.length, 4, `${exercise.id}: viewBox inválido (${vb})`);
      const [vx, vy, vw, vh] = parts;
      assert.ok(parts.every(Number.isFinite), `${exercise.id}: viewBox com NaN/Infinity (${vb})`);
      assert.ok(vw >= 190 && vh >= 140, `${exercise.id}: viewBox pequeno demais (${vb})`);
      assert.ok(Math.abs(vw / vh - 4 / 3) < 0.05, `${exercise.id}: proporção 4:3 violada (${vw}/${vh})`);

      // Confere que todas as articulações principais ficam dentro do viewBox enquadrado
      for (const u of [0, 0.5, 1]) {
        const pose = refEx.pose(u);
        for (const k of ['S', 'E', 'W', 'H', 'K', 'A', 'T', 'hd']) {
          const pt = pose[k];
          assert.ok(
            pt.x >= vx - 5 && pt.x <= vx + vw + 5 && pt.y >= vy - 5 && pt.y <= vy + vh + 5,
            `${exercise.id} u=${u} ponto ${k}(${pt.x.toFixed(1)},${pt.y.toFixed(1)}) fora do viewBox [${vb}]`,
          );
        }
      }

      // Ordem de camadas no estilo Anatômico: músculos ANTES da bermuda/roupa/tênis
      const anatSvg = drawReferenceSvg(refEx, 0.5, { style: 'anatomical', uidSuffix: `vr-${exercise.id}` });
      const idxMuscles = anatSvg.indexOf('id="highlighted-muscles"');
      const idxClothing = anatSvg.indexOf('id="clothing-and-shoes"');
      assert.ok(idxMuscles !== -1 && idxClothing !== -1, `${exercise.id}: grupos anatômicos ausentes`);
      assert.ok(
        idxMuscles < idxClothing,
        `${exercise.id}: músculos devem renderizar sobre a pele antes de bermuda/roupa/tênis`,
      );

      for (const style of STYLES) {
        const svg = drawReferenceSvg(refEx, 0.5, {
          style,
          uidSuffix: `vr-${exercise.id}-${style}`,
          outdoorMode: style === 'outline',
          lightMode: style === 'mannequin',
          avatar: { colorBlindMode: style === 'silhouette' },
        });
        assert.ok(
          svg.includes('<defs') && svg.length > 200 && !svg.includes('NaN') && !svg.includes('undefined'),
          `${exercise.id} [${style}]: SVG inválido`,
        );
        svgChecks++;
      }

      const seq = exportPoseSequenceAsJson(exercise.id, 9);
      assert.equal(seq.frames.length, 9, `${exercise.id}: sequência de poses JSON deve ter 9 quadros`);
      jsonChecks++;
    }

    // 5. Nenhum rótulo técnico "ID:" exposto na UI
    const uiFiles = [
      'src/components/exercises/ExerciseLibraryView.tsx',
      'src/components/visuals/figure/ExerciseGalleryModal.tsx',
      'src/components/visuals/figure/ExerciseMedia.tsx',
      'src/components/visuals/figure/BiomechanicsInspectorModal.tsx',
    ];
    for (const rel of uiFiles) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.ok(!/>\s*ID:\s*\{/.test(content), `${rel}: rótulo técnico ID: não deve ficar visível ao usuário`);
    }

    console.log(
      `[visual-regression] OK: ${BASE_EXERCISES.length} exercícios verificados, ${svgChecks} renderizações SVG (4 estilos + alto contraste + daltonismo + modo claro), ${jsonChecks} JSONs de pose, camada pele->músculos->bermuda garantida e 0 NaNs.`,
    );
  } finally {
    await vite.close();
  }
}

run().catch(err => {
  console.error('[visual-regression] FALHOU:', err);
  process.exit(1);
});
