// Teste E2E do fluxo critico do player: iniciar, concluir serie, descanso,
// recarregar no meio do treino, retomar e finalizar salvando no historico.
// Uso: node scripts/test-player-critical-flow.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const wait = ms => new Promise(r => setTimeout(r, ms));

const { ensureDist } = require('./ensure-dist.cjs');
ensureDist('player-flow');

function startServer() {
  const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.json':'application/json', '.webp':'image/webp', '.ico':'image/x-icon', '.txt':'text/plain', '.xml':'application/xml' };
  const server = http.createServer((req, res) => {
    let cleanUrl = req.url.split('?')[0];
    let filePath = path.join(DIST_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST_DIR, 'index.html');
    fs.readFile(filePath, (err, content) => {
      if (err) { res.writeHead(500); res.end('err'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(content);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(err => err ? reject(err) : resolve(port));
    });
  });
}
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1e6);
    const handler = ev => {
      const data = JSON.parse(ev.data);
      if (data.id !== id) return;
      ws.removeEventListener('message', handler);
      if (data.error) reject(data.error); else resolve(data.result);
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(ws, expression) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await send(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
      return r.result.value;
    } catch (err) {
      lastErr = err;
      if (!/navigated or closed|Cannot find context/i.test(JSON.stringify(err))) throw err;
      await wait(500);
    }
  }
  throw lastErr;
}
async function waitFor(ws, expr, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(250);
  }
  return false;
}

const results = [];
function check(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'OK  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-player-'));
  let server, chrome, ws;
  try {
    server = await startServer();
    const port = server.address().port;
    const cdp = await getFreePort();
    const url = `http://127.0.0.1:${port}/`;
    chrome = spawn(CHROME_PATH, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', url], { stdio: 'ignore' });

    let targets = [];
    for (let i = 0; i < 40; i++) {
      try { targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json(); if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break; } catch {}
      await wait(400);
    }
    const page = targets.find(t => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    await send(ws, 'Page.enable');
    await send(ws, 'Runtime.enable');
    ws.addEventListener('message', event => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.method === 'Runtime.exceptionThrown') {
          console.log('[page exception]', (msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || '').slice(0, 2000));
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
          console.log('[page console]', (msg.params.args || []).map(arg => arg.value ?? arg.description ?? '').join(' ').slice(0, 300));
        }
      } catch {}
    });
    await wait(800);
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true'); localStorage.setItem('calistheflow_onboarding_dismissed','true'); localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({name:'Teste'}));`,
    });

    await send(ws, 'Page.navigate', { url });
    if (!await waitFor(ws, `Boolean(document.querySelector('nav button'))`, 25000)) throw new Error('app nao carregou');
    const navOk = await waitFor(ws, `Boolean(document.querySelector('nav button[aria-label^="Aba Treinos"]'))`, 10000);
    if (!navOk) throw new Error('aba Treinos nao apareceu');
    await waitFor(ws, `(() => { const b=document.querySelector('nav button[aria-label^="Aba Treinos"]'); if(!b) return false; b.click(); return true; })()`, 10000);
    const hubOk = await waitFor(ws, `Boolean(document.querySelector('[aria-label="Abrir Minhas rotinas"]'))`, 10000);
    if (!hubOk) throw new Error('atalho Minhas rotinas nao apareceu no hub de Treinos');
    await waitFor(ws, `(() => { const b=document.querySelector('[aria-label="Abrir Minhas rotinas"]'); if(!b) return false; b.click(); return true; })()`, 10000);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"] button'))`, 10000);
    await wait(400);

    await waitFor(ws, `[...document.querySelectorAll('[data-view="routines"] button')].some(x=>/^Treinar/.test(x.textContent.trim()))`, 10000);
    const started = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/^Treinar/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const playerOpened = started && await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    check('iniciar treino abre o player', playerOpened, playerOpened ? '' : await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ').slice(0,220)`));

    const completed = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const restOk = completed && await waitFor(ws, `Boolean(document.querySelector('[role="timer"]'))`, 5000);
    check('concluir serie entra no descanso', restOk);
    check('descanso anuncia em aria-live polite', await evalJs(ws, `document.querySelector('[aria-live="polite"][aria-atomic="true"]')?.textContent?.includes('Descanso de') === true`));
    check('backup do treino gravado', await evalJs(ws, `Boolean(localStorage.getItem('calistheflow_active_workout_backup_v1'))`));
    const backupIndex = await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_active_workout_backup_v1')).exerciseIndex`);

    await send(ws, 'Page.reload');
    if (!await waitFor(ws, `Boolean(document.querySelector('button') && [...document.querySelectorAll('button')].some(b=>b.textContent.includes('Retomar Treino')))`, 20000)) throw new Error('banner de retomada nao apareceu');
    check('recarregar mostra retomada', true);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Retomar Treino')); b.click(); return true; })()`);
    const resumed = await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    const resumedIndex = await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_active_workout_backup_v1')||'{}').exerciseIndex`);
    check('retomar reabre o player no mesmo exercicio', resumed && resumedIndex === backupIndex, `indice ${resumedIndex}`);

    await evalJs(ws, `(() => { const b=document.querySelector('[aria-label="Finalizar Treino"]'); b.click(); return true; })()`);
    const dialogOk = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 5000);
    check('finalizar pede confirmacao', dialogOk);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.includes('Concluir e Salvar')); if(!b) return false; b.click(); return true; })()`);
    const summaryOk = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    check('resumo do treino aparece', summaryOk);
    if (summaryOk) {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`);
      await wait(700);
    }
    check('treino salvo no historico', await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]').length >= 1`));
    check('backup automatico criado ao concluir', await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_auto_backups_v1')||'[]').length >= 1`));

    // Regressao Onda 3 (bug herdado): rotina normal de 2 series concluida pelo CTA salva as 2 series.
    const nowIso = new Date().toISOString();
    const twoSeries = [{ id: 'r-two-reg', title: 'Duas Series Regressao', description: '', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 10, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises: [{ exerciseId: 'ex-001', sets: 2, targetReps: 8, restSeconds: 20 }] }];
    await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_active_workout_backup_v1'); localStorage.setItem('calistheflow_routines_v1', ${JSON.stringify(JSON.stringify(twoSeries))}); return true; })()`);
    await send(ws, 'Page.navigate', { url: `${url}?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"] article'))`, 15000);
    await wait(400);
    const startedTwo = await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Duas Series Regressao/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const openedTwo = startedTwo && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
    const clickCta = () => evalJs(ws, `(() => { const b=[...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const firstDone = openedTwo && await clickCta();
    const restShown = firstDone && await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Pular Descanso"]'))`, 5000);
    if (restShown) await evalJs(ws, `document.querySelector('button[aria-label="Pular Descanso"]').click()`);
    await waitFor(ws, `Boolean([...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())))`, 5000);
    const secondDone = restShown && await clickCta();
    const summaryTwo = secondDone && await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(300);
    const summaryText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check('regressao 2 series: concluir a 2a serie pelo CTA abre o resumo automaticamente', summaryTwo, summaryTwo ? '' : summaryText.slice(0, 180));
    if (summaryTwo) {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`);
      await wait(800);
    }
    const savedTwo = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); const s=h.find(x=>x.routineId==='r-two-reg'); if(!s) return null; const ex=(s.exercises||[])[0]; return { totalSetsCompleted: s.totalSetsCompleted, totalRepsCompleted: s.totalRepsCompleted, setsCompleted: ex ? ex.sets.filter(st=>st.completed).length : 0, setsTotal: ex ? ex.sets.length : 0, backup: localStorage.getItem('calistheflow_active_workout_backup_v1') }; })()`);
    check('regressao 2 series: historico guarda as 2 series completas (nao apenas 1)', Boolean(savedTwo) && savedTwo.totalSetsCompleted === 2 && savedTwo.setsCompleted === 2 && savedTwo.setsTotal === 2 && savedTwo.totalRepsCompleted === 16 && savedTwo.backup === null, JSON.stringify(savedTwo));

    // Isometrico: rotina de 1 serie em segundos concluida pelo CTA fixo do rodape.
    const isoRoutine = [{ id: 'r-iso-reg', title: 'Isometria Regressao', description: '', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 5, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises: [{ exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 18, restSeconds: 20 }] }];
    await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_active_workout_backup_v1'); localStorage.setItem('calistheflow_routines_v1', ${JSON.stringify(JSON.stringify(isoRoutine))}); return true; })()`);
    await send(ws, 'Page.navigate', { url: `${url}?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"] article'))`, 15000);
    await wait(400);
    const startedIso = await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Isometria Regressao/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const openedIso = startedIso && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
    const isoCta = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE ISOMÉTRICA/i.test(x.textContent.trim())); const inline=[...document.querySelectorAll('[data-player-root="workout"] main button')].some(x=>/Concluir Série Isométrica/i.test(x.textContent||'')); if(!b) return { found:false, inline }; b.click(); return { found:true, text:b.textContent.replace(/\\s+/g,' ').trim(), inline }; })()`);
    const summaryIso = isoCta.found && await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    if (summaryIso) { await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`); await wait(800); }
    const savedIso = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); const s=h.find(x=>x.routineId==='r-iso-reg'); const ex=s ? (s.exercises||[])[0] : null; return s ? { sets:s.totalSetsCompleted, iso:s.totalIsometricSeconds, done: ex ? ex.sets.filter(x=>x.completed).length : 0 } : null; })()`);
    check('isometrico: CTA unico no rodape conclui a serie e salva no historico', openedIso && isoCta.found && !isoCta.inline && summaryIso && savedIso && savedIso.sets === 1 && savedIso.done === 1 && savedIso.iso >= 1, JSON.stringify({ isoCta, savedIso }));

    // Circuito 30/30/2: abre no esforco com volta 1 de 2; retomada por backup alterna sozinho para descanso de 30 s.
    const circRoutine = [{ id: 'r-circ-reg', title: 'Circuito 30/30/2 Regressao', description: '', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 5, isCustom: true, createdAt: nowIso, updatedAt: nowIso, circuit: { workSeconds: 30, restSeconds: 30, rounds: 2 }, exercises: [{ exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 30, restSeconds: 0 }, { exerciseId: 'ex-036', sets: 1, targetHoldSeconds: 30, restSeconds: 0 }] }];
    await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_active_workout_backup_v1'); localStorage.setItem('calistheflow_routines_v1', ${JSON.stringify(JSON.stringify(circRoutine))}); return true; })()`);
    await send(ws, 'Page.navigate', { url: `${url}?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"] article'))`, 15000);
    await wait(400);
    const startedCirc = await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Circuito 30\\/30\\/2 Regressao/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const circOpen = startedCirc && await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase="work"]'))`, 8000);
    const circHead = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); if(!root) return null; return { phase: root.getAttribute('data-circuit-phase'), round: root.querySelector('[data-circuit-round]')?.textContent.trim() || '', banner: root.querySelector('[data-circuit-banner]')?.innerText.replace(/\\s+/g,' ') || '', timer: root.querySelector('[data-circuit-seconds]')?.textContent.trim() || '' }; })()`);
    check('circuito 30/30/2: abre no esforco, volta 1 de 2, cronometro em 30 s', circOpen && circHead && circHead.phase === 'work' && /Volta 1 de 2/.test(circHead.round) && /ESFORÇO/i.test(circHead.banner) && Number(circHead.timer) >= 29, JSON.stringify(circHead));
    // Sai e semeia backup no ultimo segundo do esforco para testar a retomada e a troca automatica.
    await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair do circuito"]'); if(b) b.click(); return Boolean(b); })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Sair do circuito"]'))`, 4000);
    await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair e descartar"]'); if(b) b.click(); return Boolean(b); })()`);
    await wait(400);
    const circBackup = { routine: circRoutine[0], exerciseIndex: 0, setIndex: 0, phase: 'exercise', totalElapsedSeconds: 5, completedRecords: circRoutine[0].exercises.map(re => ({ exerciseId: re.exerciseId, exerciseName: re.exerciseId, isWarmup: false, completed: false, sets: Array.from({ length: 2 }, (_, i) => ({ setNumber: i + 1, completed: false })) })), sessionStartTime: nowIso, timestamp: Date.now(), restTargetTimestamp: null, isWorkoutPaused: false, circuit: { round: 0, exerciseIndex: 0, phase: 'work', secondsLeft: 1, paused: false, elapsedSeconds: 5, records: circRoutine[0].exercises.map(re => ({ exerciseId: re.exerciseId, exerciseName: re.exerciseId, isWarmup: false, completed: false, sets: Array.from({ length: 2 }, (_, i) => ({ setNumber: i + 1, completed: false })) })), sessionStartTime: nowIso } };
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_active_workout_backup_v1', ${JSON.stringify(JSON.stringify(circBackup))}); return true; })()`);
    await send(ws, 'Page.navigate', { url: `${url}` });
    const resumeCircuitBanner = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Retomar Treino'))`, 15000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Retomar Treino')); if(b) b.click(); return Boolean(b); })()`);
    const resumedCirc = await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase]'))`, 8000);
    const circRest = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'rest'`, 6000);
    await wait(300);
    const circRestData = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); if(!root) return null; return { phase: root.getAttribute('data-circuit-phase'), exercise: root.querySelector('[data-circuit-exercise]')?.textContent || '', round: root.querySelector('[data-circuit-round]')?.textContent.trim() || '', seconds: root.querySelector('[data-circuit-seconds]')?.textContent.trim() || '' }; })()`);
    check('circuito 30/30/2: retomada por backup alterna sozinho para descanso de 30 s destacando o proximo (Polichinelo)', resumeCircuitBanner && resumedCirc && circRest && circRestData && circRestData.phase === 'rest' && circRestData.exercise === 'Polichinelo' && /Volta 1 de 2/.test(circRestData.round) && Number(circRestData.seconds) >= 28, JSON.stringify(circRestData));
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) chrome.kill();
    if (server) await new Promise(r => server.close(r));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  const failed = results.filter(r => !r.passed);
  if (failed.length > 0) {
    console.error(`\n${failed.length} verificacao(oes) falharam.`);
    process.exit(1);
  }
  console.log('\nFluxo critico do player validado.');
}

run().catch(err => { console.error(err); process.exitCode = 1; });