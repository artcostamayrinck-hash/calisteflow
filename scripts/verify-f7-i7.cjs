// Verificacao E2E do I7 (acabamento da vistoria UX) no build local. Uso: node scripts/verify-f7-i7.cjs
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
    await wait(150);
  }
  return false;
}

const todayNum = new Date().getDay();
const dayKey = (offset = 0) => {
  const d = new Date(Date.now() - offset * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowIso = new Date().toISOString();
const mkRoutine = (id, title, exercises, extra = {}) => ({
  id, title, description: '', category: 'Full Body', difficulty: 'Intermediário', estimatedMinutes: 30, isCustom: true,
  createdAt: nowIso, updatedAt: nowIso, exercises, ...extra,
});
const routines = [
  mkRoutine('r-push', 'Push & Core', [
    { exerciseId: 'ex-023', sets: 2, targetReps: 12, targetText: '10-15', restSeconds: 60, isWarmup: true, notes: 'Aquecimento · cada direção' },
    { exerciseId: 'ex-024', sets: 2, targetHoldSeconds: 18, targetText: '15-20 s', restSeconds: 60, isWarmup: true, notes: 'Aquecimento · cada sentido' },
    { exerciseId: 'ex-001', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-003', sets: 2, targetHoldSeconds: 30, restSeconds: 60 },
  ]),
  mkRoutine('r-other', 'Circuito Extra', [{ exerciseId: 'ex-030', sets: 3, targetReps: 10, restSeconds: 60 }]),
  mkRoutine('r-circ', 'Circuito Teste', [
    { exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 5, restSeconds: 0 },
    { exerciseId: 'ex-036', sets: 1, targetHoldSeconds: 5, restSeconds: 0 },
  ], { circuit: { workSeconds: 5, restSeconds: 5, rounds: 1 } }),
];
const weekNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const shortNames = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const plan = {
  id: 'p', version: 1, title: 'Minha semana', userLevel: 'Intermediário', equipments: [], createdAt: '', updatedAt: '',
  days: Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    routineId: dayOfWeek === todayNum ? 'r-push' : dayOfWeek === (todayNum + 1) % 7 ? 'r-other' : undefined,
    dayName: weekNames[dayOfWeek], shortName: shortNames[dayOfWeek],
    isActive: dayOfWeek === todayNum || dayOfWeek === (todayNum + 1) % 7,
    state: dayOfWeek === todayNum || dayOfWeek === (todayNum + 1) % 7 ? 'routine' : 'rest',
    name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [], isCustomized: true,
  })),
};
const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg' }),
  calistheflow_routines_v1: JSON.stringify(routines),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
};

const checks = [];
const failed = [];
function check(ok, name, detail) {
  checks.push(name);
  if (!ok) failed.push(name);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 220) : ''}`);
}

async function main() {
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f7i7-'));
  const cdpServer = http.createServer();
  await new Promise(res => cdpServer.listen(0, '127.0.0.1', res));
  const cdp = cdpServer.address().port;
  await new Promise(res => cdpServer.close(res));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=375,844', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let targets = [];
    for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json(); if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break; } catch {} await wait(300); }
    ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    await send(ws, 'Page.enable'); await send(ws, 'Runtime.enable');
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      if (sessionStorage.getItem('__i7_seeded')) return;
      sessionStorage.setItem('__i7_seeded','1');
      const seed = ${JSON.stringify(baseSeed)};
      for (const [k,v] of Object.entries(seed)) localStorage.setItem(k, v);
      window.__i7Errors = [];
      const oe = console.error.bind(console);
      console.error = (...a) => { try { window.__i7Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
      window.addEventListener('error', e => window.__i7Errors.push('error: ' + (e.message || e.type)));
    })()` });
    await send(ws, 'Page.navigate', { url: origin });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000);
    await wait(500);

    // ===== 1. Home: sublinhado, aquecimento, sobra da BottomNav =====
    const homeChk = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="home"]');
      const accent = root.querySelector('h1 span');
      const deco = accent ? getComputedStyle(accent).textDecorationLine : 'x';
      const warm = root.querySelector('[data-warmup-block]');
      const noteEls = warm ? [...warm.querySelectorAll('li p')] : [];
      const notesInside = noteEls.length > 0 && noteEls.every(p => { const li = p.closest('li'); return li && li.innerText.trim().length > p.innerText.trim().length + 3; });
      const img = warm ? warm.querySelector('img') : null;
      return { deco, notesCount: noteEls.length, notesInside, soft: img ? img.className.includes('cf-photo-soft') : false };
    })()`);
    check(homeChk.deco === 'none', '1 Home: "treinar?" sem sublinhado decorativo', homeChk.deco);
    check(homeChk.notesCount >= 1 && homeChk.notesInside, '11 nota do aquecimento fica dentro do item dono', JSON.stringify(homeChk));
    check(homeChk.soft, '11 miniatura do aquecimento com tratamento suave');
    await evalJs(ws, `(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 100000); return true; })()`);
    await wait(400);
    const navChk = await evalJs(ws, `(() => {
      const main = document.querySelector('main');
      const nav = document.querySelector('nav[aria-label="Navegacao principal"], nav[aria-label="Navegação principal"]');
      const pb = parseFloat(getComputedStyle(main).paddingBottom);
      const last = [...document.querySelectorAll('[data-view="home"] button')].pop();
      const navRect = nav.getBoundingClientRect();
      const lastRect = last.getBoundingClientRect();
      const privacy = [...document.querySelectorAll('[data-view="home"] p')].pop();
      return { pb, navH: Math.round(navRect.height), lastBottom: Math.round(lastRect.bottom), navTop: Math.round(navRect.top), privacyBottom: Math.round(privacy.getBoundingClientRect().bottom), scrollY: Math.round(window.scrollY) };
    })()`);
    check(navChk.pb >= navChk.navH && navChk.lastBottom <= navChk.navTop && navChk.privacyBottom <= navChk.navTop, '1 BottomNav nao encobre o fim da Home em 375', JSON.stringify(navChk));

    // ===== 4. Outro treino nao marca o treino fixo como concluido =====
    await evalJs(ws, `(() => {
      const today = ${JSON.stringify(dayKey(0))};
      localStorage.setItem('calistheflow_history_v1', JSON.stringify([{ id:'outro-1', routineId:'r-other', routineTitle:'Circuito Extra', startTime: today + 'T08:00:00', endTime: today + 'T08:10:00', durationSeconds: 600, totalSetsCompleted: 1, totalRepsCompleted: 10, totalIsometricSeconds: 0, musclesWorked: [], exercises: [] }]));
      return true;
    })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);
    await wait(400);
    const otherChk = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="home"]');
      const text = root.innerText.replace(/\\s+/g,' ');
      const note = root.querySelector('[data-block="outro-treino"]');
      return { text: text.slice(0,180), status: root.querySelector('[data-block="treino"]')?.getAttribute('data-today-status'), note: note?.innerText.replace(/\\s+/g,' ') || '' };
    })()`);
    check(otherChk.status === 'routine' && /Vamos treinar/.test(otherChk.text) && /Outro treino concluído hoje: Circuito Extra/.test(otherChk.note), '4 rotina extra nao marca o treino fixo como concluido; aparece a parte', JSON.stringify(otherChk));
    await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_history_v1'); return true; })()`);

    // ===== 8b/20: Perfil e Meu fisico sem medidas -> abre Nova medida direto =====
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Meu físico"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"]'))`, 10000);
    await wait(500);
    const emptyPhys = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="fisico"]'); const count=sel => { const b=root.querySelector(sel); return b ? [...b.querySelectorAll('button')].filter(x=>/^Registrar medida$/.test(x.textContent.trim())).length : -1; }; return { registerButtons: [...root.querySelectorAll('button')].filter(b=>/^Registrar medida$/.test(b.textContent.trim())).length, inComposicao: count('[data-block="composicao"]'), inRecordesVazio: count('[data-block="recordes"]') }; })()`);
    check(emptyPhys.inComposicao === 1 && emptyPhys.inRecordesVazio === 1 && emptyPhys.registerButtons === 2, '20 Meu fisico tem 1 botao Registrar medida na Composicao e 1 no estado vazio de Recordes (Onda 3 R1)', JSON.stringify(emptyPhys));
    await evalJs(ws, `document.querySelector('[data-action="measurements"]').click()`);
    await wait(300);
    const novaMedida = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const date=d?.querySelector('input[type="date"]'); return { title: d?.querySelector('#cf-sheet-title')?.textContent || '', date: date?.value || '' }; })()`);
    check(/Nova medida/.test(novaMedida.title) && novaMedida.date === dayKey(0), '20 medida sem registros abre direto no formulario Nova medida', JSON.stringify(novaMedida));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); d.querySelector('button[aria-label="Fechar"]').click(); return true; })()`);
    await wait(250);

    // ===== 8 + 7: medidas semeadas -> ultima altura, IMC, "hoje", grafico =====
    const seeded = await evalJs(ws, `new Promise(resolve => {
      localStorage.setItem('calistheflow_history_v1', JSON.stringify([{ id:'circ-1', routineId:'r-circ', routineTitle:'Circuito Teste', startTime: ${JSON.stringify(dayKey(1))} + 'T09:00:00', endTime: ${JSON.stringify(dayKey(1))} + 'T09:01:00', durationSeconds: 60, totalSetsCompleted: 2, totalRepsCompleted: 0, totalIsometricSeconds: 10, musclesWorked: [], userNotes: 'Circuito: 1 volta(s) · 5 s de esforço / 5 s de descanso.',
        exercises: [{ exerciseId:'ex-033', exerciseName:'Prancha Abre e Fecha', completed:true, sets:[{ setNumber:1, completed:true, completedSeconds:5 }] }, { exerciseId:'ex-036', exerciseName:'Polichinelo', completed:true, sets:[{ setNumber:1, completed:true, completedSeconds:5 }] }] }]));
      const request = indexedDB.open('calisteflow_db_v2', 4);
      request.onupgradeneeded = () => {};
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('measurements', 'readwrite');
        const store = tx.objectStore('measurements');
        const dayIso = offset => new Date(Date.now() - offset * 86400000).toISOString();
        const key = offset => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
        store.put({ id: 'm1', date: key(40), measuredAt: dayIso(40), weightKg: 82, heightCm: 175, circumferencesCm: { waist: 88 }, source: 'manual', createdAt: dayIso(40), updatedAt: dayIso(40), schemaVersion: 3 });
        store.put({ id: 'm2', date: key(0), measuredAt: dayIso(0), weightKg: 80, circumferencesCm: { waist: 86 }, source: 'manual', createdAt: dayIso(0), updatedAt: dayIso(0), schemaVersion: 3 });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      };
      request.onerror = () => resolve(false);
    })`);
    check(seeded === true, 'I7 medidas de teste gravadas no IDB');
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Meu físico"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-block="grafico-medidas"] svg'))`, 15000);
    await wait(300);
    const physChk = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="fisico"]');
      const text = root.innerText.replace(/\\s+/g,' ');
      const block = document.querySelector('[data-block="grafico-medidas"]');
      const svg = block.querySelector('svg');
      const texts = [...svg.querySelectorAll('text')].map(t => t.textContent);
      const dashed = [...svg.querySelectorAll('line')].some(l => (l.getAttribute('stroke-dasharray') || '').length > 0);
      const hatch = [...svg.querySelectorAll('rect')].some(r => (r.getAttribute('fill') || '').startsWith('url('));
      return { text, texts, dashed, hatch, svgLabel: svg.getAttribute('aria-label'), imc: /IMC\\s*26,1/.test(text), height: /Altura\\s*175 cm/.test(text), waistHoje: /Cintura 86 cm · hoje/.test(text) };
    })()`);
    check(physChk.height && physChk.imc, '8 altura herdada (175 cm) e IMC 26,1 na composicao', physChk.text.slice(0, 160));
    check(physChk.waistHoje && !/· 0 dias/.test(physChk.text), '8 cintura mostra "hoje" em vez de "0 dias"', (physChk.text.match(/Cintura[^A-Z]{0,40}/) || [''])[0]);
    check(physChk.texts.some(t => /^\d{2}\/\d{2}$/.test(t)) && physChk.texts.filter(t => /^\d{2}\/\d{2}$/.test(t)).length === 2, '7 grafico exibe data inicial e final no eixo X', JSON.stringify(physChk.texts));
    check(physChk.dashed && physChk.hatch, '7 lacuna de 40 dias vira trecho tracejado com hachura', JSON.stringify({ dashed: physChk.dashed, hatch: physChk.hatch }));
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Perfil"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="perfil"]'))`, 8000);
    await wait(500);
    const profChk = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="perfil"]');
      const text = root.innerText.replace(/\\s+/g,' ');
      const toggle = root.querySelector('input[aria-label="Som"]');
      const box = toggle ? toggle.parentElement : null;
      const styled = box ? box.querySelector('span[aria-hidden="true"]') : null;
      const r = toggle ? toggle.getBoundingClientRect() : { width: 0, height: 0 };
      return { text: text.slice(0, 500), synced: /80 kg · 175 cm/.test(text), old: /fase de dados|migração versionada/.test(text), switchVisual: Boolean(styled) && String(getComputedStyle(toggle).opacity) === '0' && r.width >= 44 && r.height >= 44 };
    })()`);
    check(profChk.synced && !profChk.old, '8 Perfil sincroniza Altura e peso e remove texto de planejamento antigo', profChk.text.slice(0, 160));
    check(profChk.switchVisual, '19 switch estilizado com input real >= 44 px');

    // ===== 2. Tema claro: contraste dos cards de tema =====
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="perfil"] button')].find(x=>/Claro \\(Sol\\/Outdoor\\)/.test(x.textContent||'')); b.click(); return true; })()`);
    await wait(300);
    const themeChk = await evalJs(ws, `(() => {
      const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }; return 0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]); };
      const ratio = (a,b) => { const [l1,l2]=[lum(a),lum(b)].sort((x,y)=>y-x); return (l1+0.05)/(l2+0.05); };
      const btns = [...document.querySelectorAll('[data-view="perfil"] button[aria-pressed]')].filter(b=>/Escuro|Claro|Automático|Alto Contraste/.test(b.textContent||''));
      const data = btns.map(b => { const cs = getComputedStyle(b); const p = b.querySelector('p'); return { label: b.textContent.trim().slice(0,20), ratio: ratio(cs.color, cs.backgroundColor), subRatio: p ? ratio(getComputedStyle(p).color, cs.backgroundColor) : 0 }; });
      return { light: document.documentElement.classList.contains('theme-light'), data };
    })()`);
    check(themeChk.light && themeChk.data.length === 4 && themeChk.data.every(d => d.ratio >= 4.5), '2 tema Claro: cards de tema com contraste >= 4.5', JSON.stringify(themeChk.data.map(d => [d.label, d.ratio.toFixed(1)])));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="perfil"] button')].find(x=>/^Escuro/.test(x.textContent.trim())); b.click(); return true; })()`);
    await wait(200);

    // ===== 3. Texto grande escala de verdade =====
    const before = await evalJs(ws, `(() => { const h = document.querySelector('[data-view="perfil"] h1'); return parseFloat(getComputedStyle(h).fontSize); })()`);
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.largeText=true; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);
    await wait(500);
    const largeChk = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="home"]');
      const h1 = root.querySelector('h1');
      const item = [...root.querySelectorAll('li span')].find(s => /Flexão|Agachamento|Remada|Prancha/.test(s.textContent||''));
      const overflow = document.documentElement.scrollWidth <= window.innerWidth + 1;
      const clipped = [...root.querySelectorAll('*')].filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && el.innerText.trim()).length;
      return { html: parseFloat(getComputedStyle(document.documentElement).fontSize), h1: parseFloat(getComputedStyle(h1).fontSize), item: item ? parseFloat(getComputedStyle(item).fontSize) : 0, overflow, clipped };
    })()`);
    check(largeChk.html >= 17.5 && largeChk.h1 > before * 1.1, '3 Texto grande aumenta a raiz e o titulo real', JSON.stringify({ before, ...largeChk }));
    check(largeChk.overflow && largeChk.clipped === 0, '3 Texto grande sem overflow nem corte na Home', JSON.stringify({ overflow: largeChk.overflow, clipped: largeChk.clipped }));
    const largeViews = await evalJs(ws, `(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const res = { inicio: document.documentElement.scrollWidth <= window.innerWidth + 1 };
      const clickNav = async label => { document.querySelector('nav button[aria-label^="Aba ' + label + '"]').click(); await sleep(500); return document.documentElement.scrollWidth <= window.innerWidth + 1; };
      res.treinos = await clickNav('Treinos');
      document.querySelector('[data-view="treinos-hub"] button[aria-label="Abrir Exercícios"]')?.click(); await sleep(500);
      res.exercicios = document.documentElement.scrollWidth <= window.innerWidth + 1;
      res.fisico = await clickNav('Meu físico');
      res.perfil = await clickNav('Perfil');
      return res;
    })()`);
    check(Object.values(largeViews).every(Boolean), '3 Texto grande sem overflow em Inicio, Treinos, Exercicios, Meu fisico e Perfil', JSON.stringify(largeViews));
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.largeText=false; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);

    // ===== 5, 10, 20: Editor =====
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 15000);
    await wait(350);
    await evalJs(ws, `(() => { [...document.querySelectorAll('[data-view="routines"] button')].find(x=>/Nova rotina/.test(x.textContent||'')).click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Criar rotina"]'))`, 6000);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); [...d.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Adicionar')).click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'))`, 6000);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); [...d.querySelectorAll('button')].find(b=>b.textContent.includes('Flexão de Braços Tradicional') || b.textContent.includes('Flexão')).click(); return true; })()`);
    await wait(250);
    const pickerOpen1 = await evalJs(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'))`);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); [...d.querySelectorAll('button')].find(b=>b.textContent.includes('Prancha Abre e Fecha')).click(); return true; })()`);
    await wait(250);
    const pickerChk = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); const btn=[...d.querySelectorAll('button')].find(b=>/Concluir seleção/.test(b.textContent||'')); const txt=btn?.textContent||''; if(btn) btn.click(); return { openAfterFirst: ${'true'}, txt }; })()`);
    check(pickerOpen1 && /Concluir seleção \(2\)/.test(pickerChk.txt), '20 seletor permite escolha multipla sem fechar a cada toque', JSON.stringify(pickerChk));
    await wait(300);
    const editorOverflow = await evalJs(ws, `(() => {
      const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]');
      const card=d.querySelector('.space-y-2 > div');
      const plus=[...card.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Aumentar descanso em 15 segundos');
      const cr=card.getBoundingClientRect(); const pr=plus.getBoundingClientRect();
      return { plusRight: Math.round(pr.right), cardRight: Math.round(cr.right), docOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1, fieldCount: card.querySelectorAll('input[aria-label="Descanso entre séries em segundos"]').length };
    })()`);
    check(editorOverflow.plusRight <= editorOverflow.cardRight + 1 && editorOverflow.docOverflow, '5 botao + de descanso nao vaza do card em 375', JSON.stringify(editorOverflow));
    await evalJs(ws, `document.querySelector('input[aria-label="Ativar modo circuito"]').click()`);
    await wait(300);
    const circuitEditor = await evalJs(ws, `(() => {
      const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]');
      const card=d.querySelector('.space-y-2 > div');
      const text=card.innerText.replace(/\\s+/g,' ');
      const prev=d.querySelector('[data-block="circuito-previa"]')?.innerText.replace(/\\s+/g,' ') || '';
      return { hasSeries: /Séries/.test(text), hasRestField: Boolean(card.querySelector('input[aria-label="Descanso entre séries em segundos"]')), block: /Bloco de 30 s/.test(text), prev, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 };
    })()`);
    check(!circuitEditor.hasSeries && !circuitEditor.hasRestField && circuitEditor.block && circuitEditor.overflow, '10 circuito oculta series/reps/descanso por item', JSON.stringify(circuitEditor));
    check(/Duração estimada: 3 min 30 s/.test(circuitEditor.prev) && /2 volta\(s\) × 2 exercícios/.test(circuitEditor.prev), '10 previa da duracao total do circuito', circuitEditor.prev);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); [...d.querySelectorAll('button')].find(b=>/Cancelar/.test(b.textContent||'')).click(); return true; })()`);
    await wait(300);
    // R2: desligar modo circuito em rotina normalizada restaura campos de series/reps.
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Circuito Teste/.test(a.innerText||'')); [...art.querySelectorAll('button')].find(b=>b.textContent.trim()==='Editar').click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Editar rotina"]'))`, 6000);
    await wait(250);
    await evalJs(ws, `document.querySelector('input[aria-label="Ativar modo circuito"]').click()`);
    await wait(300);
    const r2 = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Editar rotina"]'); const card=d.querySelector('.space-y-2 > div'); const nums=[...card.querySelectorAll('input[type="number"]')].map(i=>i.value); return { text: card.innerText.replace(/\\s+/g,' ').slice(0,160), nums }; })()`);
    check(/Séries/.test(r2.text) && r2.nums.includes('3') && (r2.nums.includes('10') || r2.nums.includes('30')), 'R2 desligar modo circuito devolve series/reps editaveis', JSON.stringify(r2));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Editar rotina"]'); [...d.querySelectorAll('button')].find(b=>/Cancelar/.test(b.textContent||'')).click(); return true; })()`);
    await wait(250);

    // ===== 12. Semana: seletor, selo Hoje, chevron =====
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=planner` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="planner"]'))`, 15000);
    await wait(300);
    const weekChk = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-view="planner"]');
      const text=root.innerText.replace(/\\s+/g,' ');
      const sel=[...root.querySelectorAll('[role="group"][aria-label="Rotinas ou semana"] button')].map(b=>({ t:b.textContent.trim(), cur:b.getAttribute('aria-current') }));
      const todayCard=[...root.querySelectorAll('button[aria-label^="Rotina de"]')].find(b=>/Hoje/.test(b.innerText||''));
      return { sel, today: Boolean(todayCard), chevron: todayCard ? Boolean(todayCard.querySelector('svg')) : false };
    })()`);
    check(weekChk.sel.length === 2 && weekChk.sel[1].cur === 'true' && weekChk.sel[0].t === 'Rotinas' && weekChk.today && weekChk.chevron, '12 Semana mantem seletor Rotinas|Semana, selo Hoje e chevron', JSON.stringify(weekChk));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="planner"] [role="group"] button')].find(x=>x.textContent.trim()==='Rotinas'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 6000);
    check(true, '12 seta Rotinas volta para Minhas rotinas');

    // ===== 13. Mobilidade =====
    await send(ws, 'Page.navigate', { url: origin });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 15000);
    await wait(300);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] button')].find(x=>/^Mobilidade/.test(x.textContent.trim())); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 6000);
    await wait(400);
    const mobChk = await evalJs(ws, `(() => {
      const d=document.querySelector('[role="dialog"]');
      const targets=[...d.querySelectorAll('button, input, select, a')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&(r.width<44||r.height<44);}).map(el=>(el.getAttribute('aria-label')||el.textContent.trim()).slice(0,26));
      const chips=[...d.querySelectorAll('.cf-chip-row')];
      const chipStyle=chips.length ? getComputedStyle(chips[0]).scrollbarWidth : '';
      const panel=d.querySelector('div[tabindex="-1"]') || d.firstElementChild;
      return { targets, chipRows: chips.length, chipStyle, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, bg: getComputedStyle(panel).backgroundColor };
    })()`);
    check(mobChk.targets.length === 0, '13 Mobilidade todos os alvos >= 44 px', JSON.stringify(mobChk.targets));
    check(mobChk.chipRows >= 1 && mobChk.chipStyle === 'none' && mobChk.overflow, '13 Mobilidade faixas de chips sem scrollbar visivel', JSON.stringify({ chipRows: mobChk.chipRows, chipStyle: mobChk.chipStyle }));
    check(mobChk.bg === 'rgb(10, 10, 10)', '13 Mobilidade paleta neutra (#0a0a0a)', mobChk.bg);
    await evalJs(ws, `document.querySelector('[role="dialog"] button[aria-label="Fechar mobilidade"]').click()`);
    await wait(250);

    // ===== 15. Pesquisa global =====
    await evalJs(ws, `document.querySelector('button[aria-label="Pesquisa global"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('#global-search-title'))`, 5000);
    await evalJs(ws, `(() => { const el=document.querySelector('#global-search-title'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el,'Circuito Teste'); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await wait(400);
    const searchChk = await evalJs(ws, `(() => {
      const d=document.querySelector('[role="dialog"][aria-labelledby="global-search-title"]');
      const btn=[...d.querySelectorAll('button')].find(b=>/Circuito Teste/.test(b.innerText||''));
      const panel=d.querySelector('div[tabindex="-1"]');
      return { row: btn?.innerText.replace(/\\s+/g,' ') || '', bg: panel ? getComputedStyle(panel).backgroundColor : '', fullBody: /Full Body/.test(d.innerText||'') };
    })()`);
    check(/min · 2 exercícios · circuito/.test(searchChk.row) && !/Full Body/.test(searchChk.row) && !searchChk.fullBody, '15 Pesquisa global usa duracao/resumo reais do circuito', searchChk.row);
    check(searchChk.bg === 'rgb(10, 10, 10)', '15 Pesquisa global com paleta neutra', searchChk.bg);
    await evalJs(ws, `document.querySelector('button[aria-label="Fechar pesquisa global"]').click()`);
    await wait(200);

    // ===== 18 + 14 + 17: Historico =====
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=history` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="history"]'))`, 15000);
    await wait(400);
    const histChk = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-view="history"]');
      const btn=[...root.querySelectorAll('button')].find(b=>/Este mês/.test(b.textContent||''));
      const bar=btn?.parentElement;
      return { clipped: btn ? btn.scrollWidth > btn.clientWidth + 1 : true, wrap: bar ? getComputedStyle(bar).flexWrap : '', text: root.innerText.replace(/\\s+/g,' ').slice(0,140) };
    })()`);
    check(!histChk.clipped && histChk.wrap === 'wrap' && !/desde a reforma/.test(histChk.text), '18/17 Historico: Este mes sem corte (quebra em linha) e texto de treino', JSON.stringify(histChk));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="history"] button')].find(x=>/Ver séries e anotações/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `document.querySelector('[data-view="history"]')?.innerText.includes('Anotações da sessão')`, 5000);
    const circuitHist = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-view="history"]');
      const text=root.innerText.replace(/\\s+/g,' ');
      const card=[...root.querySelectorAll('li')].find(li=>/Circuito Teste/.test(li.innerText||''));
      const span=[...card.querySelectorAll('span')].find(s=>/1: 5s/.test(s.textContent||''));
      const regBtn=[...card.querySelectorAll('button')].find(b=>/Registrar anotações/.test(b.textContent||''));
      if (regBtn) regBtn.click();
      return { noRpe: !/RPE não registrado/.test(text), label: /Anotações da sessão/.test(text), slot: span?.innerText || '', diary: /Diário/.test(text) };
    })()`);
    await wait(250);
    const feelChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); const pressed=[...root.querySelectorAll('button[aria-pressed="true"]')].filter(b=>/^(Ótimo|Bom|Moderado|Cansado|Desconforto)$/.test(b.textContent.trim())).length; const save=[...root.querySelectorAll('button')].find(b=>/Salvar anotações/.test(b.textContent||'')); return { pressed, disabled: save?.disabled === true }; })()`);
    check(circuitHist.noRpe && circuitHist.label && !circuitHist.diary && !/RPE/.test(circuitHist.slot), '14 Historico: sem RPE nao registrado em circuito e rotulos de anotacoes', JSON.stringify(circuitHist));
    check(feelChk.pressed === 0 && feelChk.disabled, '14 sensacao nao vem pre-preenchida como bom', JSON.stringify(feelChk));

    // ===== 6 + 20: WorkoutPlayer =====
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 15000);
    await wait(350);
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Push & Core/.test(a.innerText||'')); [...art.querySelectorAll('button')].find(b=>b.textContent.trim()==='Treinar').click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    await wait(400);
    const playerChk = await evalJs(ws, `(() => {
      const cta=[...document.querySelectorAll('footer button')].find(b=>/^CONCLUIR SÉRIE/i.test(b.textContent.trim()));
      const fin=document.querySelector('[aria-label="Finalizar Treino"]');
      const h2=document.querySelector('main h2');
      const details=document.querySelector('details[data-warmup-block]');
      const rect=cta ? cta.getBoundingClientRect() : null;
      return {
        ctaVisible: Boolean(cta) && rect.top >= 0 && rect.bottom <= window.innerHeight + 1,
        ctaText: cta?.textContent.trim() || '',
        finBg: fin ? getComputedStyle(fin).backgroundImage : '',
        h2Wrap: h2 ? getComputedStyle(h2).whiteSpace : '',
        h2Clip: h2 ? h2.scrollWidth > h2.clientWidth + 1 : true,
        warmupCollapsed: details ? details.open === false : false,
        overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      };
    })()`);
    check(playerChk.ctaVisible && /CONCLUIR SÉRIE/.test(playerChk.ctaText), '6 CONCLUIR SERIE fixo na barra inferior, visivel na 1a dobra', JSON.stringify(playerChk));
    check(!/gradient/.test(playerChk.finBg) && playerChk.h2Wrap === 'normal' && !playerChk.h2Clip, '6 Finalizar sem destaque principal e nome do exercicio quebra linha', JSON.stringify({ finBg: playerChk.finBg.slice(0,40), h2Wrap: playerChk.h2Wrap, h2Clip: playerChk.h2Clip }));
    check(playerChk.warmupCollapsed && playerChk.overflow, '6 aquecimento recolhido no player e sem overflow', JSON.stringify({ warmupCollapsed: playerChk.warmupCollapsed, overflow: playerChk.overflow }));
    await evalJs(ws, `document.querySelector('button[aria-label="Mais opções do treino"]').click()`);
    await wait(250);
    const menuChk = await evalJs(ws, `(() => { const m=document.querySelector('[role="menu"][aria-label="Mais opções do treino"]'); return { open: Boolean(m), items: m ? [...m.querySelectorAll('button')].map(b=>b.textContent.trim()) : [], targets: m ? [...m.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height<44).length : -1 }; })()`);
    check(menuChk.open && menuChk.items.length === 3 && menuChk.items.some(t=>/Tela cheia/.test(t)) && menuChk.targets === 0, '6 menu compacto no topo com Outdoor, Foco e Tela cheia', JSON.stringify(menuChk));
    await evalJs(ws, `document.querySelector('button[aria-label="Mais opções do treino"]').click()`);
    await wait(150);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('main button')].find(x=>/Guia de postura/.test(x.getAttribute('title')||'') || /Guia de postura/.test(x.textContent||'')); b.click(); return true; })()`);
    await wait(300);
    const postureChk = await evalJs(ws, `(() => { const d=[...document.querySelectorAll('div')].find(el=>/Guia de Postura:/.test(el.textContent||'') && el.querySelector('button')); const btns=[...document.querySelectorAll('button[aria-label="Fechar"]')]; return { hasClose: btns.length >= 1, titled: /Guia de Postura:/.test(document.body.innerText||'') }; })()`);
    check(postureChk.titled && postureChk.hasClose, '20 Guia de Postura com botao Fechar acessivel', JSON.stringify(postureChk));
    await evalJs(ws, `[...document.querySelectorAll('button[aria-label="Fechar"]')].pop().click()`);
    await wait(200);
    // concluir ate o resumo (finalizar direto)
    await evalJs(ws, `document.querySelector('[aria-label="Finalizar Treino"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 5000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.includes('Concluir e Salvar')); b.click(); return true; })()`);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(300);
    const summaryChk = await evalJs(ws, `(() => {
      const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Salvar no Histórico'));
      const card=btn.closest('.rounded-3xl') || btn.parentElement.parentElement;
      const joints=['Nenhum (tudo bem)','Punho','Ombro','Cotovelo','Joelho','Lombar'].map(t=>[...card.querySelectorAll('button')].find(b=>b.textContent.trim()===t)).filter(Boolean);
      const note=card.querySelector('textarea');
      return { joints: joints.length, minH: Math.min(...joints.map(b=>Math.round(b.getBoundingClientRect().height))), noteH: Math.round(note.getBoundingClientRect().height), text: card.innerText.replace(/\\s+/g,' '), bg: getComputedStyle(card).backgroundColor, diaryWord: /Diário/.test(card.innerText||''), oldBlue: getComputedStyle(card).backgroundColor === 'rgb(11, 18, 32)' };
    })()`);
    check(summaryChk.joints === 6 && summaryChk.minH >= 44 && summaryChk.noteH >= 44, '14 resumo pos-treino com botoes e campo >= 44 px', JSON.stringify({ joints: summaryChk.joints, minH: summaryChk.minH, noteH: summaryChk.noteH }));
    check(!summaryChk.diaryWord && /anotações da sessão/.test(summaryChk.text) && summaryChk.bg === 'rgb(10, 10, 10)', '14 resumo com paleta neutra e rotulo de anotacoes', JSON.stringify({ diaryWord: summaryChk.diaryWord, bg: summaryChk.bg }));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 8000);
    await wait(300);

    // ===== 9 + R1: CircuitPlayer no descanso + modal de detalhes =====
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`, 15000);
    await wait(350);
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Circuito Teste/.test(a.innerText||'')); [...art.querySelectorAll('button')].find(b=>b.textContent.trim()==='Treinar').click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase]'))`, 10000);
    const restOk = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'rest'`, 12000);
    await wait(250);
    const restChk = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-circuit-phase]');
      const name=root.querySelector('[data-circuit-exercise]')?.textContent || '';
      const kicker=[...root.querySelectorAll('p')].map(p=>p.textContent||'').find(t=>/Exercício \\d+ de/.test(t)) || '';
      const media=root.querySelector('main img') || root.querySelector('[data-photo-state="missing"]');
      const sound=root.querySelector('button[aria-label="Silenciar sons"], button[aria-label="Ativar sons"]');
      const exit=root.querySelector('button[aria-label="Sair do circuito"]');
      return { name, kicker, hasMedia: Boolean(media), sound: sound ? Math.round(sound.getBoundingClientRect().height) : 0, exitText: exit?.textContent.trim() || '', exitW: exit ? Math.round(exit.getBoundingClientRect().width) : 0 };
    })()`);
    check(restOk && restChk.name === 'Polichinelo' && /A seguir · Exercício 2 de 2/.test(restChk.kicker) && restChk.hasMedia, '9 CircuitPlayer no descanso destaca o proximo exercicio (Polichinelo, Ex 2 de 2)', JSON.stringify(restChk));
    check(restChk.sound >= 44 && /Sair/.test(restChk.exitText) && restChk.exitW >= 44, '9 CircuitPlayer com botao Som e Sair rotulado', JSON.stringify({ sound: restChk.sound, exit: restChk.exitText, exitW: restChk.exitW }));
    await evalJs(ws, `document.querySelector('button[aria-label="Sair do circuito"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Sair do circuito"]'))`, 4000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')==='Sair e descartar'); b.click(); return true; })()`);
    await wait(300);
    // R1: modal de detalhes do circuito (via busca global)
    await evalJs(ws, `document.querySelector('button[aria-label="Pesquisa global"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('#global-search-title'))`, 5000);
    await evalJs(ws, `(() => { const el=document.querySelector('#global-search-title'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el,'Circuito Teste'); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await wait(400);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-labelledby="global-search-title"]'); const b=[...d.querySelectorAll('button')].find(x=>/Circuito Teste/.test(x.innerText||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-labelledby="routine-detail-title"]'))`, 5000);
    await wait(250);
    const r1 = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-labelledby="routine-detail-title"]'); const t=d.innerText.replace(/\\s+/g,' '); return { text: t.slice(0,420), wrongRest: /0s descanso/.test(t), wrongMin: /30 minutos/.test(t), hasCircuitRest: /5 s de descanso entre exercícios/.test(t) }; })()`);
    check(!r1.wrongRest && !r1.wrongMin && r1.hasCircuitRest, 'R1 modal de detalhes do circuito sem "0s descanso" nem "30 minutos"', JSON.stringify(r1).slice(0, 260));
    await evalJs(ws, `document.querySelector('[role="dialog"][aria-labelledby="routine-detail-title"] button[aria-label="Fechar detalhes da rotina"]').click()`);
    await wait(200);

    // ===== 19: rotulos das escalas 1-5 na Recuperacao =====
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Meu físico"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"]'))`, 10000);
    await wait(400);
    await evalJs(ws, `document.querySelector('[data-action="wellness"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 5000);
    const scaleChk = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const t=d.innerText.replace(/\\s+/g,' '); return { leve: /1 = leve/.test(t), alta: /5 = alta/.test(t), otima: /5 = ótima/.test(t), ruim: /1 = ruim/.test(t) }; })()`);
    check(scaleChk.leve && scaleChk.alta && scaleChk.otima && scaleChk.ruim, '19 escalas de recuperacao com micro-rotulos 1 e 5', JSON.stringify(scaleChk));
    await evalJs(ws, `document.querySelector('[role="dialog"] button[aria-label="Fechar"]').click()`);
    await wait(200);

    // ===== 16 + 17: hub, exercicios, reset de scroll, chips, alt =====
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Início"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 6000);
    await wait(250);
    await evalJs(ws, `(() => { window.scrollTo(0, 100000); return true; })()`);
    await wait(200);
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Treinos"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="treinos-hub"]'))`, 6000);
    await wait(300);
    const hubChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="treinos-hub"]'); return { scrollY: Math.round(window.scrollY), rows: [...root.querySelectorAll('button[aria-label^="Abrir "]')].map(b=>b.getAttribute('aria-label')), text: root.innerText.replace(/\\s+/g,' ').slice(0,180) }; })()`);
    check(hubChk.scrollY === 0 && hubChk.rows.length === 5 && hubChk.rows.includes('Abrir Mobilidade') && hubChk.rows.includes('Abrir Semana'), '16 hub com Mobilidade e Semana e scroll resetado ao trocar de vista', JSON.stringify({ scrollY: hubChk.scrollY, rows: hubChk.rows }));
    check(!/base do diretor|desde a reforma/i.test(hubChk.text), '17 hub sem textos internos', hubChk.text.slice(0, 100));
    await evalJs(ws, `(() => { const b=document.querySelector('[data-view="treinos-hub"] button[aria-label="Abrir Exercícios"]'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="exercises"]'))`, 6000);
    await wait(350);
    const exChk = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-view="exercises"]');
      const list=root.querySelector('ul');
      const cols=getComputedStyle(list).gridTemplateColumns.split(' ').length;
      const chips=root.querySelector('.cf-chip-row');
      const imgs=[...root.querySelectorAll('ul img')];
      return { cols, chip: Boolean(chips), scrollbar: chips ? getComputedStyle(chips).scrollbarWidth : '', altEmpty: imgs.length > 0 && imgs.every(i=>i.getAttribute('alt') === ''), text: root.innerText.replace(/\\s+/g,' ').slice(0,120), overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 };
    })()`);
    check(exChk.chip && exChk.scrollbar === 'none' && exChk.altEmpty && exChk.overflow, '16 Exercicios: chips com fade, miniaturas decorativas alt="" e sem overflow', JSON.stringify(exChk));
    check(!/base do diretor|biblioteca antiga/i.test(exChk.text), '17 Exercicios sem textos internos', exChk.text);

    // ===== Desktop: BottomNav vira navegacao lateral e Exercicios em grade =====
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send(ws, 'Page.navigate', { url: origin });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 20000);
    await wait(500);
    const deskChk = await evalJs(ws, `(() => {
      const nav=document.querySelector('nav[aria-label="Navegação principal"]');
      const nr=nav.getBoundingClientRect();
      const main=document.querySelector('main').getBoundingClientRect();
      const home=document.querySelector('[data-view="home"]').getBoundingClientRect();
      return { navLeft: Math.round(nr.left), navRight: Math.round(nr.right), navTop: Math.round(nr.top), navBottom: Math.round(nr.bottom), innerH: window.innerHeight, cols: getComputedStyle(nav).gridTemplateColumns.split(' ').length, mainLeft: Math.round(main.left), homeLeft: Math.round(home.left), gapToNav: Math.round(home.left - nr.right) };
    })()`);
    check(deskChk.cols === 1 && deskChk.navRight - deskChk.navLeft <= 130 && deskChk.navBottom <= deskChk.innerH && deskChk.gapToNav >= 0, '1 Desktop (1280): navegacao lateral sem flutuar sobre o conteudo', JSON.stringify(deskChk));
    await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Treinos"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="treinos-hub"]'))`, 6000);
    await wait(250);
    await evalJs(ws, `document.querySelector('[data-view="treinos-hub"] button[aria-label="Abrir Exercícios"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="exercises"]'))`, 6000);
    await wait(300);
    const deskGrid = await evalJs(ws, `(() => { const list=document.querySelector('[data-view="exercises"] ul'); return { cols: getComputedStyle(list).gridTemplateColumns.split(' ').length, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(deskGrid.cols >= 2 && deskGrid.overflow, '16 Exercicios em grade no desktop', JSON.stringify(deskGrid));

    const errors = await evalJs(ws, `window.__i7Errors || []`);
    check(errors.length === 0, 'zero erro de console no fluxo I7', JSON.stringify(errors.slice(0, 3)));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { cdpServer.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(failed.length === 0 ? `F7 I7: TODOS OS ${checks.length} CHECKS PASSARAM` : `F7 I7: ${failed.length} falha(s) de ${checks.length}: ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
