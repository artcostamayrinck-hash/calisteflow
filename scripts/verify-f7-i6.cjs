// Verificacao E2E do I6 (modo circuito) no build local. Uso: node scripts/verify-f7-i6.cjs
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { WebSocket } = globalThis;

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(process.cwd(), 'dist', p);
      if (!file.startsWith(path.join(process.cwd(), 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
        res.end(fs.readFileSync(path.join(process.cwd(), 'dist', 'index.html')));
        return;
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}
let msgId = 0;
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    const handler = event => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== id) return;
      ws.removeEventListener('message', handler);
      if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(ws, expression) {
  const r = await send(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
async function waitFor(ws, expr, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(200);
  }
  return false;
}

const checks = [];
const failed = [];
function check(ok, name, detail) {
  checks.push(name);
  if (!ok) failed.push(name);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
}
const setInput = (ws, sel, value) => evalJs(ws, `(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; const proto=el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype; const setter=Object.getOwnPropertyDescriptor(proto,'value').set; setter.call(el,${JSON.stringify(String(value))}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);

const SEED = `(() => {
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  window.__f6Errors = [];
  const oe = console.error.bind(console);
  console.error = (...a) => { try { window.__f6Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
  window.addEventListener('error', e => window.__f6Errors.push('error: ' + (e.message || e.type)));
})()`;

async function main() {
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f7i6-'));
  const cdpServer = http.createServer();
  await new Promise(res => cdpServer.listen(0, '127.0.0.1', res));
  const cdp = cdpServer.address().port;
  await new Promise(res => cdpServer.close(res));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=375,812', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let targets = [];
    for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json(); if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break; } catch {} await wait(300); }
    ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    await send(ws, 'Page.enable'); await send(ws, 'Runtime.enable');
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: SEED });
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 25000);
    await wait(600);

    // 1. Editor: bloco circuito desligado por padrão; rotina normal intacta.
    const normalBefore = await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]').map(r=>({id:r.id,circuit:r.circuit||null,sets:(r.exercises||[]).map(e=>e.sets)}))`);
    check(normalBefore.length >= 4 && normalBefore.every(r => r.circuit === null), 'rotinas normais seguem sem circuito', JSON.stringify(normalBefore.map(r => r.id)));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/Nova rotina/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Criar rotina"]'))`, 8000);
    const editorOff = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const cb=d.querySelector('input[aria-label="Ativar modo circuito"]'); return { has: Boolean(cb), checked: cb ? cb.checked : null, hasWork: Boolean(d.querySelector('input[aria-label="Esforço do circuito em segundos"]')) }; })()`);
    check(editorOff.has && editorOff.checked === false && !editorOff.hasWork, 'editor abre com modo circuito desligado', JSON.stringify(editorOff));
    await setInput(ws, '#routine-name', 'Circuito Abdômen');
    await evalJs(ws, `document.querySelector('input[aria-label="Ativar modo circuito"]').click()`);
    await wait(300);
    const defaults = await evalJs(ws, `(() => { const q=s=>document.querySelector(s)?.value; return { work:q('input[aria-label="Esforço do circuito em segundos"]'), rest:q('input[aria-label="Descanso do circuito em segundos"]'), rounds:q('input[aria-label="Voltas do circuito"]') }; })()`);
    check(defaults.work === '30' && defaults.rest === '30' && defaults.rounds === '2', 'circuito nasce com 30 s esforço / 30 s descanso / 2 voltas', JSON.stringify(defaults));

    for (const nome of ['Prancha Abre e Fecha', 'Polichinelo']) {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"][aria-label="Criar rotina"] button')].find(x=>x.textContent.trim().startsWith('Adicionar')); if(!b) return false; b.click(); return true; })()`);
      await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'))`, 6000);
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"][aria-label="Escolher exercício"] button')].find(x=>x.textContent.includes(${JSON.stringify(nome)})); if(!b) return false; b.click(); return true; })()`);
      await wait(350);
    }

    // Validação inline do circuito.
    await setInput(ws, 'input[aria-label="Esforço do circuito em segundos"]', '3');
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const save=[...d.querySelectorAll('button')].find(b=>/Salvar rotina/.test(b.textContent||'')); save.click(); return true; })()`);
    await wait(350);
    const invalidText = await evalJs(ws, `document.querySelector('[role="dialog"][aria-label="Criar rotina"]')?.innerText.replace(/\\s+/g,' ') || ''`);
    check(/Esforço do circuito precisa ficar entre 5 e 300 segundos/.test(invalidText) && Boolean(invalidText), 'esforço fora da faixa mostra validação inline');
    await setInput(ws, 'input[aria-label="Esforço do circuito em segundos"]', '5');
    await setInput(ws, 'input[aria-label="Descanso do circuito em segundos"]', '5');
    await setInput(ws, 'input[aria-label="Voltas do circuito"]', '2');
    await wait(200);
    const overflowEditor = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); return d.scrollWidth <= d.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1; })()`);
    check(overflowEditor, 'editor com circuito sem overflow em 375');
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const save=[...d.querySelectorAll('button')].find(b=>/Salvar rotina/.test(b.textContent||'')); save.click(); return true; })()`);
    const savedOk = await waitFor(ws, `JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]').some(r=>r.title==='Circuito Abdômen')`, 8000);
    const stored = await evalJs(ws, `(() => { const r=JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]').find(r=>r.title==='Circuito Abdômen'); return r ? { circuit:r.circuit, exercises:r.exercises.map(e=>({id:e.exerciseId, sets:e.sets, hold:e.targetHoldSeconds, reps:e.targetReps ?? null})) } : null; })()`);
    check(savedOk && stored && stored.circuit.workSeconds === 5 && stored.circuit.restSeconds === 5 && stored.circuit.rounds === 2, 'rotina circuito salva com 5 s / 5 s / 2 voltas', JSON.stringify(stored && stored.circuit));
    check(Boolean(stored) && stored.exercises.length === 2 && stored.exercises.every(e => e.sets === 1 && e.hold === 5 && e.reps === null), 'exercícios do circuito viram blocos em segundos (inclusive os de reps)', JSON.stringify(stored && stored.exercises));
    await wait(500);
    const listText = await evalJs(ws, `document.querySelector('[data-view="routines"]').innerText.replace(/\\s+/g,' ')`);
    check(/Modo circuito · 2 volta\(s\) · 5 s esforço \/ 5 s descanso/.test(listText), 'Minhas rotinas identifica o modo circuito');
    check(await evalJs(ws, `document.documentElement.scrollWidth <= window.innerWidth + 1`), 'Minhas rotinas em 375 sem overflow');

    // 2. Iniciar o circuito pela UI.
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Circuito Abdômen/.test(a.innerText||'')); const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); b.click(); return true; })()`);
    const playerOpen = await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase]'))`, 10000);
    check(playerOpen, 'Treinar abre o player do circuito');
    const first = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); return { phase: root.getAttribute('data-circuit-phase'), banner: root.querySelector('[data-circuit-banner]')?.innerText.replace(/\\s+/g,' '), seconds: root.querySelector('[data-circuit-seconds]')?.textContent, round: root.querySelector('[data-circuit-round]')?.textContent, exercise: root.querySelector('[data-circuit-exercise]')?.textContent, timer: Boolean(root.querySelector('[role="timer"]')), live: root.querySelector('[aria-live="polite"]')?.textContent || '', overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(first.phase === 'work' && /Esforço/i.test(first.banner) && first.timer && first.exercise === 'Prancha Abre e Fecha' && /Volta 1 de 2/.test(first.round), 'começa em esforço, exercício 1, volta 1 de 2', JSON.stringify(first));
    check(/Prancha Abre e Fecha/.test(first.live), 'leitor de tela anuncia o exercício atual', first.live);
    check(first.overflow, 'player do circuito sem overflow em 375');
    const targetsOk = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); return [...root.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width<44||r.height<44;}).map(b=>b.getAttribute('aria-label')||b.textContent.trim()); })()`);
    check(targetsOk.length === 0, 'botões do circuito com alvo >= 44 px', JSON.stringify(targetsOk));

    // 3. Troca automática esforço -> descanso com sinal visual e sonoro.
    const toRest = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'rest'`, 10000);
    const restState = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); const flash=root.querySelector('[data-circuit-flash]')?.textContent || ''; return { banner: root.querySelector('[data-circuit-banner]')?.innerText.replace(/\\s+/g,' '), flash, seconds: root.querySelector('[data-circuit-seconds]')?.textContent, exercise: root.querySelector('[data-circuit-exercise]')?.textContent, live: root.querySelector('[aria-live="polite"]')?.textContent || '', skip: Boolean(root.querySelector('button[aria-label="Pular descanso"]')) }; })()`);
    check(toRest && /Descanso/i.test(restState.banner) && restState.skip, 'cronômetro troca sozinho para descanso de 5 s', JSON.stringify({ banner: restState.banner, seconds: restState.seconds }));
    check(/Descanso/.test(restState.flash), 'sinal visual na troca aparece', restState.flash);
    check(/Descanso de 5 segundos/.test(restState.live), 'sinal para leitor de tela na troca', restState.live);

    // 4. Pausa congela o cronômetro; retomar continua.
    await evalJs(ws, `document.querySelector('button[aria-label="Pausar circuito"]').click()`);
    await wait(600);
    const paused1 = await evalJs(ws, `({ sec: document.querySelector('[data-circuit-seconds]')?.textContent, overlay: document.body.innerText.includes('Circuito pausado'), phase: document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') })`);
    await wait(1500);
    const paused2 = await evalJs(ws, `({ sec: document.querySelector('[data-circuit-seconds]')?.textContent, phase: document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase'), btn: document.querySelector('button[aria-label="Retomar circuito"]') ? 'Retomar' : '' })`);
    check(paused1.overlay && paused1.btn !== 'x' && paused1.sec === paused2.sec && paused2.btn === 'Retomar', 'pausa congela o cronômetro e mostra o aviso', JSON.stringify({ a: paused1.sec, b: paused2.sec }));
    const backupMid = await evalJs(ws, `(() => { const b=JSON.parse(localStorage.getItem('calistheflow_active_workout_backup_v1')||'null'); return b && b.circuit ? { phase:b.circuit.phase, paused:b.circuit.paused, round:b.circuit.round, ex:b.circuit.exerciseIndex } : null; })()`);
    check(Boolean(backupMid) && backupMid.paused === true, 'backup do circuito grava o estado para retomar', JSON.stringify(backupMid));
    await evalJs(ws, `document.querySelector('button[aria-label="Retomar circuito"]').click()`);
    await wait(300);

    // 5. Pular descanso vai direto para o próximo exercício.
    const canSkip = await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Pular descanso"]'); if(!b) return false; b.click(); return true; })()`);
    const afterSkip = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'work' && document.querySelector('[data-circuit-exercise]')?.textContent === 'Polichinelo'`, 4000);
    check(canSkip && afterSkip, 'pular descanso emenda no próximo exercício (Polichinelo)', await evalJs(ws, `document.querySelector('[data-circuit-exercise]')?.textContent + ' ' + document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase')`));

    // 6. Volta 2 começa sozinha e repete a rotina inteira.
    const round2 = await waitFor(ws, `(document.querySelector('[data-circuit-round]')?.textContent || '').includes('Volta 2 de 2') && document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'work' && document.querySelector('[data-circuit-exercise]')?.textContent === 'Prancha Abre e Fecha'`, 16000);
    check(round2, 'volta 2 recomeça pelo primeiro exercício automaticamente', await evalJs(ws, `(document.querySelector('[data-circuit-round]')?.textContent || '') + ' ' + (document.querySelector('[data-circuit-exercise]')?.textContent || '')`));

    // 7. Fim da última volta abre o resumo e salva no histórico.
    const summary = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 25000);
    check(summary, 'ao terminar a última volta abre o resumo do treino');
    const cleared = await evalJs(ws, `localStorage.getItem('calistheflow_active_workout_backup_v1') === null`);
    check(cleared, 'backup do circuito é limpo ao concluir');
    if (summary) {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`);
      await wait(700);
      const session = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); const s=h.find(x=>x.routineTitle==='Circuito Abdômen'); return s ? { sets:s.totalSetsCompleted, iso:s.totalIsometricSeconds, reps:s.totalRepsCompleted, notes:s.userNotes, exercises:s.exercises.map(e=>({id:e.exerciseId, done:e.completed, secs:e.sets.map(v=>v.completedSeconds), ok:e.sets.every(v=>v.completed)})) } : null; })()`);
      check(Boolean(session) && session.sets === 4 && session.iso === 20 && session.reps === 0, 'histórico guarda 4 blocos e 20 s de esforço do circuito', JSON.stringify(session && { sets: session.sets, iso: session.iso, reps: session.reps }));
      check(Boolean(session) && session.exercises.length === 2 && session.exercises.every(e => e.ok && e.secs.length === 2 && e.secs.every(v => v === 5)), 'cada exercício registra 5 s por volta', JSON.stringify(session && session.exercises));
      check(Boolean(session) && /Circuito: 2 volta/.test(session.notes || ''), 'sessão registra a configuração do circuito', session && session.notes);
    }

    // 8. Rotina normal continua no player de sempre (séries x reps).
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 20000);
    await wait(600);
    const normalStarted = await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>!/Circuito Abdômen/.test(a.innerText||'') && /Treinar/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); b.click(); return true; })()`);
    const normalPlayer = await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    const normalHasCircuit = await evalJs(ws, `Boolean(document.querySelector('[data-circuit-phase]'))`);
    const normalHasSets = await evalJs(ws, `[...document.querySelectorAll('button')].some(b=>/CONCLUIR SÉRIE/i.test(b.textContent||''))`);
    check(normalStarted && normalPlayer && !normalHasCircuit && normalHasSets, 'rotina normal continua no player séries x reps', JSON.stringify({ normalPlayer, normalHasCircuit, normalHasSets }));

    const errors = await evalJs(ws, `window.__f6Errors || []`);
    check(errors.length === 0, 'zero erro de console no fluxo do circuito', JSON.stringify(errors.slice(0, 3)));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { cdpServer.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(failed.length === 0 ? 'F7 I6: TODOS OS CHECKS PASSARAM' : `F7 I6: ${failed.length} falha(s): ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
