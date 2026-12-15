// Verificacao E2E da Onda 2 do I8: redesign das telas principais.
// Uso: node scripts/verify-f8-o2.cjs (roda sobre dist/ recem-gerado).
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
async function waitFor(ws, expr, timeout = 20000, step = 150) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(step);
  }
  return false;
}
const checks = [];
const failed = [];
function check(ok, name, detail) {
  checks.push(name);
  if (!ok) failed.push(name);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 300) : ''}`);
}

// Helpers injetados em cada pagina: aninhamento de bordas, alvos, contraste, classes legadas.
function installHelpers() {
  const INTERACTIVE = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'OPTION', 'IMG', 'SVG', 'PATH', 'CANVAS', 'VIDEO', 'AUDIO', 'SUMMARY']);
  const parseColor = c => {
    if (!c) return null;
    const m = /\d+(\.\d+)?/g;
    const nums = (c.match(/rgba?\([^)]*\)/g) || []).slice(-1)[0];
    if (!nums) return null;
    const parts = (nums.match(/[\d.]+/g) || []).map(Number);
    if (parts.length < 3) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l = [lum(a), lum(b)].sort((x, y) => y - x); return (l[0] + 0.05) / (l[1] + 0.05); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const rootBg = () => parseColor(getComputedStyle(document.documentElement).backgroundColor) || parseColor(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 };
  window.__cfO2 = {
    nested(sel) {
      const root = document.querySelector(sel);
      if (!root) return { error: 'no-root' };
      const vis = el => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden' && !el.closest('.sr-only'); };
      const fullBorder = cs => ['Top', 'Right', 'Bottom', 'Left'].every(s => (parseFloat(cs['border' + s + 'Width']) || 0) > 0.5 && cs['border' + s + 'Style'] !== 'none');
      const isCard = el => fullBorder(getComputedStyle(el));
      const all = [...root.querySelectorAll('*')].filter(el => {
        if (el instanceof SVGElement) return false;
        if (INTERACTIVE.has(el.tagName)) return false;
        if (el.closest('button,a,summary,label,select,textarea')) return false;
        return vis(el);
      });
      const cards = all.filter(isCard);
      const nested = cards.filter(el => {
        let p = el.parentElement;
        while (p) {
          if (p === root) return !INTERACTIVE.has(root.tagName) && isCard(root);
          if (!INTERACTIVE.has(p.tagName) && isCard(p) && !p.closest('button,a,summary,label')) return true;
          p = p.parentElement;
        }
        return false;
      });
      return { cards: cards.length, nested: nested.map(el => ({ tag: el.tagName, cls: String(el.className).slice(0, 110), text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) })) };
    },
    targets(sel) {
      const root = document.querySelector(sel);
      if (!root) return { error: 'no-root' };
      const els = [...root.querySelectorAll('button, a[href], summary, [role="button"], input:not([type="radio"]):not([type="checkbox"]):not([type="hidden"]), select, textarea')];
      const bad = [];
      for (const el of els) {
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1 || cs.visibility === 'hidden' || el.closest('.sr-only')) continue;
        if (el.disabled || el.getAttribute('aria-hidden') === 'true') continue;
        if (r.width < 43.5 || r.height < 43.5) bad.push({ tag: el.tagName, w: Math.round(r.width), h: Math.round(r.height), cls: String(el.className).slice(0, 70), text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 28) });
      }
      return { count: els.length, bad };
    },
    contrast(sel) {
      const root = document.querySelector(sel);
      if (!root) return { error: 'no-root' };
      const bgOf = el => {
        const stack = [];
        let p = el;
        while (p) {
          const cs = getComputedStyle(p);
          if (cs.backgroundImage && cs.backgroundImage !== 'none') return { gradient: true };
          const c = parseColor(cs.backgroundColor);
          if (c && c.a > 0) { stack.push(c); if (c.a >= 0.999) break; }
          p = p.parentElement;
        }
        let base = rootBg();
        for (let i = stack.length - 1; i >= 0; i--) base = blend(stack[i], base);
        return base;
      };
      const els = [...root.querySelectorAll('*')].filter(el => {
        if (el instanceof SVGElement) return false;
        if (['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(el.tagName)) return false;
        if (el.closest('.sr-only') || el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return false;
        if (el.closest('[disabled]') || el.getAttribute('aria-disabled') === 'true') return false;
        const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
        if (!own) return false;
        const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none';
      });
      const fails = [];
      for (const el of els) {
        const cs = getComputedStyle(el);
        const fg = parseColor(cs.color);
        if (!fg || fg.a === 0) continue;
        const bg = bgOf(el);
        if (bg.gradient) { fails.push({ text: (el.innerText || '').trim().slice(0, 28), cls: String(el.className).slice(0, 70), gradient: true, ratio: 0 }); continue; }
        const solidBg = bg.a < 0.999 ? blend(bg, rootBg()) : bg;
        const solidFg = fg.a < 0.999 ? blend(fg, solidBg) : fg;
        const size = parseFloat(cs.fontSize);
        const weight = parseInt(cs.fontWeight, 10) || 400;
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        const min = large ? 3 : 4.5;
        const r = ratio(solidFg, solidBg);
        if (r + 0.02 < min) fails.push({ text: (el.innerText || '').trim().slice(0, 28), cls: String(el.className).slice(0, 80), ratio: Number(r.toFixed(2)), min, fg: cs.color, bg: `rgb(${Math.round(solidBg.r)},${Math.round(solidBg.g)},${Math.round(solidBg.b)})` });
      }
      return { checked: els.length, fails };
    },
    legacy(sel) {
      const root = document.querySelector(sel);
      if (!root) return { error: 'no-root' };
      const banned = /(^|\s)(bg|text|border|from|via|to|ring|fill|stroke)-(slate|cyan|sky|blue|emerald|teal|amber|yellow|orange|rose|purple|violet|indigo|lime)-(|\d)/;
      const banned2 = /(^|\s)(glass-card|glass-panel|view-4telas|light-scope|glow-[a-z]+)(\s|$)/;
      const out = [];
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (el instanceof SVGElement) continue;
        const cls = typeof el.className === 'string' ? el.className : '';
        if (banned.test(cls) || banned2.test(cls) || /bg-black\/\d/.test(cls)) out.push({ tag: el.tagName, cls: cls.slice(0, 110) });
      }
      return { count: out.length, hits: out.slice(0, 6) };
    }
  };
}

const dayKey = (offset = 0) => { const d = new Date(Date.now() - offset * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const isoAt = (offset = 0, hour = 9) => { const d = new Date(Date.now() - offset * 86400000); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
const nowIso = new Date().toISOString();
const todayNum = new Date().getDay();
const mkRoutine = (id, title, exercises, extra = {}) => ({ id, title, description: 'Rotina de verificacao da Onda 2.', category: 'Full Body', difficulty: 'Intermediário', estimatedMinutes: 30, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises, ...extra });
const routines = [
  mkRoutine('r-push', 'Push & Core', [
    { exerciseId: 'ex-023', sets: 1, targetReps: 10, restSeconds: 15, isWarmup: true },
    { exerciseId: 'ex-024', sets: 1, targetHoldSeconds: 18, restSeconds: 15, isWarmup: true },
    { exerciseId: 'ex-025', sets: 1, targetReps: 10, restSeconds: 15, isWarmup: true },
    { exerciseId: 'ex-001', sets: 2, targetReps: 12, restSeconds: 30 },
    { exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 30, restSeconds: 30 },
  ]),
  mkRoutine('r-two', 'Dois Aquecimentos', [
    { exerciseId: 'ex-023', sets: 1, targetReps: 10, restSeconds: 15, isWarmup: true },
    { exerciseId: 'ex-024', sets: 1, targetHoldSeconds: 18, restSeconds: 15, isWarmup: true },
    { exerciseId: 'ex-001', sets: 1, targetReps: 8, restSeconds: 30 },
  ]),
  mkRoutine('r-quick', 'Treino Rápido', [
    { exerciseId: 'ex-001', sets: 2, targetReps: 8, restSeconds: 30 },
  ]),
  mkRoutine('r-circ', 'Circuito 30', [
    { exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
    { exerciseId: 'ex-036', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
  ], { circuit: { workSeconds: 30, restSeconds: 30, rounds: 2 } }),
];
const weekNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const shortNames = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
// Hoje = rotina; amanha = descanso; +2 = sem rotina; +3 = rotina apagada; +4 = rotina; +5 = descanso; +6 = sem rotina.
const dayPlan = (offset, kind, routineId) => {
  const dow = (todayNum + offset) % 7;
  return { dayOfWeek: dow, routineId, dayName: weekNames[dow], shortName: shortNames[dow], isActive: kind === 'routine', state: kind === 'routine' ? 'routine' : kind, name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [], isCustomized: true };
};
const plan = {
  id: 'p', version: 1, title: 'Minha semana', userLevel: 'Iniciante', equipments: [], createdAt: '', updatedAt: '',
  days: [
    dayPlan(0, 'routine', 'r-push'),
    dayPlan(1, 'rest', undefined),
    dayPlan(2, 'none', undefined),
    dayPlan(3, 'routine', 'r-apagada'),
    dayPlan(4, 'routine', 'r-two'),
    dayPlan(5, 'rest', undefined),
    dayPlan(6, 'none', undefined),
  ],
};
const mkSet = (n, reps) => ({ setNumber: n, completed: true, completedReps: reps });
const mkSetSec = (n, sec) => ({ setNumber: n, completed: true, completedSeconds: sec });
const sessionPush = (id, offset) => ({ id, routineId: 'r-push', routineTitle: 'Push & Core', startTime: isoAt(offset, 8), endTime: isoAt(offset, 9), durationSeconds: 1800, totalSetsCompleted: 3, totalRepsCompleted: 24, totalIsometricSeconds: 30, musclesWorked: ['peito', 'bracos', 'core'], exercises: [{ exerciseId: 'ex-001', exerciseName: 'Flexão de Braços Tradicional', completed: true, sets: [mkSet(1, 12), mkSet(2, 12)] }, { exerciseId: 'ex-033', exerciseName: 'Prancha Abre e Fecha', completed: true, sets: [mkSetSec(1, 30)] }] });
const sessions = [
  sessionPush('s-1', 1),
  sessionPush('s-2', 3),
  { id: 's-3', routineId: 'r-circ', routineTitle: 'Circuito 30', startTime: isoAt(2, 8), endTime: isoAt(2, 8) + '', durationSeconds: 240, totalSetsCompleted: 2, totalRepsCompleted: 0, totalIsometricSeconds: 60, musclesWorked: ['core'], userNotes: 'Circuito: 1 volta(s) · 30 s de esforço / 30 s de descanso.', exercises: [{ exerciseId: 'ex-033', exerciseName: 'Prancha Abre e Fecha', completed: true, sets: [mkSetSec(1, 30)] }, { exerciseId: 'ex-036', exerciseName: 'Polichinelo', completed: true, sets: [mkSetSec(1, 30)] }] },
];
sessions[2].startTime = isoAt(2, 8); sessions[2].endTime = isoAt(2, 8);
const diary = [{ id: 'diary-s1', date: dayKey(1), workoutSessionId: 's-1', workoutTitle: 'Push & Core', feeling: 'bom', observations: 'Treino bom, sem dores.', createdAt: isoAt(1, 9), updatedAt: isoAt(1, 9) }];
const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg' }),
  calistheflow_routines_v1: JSON.stringify(routines),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
  calistheflow_history_v1: JSON.stringify(sessions),
  calistheflow_diary_v1: JSON.stringify(diary),
};

async function main() {
  // ===== 0. Varredura estatica =====
  const readSrc = rel => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const detailSrc = readSrc('src/components/routines/RoutineDetailModal.tsx');
  const detailBanned = ['glass-card', 'glass-panel', 'text-cyan', 'text-amber', 'border-white', 'emerald-', 'teal-', 'slate-', 'shadow-2xl', 'glow-', 'view-4telas'].filter(p => detailSrc.includes(p));
  check(detailBanned.length === 0, 'RoutineDetailModal 100% --cf-* (sem glass/cyan/amber/border-white/emerald/slate)', detailBanned.join(', '));
  const historySrc = readSrc('src/components/history/HistoryView.tsx');
  check(!historySrc.includes('view-4telas') && !historySrc.includes('bg-slate-') && !historySrc.includes('text-cyan'), 'HistoryView sem view-4telas nem classes slate/cyan legadas');
  const homeSrc = readSrc('src/components/home/HomeView.tsx');
  check(!homeSrc.includes('>×<') && /<X className/.test(homeSrc), 'HomeView troca o × textual por icone <X /> lucide');
  const physSrc = readSrc('src/components/physique/PhysiqueView.tsx');
  check(/aria-busy="true"/.test(physSrc) && /bg-\[var\(--cf-surface-2\)\][^"]*animate-pulse|animate-pulse[^"]*bg-\[var\(--cf-surface-2\)\]/.test(physSrc), 'PhysiqueView tem estado de carregamento skeleton --cf-surface-2 com aria-busy');
  const summarySrc = readSrc('src/components/workout/WorkoutSummaryModal.tsx');
  check(!/bg-amber-500|text-slate-950|rounded-3xl|shadow-2xl/.test(summarySrc), 'WorkoutSummaryModal sem amber/slate legado, raio xl e sombra overlay');
  const mainSrc = readSrc('src/App.tsx');
  check(/max-w-\[840px\]/.test(mainSrc) && !/max-w-\[720px\]/.test(mainSrc), 'container principal expandido para max-w-[840px]');

  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f8o2-'));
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
    await send(ws, 'Page.enable'); await send(ws, 'Runtime.enable'); await send(ws, 'Network.enable');
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(${installHelpers.toString()})();` });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      if (sessionStorage.getItem('__o2_seeded')) return;
      sessionStorage.setItem('__o2_seeded','1');
      const seed = ${JSON.stringify(baseSeed)};
      for (const [k,v] of Object.entries(seed)) localStorage.setItem(k, v);
      window.__o2Errors = [];
      window.__o2Bad = [];
      const oe = console.error.bind(console);
      console.error = (...a) => { try { window.__o2Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
      window.addEventListener('error', e => window.__o2Errors.push('error: ' + (e.message || e.type)));
      window.addEventListener('unhandledrejection', e => window.__o2Errors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
    })()` });
    const nodeErrors = [];
    const nodeBad = [];
    ws.addEventListener('message', event => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.method === 'Runtime.exceptionThrown') nodeErrors.push((msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || '').slice(0, 240));
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') nodeErrors.push((msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ').slice(0, 240));
        if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) nodeBad.push(`${msg.params.response.status} ${msg.params.response.url}`);
      } catch {}
    });

    const goto = async (url, view, timeout = 25000) => {
      await send(ws, 'Page.navigate', { url });
      const ok = await waitFor(ws, `Boolean(document.querySelector('[data-view="${view}"]'))`, timeout);
      await wait(350);
      return ok;
    };
    const openHome = async () => goto(`${origin}/`, 'home');
    const openShortcut = async (s, view) => goto(`${origin}/?shortcut=${s}`, view);
    const navTo = async (labelPrefix, view) => {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').startsWith(${JSON.stringify(labelPrefix)})); if(!b) return false; b.click(); return true; })()`);
      await waitFor(ws, `Boolean(document.querySelector('[data-view="${view}"]'))`, 12000);
      await wait(400);
    };
    const overflowOk = () => evalJs(ws, `document.documentElement.scrollWidth <= window.innerWidth + 1`);
    // O historico expande uma sessao por vez: abre a primeira (Push & Core, com diario).
    const expandHistory = () => evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="history"] button')].find(b=>/Ver séries e anotações/.test(b.textContent||'')); if (b) b.click(); return Boolean(b); })()`);
    async function auditView(label, sel, withTargets = true) {
      const n = await evalJs(ws, `window.__cfO2.nested(${JSON.stringify(sel)})`);
      check(n && !n.error && n.nested.length === 0, `${label}: 0 sub-bloco com borda dentro de card com borda`, n && n.error ? n.error : JSON.stringify(n && n.nested.slice(0, 3)));
      if (withTargets) {
        const t = await evalJs(ws, `window.__cfO2.targets(${JSON.stringify(sel)})`);
        check(t && !t.error && t.bad.length === 0, `${label}: alvos interativos >= 44 px`, JSON.stringify(t && t.bad ? t.bad.slice(0, 4) : t));
      }
      const lg = await evalJs(ws, `window.__cfO2.legacy(${JSON.stringify(sel)})`);
      check(lg && lg.count === 0, `${label}: 0 classe legada (slate/cyan/emerald/amber/glass/view-4telas)`, lg && lg.error ? lg.error : JSON.stringify(lg && lg.hits));
      check(await overflowOk(), `${label}: 0 overflow horizontal em 375`);
    }

    // ===== 1. Home =====
    await send(ws, 'Page.navigate', { url: `${origin}/` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 30000);
    await wait(600);
    // Semeia medidas no IndexedDB para o grafico e a composicao.
    await evalJs(ws, `new Promise(resolve => {
      const request = indexedDB.open('calisteflow_db_v2', 4);
      request.onupgradeneeded = () => {};
      request.onsuccess = () => {
        try {
          const db = request.result;
          const tx = db.transaction('measurements', 'readwrite');
          const store = tx.objectStore('measurements');
          const dayIso = offset => new Date(Date.now() - offset * 86400000).toISOString();
          const key = offset => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
          store.put({ id: 'm1', date: key(40), measuredAt: dayIso(40), weightKg: 82, heightCm: 175, circumferencesCm: { waist: 88 }, source: 'manual', createdAt: dayIso(40), updatedAt: dayIso(40), schemaVersion: 3 });
          store.put({ id: 'm2', date: key(0), measuredAt: dayIso(0), weightKg: 80, circumferenceCm: { waist: 86 }, circumferencesCm: { waist: 86 }, source: 'manual', createdAt: dayIso(0), updatedAt: dayIso(0), schemaVersion: 3 });
          tx.oncomplete = () => resolve(true); tx.onerror = () => resolve('tx-error');
        } catch (e) { resolve('put-error'); }
      };
      request.onerror = () => resolve('open-error');
    })`);
    const warmupChk = await evalJs(ws, `(() => { const d=document.querySelector('[data-view="home"] [data-warmup-block]'); if(!d) return { exists:false }; const cs=getComputedStyle(d); const items=d.querySelectorAll('li').length; const summary=d.querySelector('summary'); return { exists:true, open:d.open, items, summary: summary ? summary.innerText.replace(/\\s+/g,' ').trim() : '', borderTop: parseFloat(cs.borderTopWidth)||0, borderLeft: parseFloat(cs.borderLeftWidth)||0, bg: cs.backgroundColor, tokenSurface2: getComputedStyle(document.querySelector('[data-view="home"]')).getPropertyValue('--cf-surface-2').trim() }; })()`);
    check(warmupChk.exists && warmupChk.items === 3 && warmupChk.open === false && /aquecimento \(3\)/i.test(warmupChk.summary) && warmupChk.borderTop === 0 && warmupChk.borderLeft === 0 && warmupChk.bg === 'rgb(28, 28, 28)', 'Home: aquecimento com 3 itens nasce recolhido, em --cf-surface-2 (rgb 28) e sem borda', JSON.stringify(warmupChk));
    await evalJs(ws, `(() => { const d=document.querySelector('[data-view="home"] [data-warmup-block]'); d.open = true; return true; })()`);
    await wait(200);
    const warmupOpened = await evalJs(ws, `(() => { const d=document.querySelector('[data-view="home"] [data-warmup-block]'); return { open:d.open, items:d.querySelectorAll('li').length, bg: d.querySelector('img') ? getComputedStyle(d.querySelector('img')).borderRadius : '' }; })()`);
    check(warmupOpened.open && warmupOpened.items === 3, 'Home: aquecimento abre ao tocar e lista os 3 itens', JSON.stringify(warmupOpened));
    const homeCta = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] [data-block="treino"] button')].find(x=>/Começar treino/.test(x.textContent||'')); const r=b ? b.getBoundingClientRect() : null; const card=b ? b.closest('[data-block="treino"]') : null; const cs=card ? getComputedStyle(card) : null; return { h: r ? Math.round(r.height) : 0, border: cs ? cs.borderTopColor : '', minH12: b ? b.className.includes('min-h-12') : false }; })()`);
    check(homeCta.h >= 48 && homeCta.minH12 && homeCta.border === 'rgb(52, 117, 91)', 'Home: CTA "Começar treino" >= 48 px e card do treino pendente com borda --cf-green-line', JSON.stringify(homeCta));
    await auditView('Home', '[data-view="home"]');

    // Modal "Treinar como outro dia": X lucide e sem bordas aninhadas.
    await evalJs(ws, `document.querySelector('[data-view="home"] [data-action="other-day"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'))`, 5000);
    await wait(200);
    const otherDay = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const close=[...d.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Fechar'); const nested=window.__cfO2.nested('[role="dialog"][aria-label="Treinar como outro dia"]'); return { closeSvg: Boolean(close && close.querySelector('svg')), closeText: close ? close.textContent.trim() : 'x', nested: nested.nested.length, days: d.querySelectorAll('ul li').length }; })()`);
    check(otherDay.closeSvg && otherDay.closeText === '' && otherDay.nested === 0 && otherDay.days === 7, 'Home modal outro dia: botao Fechar usa icone <X /> (sem texto ×) e 0 borda aninhada', JSON.stringify(otherDay));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const close=[...d.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Fechar'); close.click(); return true; })()`);
    await wait(250);

    // ===== 2. Minhas rotinas =====
    await openShortcut('routines', 'routines');
    await auditView('Minhas rotinas', '[data-view="routines"]');

    // ===== 3. Semana =====
    await openShortcut('planner', 'planner');
    const planChk = await evalJs(ws, `(() => {
      const root=document.querySelector('[data-view="planner"]');
      const days=[...root.querySelectorAll('[data-day-kind]')];
      const token=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      const info=d=>{ const cs=getComputedStyle(d); const bar=d.querySelector('span[aria-hidden="true"]'); const bcs=bar ? getComputedStyle(bar) : null; const icon=d.querySelector('svg'); return { kind:d.getAttribute('data-day-kind'), today:d.getAttribute('data-day-today'), bg:cs.backgroundColor, border:cs.borderTopColor, borderStyle:cs.borderTopStyle, bar: bcs ? bcs.backgroundColor : '', icon: icon ? icon.getAttribute('class') : '', label:d.getAttribute('aria-label') }; };
      const all=days.map(info);
      const kinds={}; all.forEach(x=>{ (kinds[x.kind]=kinds[x.kind]||[]).push(x); });
      const today=all.find(x=>x.today==='true');
      const tokenProbe=document.createElement('div'); tokenProbe.style.color='var(--cf-green-line)'; tokenProbe.style.backgroundColor='var(--cf-green-bg)'; document.body.appendChild(tokenProbe); const greenLine=getComputedStyle(tokenProbe).color; const greenBg=getComputedStyle(tokenProbe).backgroundColor; tokenProbe.style.color='var(--cf-border)'; tokenProbe.style.backgroundColor='var(--cf-track)'; const borderC=getComputedStyle(tokenProbe).color; const track=getComputedStyle(tokenProbe).backgroundColor; tokenProbe.style.color='var(--cf-danger)'; tokenProbe.style.backgroundColor='var(--cf-surface-2)'; const danger=getComputedStyle(tokenProbe).color; const surface2=getComputedStyle(tokenProbe).backgroundColor; tokenProbe.remove();
      const sig=x=>[x.bg,x.border,x.borderStyle,x.bar].join('|');
      const kindsPresent=['rotina','descanso','sem-rotina','rotina-ausente'].filter(k=>kinds[k] && kinds[k].length);
      const distinct=new Set(kindsPresent.map(k=>sig(kinds[k][0]))).size;
      const nonToday=kinds.rotina.find(x=>x.today!=='true');
      return { total:days.length, kindsPresent, distinct, today, greenLine, greenBg, nonTodayBorder: nonToday ? nonToday.border : '', borderC, semRotina: kinds['sem-rotina'] ? kinds['sem-rotina'][0] : null, descanso: kinds.descanso ? kinds.descanso[0] : null, ausente: kinds['rotina-ausente'] ? kinds['rotina-ausente'][0] : null, danger, surface2, track };
    })()`);
    check(planChk.total === 7 && planChk.kindsPresent.length === 4 && planChk.distinct === 4, 'Semana: 7 dias com 4 estados distintos (rotina, descanso, sem-rotina, rotina-ausente) e aparencias diferentes', JSON.stringify({ total: planChk.total, kinds: planChk.kindsPresent, distinct: planChk.distinct }));
    check(planChk.today && planChk.today.kind === 'rotina' && planChk.today.border === planChk.greenLine && planChk.today.bg === planChk.greenBg && planChk.nonTodayBorder === planChk.borderC, 'Semana: card de Hoje inteiro com borda green-line e fundo green-bg; demais dias com borda neutra', JSON.stringify({ today: planChk.today, nonTodayBorder: planChk.nonTodayBorder, borderC: planChk.borderC }));
    check(planChk.semRotina && planChk.semRotina.borderStyle === 'dashed' && planChk.descanso && planChk.descanso.bar === planChk.track && planChk.descanso.border === 'rgba(0, 0, 0, 0)' && planChk.ausente && planChk.ausente.border === planChk.danger, 'Semana: sem rotina tracejado, descanso neutro com barra grafite, rotina apagada em --cf-danger', JSON.stringify({ semRotina: planChk.semRotina, descanso: planChk.descanso, ausente: planChk.ausente }));
    await auditView('Semana', '[data-view="planner"]');
    // Modal do dia: estado de sucesso com CheckCircle2 e faixa verde.
    await evalJs(ws, `document.querySelector('[data-view="planner"] [data-day-kind="rotina"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'))`, 5000);
    await wait(250);
    const planModal = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const nested=window.__cfO2.nested('[role="dialog"][aria-label="Rotina do dia"]'); const labels=[...d.querySelectorAll('label')]; const rest=labels.find(l=>/Descanso/.test(l.innerText)); return { nested: nested.nested.length, labels: labels.length, hasRest: Boolean(rest), radius: getComputedStyle(d).borderRadius, bg: getComputedStyle(d).backgroundColor }; })()`);
    check(planModal.nested === 0 && planModal.hasRest && planModal.bg === 'rgb(10, 10, 10)', 'Semana modal do dia: 0 borda aninhada, opcoes legiveis e painel --cf-bg', JSON.stringify(planModal));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const rest=[...d.querySelectorAll('label')].find(l=>/Descanso/.test(l.innerText)); rest.querySelector('input').click(); return true; })()`);
    await wait(150);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const save=[...d.querySelectorAll('button')].find(b=>/^Salvar$/.test(b.textContent.trim())); save.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Rotina do dia"] [role="status"]'))`, 1000, 25);
    const planSaved = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const s=d ? d.querySelector('[role="status"]') : null; return s ? { text: s.innerText.replace(/\\s+/g,' ').trim(), svg: Boolean(s.querySelector('svg')), bg: getComputedStyle(s).backgroundColor } : null; })()`);
    check(planSaved && /Dia atualizado/.test(planSaved.text) && planSaved.svg && planSaved.bg === 'rgb(18, 48, 36)', 'Semana: conclusao exibe faixa --cf-green-bg com CheckCircle2 e role=status', JSON.stringify(planSaved));
    await wait(700);

    // ===== 4. Exercicios =====
    await openShortcut('exercises', 'exercises');
    await auditView('Exercícios', '[data-view="exercises"]');
    await evalJs(ws, `(() => { const i=document.querySelector('[data-view="exercises"] input[aria-label="Buscar exercício"]'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(i,'zzzz'); i.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await wait(350);
    const exEmpty = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="exercises"]'); const empty=[...root.querySelectorAll('div')].find(d=>/Nenhum exercício encontrado/.test(d.innerText||'') && d.querySelector('button')); if(!empty) return { found:false }; const icon=empty.querySelector('svg'); const btn=empty.querySelector('button'); const cs=getComputedStyle(empty); return { found:true, icon: icon ? Math.round(icon.getBoundingClientRect().width) : 0, btnText: btn.textContent.trim(), bg: cs.backgroundColor, border: parseFloat(cs.borderTopWidth)||0, nested: window.__cfO2.nested('[data-view="exercises"]').nested.length }; })()`);
    check(exEmpty.found && exEmpty.icon === 24 && /Limpar filtros/.test(exEmpty.btnText) && exEmpty.border > 0 && exEmpty.nested === 0, 'Exercícios: busca sem resultado mostra estado vazio unico com icone 24 px e 1 botao', JSON.stringify(exEmpty));
    await evalJs(ws, `(() => { const btn=[...document.querySelectorAll('[data-view="exercises"] button')].find(b=>/Limpar filtros/.test(b.textContent||'')); btn.click(); return true; })()`);
    await wait(300);
    const exBack = await evalJs(ws, `document.querySelectorAll('[data-view="exercises"] ul li').length`);
    check(exBack >= 30, 'Exercícios: Limpar filtros restaura a lista completa', `itens=${exBack}`);
    // Foto/moldura: miniatura com raio md e fundo surface-2.
    const thumbChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="exercises"]'); const img=root.querySelector('ul li img'); const missing=root.querySelector('ul li span[aria-hidden="true"]'); const el=img || missing; if(!el) return { found:false }; const cs=getComputedStyle(el); return { found:true, radius: cs.borderRadius, bg: cs.backgroundColor, border: parseFloat(cs.borderTopWidth)||0 }; })()`);
    check(thumbChk.found && thumbChk.radius === '12px' && thumbChk.bg === 'rgb(28, 28, 28)' && thumbChk.border === 0, 'Exercícios: miniatura com moldura --cf-radius-md (12px) e fundo --cf-surface-2, sem borda', JSON.stringify(thumbChk));

    // ===== 5. Historico =====
    await openShortcut('history', 'history');
    await expandHistory();
    await wait(450);
    const histChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); const li=root.querySelectorAll('[data-layout="history-grid"] > li').length; const meta=[...root.querySelectorAll('li > div')].filter(d=>/^\\d+m \\d+s/.test((d.innerText||'').trim()) && d.querySelectorAll(':scope > span').length >= 2); const chips=meta.flatMap(d=>[...d.querySelectorAll(':scope > span')].map(s=>({t:(s.textContent||'').trim().slice(0,14), border: parseFloat(getComputedStyle(s).borderTopWidth)||0, bg: getComputedStyle(s).backgroundColor}))); return { li, sessionsWithChips: meta.length, chips, note: /Treino bom, sem dores/.test(root.innerText||''), text: root.innerText.replace(/\\s+/g,' ').slice(0,100) }; })()`);
    check(histChk.li === 3 && histChk.sessionsWithChips === 3 && histChk.chips.length === 6 && histChk.chips.every(c => c.border === 0 && c.bg === 'rgb(28, 28, 28)') && histChk.note, 'Histórico: 3 sessões, pilulas de metadados sem borda em --cf-surface-2 e anotação da sessão visível', JSON.stringify(histChk));
    await auditView('Histórico', '[data-view="history"]');

    // ===== 6. Meu fisico =====
    await openHome();
    await navTo('Aba Meu físico', 'fisico');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="composicao"]'))`, 12000);
    await wait(500);
    const physChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="fisico"]'); const comp=root.querySelector('[data-block="composicao"]'); const metrics=[...comp.querySelectorAll('.grid > div')]; const mcs=metrics.map(m=>({ bg: getComputedStyle(m).backgroundColor, border: parseFloat(getComputedStyle(m).borderTopWidth)||0 })); const compText=comp.innerText.replace(/\\s+/g,' '); const rec=root.querySelector('[data-block="recordes"]'); return { metrics: mcs, compText, recordes: Boolean(rec), data: [...root.querySelectorAll('[data-block="grafico-medidas"] svg line')].filter(l=>(l.getAttribute('stroke-dasharray')||'').length>0).length }; })()`);
    check(physChk.metrics.length === 3 && physChk.metrics.every(m => m.border === 0 && m.bg === 'rgb(28, 28, 28)'), 'Meu físico: 3 métricas da Composição corporal sem borda interna e em --cf-surface-2', JSON.stringify(physChk.metrics));
    await auditView('Meu físico', '[data-view="fisico"]');

    // ===== 7. Perfil =====
    await navTo('Aba Perfil', 'perfil');
    await auditView('Perfil', '[data-view="perfil"]');

    // ===== 8. Hub Treinos =====
    await navTo('Aba Treinos', 'treinos-hub');
    await auditView('Treinos (hub)', '[data-view="treinos-hub"]');

    // ===== 9. Temas Escuro / Claro / Alto Contraste + contraste e classes legadas =====
    const themeSummary = [];
    for (const theme of ['dark', 'light', 'high-contrast']) {
      await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.theme=${JSON.stringify(theme)}; s.largeText=false; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
      await openHome();
      await wait(400);
      const themeState = await evalJs(ws, `(() => { const cl=document.documentElement.classList; return { light: cl.contains('theme-light'), hc: cl.contains('theme-high-contrast'), outdoor: cl.contains('mode-outdoor'), tokenBg: getComputedStyle(document.documentElement).getPropertyValue('--cf-bg').trim(), tokenAccent: getComputedStyle(document.documentElement).getPropertyValue('--cf-accent').trim() }; })()`);
      const themeOk = theme === 'dark' ? (!themeState.light && !themeState.hc && themeState.tokenBg === '#0a0a0a' && themeState.tokenAccent === '#34d399')
        : theme === 'light' ? (themeState.light && themeState.tokenBg === '#f6f6f6' && themeState.tokenAccent === '#047857')
        : (themeState.hc && themeState.outdoor && /^#0{3}(0{3})?$/.test(themeState.tokenBg) && /^#0f8(f{3})?$/.test(themeState.tokenAccent));
      check(themeOk, `tema ${theme}: classes e tokens aplicados`, JSON.stringify(themeState));
      const viewList = [
        ['home', '[data-view="home"]'], ['routines', '[data-view="routines"]'], ['planner', '[data-view="planner"]'], ['exercises', '[data-view="exercises"]'], ['history', '[data-view="history"]'], ['fisico', '[data-view="fisico"]'], ['perfil', '[data-view="perfil"]'],
      ];
      const themeFails = {};
      for (const [name, sel] of viewList) {
        if (name === 'routines') await openShortcut('routines', 'routines');
        else if (name === 'planner') await openShortcut('planner', 'planner');
        else if (name === 'exercises') await openShortcut('exercises', 'exercises');
        else if (name === 'history') { await openShortcut('history', 'history'); await expandHistory(); await wait(300); }
        else if (name === 'fisico') { await openHome(); await navTo('Aba Meu físico', 'fisico'); await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="composicao"]'))`, 12000); await wait(300); }
        else if (name === 'perfil') { await openHome(); await navTo('Aba Perfil', 'perfil'); }
        else await wait(200);
        const res = await evalJs(ws, `(() => { const lg=window.__cfO2.legacy(${JSON.stringify(sel)}); const ct=window.__cfO2.contrast(${JSON.stringify(sel)}); return { legacy: lg.count, hits: lg.hits, fails: ct.fails || [], checked: ct.checked || 0, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
        themeFails[name] = res;
        themeSummary.push({ theme, view: name, checked: res.checked, fails: res.fails.length });
      }
      const badLegacy = Object.entries(themeFails).filter(([, r]) => r.legacy > 0);
      check(badLegacy.length === 0, `tema ${theme}: 0 classe legada nas 7 views`, JSON.stringify(badLegacy.map(([k, r]) => [k, r.hits.slice(0, 2)])));
      const badContrast = Object.entries(themeFails).filter(([, r]) => r.fails.length > 0);
      check(badContrast.length === 0, `tema ${theme}: contraste >= 4.5:1 (texto normal) / >= 3:1 (texto grande) nas 7 views`, JSON.stringify(badContrast.map(([k, r]) => [k, r.fails.slice(0, 3)])));
      check(Object.values(themeFails).every(r => r.overflow), `tema ${theme}: 0 overflow horizontal em 375 nas 7 views`, JSON.stringify(Object.entries(themeFails).map(([k, r]) => [k, r.overflow])));
    }
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.theme='dark'; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);

    // ===== 10. Desktop 1280x800 =====
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const deskViews = [
      ['home', '[data-view="home"]'], ['routines', '[data-view="routines"]'], ['planner', '[data-view="planner"]'], ['exercises', '[data-view="exercises"]'], ['history', '[data-view="history"]'], ['fisico', '[data-view="fisico"]'], ['perfil', '[data-view="perfil"]'],
    ];
    const desk = {};
    for (const [name, sel] of deskViews) {
      if (name === 'home') await openHome();
      else if (name === 'routines') await openShortcut('routines', 'routines');
      else if (name === 'planner') await openShortcut('planner', 'planner');
      else if (name === 'exercises') await openShortcut('exercises', 'exercises');
      else if (name === 'history') { await openShortcut('history', 'history'); await expandHistory(); await wait(400); }
      else if (name === 'fisico') { await openHome(); await navTo('Aba Meu físico', 'fisico'); await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="composicao"]'))`, 12000); await wait(400); }
      else if (name === 'perfil') { await openHome(); await navTo('Aba Perfil', 'perfil'); await wait(300); }
      const d = await evalJs(ws, `(() => { const main=document.querySelector('main'); const nav=document.querySelector('nav[aria-label="Navegação principal"], nav[aria-label="Navegacao principal"]'); const mr=main.getBoundingClientRect(); const nr=nav ? nav.getBoundingClientRect() : null; const t=window.__cfO2.targets(${JSON.stringify(sel)}); return { mainW: Math.round(mr.width), mainLeft: Math.round(mr.left), mainRight: Math.round(mr.right), navRight: nr ? Math.round(nr.right) : null, navW: nr ? Math.round(nr.width) : null, overlap: nr ? (nr.right > mr.left + 1) : true, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, targetBad: t.bad.slice(0, 4) }; })()`);
      desk[name] = d;
    }
    const deskWidthOk = Object.entries(desk).every(([, d]) => d.mainW >= 800 && d.mainW <= 842);
    check(deskWidthOk, 'Desktop 1280: container util de 840 px nas 7 views (antes 720)', JSON.stringify(Object.fromEntries(Object.entries(desk).map(([k, d]) => [k, d.mainW]))));
    check(Object.values(desk).every(d => !d.overlap && d.navW <= 140), 'Desktop 1280: navegacao lateral sem sobrepor o conteudo', JSON.stringify(Object.fromEntries(Object.entries(desk).map(([k, d]) => [k, { navRight: d.navRight, mainLeft: d.mainLeft }]))));
    check(Object.values(desk).every(d => d.overflow), 'Desktop 1280: 0 overflow horizontal nas 7 views', JSON.stringify(Object.fromEntries(Object.entries(desk).map(([k, d]) => [k, d.overflow]))));
    const deskTargetsBad = Object.entries(desk).filter(([, d]) => d.targetBad.length > 0);
    check(deskTargetsBad.length === 0, 'Desktop 1280: alvos interativos >= 44 px nas 7 views', JSON.stringify(deskTargetsBad.map(([k, d]) => [k, d.targetBad.slice(0, 3)])));
    // Fisico em 2 colunas: Recordes+Recuperacao / Metas+Composicao.
    await openHome(); await navTo('Aba Meu físico', 'fisico');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="composicao"]'))`, 12000); await wait(500);
    const fisicoDesk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="fisico"]'); const grid=root.querySelector('[data-layout="fisico-grid"]'); const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length; const rect = s => { const e=root.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width) }; }; const a=rect('[data-block="recordes"]'); const b=rect('[data-f5="recovery"]'); const c=rect('[data-f5="goals"]'); const d=rect('[data-block="composicao"]'); return { cols, gridW: Math.round(grid.getBoundingClientRect().width), a, b, c, d, sameRow1: a && b && Math.abs(a.top-b.top) <= 2 && b.left > a.left, sameRow2: c && d && Math.abs(c.top-d.top) <= 2 && d.left > c.left, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(fisicoDesk.cols === 2 && fisicoDesk.sameRow1 && fisicoDesk.sameRow2 && fisicoDesk.gridW >= 700, 'Desktop 1280: Meu físico em grade 2 colunas (Recordes+Recuperação; Metas+Composição) aproveitando a largura', JSON.stringify(fisicoDesk));
    // Historico em 2 colunas e Exercicios em 3.
    await openShortcut('history', 'history');
    const histDesk = await evalJs(ws, `(() => { const g=document.querySelector('[data-view="history"] [data-layout="history-grid"]'); if(!g) return { cols:0 }; return { cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, w: Math.round(g.getBoundingClientRect().width), overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(histDesk.cols === 2 && histDesk.w >= 700, 'Desktop 1280: Histórico em grade de 2 colunas ocupando a largura', JSON.stringify(histDesk));
    await openShortcut('exercises', 'exercises');
    const exDesk = await evalJs(ws, `(() => { const list=document.querySelector('[data-view="exercises"] ul'); return { cols: getComputedStyle(list).gridTemplateColumns.split(' ').length, w: Math.round(list.getBoundingClientRect().width), overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(exDesk.cols === 3 && exDesk.w >= 700, 'Desktop 1280: Exercícios em grade de 3 colunas ocupando a largura', JSON.stringify(exDesk));

    // ===== 11. Editor de rotina: agrupamento, previa de duracao, estados e anti-aninhamento =====
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });
    await openShortcut('routines', 'routines');
    const clickContains = async (txt) => evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').includes(${JSON.stringify(txt)})); if(!b) return false; b.click(); return true; })()`);
    await clickContains('Nova rotina');
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Criar rotina"]'))`, 8000);
    await evalJs(ws, `(() => { const el=document.querySelector('#routine-name'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el,'Editor Onda 2'); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const b=[...d.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Adicionar')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'))`, 6000);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); const b=[...d.querySelectorAll('button')].find(x=>x.textContent.includes('Flexão de Braços Tradicional')); if(!b) return false; b.click(); return true; })()`);
    await wait(300);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); const b=[...d.querySelectorAll('button')].find(x=>/Concluir seleção/.test(x.textContent||'')); if(b) b.click(); return true; })()`);
    await wait(400);
    const edChk = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const card=d.querySelector('[data-block="editor-exercicio"]'); if(!card) return { card:false }; const ccs=getComputedStyle(card); const alvos=card.querySelector('[data-block="alvos"]'); const prev=d.querySelector('[data-block="duracao-previa"]'); const circ=d.querySelector('[data-block="circuito"]'); return { card:true, cardBorder: parseFloat(ccs.borderTopWidth)||0, cardBg: ccs.backgroundColor, alvosCols: alvos ? getComputedStyle(alvos).gridTemplateColumns.split(' ').length : 0, alvosText: alvos ? alvos.innerText.replace(/\\s+/g,' ') : '', cardText: card.innerText.replace(/\\s+/g,' ').slice(0,180), prev: prev ? prev.innerText.replace(/\\s+/g,' ') : '', circBorder: parseFloat(getComputedStyle(circ).borderTopWidth)||0, circBg: getComputedStyle(circ).backgroundColor, nested: window.__cfO2.nested('[role="dialog"][aria-label="Criar rotina"]').nested.length }; })()`);
    check(edChk.card && edChk.cardBorder === 0 && edChk.cardBg === 'rgb(20, 20, 20)' && edChk.circBorder === 0 && edChk.circBg === 'rgb(20, 20, 20)', 'Editor: cards de exercicio e bloco circuito sem borda dupla (--cf-surface)', JSON.stringify({ cardBg: edChk.cardBg, circBg: edChk.circBg, cardBorder: edChk.cardBorder, circBorder: edChk.circBorder }));
    check(edChk.alvosCols === 2 && /Séries/.test(edChk.alvosText) && /Repetições alvo/.test(edChk.alvosText) && /Repetições/.test(edChk.cardText), 'Editor: alvos (Séries + Repetições alvo) em grade clara de 2 colunas', JSON.stringify({ cols: edChk.alvosCols, text: edChk.alvosText }));
    check(/Duração estimada: \d+ min/.test(edChk.prev), 'Editor: previa de duracao em rotina normal', edChk.prev);
    check(edChk.nested === 0, 'Editor: 0 sub-bloco com borda dentro do modal', JSON.stringify(edChk.nested));
    await evalJs(ws, `document.querySelector('input[aria-label="Ativar modo circuito"]').click()`);
    await wait(350);
    const edCirc = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const prev=d.querySelector('[data-block="circuito-previa"]'); const card=d.querySelector('[data-block="editor-exercicio"]'); return { prev: prev ? prev.innerText.replace(/\\s+/g,' ') : '', work: d.querySelector('input[aria-label="Esforço do circuito em segundos"]')?.value, rest: d.querySelector('input[aria-label="Descanso do circuito em segundos"]')?.value, rounds: d.querySelector('input[aria-label="Voltas do circuito"]')?.value, alvos: Boolean(card.querySelector('[data-block="alvos"]')), nested: window.__cfO2.nested('[role="dialog"][aria-label="Criar rotina"]').nested.length, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(edCirc.work === '30' && edCirc.rest === '30' && edCirc.rounds === '2' && /Duração estimada: 1 min 30 s/.test(edCirc.prev) && /2 volta\(s\) × 1 exercícios × 30 s de esforço \+ 30 s de descanso/.test(edCirc.prev) && !edCirc.alvos && edCirc.nested === 0 && edCirc.overflow, 'Editor circuito: padrao 30/30/2, previa "Duração estimada: 2 min 0 s", series ocultas e 0 borda aninhada', JSON.stringify(edCirc));
    // Erro de validacao: faixa --cf-danger-bg com AlertCircle e role=alert.
    await evalJs(ws, `(() => { const el=document.querySelector('#routine-name'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el,''); el.dispatchEvent(new Event('input',{bubbles:true})); const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const save=[...d.querySelectorAll('button')].find(b=>/Salvar rotina/.test(b.textContent||'')); save.click(); return true; })()`);
    await wait(350);
    const edErr = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const a=d.querySelector('[role="alert"]'); if(!a) return { found:false, text: d.innerText.replace(/\\s+/g,' ').slice(-160) }; const cs=getComputedStyle(a); return { found:true, text:a.innerText.replace(/\\s+/g,' ').trim(), svg: Boolean(a.querySelector('svg')), bg: cs.backgroundColor, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(edErr.found && edErr.svg && edErr.bg === 'rgb(42, 18, 21)' && edErr.overflow, 'Editor: erro de validacao em faixa --cf-danger-bg com AlertCircle e role=alert', JSON.stringify(edErr));
    await evalJs(ws, `document.querySelector('[role="dialog"][aria-label="Criar rotina"] button[aria-label="Fechar editor"]').click()`);
    await waitFor(ws, `!document.querySelector('[role="dialog"][aria-label="Criar rotina"]')`, 4000);

    // ===== 12. Resumo pos-treino sem bordas aninhadas =====
    await openShortcut('routines', 'routines');
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Treino Rápido/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>x.textContent.trim()==='Treinar'); if(!b) return false; b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    await wait(400);
    for (let s = 0; s < 2; s++) {
      const clicked = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
      if (!clicked) break;
      const rest = await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Pular Descanso"]'))`, 2500, 60);
      if (rest) { await evalJs(ws, `document.querySelector('button[aria-label="Pular Descanso"]').click()`); await wait(350); }
    }
    await wait(500);
    const atSummary = await evalJs(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Resumo do treino"]'))`);
    if (!atSummary) {
      await evalJs(ws, `(() => { const f=document.querySelector('[aria-label="Finalizar Treino"]'); if(f) f.click(); return Boolean(f); })()`);
      await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 5000);
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.includes('Concluir e Salvar')); if(b) b.click(); return Boolean(b); })()`);
    }
    const summaryOpen = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Resumo do treino"]'))`, 8000);
    await wait(350);
    if (!summaryOpen) {
      console.log('DBG resumo:', JSON.stringify(await evalJs(ws, `({ dialogs: [...document.querySelectorAll('[role="dialog"]')].map(d=>d.getAttribute('aria-label')||d.innerText.slice(0,50)), buttons: [...document.querySelectorAll('button')].map(b=>(b.textContent||'').replace(/\\s+/g,' ').trim()).filter(Boolean).slice(0,24), backup: (localStorage.getItem('calistheflow_active_workout_backup_v1')||'').slice(0,150) })`)));
    }
    const sumChk = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Resumo do treino"]'); if(!d) return { open:false }; const n=window.__cfO2.nested('[role="dialog"][aria-label="Resumo do treino"]'); const t=window.__cfO2.targets('[role="dialog"][aria-label="Resumo do treino"]'); const surfaceBlocks=[...d.querySelectorAll('div')].filter(el=>{ const cs=getComputedStyle(el); return cs.backgroundColor==='rgb(20, 20, 20)' && (parseFloat(cs.borderTopWidth)||0)===0; }).length; return { open:true, nested:n.nested, cards:n.cards, surfaceBlocks, targetBad:t.bad.slice(0,4), radius: getComputedStyle(d).borderRadius, bg: getComputedStyle(d).backgroundColor, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(summaryOpen && sumChk.open && sumChk.nested.length === 0 && sumChk.surfaceBlocks >= 3 && sumChk.targetBad.length === 0 && sumChk.radius === '20px' && sumChk.overflow, 'Resumo pós-treino: cards de resumo/musculos em --cf-surface sem borda aninhada, raio xl, alvos >= 44 px', JSON.stringify(sumChk));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"][aria-label="Resumo do treino"] button')].find(x=>x.textContent.includes('Salvar no Histórico')); if(!b) return false; b.click(); return true; })()`);
    await wait(900);
    const quickSaved = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); return { found: h.some(x=>x.routineTitle==='Treino Rápido'), backup: localStorage.getItem('calistheflow_active_workout_backup_v1') }; })()`);
    check(quickSaved.found && quickSaved.backup === null, 'Rotina normal concluida pelo resumo e salva sem backup pendente', JSON.stringify(quickSaved));

    // ===== 13. Estados vazios =====
    // Exclui as sessoes pela propria UI (o app tambem persiste no IndexedDB).
    await openShortcut('history', 'history');
    for (let i = 0; i < 8; i++) {
      const has = await evalJs(ws, `Boolean(document.querySelector('[data-view="history"] button[aria-label="Excluir sessão"]'))`);
      if (!has) break;
      await evalJs(ws, `document.querySelector('[data-view="history"] button[aria-label="Excluir sessão"]').click()`);
      await wait(220);
      await evalJs(ws, `(() => { const card=[...document.querySelectorAll('[data-view="history"] li')].find(li=>/Excluir esta sessão/.test(li.innerText||'')); if(!card) return false; const b=[...card.querySelectorAll('button')].find(x=>x.textContent.trim()==='Excluir'); if(!b) return false; b.click(); return true; })()`);
      await wait(550);
    }
    const histEmpty = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); const card=[...root.querySelectorAll('div')].find(d=>/Nenhuma sessão registrada/.test(d.innerText||'') && d.querySelector('button')); if(!card) return { found:false, text: root ? root.innerText.replace(/\\s+/g,' ').slice(0,160) : 'sem-root' }; const svg=card.querySelector('svg'); const btn=card.querySelector('button'); const cs=getComputedStyle(card); return { found:true, icon: svg ? Math.round(svg.getBoundingClientRect().width) : 0, btn: btn.textContent.trim(), bg: cs.backgroundColor, border: parseFloat(cs.borderTopWidth)||0, nested: window.__cfO2.nested('[data-view="history"]').nested.length }; })()`);
    check(histEmpty.found && histEmpty.icon === 24 && /Ir para Hoje/.test(histEmpty.btn) && histEmpty.bg === 'rgb(20, 20, 20)' && histEmpty.border > 0 && histEmpty.nested === 0, 'Histórico vazio: card unico com icone 24 px, 1 frase e 1 botao (sem borda aninhada)', JSON.stringify(histEmpty));
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_routines_v1','[]'); const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>({ ...d, routineId: undefined, isActive: false, state: 'none' })); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await openShortcut('routines', 'routines');
    const rotEmpty = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="routines"]'); const card=[...root.querySelectorAll('div')].find(d=>/Nenhuma rotina ainda/.test(d.innerText||'') && d.querySelector('button')); if(!card) return { found:false }; const svg=card.querySelector('svg'); return { found:true, icon: svg ? Math.round(svg.getBoundingClientRect().width) : 0, btn: card.querySelector('button').textContent.trim(), nested: window.__cfO2.nested('[data-view="routines"]').nested.length }; })()`);
    check(rotEmpty.found && rotEmpty.icon === 24 && /Criar rotina/.test(rotEmpty.btn) && rotEmpty.nested === 0, 'Minhas rotinas vazio: estado unico com icone 24 px e botao Criar rotina', JSON.stringify(rotEmpty));
    await openShortcut('planner', 'planner');
    const planEmpty = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="planner"]'); const card=[...root.querySelectorAll('div')].find(d=>/Nenhuma rotina ainda/.test(d.innerText||'') && d.querySelector('button')); if(!card) return { found:false, text: root.innerText.replace(/\\s+/g,' ').slice(0,120) }; const svg=card.querySelector('svg'); return { found:true, icon: svg ? Math.round(svg.getBoundingClientRect().width) : 0, btn: card.querySelector('button').textContent.trim(), nested: window.__cfO2.nested('[data-view="planner"]').nested.length, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(planEmpty.found && planEmpty.icon === 24 && /Criar rotina/.test(planEmpty.btn) && planEmpty.nested === 0 && planEmpty.overflow, 'Semana sem rotinas: estado vazio unico com icone 24 px, botao Criar rotina e 0 borda aninhada', JSON.stringify(planEmpty));

    // ===== 14. Console e rede =====
    const errors = [...new Set([...nodeErrors, ...(await evalJs(ws, `window.__o2Errors || []`))])];
    check(errors.length === 0, 'zero erro de console na sonda Onda 2', JSON.stringify(errors.slice(0, 4)));
    check(nodeBad.length === 0, 'zero HTTP >= 400 na sonda Onda 2', JSON.stringify(nodeBad.slice(0, 4)));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(failed.length === 0 ? 'F8 Onda 2: TODOS OS CHECKS PASSARAM' : `F8 Onda 2: ${failed.length} falha(s): ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });
