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