/**
 * Mede no navegador os pontos do parecer do Xerife sobre a home (commit 0af16eb):
 * B1 músculos coerentes no card (caso PPL de pernas), B2 dica estável e econômica,
 * B3 aviso de deload de volta, B4 ajustes no Perfil, título com espaço, body e logo neutros.
 * Uso: npm run build && node scripts/verify-home-fixes.cjs
 * O plano PPL de pernas em scripts/fixtures/ppl-legs-day.json foi gerado por createPresetWeeklyPlan('ppl').
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { WebSocket } = globalThis;

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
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
      const file = path.join(dist, p);
      if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(fs.readFileSync(path.join(dist, 'index.html')));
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

// Plano PPL: o dia ativo (Legs) passa a ser o dia de hoje.
const EXPECTED_LEGS = 'Legs (Pernas e Glúteos)';
const fixturePath = path.join(__dirname, 'fixtures', 'ppl-legs-day.json');
const fixtureRaw = fs.readFileSync(fixturePath);
if (fixtureRaw[0] === 0xEF) throw new Error('fixture com BOM');
if (/\u2500|\u2551|\u00c3|\u00e2\u20ac/.test(fixtureRaw.toString('utf8'))) throw new Error('fixture com mojibake');
const plan = JSON.parse(fixtureRaw.toString('utf8'));
const legsDay = plan.days.find(d => d.isActive);
if (!legsDay || legsDay.name !== EXPECTED_LEGS) throw new Error('fixture nao tem o nome esperado: ' + (legsDay && legsDay.name));
const todayNum = new Date().getDay();
const seededPlan = {
  ...plan,
  days: plan.days.map(d => d.dayOfWeek === todayNum
    ? { ...legsDay, dayOfWeek: todayNum }
    : { ...d, dayOfWeek: d.dayOfWeek, isActive: false, blocks: [] }),
};

const SEED = `if (!localStorage.getItem('calistheflow_seeded')) {
  localStorage.setItem('calistheflow_seeded','1');
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  if (!localStorage.getItem('calistheflow_app_settings_v1')) localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
  const mk = (id, daysAgo, muscles) => { const t = new Date(Date.now() - daysAgo*86400000).toISOString(); return { id, routineId: 'r1', routineTitle: 'Treino', startTime: t, endTime: t, durationSeconds: 1800, exercises: [], totalSetsCompleted: 12, totalRepsCompleted: 80, totalIsometricSeconds: 60, musclesWorked: muscles, newPRs: [] }; };
  localStorage.setItem('calistheflow_history_v1', JSON.stringify([
    mk('s1', 18, ['peito','ombros','triceps']),
    mk('s2', 15, ['costas','biceps']),
    mk('s3', 12, ['peito','ombros','triceps']),
    mk('s4', 9, ['costas','biceps']),
    mk('s5', 5, ['peito','ombros','triceps']),
    mk('s6', 2, ['costas','biceps'])
  ]));
  localStorage.setItem('calistheflow_weekly_plan_v1', ${JSON.stringify(JSON.stringify(seededPlan))});
}`;

const MEASURE = `(() => {
  const rgb = s => { const c = document.createElement('canvas'); c.width = c.height = 1; const ctx = c.getContext('2d'); ctx.fillStyle = s; ctx.fillRect(0,0,1,1); const d = ctx.getImageData(0,0,1,1).data; return [d[0], d[1], d[2]]; };
  const lum = c => { const f = v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }; return 0.2126*f(c[0]) + 0.7152*f(c[1]) + 0.0722*f(c[2]); };
  const ratio = (a,b) => { const l1=lum(a), l2=lum(b); return +(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05))).toFixed(2); };
  const box = el => el ? (r => ({ t: +r.top.toFixed(1), b: +r.bottom.toFixed(1), h: +r.height.toFixed(1), w: +r.width.toFixed(1) }))(el.getBoundingClientRect()) : null;
  const q = s => document.querySelector(s);
  const bodyBg = rgb(getComputedStyle(document.body).backgroundColor);
  const hero = q('[data-block="treino"]');
  const mark = q('header [aria-hidden="true"]');
  const markColor = mark ? rgb(getComputedStyle(mark).backgroundColor) : null;
  const tipEl = q('[data-block="dica"]');
  const strip = q('[data-block="fisico"]');
  const small = [...document.querySelectorAll('button, a, input, [role="tab"]')]
    .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44); })
    .map(el => ({ label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), h: +el.getBoundingClientRect().height.toFixed(1), w: +el.getBoundingClientRect().width.toFixed(1) }));
  return {
    h1: q('[data-view="home"] h1') ? q('[data-view="home"] h1').textContent : null,
    header: box(q('header')),
    hero: box(hero),
    heroTitle: hero ? (hero.querySelector('h2') || {}).textContent : null,
    heroText: hero ? hero.innerText.replace(/\\s+/g,' ').trim() : null,
    tip: box(tipEl),
    shortcuts: box(q('[data-block="atalhos"]')),
    strip: box(strip),
    stripText: strip ? strip.innerText.replace(/\\s+/g,' ').trim() : null,
    docHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
    smallTargets: small,
    bodyBg,
    bodyBgHex: '#' + bodyBg.map(v => v.toString(16).padStart(2,'0')).join(''),
    markColor,
    markIsAccent: markColor ? ratio(markColor, [52,211,153]) === 1 : false,
    tipText: tipEl ? tipEl.innerText.replace(/\\s+/g,' ').trim() : null,
    tipHistory: (() => { try { return JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')).tipHistory || []; } catch { return []; } })(),
  };
})()`;

async function open(ws, port) {
  await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
  if (!await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`)) throw new Error('home nao carregou');
  await wait(2200);
}

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9300 + Math.floor(Math.random() * 300);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-homefix-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/`], { stdio: 'ignore' });

  let ws;
  const fail = [];
  const check = (ok, label, extra) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`); if (!ok) fail.push(label); };
  try {
    let targets = [];
    for (let i = 0; i < 50; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json();
        if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch {}
      await wait(300);
    }
    ws = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await send(ws, 'Page.enable');
    await send(ws, 'Runtime.enable');
    await wait(500);
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: SEED });

    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: true });
    await open(ws, port);

    // B1: músculos do card coerentes com o dia Legs do plano PPL
    const first = await evalJs(ws, MEASURE);
    console.log('\n=== 375x844 home PPL ===');
    console.log(JSON.stringify({ h1: first.h1, heroTitle: first.heroTitle, heroText: first.heroText, musclesLine: (first.heroText.match(/(Quadríceps|Glúteos|Core|Ombros|Antebraço|Peito|Costas|Bíceps|Tríceps)[^]*$/) || [null])[0], stripText: first.stripText, tipText: first.tipText, bodyBgHex: first.bodyBgHex, mark: first.markColor }, null, 1));
    check(first.heroTitle === EXPECTED_LEGS, 'B1 titulo do card e Legs (Pernas e Glúteos)', JSON.stringify(first.heroTitle));
    check(/Quadríceps/.test(first.heroText) && /Glúteos/.test(first.heroText), 'B1 musculos do card com quadriceps e gluteos', first.heroText && first.heroText.slice(-80));
    check(!/Ombros/.test(first.heroText) && !/Antebraço/.test(first.heroText), 'B1 sem ombros/antebraco no card de pernas');
    check(first.bodyBgHex === '#0a0a0a', 'B8 body neutro', first.bodyBgHex);
    check(first.markIsAccent, 'B7 logo no token esmeralda', JSON.stringify(first.markColor));
    check(/Vamos treinar\?/.test(first.h1 || ''), 'B6 titulo com espaco', first.h1);
    check(first.header.h >= 44 && first.hero.h === 167 && first.tip.h >= 57, 'alturas base', `header ${first.header.h} hero ${first.hero.h} dica ${first.tip.h}`);
    check(first.smallTargets.length === 0, 'alvos >= 44 px', JSON.stringify(first.smallTargets));

    // B2: cinco visitas no mesmo dia, mesma frase, uma entrada
    const tips = [];
    for (let i = 0; i < 4; i++) {
      await open(ws, port);
      const m = await evalJs(ws, MEASURE);
      tips.push({ tip: m.tipText, entries: m.tipHistory.length });
    }
    const tipTexts = [first.tipText, ...tips.map(t => t.tip)];
    console.log('\n=== B2 cinco visitas ===');
    console.log(JSON.stringify({ tipTexts, entriesPerVisit: [first.tipHistory.length, ...tips.map(t => t.entries)] }, null, 1));
    check(tipTexts.every(t => t && t === tipTexts[0]), 'B2 mesma frase nas cinco visitas');
    check(tips.every(t => t.entries <= 1), 'B2 no maximo 1 entrada por dia', JSON.stringify([first.tipHistory.length, ...tips.map(t => t.entries)]));

    // B3 + B4: deload em Treinos e ajustes no Perfil
    await evalJs(ws, `(() => {
      const mk = (id, daysAgo) => { const t = new Date(Date.now() - daysAgo*86400000).toISOString(); return { id, routineId: 'r1', routineTitle: 'Treino', startTime: t, endTime: t, durationSeconds: 1800, exercises: [], totalSetsCompleted: 12, totalRepsCompleted: 80, totalIsometricSeconds: 60, musclesWorked: ['peito'], newPRs: [] }; };
      const list = []; for (let i = 0; i < 14; i++) list.push(mk('d'+i, i * 2));
      localStorage.setItem('calistheflow_history_v1', JSON.stringify(list));
      return true;
    })()`);
    await open(ws, port);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba Treinos'); b.click(); return true; })()`);
    await wait(600);
    const deload = await evalJs(ws, `(() => { const el = document.querySelector('[data-block="deload"]'); return el ? { text: el.innerText.replace(/\\s+/g,' ').trim().slice(0,90), buttons: [...el.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent.trim()) } : null; })()`);
    console.log('\n=== B3 deload em Treinos ===');
    console.log(JSON.stringify(deload, null, 1));
    check(Boolean(deload) && /deload/i.test(deload.text), 'B3 aviso de deload presente em Treinos');

    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba Perfil'); b.click(); return true; })()`);
    await wait(600);
    const perfil = await evalJs(ws, `(() => {
      const t = document.querySelector('[data-view="perfil"]').innerText;
      const buttons = [...document.querySelectorAll('[data-view="perfil"] button')].map(b => (b.getAttribute('aria-label')||b.textContent||'').trim());
      return { hasWeek: /Semana começa em/.test(t) && buttons.some(b => b === 'Segunda') && buttons.some(b => b === 'Domingo'), hasUnit: /Unidade de carga/.test(t) && buttons.some(b => b === 'kg') && buttons.some(b => b === 'lb'), hasLargeText: /Texto grande/.test(t) };
    })()`);
    console.log('\n=== B4 Perfil ===');
    console.log(JSON.stringify(perfil, null, 1));
    check(perfil.hasWeek && perfil.hasUnit && perfil.hasLargeText, 'B4 ajustes semana, unidade e texto grande no Perfil');

    // B4b: Texto grande precisa mudar a tipografia de verdade (home e uma segunda tela)
    const TXT = `(() => {
      const el = document.querySelector('h1');
      const r = el ? el.getBoundingClientRect() : null;
      return {
        htmlClass: document.documentElement.className,
        h1Font: el ? getComputedStyle(el).fontSize : null,
        h1Box: r ? +r.height.toFixed(2) : null,
        bodyZoom: getComputedStyle(document.body).zoom,
      };
    })()`;

    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba Início'); b.click(); return true; })()`);
    await wait(600);
    const homeNormal = await evalJs(ws, TXT);
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=history` });
    await wait(1800);
    const historyNormal = await evalJs(ws, TXT);

    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await wait(1800);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba Perfil'); b.click(); return true; })()`);
    await wait(600);
    await evalJs(ws, `(() => {
      const label = [...document.querySelectorAll('[data-view="perfil"] label')].find(l => /Texto grande/.test(l.textContent));
      const input = label && label.querySelector('input');
      if (!input) throw new Error('controle Texto grande nao encontrado');
      if (!input.checked) input.click();
      return input.checked;
    })()`);
    await wait(300);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba Início'); b.click(); return true; })()`);
    await wait(600);
    const homeLarge = await evalJs(ws, TXT);
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=history` });
    await wait(1800);
    const historyLarge = await evalJs(ws, TXT);

    const ratio = (a, b) => (a && b) ? +(parseFloat(a) / parseFloat(b)).toFixed(3) : null;
    console.log('\n=== B4b Texto grande ===');
    console.log(JSON.stringify({ homeNormal, homeLarge, historyNormal, historyLarge, homeBoxRatio: ratio(homeLarge.h1Box, homeNormal.h1Box), historyBoxRatio: ratio(historyLarge.h1Box, historyNormal.h1Box) }, null, 1));
    check(/cf-large-text/.test(homeLarge.htmlClass), 'B4b classe cf-large-text aplicada', homeLarge.htmlClass);
    check(String(homeLarge.bodyZoom) !== String(homeNormal.bodyZoom), 'B4b multiplicador aplicado no body', `${homeNormal.bodyZoom} -> ${homeLarge.bodyZoom}`);
    check((ratio(homeLarge.h1Box, homeNormal.h1Box) || 0) > 1.05, 'B4b home com texto maior', `${homeNormal.h1Box}px -> ${homeLarge.h1Box}px`);
    check((ratio(historyLarge.h1Box, historyNormal.h1Box) || 0) > 1.05, 'B4b segunda tela com texto maior', `${historyNormal.h1Box}px -> ${historyLarge.h1Box}px`);

    // Desliga para não afetar as medições seguintes
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await wait(1500);
    await evalJs(ws, `(() => { const s = JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')); s.largeText = false; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); document.documentElement.classList.remove('cf-large-text'); return true; })()`);

    // 1265: mesmos pontos essenciais
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 1265, height: 800, deviceScaleFactor: 1, mobile: false });
    await open(ws, port);
    const wide = await evalJs(ws, MEASURE);
    console.log('\n=== 1265x800 ===');
    console.log(JSON.stringify({ h1: wide.h1, bodyBgHex: wide.bodyBgHex, mark: wide.markColor, hero: wide.hero, docHeight: wide.docHeight }, null, 1));
    check(wide.bodyBgHex === '#0a0a0a' && wide.markIsAccent && /Vamos treinar\?/.test(wide.h1 || ''), '1265 body, logo e titulo');

    // Estados do título: primeiro acesso e descanso
    await evalJs(ws, `localStorage.removeItem('calistheflow_history_v1'); indexedDB.deleteDatabase('calisteflow_db_v2'); true`);
    await open(ws, port);
    const firstAccess = await evalJs(ws, `({ h1: document.querySelector('[data-view="home"] h1').textContent, tip: Boolean(document.querySelector('[data-block="dica"]')) })`);
    check(firstAccess.h1 === 'Comece por um programa' && !firstAccess.tip, 'titulo primeiro acesso', JSON.stringify(firstAccess));

    await evalJs(ws, `(() => {
      const mk = (id, daysAgo) => { const t = new Date(Date.now() - daysAgo*86400000).toISOString(); return { id, routineId: 'r1', routineTitle: 'Treino', startTime: t, endTime: t, durationSeconds: 1800, exercises: [], totalSetsCompleted: 12, totalRepsCompleted: 80, totalIsometricSeconds: 60, musclesWorked: ['peito'], newPRs: [] }; };
      localStorage.setItem('calistheflow_history_v1', JSON.stringify([mk('r1', 10), mk('r2', 6), mk('r3', 3), mk('r4', 1)]));
      const key = 'calistheflow_weekly_plan_v1';
      const p = JSON.parse(localStorage.getItem(key));
      p.days.forEach(d => { d.isActive = false; d.blocks = []; });
      localStorage.setItem(key, JSON.stringify(p));
      return true;
    })()`);
    await open(ws, port);
    const rest = await evalJs(ws, `document.querySelector('[data-view="home"] h1').textContent`);
    check(rest === 'Dia de descanso', 'titulo dia de descanso', rest);
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) chrome.kill();
    await new Promise(r => server.close(r));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log('\n' + (fail.length === 0 ? 'TODOS OS CHECKS PASSARAM' : 'FALHAS: ' + fail.join(' | ')));
  if (fail.length) process.exitCode = 1;
}

run().catch(e => { console.error(e); process.exitCode = 1; });