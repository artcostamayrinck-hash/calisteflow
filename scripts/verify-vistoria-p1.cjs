// Verificacao da vistoria tecnica P1:
// B1 Meu fisico com historico + medidas nao estoura o viewport em 375/390 (tabelas sr-only contidas).
// B2 primeira visita nao recarrega sozinha (1 execucao dos scripts); atualizacao real de SW ainda recarrega.
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };

function serve(state) {
  const root = path.join(process.cwd(), 'dist');
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(root, clean === '/' ? 'index.html' : clean);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    let body = fs.readFileSync(file);
    if (clean === '/sw.js' && state.swVersion > 1) body = Buffer.concat([body, Buffer.from(`\n// vistoria probe v${state.swVersion}\n`)]);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1e9);
    const h = ev => { const data = JSON.parse(ev.data); if (data.id !== id) return; ws.removeEventListener('message', h); if (data.error) reject(new Error(JSON.stringify(data.error))); else resolve(data.result); };
    ws.addEventListener('message', h);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(ws, expression) {
  const r = await send(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
async function waitFor(ws, expr, timeout = 20000, step = 150) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(step);
  }
  return false;
}

const results = [];
const failed = [];
function check(name, passed, detail) {
  results.push({ name, passed });
  if (!passed) failed.push(name);
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 320) : ''}`);
}

const nowIso = new Date().toISOString();
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date();
const at = (offset, h = 9, m = 0) => { const d = new Date(today); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d; };
const mkSession = (id, date, title, reps) => {
  const start = date.getTime();
  const end = start + 1800000;
  const exercises = [{ exerciseId: 'ex-001', exerciseName: 'Remada Invertida na Barra', completed: true, sets: [1, 2, 3].map(n => ({ setNumber: n, completed: true, completedReps: reps })) }];
  return { id, routineId: 'r-push', routineTitle: title, startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(), durationSeconds: 1800, totalSetsCompleted: 3, totalRepsCompleted: reps * 3, totalIsometricSeconds: 0, exercises, musclesWorked: ['costas'] };
};
const history = [mkSession('v1', at(0), 'Push & Core', 10), mkSession('v2', at(-2), 'Push & Core', 9), mkSession('v3', at(-5), 'Push & Core', 8), mkSession('v4', at(-9), 'Push & Core', 8), mkSession('v5', at(-16), 'Push & Core', 7)];
const routines = [{ id: 'r-push', title: 'Push & Core', description: 'Rotina fixa', category: 'Full Body', difficulty: 'Intermediário', estimatedMinutes: 30, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises: [{ exerciseId: 'ex-001', sets: 3, targetReps: 10, restSeconds: 60 }] }];
const weekNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const shortNames = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
const plan = { id: 'p', version: 1, title: 'Minha semana', userLevel: 'Iniciante', equipments: [], createdAt: nowIso, updatedAt: nowIso, days: Array.from({ length: 7 }, (_, dow) => ({ dayOfWeek: dow, routineId: dow === today.getDay() ? 'r-push' : undefined, dayName: weekNames[dow], shortName: shortNames[dow], isActive: dow === today.getDay(), state: dow === today.getDay() ? 'routine' : 'rest', name: '', focuses: [], targetDurationMinutes: 30, goal: 'forca', blocks: [], isCustomized: true })) };
const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg', weekStartsOn: 'monday' }),
  calistheflow_routines_v1: JSON.stringify(routines),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
  calistheflow_history_v1: JSON.stringify(history),
  calistheflow_diary_v1: '[]',
};

async function main() {
  const state = { swVersion: 1 };
  const server = await serve(state);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-vp1-'));
  const cdpServer = http.createServer();
  await new Promise(res => cdpServer.listen(0, '127.0.0.1', res));
  const cdp = cdpServer.address().port;
  await new Promise(res => cdpServer.close(res));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=375,844', 'about:blank'], { stdio: 'ignore' });
  const errors = [];
  const badHttp = [];
  const frameNavs = [];
  let ws;
  try {
    let targets = [];
    for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json(); if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break; } catch {} await wait(300); }
    ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    await send(ws, 'Page.enable'); await send(ws, 'Runtime.enable'); await send(ws, 'Network.enable');
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });
    ws.addEventListener('message', ev => {
      try {
        const m = JSON.parse(String(ev.data));
        if (m.method === 'Runtime.exceptionThrown') errors.push((m.params?.exceptionDetails?.exception?.description || m.params?.exceptionDetails?.text || '').slice(0, 200));
        if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') errors.push((m.params.args || []).map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
        if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) badHttp.push(m.params.response.status + ' ' + m.params.response.url);
        if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) frameNavs.push(m.params.frame.url);
      } catch {}
    });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { if (!location.protocol.startsWith('http')) return; localStorage.setItem('__vp_loads', String(Number(localStorage.getItem('__vp_loads') || '0') + 1)); if (sessionStorage.getItem('__vp_seeded')) return; sessionStorage.setItem('__vp_seeded', '1'); const seed = ${JSON.stringify(baseSeed)}; for (const [k, v] of Object.entries(seed)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) {} })()` });

    // ===== B2: primeira visita em perfil limpo (nenhum SW antes) =====
    const origin_ = origin;
    await send(ws, 'Page.navigate', { url: origin_ + '/' });
    const homeOk = await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000);
    const controlled = await waitFor(ws, `navigator.serviceWorker && navigator.serviceWorker.controller !== null`, 12000);
    await wait(2200);
    const firstVisit = await evalJs(ws, `({ loads: Number(localStorage.getItem('__vp_loads') || '0'), navEntries: performance.getEntriesByType('navigation').length, controlled: !!(navigator.serviceWorker && navigator.serviceWorker.controller), navType: performance.getEntriesByType('navigation')[0]?.type || '' })`);
    check('B2 primeira visita: app carrega e SW assume o controle sem recarregar a pagina (1 execucao dos scripts, 1 navegacao)', homeOk && controlled && firstVisit.loads === 1 && frameNavs.length === 1 && firstVisit.navEntries === 1, JSON.stringify({ homeOk, controlled, firstVisit, frameNavs }));

    // ===== B2 (contraprova): atualizacao real de SW continua recarregando uma vez =====
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000);
    await wait(800);
    const afterReload = await evalJs(ws, `({ loads: Number(localStorage.getItem('__vp_loads') || '0'), controlled: !!(navigator.serviceWorker && navigator.serviceWorker.controller) })`);
    state.swVersion = 2;
    const updateTriggered = await evalJs(ws, `navigator.serviceWorker.getRegistration().then(r => r ? r.update().then(() => true) : false).catch(() => false)`);
    const bannerShown = await waitFor(ws, `[...document.querySelectorAll('button')].some(b => /^Atualizar$/.test((b.textContent || '').trim()))`, 12000);
    if (bannerShown) await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => /^Atualizar$/.test((x.textContent || '').trim())); b.click(); return true; })()`);
    const reloadedForUpdate = await waitFor(ws, `Number(localStorage.getItem('__vp_loads') || '0') === ${afterReload.loads + 1}`, 12000);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 15000);
    await wait(500);
    const afterUpdate = await evalJs(ws, `({ loads: Number(localStorage.getItem('__vp_loads') || '0'), controlled: !!(navigator.serviceWorker && navigator.serviceWorker.controller) })`);
    check('B2 atualizacao real: nova versao do SW pedida pelo usuario recarrega a pagina exatamente 1 vez', afterReload.loads === 2 && updateTriggered && bannerShown && reloadedForUpdate && afterUpdate.loads === 3, JSON.stringify({ afterReload, updateTriggered, bannerShown, reloadedForUpdate, afterUpdate }));

    // ===== B1: semeia medidas no IDB (historico ja veio pelo seed) =====
    const seededIdb = await evalJs(ws, `new Promise(resolve => {
      const request = indexedDB.open('calisteflow_db_v2', 4);
      request.onupgradeneeded = () => {};
      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['measurements'], 'readwrite');
        const ms = tx.objectStore('measurements');
        const localKey = off => { const d = new Date(Date.now() - off * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const iso = off => { const d = new Date(Date.now() - off * 86400000); d.setHours(12, 0, 0, 0); return d.toISOString(); };
        const mkM = (id, off, weightKg, waist) => ({ id, date: localKey(off), measuredAt: iso(off), weightKg, circumferencesCm: { waist }, source: 'manual', createdAt: iso(off), updatedAt: iso(off), schemaVersion: 3 });
        ms.put(mkM('vm1', 30, 82, 88)); ms.put(mkM('vm2', 15, 80.8, 86.5)); ms.put(mkM('vm3', 0, 80, 85));
        tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false);
      };
    })`);
    check('B1 preparacao: 5 sessoes no historico e 3 medidas no IDB', seededIdb === true && history.length === 5, String(seededIdb));

    await send(ws, 'Page.navigate', { url: origin + '/' });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000);
    await wait(500);
    const navToFisico = async () => {
      await evalJs(ws, `(() => { const b = document.querySelector('nav button[aria-label^="Aba Meu f"]'); if (!b) return false; b.click(); return true; })()`);
      const ok = await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="grafico-medidas"]') && document.querySelector('[data-view="fisico"] [data-block="grafico-semanal"]'))`, 15000);
      await wait(500);
      return ok;
    };
    const fisicoOk = await navToFisico();

    const measure = async (width, height) => {
      await send(ws, 'Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
      await wait(400);
      return evalJs(ws, `(() => {
        const de = document.documentElement;
        const vv = window.visualViewport;
        const tables = [...document.querySelectorAll('[data-view="fisico"] table')];
        const wrappers = [...document.querySelectorAll('[data-view="fisico"] .sr-only')].filter(el => el.querySelector('table'));
        const chart = document.querySelector('[data-view="fisico"]');
        const dock = document.querySelector('nav');
        const dr = dock ? dock.getBoundingClientRect() : null;
        const offenders = [...document.querySelectorAll('[data-view="fisico"] *')].filter(el => !el.closest('.sr-only')).map(el => ({ el, r: el.getBoundingClientRect() })).filter(x => x.r.width > 0 && (x.r.right > window.innerWidth + 1 || x.r.left < -1)).slice(0, 5).map(x => ({ tag: x.el.tagName, cls: String(x.el.className || '').slice(0, 50), left: Math.round(x.r.left), right: Math.round(x.r.right) }));
        const wrapperInfo = wrappers.map(w => { const r = w.getBoundingClientRect(); const cs = getComputedStyle(w); return { block: w.closest('[data-block]')?.getAttribute('data-block') || '', w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), overflow: cs.overflow, contain: cs.contain, text: (w.innerText || '').trim().slice(0, 40) }; });
        return {
          innerW: window.innerWidth, innerH: window.innerHeight, scrollW: de.scrollWidth, scrollH: de.scrollHeight, bodyScrollW: document.body.scrollWidth,
          vvW: vv ? Math.round(vv.width) : null, vvH: vv ? Math.round(vv.height) : null,
          tables: tables.length, wrappers: wrapperInfo,
          tableRowTexts: tables.map(t => t.querySelectorAll('tbody tr').length),
          dock: dr ? { top: Math.round(dr.top), bottom: Math.round(dr.bottom), visible: dr.top >= 0 && dr.bottom <= window.innerHeight + 1 && dr.width > 0 } : null,
          offenders,
          blocksPresent: Boolean(document.querySelector('[data-block="recordes"]') && document.querySelector('[data-block="grafico-semanal"]') && document.querySelector('[data-block="grafico-medidas"]')),
        };
      })()`);
    };

    for (const [width, height] of [[375, 844], [390, 844]]) {
      const m = await measure(width, height);
      const inViewport = m.innerW === width && m.vvW !== null && m.vvW <= width + 1 && m.innerH === height && m.vvH !== null && m.vvH <= height + 1 && m.scrollW <= width && m.bodyScrollW <= width;
      const wrappersOk = m.wrappers.length >= 2 && m.wrappers.every(w => w.w <= 2 && w.h <= 2 && w.right <= width && /hidden|clip/.test(w.overflow) && w.contain === 'strict');
      const tablesPreserved = m.tables >= 2 && m.tableRowTexts.every(n => n > 0) && m.wrappers.some(w => /Treinos por semana|Repeti/.test(w.text) || w.text.length > 0);
      check(`B1 Meu fisico com historico + medidas em ${width}x${height}: scrollWidth = viewport, sem estouro, dock visivel e tabelas sr-only contidas (ainda no DOM para leitores de tela)`, fisicoOk && m.blocksPresent && inViewport && wrappersOk && tablesPreserved && m.dock && m.dock.visible && m.offenders.length === 0, JSON.stringify(m));
    }

    check('console limpo em toda a sonda', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('zero HTTP >= 400 em toda a sonda', badHttp.length === 0, badHttp.slice(0, 3).join(' | '));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(failed.length === 0 ? 'Vistoria P1: TODOS OS CHECKS PASSARAM' : `Vistoria P1: ${failed.length} falha(s): ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });
