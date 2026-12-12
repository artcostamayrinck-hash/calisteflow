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

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(process.cwd(), 'dist', p);
      if (!file.startsWith(path.join(process.cwd(), 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(fs.readFileSync(path.join(process.cwd(), 'dist', 'index.html')));
        return;
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}
function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.addEventListener('open', () => resolve(ws));
    ws.addEventListener('error', reject);
  });
}
let id = 0;
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const msgId = ++id;
    const handler = event => {
      const msg = JSON.parse(String(event.data));
      if (msg.id === msgId) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id: msgId, method, params }));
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

(async () => {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9960 + Math.floor(Math.random() * 30);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-r1-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let ws;
  const fail = [];
  const check = (ok, label, extra) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`);
    if (!ok) fail.push(label);
  };
  const FAIL = `(() => {
    try { navigator.serviceWorker.register = () => Promise.reject(new Error('SW desativado no teste')); } catch {}
    localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
    localStorage.setItem('calistheflow_onboarding_dismissed','true');
    localStorage.setItem('calistheflow_history_v1', JSON.stringify([{ id:'old-1', routineTitle:'Antigo', startTime:'2026-01-01T10:00:00', endTime:'2026-01-01T11:00:00', exercises:[] }]));
    localStorage.setItem('calistheflow_routines_v1', JSON.stringify([{ id:'old-r', title:'Rotina antiga', description:'', category:'Push', difficulty:'Iniciante', estimatedMinutes:30, exercises:[], isCustom:true }]));
  })()`;
  const PATCH = `(() => {
    let rw = 0;
    const realTx = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function(...args) {
      if (args[1] === 'readwrite') {
        rw += 1;
        if (rw === 2) throw new Error('falha injetada no rollback');
      }
      return realTx.apply(this, args);
    };
    const realGetAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function(...args) {
      if (this.name === 'sessions') {
        const fake = { result: [{ id: 'fantasma' }], onsuccess: null, onerror: null };
        setTimeout(() => { if (typeof fake.onsuccess === 'function') fake.onsuccess(); }, 0);
        return fake;
      }
      return realGetAll.apply(this, args);
    };
    return true;
  })()`;

  try {
    let targets = [];
    for (let i = 0; i < 60; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json();
        if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch {}
      await wait(300);
    }
    ws = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await send(ws, 'Page.enable');
    await send(ws, 'Runtime.enable');
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: FAIL });
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>/Continuar e apagar/.test(b.textContent||''))`, 20000);
    await evalJs(ws, PATCH);
    await wait(2000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(b=>/Continuar e apagar/.test(b.textContent||'')); b.click(); return true; })()`);
    await wait(2500);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>/Tentar restaurar os dados/.test(b.textContent||''))`, 20000);
    const message = await evalJs(ws, `document.querySelector('[data-view="migracao-pessoal"]').innerText.replace(/\\s+/g,' ')`);
    check(/não foi possível restaurar os dados antigos/i.test(message), 'R1 falha de rollback mostra a mensagem real', message.slice(0, 140));
    check(!/Nada foi apagado/.test(message), 'R1 não afirma que nada foi apagado');
    const versionAfterFailure = await evalJs(ws, `new Promise(resolve => { const req = indexedDB.open('calisteflow_db_v2', 4); req.onsuccess = () => { const db = req.result; const tx = db.transaction('meta', 'readonly'); const get = tx.objectStore('meta').get('dataModelVersion'); get.onsuccess = () => resolve(get.result ? get.result.value : null); get.onerror = () => resolve('erro'); }; req.onerror = () => resolve('erro'); })`);
    check(versionAfterFailure === null, 'R1 rollback falho não deixa versão gravada (não abre como migrado)', JSON.stringify(versionAfterFailure));
    await evalJs(ws, `(() => { [...document.querySelectorAll('button')].find(b=>/Tentar restaurar os dados/.test(b.textContent||'')).click(); return true; })()`);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>/Continuar e apagar/.test(b.textContent||''))`, 20000);
    const restored = await evalJs(ws, `document.querySelector('[data-view="migracao-pessoal"]').innerText.replace(/\\s+/g,' ')`);
    check(/Sessões: 1/.test(restored) && /Rotinas: 1/.test(restored), 'R1 tentar restaurar recupera o snapshot antigo', restored.slice(0, 140));
    check(!/Tentar restaurar os dados/.test(restored), 'R1 após restaurar volta ao estado de migração, sem erro');
    const reopened = await evalJs(ws, `!document.querySelector('[data-view="home"]')`);
    check(reopened, 'R1 app não abre como migrado com dado legado restante');
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(fail.length === 0 ? 'R1: TODOS OS CHECKS PASSARAM' : `R1: ${fail.length} falha(s): ${fail.join(' | ')}`);
  process.exit(fail.length === 0 ? 0 : 1);
})().catch(error => { console.error(error); process.exit(1); });