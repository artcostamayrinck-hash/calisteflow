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
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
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
async function waitFor(ws, expr, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(200);
  }
  return false;
}
const clickAria = (ws, part) => evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button, button')].find(x => (x.getAttribute('aria-label')||'').includes(${JSON.stringify(part)})); if(!b) throw new Error('botão ${part}'); b.click(); return true; })()`);
const clickText = (ws, text) => evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => (x.textContent||'').trim() === ${JSON.stringify(text)}); if(!b) throw new Error('botão ${text}'); b.click(); return true; })()`);

const today = new Date();
const dayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const isoDay = daysAgo => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const plan = {
  id: 'f5-plan', version: 1, title: 'Plano F5', userLevel: 'Iniciante', equipments: ['nenhum'],
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  days: Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek, dayName: 'Dia', shortName: 'Dia', isActive: true, name: 'Empurrar e core',
    focuses: ['peito'], targetDurationMinutes: 30, goal: 'forca',
    blocks: [{ id: `b-${dayOfWeek}`, title: 'Principal', type: 'main', exercises: [{ exerciseId: 'pushup', sets: 3, targetReps: 10, restSeconds: 60 }] }],
  })),
};

const SEED = `(() => {
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
  localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(${JSON.stringify(plan)}));
  window.__f5Errors = [];
  const oe = console.error.bind(console);
  console.error = (...a) => { try { window.__f5Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
  window.addEventListener('error', e => window.__f5Errors.push('error: ' + (e.message || e.type)));
})()`;

const SEED_IDB = `(async () => {
  const open = indexedDB.open('calisteflow_db_v2', 4);
  const db = await new Promise((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
  if (!db.objectStoreNames.contains('wellness')) { db.close(); return 'no-store'; }
  await new Promise((resolve, reject) => {
    const tx = db.transaction('wellness', 'readwrite');
    const store = tx.objectStore('wellness');
    store.put({ id:'wellness-${isoDay(1)}', date:'${isoDay(1)}', painAreas:['ombro'], createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(), schemaVersion:3 });
    store.put({ id:'wellness-${isoDay(3)}', date:'${isoDay(3)}', painAreas:['ombro'], createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(), schemaVersion:3 });
    tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error);
  });
  db.close();
  return 'ok';
})()`;

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9860 + Math.floor(Math.random() * 60);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-f5-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
  let ws;
  const fail = [];
  const check = (ok, label, extra) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`); if (!ok) fail.push(label); };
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
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: SEED });
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: true });
    const origin = `http://127.0.0.1:${port}`;
    await waitFor(ws, `Boolean(document.querySelector('nav[aria-label]'))`);
    await wait(2000);
    const seeded = await evalJs(ws, SEED_IDB);
    check(seeded === 'ok', 'IDB wellness disponível', String(seeded));
    await send(ws, 'Page.navigate', { url: `${origin}/` });
    await waitFor(ws, `Boolean(document.querySelector('[data-block="treino"]'))`);

    // 3. Preparação ligada ao treino do dia, máx. 2, Pular visível.
    const prep = await evalJs(ws, `(() => { const el=document.querySelector('[data-f5="prep"]'); if(!el) return null; return { text:el.innerText.replace(/\\s+/g,' '), routines: el.querySelectorAll('li').length, buttons:[...el.querySelectorAll('button')].map(b=>b.innerText.trim()) }; })()`);
    check(Boolean(prep), '3 preparação sugerida aparece no treino do dia');
    if (prep) {
      check(prep.routines > 0 && prep.routines <= 2, '3 no máximo 2 rotinas', String(prep.routines));
      check(prep.buttons.some(b => /Pular/.test(b)), '3 Pular sempre visível', JSON.stringify(prep.buttons));
    }

    // 4. Alerta de sobrecarga só com o limiar (2 dores em 14d seedadas).
    const alert = await evalJs(ws, `(() => { const el=document.querySelector('[data-f5="overload"]'); return el ? el.innerText.replace(/\\s+/g,' ') : null; })()`);
    check(Boolean(alert) && /Muita carga/.test(alert), '4 alerta de sobrecarga com dor recorrente', alert || 'ausente');

    // Pular esconde sem alterar plano.
    if (prep) { await clickText(ws, 'Pular'); await wait(200); }
    const planAfter = await evalJs(ws, `JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')).days.find(d=>d.isActive).name`);
    check(planAfter === 'Empurrar e core', '4 Pular não altera o plano', planAfter);

    // 1/2. Registro de recuperação.
    await clickAria(ws, 'Aba Meu físico');
    await waitFor(ws, `Boolean(document.querySelector('[data-f5="recovery"]'))`);
    const rec = await evalJs(ws, `(() => { const el=document.querySelector('[data-f5="recovery"]'); return { text: el.innerText.replace(/\\s+/g,' ') }; })()`);
    check(/Sensação relatada por você\. Não é avaliação médica\./.test(rec.text), '2 aviso de sensação relatada no bloco');
    await evalJs(ws, `(() => { const b=document.querySelector('[data-action="wellness"]'); if(!b) throw new Error('wellness'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`);
    const dialog = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText.replace(/\\s+/g,' ')`);
    check(/Sensação relatada por você\. Não é avaliação médica\./.test(dialog), '2 aviso no formulário');
    const small0 = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); return [...d.querySelectorAll('button,input,summary')].filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && (r.width<44 || r.height<44); }).map(el => (el.getAttribute('aria-label')||el.innerText||el.tagName).slice(0,30)); })()`);
    check(small0.length === 0, '10 alvos do formulário >= 44', JSON.stringify(small0));
    await evalJs(ws, `(() => { const b=document.querySelector('[role="dialog"] button[aria-label^="Qualidade do sono 4"]'); if(!b) throw new Error('qualidade'); b.click(); return true; })()`);
    await clickText(ws, 'Salvar');
    const saved = await waitFor(ws, `document.querySelector('[role="dialog"]') && /Registro de hoje salvo/.test(document.querySelector('[role="dialog"]').innerText)`);
    check(saved, '1 registro salvo com 1 campo');
    await evalJs(ws, `(() => { const b=document.querySelector('[role="dialog"] header button[aria-label="Fechar"]'); if(b) b.click(); return true; })()`);
    await wait(300);
    const recAfter = await evalJs(ws, `document.querySelector('[data-f5="recovery"]')?.innerText.replace(/\\s+/g,' ') || ''`);
    check(/Registro de hoje salvo\./.test(recAfter), '1 resumo mostra registro de hoje');

    // 5/6. Metas: preset cria só com critério; sem dado mostra vazio honesto.
    await evalJs(ws, `(() => { const b=document.querySelector('[data-action="goals-new"]'); if(!b) throw new Error('goals-new'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-preset-id="vinte-flexoes"]'))`);
    const presets = await evalJs(ws, `[...document.querySelectorAll('[data-preset-id]')].map(b=>b.getAttribute('data-preset-id'))`);
    check(presets.length >= 6, '5 presets aprovados disponíveis', JSON.stringify(presets));
    check(presets.includes('vinte-flexoes') && presets.includes('parada-mao') && presets.includes('lsit-20s'), '5 presets 20 flexões, parada de mão e L-sit');
    await evalJs(ws, `document.querySelector('[data-preset-id="vinte-flexoes"]').click()`);
    const goalCard = await waitFor(ws, `Boolean(document.querySelector('[data-goal-id]'))`);
    check(goalCard, '5 meta criada a partir do preset');
    const goalText = await evalJs(ws, `document.querySelector('[data-goal-id]')?.innerText.replace(/\\s+/g,' ') || ''`);
    check(/Ainda sem registro/.test(goalText), '5 meta sem dado mostra vazio honesto, não 0%', goalText.slice(0, 120));
    check(/Conclui quando/.test(goalText), '5 critério de conclusão visível');

    // Gamer/emoji e paleta.
    const scopeText = await evalJs(ws, `(() => { const a=document.querySelector('[data-f5="recovery"]'); const b=document.querySelector('[data-f5="goals"]'); const c=document.querySelector('[data-f5="prep"]'); return [a,b,c].filter(Boolean).map(e=>e.innerText).join(' '); })()`);
    check(!/\bXP\b|\blevel\b|desbloquear|você falhou|risco de lesão/i.test(scopeText), '11 sem palavra gamer', '');
    check(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(scopeText), '11 sem emoji', '');

    // 10. Alvos, overflow e texto grande.
    const scan = async () => evalJs(ws, `(() => {
      const els=[...document.querySelectorAll('[data-f5="recovery"] button, [data-f5="goals"] button, [data-f5="prep"] button, [role="dialog"] button, [role="dialog"] input')];
      const small=els.filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && (r.width<44 || r.height<44); }).map(el => (el.getAttribute('aria-label')||el.innerText||el.tagName).slice(0,30));
      return { small, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    })()`);
    const normal = await scan();
    check(normal.small.length === 0, '10 alvos >= 44 no escopo F5', JSON.stringify(normal.small));
    check(normal.overflow <= 0, '10 sem overflow em 375', String(normal.overflow));
    await evalJs(ws, `document.documentElement.classList.add('cf-large-text'); window.scrollTo(0,0); true`);
    await wait(300);
    const large = await scan();
    check(large.small.length === 0, '10 alvos >= 44 com texto grande', JSON.stringify(large.small));
    check(large.overflow <= 0, '10 sem overflow com texto grande', String(large.overflow));
    await evalJs(ws, `document.documentElement.classList.remove('cf-large-text'); true`);

    const errors = await evalJs(ws, `window.__f5Errors || []`);
    check(errors.length === 0, 'zero erro de console', JSON.stringify(errors.slice(0, 5)));
  } finally {
    try { await send(ws, 'Page.close'); } catch {}
    chrome.kill();
    server.close();
    await wait(400);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(fail.length === 0 ? '\nTODOS OS CHECKS DA F5 PASSARAM' : `\nF5: ${fail.length} falha(s): ${fail.join('; ')}`);
  process.exit(fail.length === 0 ? 0 : 1);
}
run().catch(err => { console.error(err); process.exit(2); });