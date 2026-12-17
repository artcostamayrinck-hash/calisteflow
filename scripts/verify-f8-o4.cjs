// Verificacao E2E da Onda 4 do I8: funcoes novas F1-F8.
// F1 faixa da semana + F2 mini-cards na Home; F3 revisao de serie no player;
// F4 concluido + F5 navegacao de semanas na Semana; F6 ExerciseHistorySheet conectado;
// F7 deltas + grafico semanal; F8 evolucao e historico de recordes no Meu fisico.
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const CHROME = CHROME_CANDIDATES.find(p => fs.existsSync(p));
const wait = ms => new Promise(r => setTimeout(r, ms));

function serve() {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain' };
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(process.cwd(), 'dist', clean === '/' ? 'index.html' : clean);
    if (!file.startsWith(path.join(process.cwd(), 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}
function send(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1e9);
    const h = ev => { const data = JSON.parse(ev.data); if (data.id !== id) return; ws.removeEventListener('message', h); if (data.error) reject(data.error); else resolve(data.result); };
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
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 260) : ''}`);
}

function helpers() {
  const parseColor = c => { if (!c) return null; const nums = (c.match(/rgba?\([^)]*\)/g) || []).slice(-1)[0]; if (!nums) return null; const p = (nums.match(/[\d.]+/g) || []).map(Number); if (p.length < 3) return null; return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l = [lum(a), lum(b)].sort((x, y) => y - x); return (l[0] + 0.05) / (l[1] + 0.05); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  window.__o4 = {
    contrast(sel) {
      const root = document.querySelector(sel); if (!root) return { error: 'no-root' };
      const rootBg = () => parseColor(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 };
      const bgOf = el => { const stack = []; let p = el; while (p) { const cs = getComputedStyle(p); if (cs.backgroundImage && cs.backgroundImage !== 'none') return { gradient: true }; const c = parseColor(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 0.999) break; } p = p.parentElement; } let base = rootBg(); for (let i = stack.length - 1; i >= 0; i--) base = blend(stack[i], base); return base; };
      const els = [...root.querySelectorAll('*')].filter(el => { if (el instanceof SVGElement) return false; if (['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(el.tagName)) return false; if (el.closest('.sr-only') || el.closest('[aria-hidden="true"]')) return false; if (el.closest('[disabled]') || el.getAttribute('aria-disabled') === 'true') return false; const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0); if (!own) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; });
      const fails = []; let checked = 0;
      for (const el of els) { const cs = getComputedStyle(el); const fg = parseColor(cs.color); if (!fg || fg.a === 0) continue; checked++; const bg = bgOf(el); if (bg.gradient) { fails.push({ text: (el.innerText || '').trim().slice(0, 26), gradient: true }); continue; } const solidBg = bg.a < 0.999 ? blend(bg, rootBg()) : bg; const solidFg = fg.a < 0.999 ? blend(fg, solidBg) : fg; const size = parseFloat(cs.fontSize); const weight = parseInt(cs.fontWeight, 10) || 400; const large = size >= 24 || (size >= 18.66 && weight >= 700); const min = large ? 3 : 4.5; const r = ratio(solidFg, solidBg); if (r + 0.02 < min) fails.push({ text: (el.innerText || '').trim().slice(0, 26), cls: String(el.className).slice(0, 70), ratio: Number(r.toFixed(2)), min }); }
      return { checked, fails };
    },
    smallTargets(sel) {
      const root = document.querySelector(sel); if (!root) return { error: 'no-root' };
      return [...root.querySelectorAll('button, a, input, [role="button"]')].filter(el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5); }).map(el => ({ tag: el.tagName, label: (el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 28), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }));
    },
    overflow() { return document.documentElement.scrollWidth > window.innerWidth + 1; },
  };
}

// ===== Datas e sementes (semana comeca na segunda) =====
const now = new Date();
const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const dk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const at = (d, hh = 9, mm = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0).toISOString();
const mondayOffset = (baseDay.getDay() + 6) % 7;
const weekStart = addDays(baseDay, -mondayOffset);
const dateAt = (weekOffset, dayIndex) => addDays(weekStart, weekOffset * 7 + dayIndex);

const nowIso = now.toISOString();
const mkRoutine = (id, title, exercises) => ({ id, title, description: 'Rotina da verificacao da Onda 4.', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 10, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises });
const routines = [
  mkRoutine('r-push', 'Push & Core', [
    { exerciseId: 'ex-023', sets: 1, targetReps: 10, restSeconds: 5, isWarmup: true },
    { exerciseId: 'ex-001', sets: 2, targetReps: 8, restSeconds: 8 },
    { exerciseId: 'ex-002', sets: 1, targetReps: 10, restSeconds: 8 },
  ]),
  mkRoutine('r-other', 'Rotina B', [{ exerciseId: 'ex-001', sets: 1, targetReps: 10, restSeconds: 8 }]),
  mkRoutine('r-f3', 'Revisao F3', [{ exerciseId: 'ex-001', sets: 2, targetReps: 8, restSeconds: 8 }]),
  mkRoutine('r-iso', 'Isometria F3', [{ exerciseId: 'ex-033', sets: 2, targetHoldSeconds: 18, restSeconds: 8 }]),
];
const WEEK_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const SHORT_NAMES = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
const LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const dayDefs = [
  { idx: 0, state: 'routine', routineId: 'r-push' },
  { idx: 1, state: 'rest' },
  { idx: 2, state: 'routine', routineId: 'r-other' },
  { idx: 3, state: 'none' },
  { idx: 4, state: 'routine', routineId: 'r-push' },
  { idx: 5, state: 'rest' },
  { idx: 6, state: 'routine', routineId: 'r-other' },
];
const plan = {
  id: 'p', version: 1, title: 'Minha semana', userLevel: 'Iniciante', equipments: [], createdAt: nowIso, updatedAt: nowIso,
  days: dayDefs.map(def => {
    const dow = (1 + def.idx) % 7;
    return { dayOfWeek: dow, routineId: def.routineId, dayName: WEEK_NAMES[dow], shortName: SHORT_NAMES[dow], isActive: def.state === 'routine', state: def.state, name: '', focuses: [], targetDurationMinutes: 30, goal: 'forca', blocks: [], isCustomized: true };
  }),
};
const EX_NAMES = { 'ex-001': 'Remada Invertida na Barra', 'ex-002': 'Flexão Inclinada', 'ex-003': 'Mergulho de Tríceps no Banco', 'ex-023': 'Aquecimento' };
const mkSession = (id, date, routineId, routineTitle, entries, durationSeconds) => {
  const exercises = entries.map(en => ({ exerciseId: en.id, exerciseName: EX_NAMES[en.id] || en.id, completed: true, sets: en.values.map((v, i) => ({ setNumber: i + 1, completed: true, ...(en.seconds ? { completedSeconds: v } : { completedReps: v }) })) }));
  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const totalReps = exercises.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.completedReps || 0), 0), 0);
  const totalIso = exercises.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.completedSeconds || 0), 0), 0);
  return { id, routineId, routineTitle, startTime: at(date, 9), endTime: at(date, 9, Math.max(1, Math.round(durationSeconds / 60))), durationSeconds, totalSetsCompleted: totalSets, totalRepsCompleted: totalReps, totalIsometricSeconds: totalIso, exercises, musclesWorked: ['costas', 'peito'] };
};
const sessionS1 = mkSession('s1', dateAt(0, 0), 'r-push', 'Push & Core', [{ id: 'ex-001', values: [8, 8] }, { id: 'ex-002', values: [10] }], 1800);
const sessionS2 = todayIndexAtLeast2() ? mkSession('s2', dateAt(0, 2), 'r-other', 'Rotina B', [{ id: 'ex-001', values: [10, 10] }, { id: 'ex-002', values: [12] }], 1500) : null;
function todayIndexAtLeast2() { return mondayOffset >= 2; }
const sessionS3 = mkSession('s3', dateAt(-1, 2), 'r-push', 'Push & Core', [{ id: 'ex-001', values: [6, 6] }, { id: 'ex-002', values: [8] }], 1700);
const sessionS4 = mkSession('s4', dateAt(-3, 0), 'r-push', 'Push & Core', [{ id: 'ex-001', values: [5, 5] }], 1200);
const sessionS5 = mkSession('s5', dateAt(-4, 2), 'r-push', 'Push & Core', [{ id: 'ex-001', values: [4, 8] }], 1100);
const seededHistory = [sessionS1, ...(sessionS2 ? [sessionS2] : []), sessionS3, sessionS4, sessionS5];

const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg', weekStartsOn: 'monday' }),
  calistheflow_routines_v1: JSON.stringify(routines),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
  calistheflow_history_v1: JSON.stringify(seededHistory),
  calistheflow_diary_v1: '[]',
};

const expectedWeek = dayDefs.map(def => {
  const dow = (1 + def.idx) % 7;
  const date = dateAt(0, def.idx);
  const routine = def.routineId ? routines.find(r => r.id === def.routineId) : null;
  const sessionsHere = seededHistory.filter(s => dk(new Date(s.endTime || s.startTime)) === dk(date));
  const matching = routine ? sessionsHere.some(s => s.routineId === routine.id) : false;
  const state = routine ? (matching ? 'feito' : 'pendente') : def.state === 'rest' ? 'descanso' : 'pendente';
  return { date: dk(date), letter: LETTERS[dow], state, today: dk(date) === dk(baseDay), planned: Boolean(routine) };
});
const expectedPlanned = expectedWeek.filter(d => d.planned).length;
const expectedDone = expectedWeek.filter(d => d.state === 'feito').length;
const expectedWeekSessions = seededHistory.filter(s => { const d = new Date(s.endTime || s.startTime); return d >= weekStart && d < addDays(weekStart, 7); }).length;
const expectedCurrentWeekReps = seededHistory.filter(s => { const d = new Date(s.endTime || s.startTime); return d >= weekStart && d < addDays(weekStart, 7); }).reduce((sum, s) => sum + s.totalRepsCompleted, 0);
const prevWedKey = dk(dateAt(-1, 2));

async function main() {
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f8o4-'));
  const cdpServer = http.createServer();
  await new Promise(res => cdpServer.listen(0, '127.0.0.1', res));
  const cdp = cdpServer.address().port;
  await new Promise(res => cdpServer.close(res));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=375,844', 'about:blank'], { stdio: 'ignore' });
  const errors = [];
  const badHttp = [];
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
      } catch {}
    });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { if (!location.protocol.startsWith('http')) return; (${helpers.toString()})(); if (sessionStorage.getItem('__o4_seeded')) return; sessionStorage.setItem('__o4_seeded','1'); const seed = ${JSON.stringify(baseSeed)}; for (const [k,v] of Object.entries(seed)) localStorage.setItem(k, v); } catch (e) {} })()` });

    const goto = async (url, sel, timeout = 30000) => { await send(ws, 'Page.navigate', { url }); const ok = await waitFor(ws, `Boolean(document.querySelector(${JSON.stringify(sel)}))`, timeout); await wait(450); return ok; };
    const openHome = () => goto(`${origin}/`, '[data-view="home"]');
    const openShortcut = (s, sel) => goto(`${origin}/?shortcut=${s}`, sel);
    const reloadWait = async (sel) => { await send(ws, 'Page.reload'); const ok = await waitFor(ws, `Boolean(document.querySelector(${JSON.stringify(sel)}))`, 25000); await wait(500); return ok; };
    const setSettings = patch => evalJs(ws, `(() => { const s = JSON.parse(localStorage.getItem('calistheflow_app_settings_v1') || '{}'); Object.assign(s, ${JSON.stringify(patch)}); localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    const navToFisico = async () => { await evalJs(ws, `(() => { const b = document.querySelector('nav button[aria-label^="Aba Meu f"]'); if (!b) return false; b.click(); return true; })()`); const ok = await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="grafico-medidas"]'))`, 15000); await wait(500); return ok; };

    // ===== F1 + F2: Home (faixa da semana + no maximo 2 mini-cards) =====
    await openHome();
    const home = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="home"]');
      const strip = root.querySelector('[data-block="semana-atual"]');
      const days = [...root.querySelectorAll('[data-week-strip] [data-week-day]')].map(li => ({ date: li.getAttribute('data-week-day'), state: li.getAttribute('data-state'), today: li.getAttribute('data-today'), planned: li.getAttribute('data-planned'), letter: li.innerText.trim().split('\\n')[0].trim(), label: li.getAttribute('aria-label') }));
      const statsBlock = root.querySelector('[data-block="estatisticas-home"]');
      const cards = statsBlock ? [...statsBlock.querySelectorAll('[data-stat]')].map(c => ({ stat: c.getAttribute('data-stat'), text: c.innerText.replace(/\\s+/g, ' ').trim() })) : [];
      const atalhos = root.querySelector('[data-block="atalhos"]');
      const r = el => el ? el.getBoundingClientRect() : null;
      const rr = r(root), sr = r(strip), str = r(statsBlock), ar = r(atalhos);
      return {
        days, progress: root.querySelector('[data-week-progress]')?.innerText.replace(/\\s+/g, ' ').trim() || '',
        cards, statCount: cards.length,
        order: Boolean(sr && str && ar && sr.bottom <= str.top + 1 && str.bottom <= ar.top + 1),
        height: Math.round(rr.height), scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
        overflow: window.__o4.overflow(), small: window.__o4.smallTargets('[data-view="home"]'),
        c1: window.__o4.contrast('[data-block="semana-atual"]'), c2: window.__o4.contrast('[data-block="estatisticas-home"]'),
      };
    })()`);
    const daysOk = home.days.length === 7 && home.days.every((d, i) => d.date === expectedWeek[i].date && d.state === expectedWeek[i].state && d.today === String(expectedWeek[i].today) && d.planned === String(expectedWeek[i].planned) && d.letter === expectedWeek[i].letter);
    check('F1 Home: faixa compacta com 7 dias (S T Q Q S S D), estados feito/descanso/pendente derivados de plano + historico', daysOk, JSON.stringify(home.days));
    const statesSeen = new Set(home.days.map(d => d.state));
    check('F1 Home: progresso X/Y treinos na semana confere com o historico e os 3 estados aparecem', statesSeen.has('feito') && statesSeen.has('descanso') && statesSeen.has('pendente') && home.progress.includes(`${expectedDone}/${expectedPlanned} treinos na semana`), JSON.stringify({ progress: home.progress, expected: `${expectedDone}/${expectedPlanned}`, states: [...statesSeen] }));
    check('F2 Home: exatamente 2 mini-cards acima dos atalhos, Treinos na semana e Ultima sessao sem dado inventado', home.statCount === 2 && home.cards[0].stat === 'treinos-semana' && home.cards[1].stat === 'ultima-sessao' && home.order && home.cards[0].text.startsWith(`Treinos na semana ${expectedWeekSessions} `), JSON.stringify({ cards: home.cards, order: home.order }));
    check('F1/F2 Home: cabem em 375x844 sem rolagem excessiva, 0 alvo <44, sem overflow e contraste >=4.5:1', home.height <= 960 && home.scrollH <= Math.round(home.innerH * 1.42) && home.small.length === 0 && !home.overflow && home.c1.fails.length === 0 && home.c2.fails.length === 0, JSON.stringify({ height: home.height, scrollH: home.scrollH, innerH: home.innerH, small: home.small, c1: home.c1, c2: home.c2 }));

    // ===== F4 + F5: Semana (concluido + navegacao de semanas somente leitura) =====
    await openShortcut('planner', '[data-view="planner"]');
    const planner = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="planner"]');
      const days = [...root.querySelectorAll('[data-day-kind]')].map(b => ({ kind: b.getAttribute('data-day-kind'), done: b.getAttribute('data-day-done'), date: b.getAttribute('data-day-date'), readonly: b.getAttribute('data-day-readonly'), text: b.innerText.replace(/\\s+/g, ' ').trim(), badges: [...b.querySelectorAll('[data-badge]')].map(x => x.innerText.trim()) }));
      const sel = [...root.querySelectorAll('[data-block="semana-seletor"] button')].map(b => ({ action: b.getAttribute('data-action'), text: b.innerText.trim(), disabled: b.disabled, current: b.getAttribute('aria-current') }));
      return { days, sel, range: root.querySelector('[data-week-range]')?.innerText.replace(/\\s+/g, ' ').trim() || '', notice: root.querySelector('[data-block="aviso-semana"]')?.innerText.replace(/\\s+/g, ' ').trim() || '', small: window.__o4.smallTargets('[data-view="planner"]'), overflow: window.__o4.overflow(), c: window.__o4.contrast('[data-view="planner"]') };
    })()`);
    const doneDates = planner.days.filter(d => d.done === 'true').map(d => d.date).sort();
    const expectedDoneDates = expectedWeek.filter(d => d.state === 'feito').map(d => d.date).sort();
    check('F4 Semana: selo Concluido nos dias com sessao registrada na semana corrente, sem alterar o plano fixo', planner.days.length === 7 && doneDates.join(',') === expectedDoneDates.join(',') && planner.days.filter(d => d.done === 'true').every(d => d.badges.some(t => /Concluído/.test(t))) && planner.days.filter(d => d.done !== 'true').every(d => !d.badges.some(t => /Concluído/.test(t))), JSON.stringify({ doneDates, expectedDoneDates, badges: planner.days.map(d => d.badges) }));
    const selOk = planner.sel.length === 3 && planner.sel[0].action === 'semana-anterior' && planner.sel[1].action === 'semana-atual' && planner.sel[2].action === 'semana-proxima' && planner.sel[1].current === 'true' && /Semana atual/.test(planner.range) && !planner.notice && planner.days.every(d => d.readonly === 'false');
    check('F5 Semana: seletor < Semana anterior | Atual | Proxima > presente, semana atual editavel com rotulo de periodo', selOk, JSON.stringify({ sel: planner.sel, range: planner.range }));
    // volta para a semana anterior
    await evalJs(ws, `document.querySelector('[data-view="planner"] [data-action="semana-anterior"]').click()`);
    await wait(250);
    const prev = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="planner"]');
      const days = [...root.querySelectorAll('[data-day-kind]')].map(b => ({ date: b.getAttribute('data-day-date'), done: b.getAttribute('data-day-done'), readonly: b.getAttribute('data-day-readonly'), text: b.innerText.replace(/\\s+/g, ' ').trim(), ariaDisabled: b.getAttribute('aria-disabled'), badges: [...b.querySelectorAll('[data-badge]')].map(x => x.innerText.trim()) }));
      return { days, range: root.querySelector('[data-week-range]')?.innerText.replace(/\\s+/g, ' ').trim() || '', notice: root.querySelector('[data-block="aviso-semana"]')?.innerText.replace(/\\s+/g, ' ').trim() || '', cut: root.querySelector('[data-action="semana-proxima"]')?.disabled === true };
    })()`);
    const prevTarget = prev.days.find(d => d.date === prevWedKey);
    const weekRangeText = `${dateAt(-1, 0).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace(/\.$/, '')} a ${dateAt(-1, 6).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace(/\.$/, '')}`;
    check('F5 Semana anterior: rotulo muda, aviso de somente leitura, dias com sessao passada mostram Concluido e o que foi feito', /Semana passada/.test(prev.range) && prev.range.includes(weekRangeText) && /Somente leitura/.test(prev.notice) && Boolean(prevTarget) && prevTarget.readonly === 'true' && prevTarget.done === 'true' && prevTarget.badges.some(t => /Concluído/.test(t)) && /sessão registrada/.test(prevTarget.text), JSON.stringify({ range: prev.range, notice: prev.notice, prevTarget, cut: prev.cut }));
    // clicar em dia passado nao abre editor
    const beforeDialogs = await evalJs(ws, `document.querySelectorAll('[role="dialog"][aria-label="Rotina do dia"]').length`);
    await evalJs(ws, `(() => { const b = document.querySelector('[data-view="planner"] [data-day-date="${prevWedKey}"]'); if (b) b.click(); return true; })()`);
    await wait(300);
    const afterDialogs = await evalJs(ws, `document.querySelectorAll('[role="dialog"][aria-label="Rotina do dia"]').length`);
    check('F5 Semana passada e somente leitura: tocar no dia nao abre o editor de rotina', beforeDialogs === 0 && afterDialogs === 0, `dialogs ${beforeDialogs} -> ${afterDialogs}`);
    // proxima semana
    await evalJs(ws, `document.querySelector('[data-view="planner"] [data-action="semana-atual"]').click()`);
    await wait(200);
    await evalJs(ws, `document.querySelector('[data-view="planner"] [data-action="semana-proxima"]').click()`);
    await wait(250);
    const next = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="planner"]');
      const days = [...root.querySelectorAll('[data-day-kind]')].map(b => ({ done: b.getAttribute('data-day-done'), readonly: b.getAttribute('data-day-readonly'), today: b.getAttribute('data-day-today') }));
      return { days, range: root.querySelector('[data-week-range]')?.innerText.replace(/\\s+/g, ' ').trim() || '', notice: root.querySelector('[data-block="aviso-semana"]')?.innerText.replace(/\\s+/g, ' ').trim() || '', nextDisabled: root.querySelector('[data-action="semana-proxima"]')?.disabled === true };
    })()`);
    check('F5 Proxima semana: previa somente leitura sem selo Concluido nem Hoje, botao Proxima limitado e aviso claro', /Próxima semana/.test(next.range) && /Prévia somente leitura/.test(next.notice) && next.days.every(d => d.readonly === 'true' && d.done === 'false' && d.today === 'false') && next.nextDisabled, JSON.stringify({ range: next.range, notice: next.notice, nextDisabled: next.nextDisabled, days: next.days }));
    await evalJs(ws, `document.querySelector('[data-view="planner"] [data-action="semana-atual"]').click()`);
    await wait(200);
    const backNow = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="planner"]'); return { current: root.querySelector('[data-action="semana-atual"]')?.getAttribute('aria-current'), notice: Boolean(root.querySelector('[data-block="aviso-semana"]')), today: [...root.querySelectorAll('[data-day-today="true"]')].length }; })()`);
    check('F5 Atual: volta para a semana corrente editavel com selo Hoje', backNow.current === 'true' && !backNow.notice && backNow.today === 1, JSON.stringify(backNow));
    check('F4/F5 Semana: 0 alvo <44, sem overflow e contraste >=4.5:1 na semana atual', planner.small.length === 0 && !planner.overflow && planner.c.fails.length === 0, JSON.stringify({ small: planner.small, c: planner.c }));

    // ===== F6: ExerciseHistorySheet religado no Historico e em Exercicios =====
    await openShortcut('history', '[data-view="history"]');
    await evalJs(ws, `(() => { const b = [...document.querySelectorAll('[data-view="history"] button')].find(x => /Ver s.ries e anota/.test(x.textContent || '')); if (b) b.click(); return Boolean(b); })()`);
    await wait(350);
    const histOpen = await evalJs(ws, `(() => { const b = document.querySelector('[data-view="history"] [data-action="abrir-historico-exercicio"]'); if (!b) return { found: false }; const label = b.getAttribute('aria-label') || ''; b.click(); return { found: true, label, h: Math.round(b.getBoundingClientRect().height) }; })()`);
    const histSheetOk = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'))`, 5000);
    await wait(450);
    const histSheet = await evalJs(ws, `(() => {
      const d = document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]');
      if (!d) return { error: 'no-sheet' };
      const ths = [...d.querySelectorAll('thead th')].map(th => th.innerText.trim());
      const rows = d.querySelectorAll('tbody tr').length;
      return { title: d.querySelector('#cf-sheet-title')?.innerText.trim() || '', subtitle: d.querySelector('header p')?.innerText.trim() || '', ths, rows, text: d.innerText.replace(/\\s+/g, ' ').slice(0, 500), small: window.__o4.smallTargets('[role="dialog"][aria-labelledby="cf-sheet-title"]'), c: window.__o4.contrast('[role="dialog"][aria-labelledby="cf-sheet-title"]'), overflow: window.__o4.overflow() };
    })()`);
    check('F6 Historico: tocar em exercicio abre ExerciseHistorySheet com tabela de 3 sessoes e deltas', histOpen.found && histSheetOk && /^Histórico de /.test(histSheet.title) && histSheet.ths.length === 4 && histSheet.rows >= 5 && /Comparar com anterior/.test(histSheet.text) && /Reps:\s*\d+\s*vs\s*\d+/.test(histSheet.text), JSON.stringify({ open: histOpen, sheet: histSheet }));
    check('F6 Historico: sheet com alvos >=44, sem overflow e contraste >=4.5:1', Boolean(histSheet) && !histSheet.error && histSheet.small.length === 0 && !histSheet.overflow && histSheet.c.fails.length === 0, JSON.stringify({ small: histSheet.small, c: histSheet.c }));
    await evalJs(ws, `(() => { const d = document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'); const b = d?.querySelector('button[aria-label="Fechar"]'); if (b) b.click(); return true; })()`);
    await wait(250);
    await openShortcut('exercises', '[data-view="exercises"]');
    const exCard = await evalJs(ws, `(() => { const b = [...document.querySelectorAll('[data-view="exercises"] li button')].find(x => x.innerText.includes(${JSON.stringify(EX_NAMES['ex-001'])})); if (!b) return { clicked: false }; b.click(); return { clicked: true }; })()`);
    const detailOpen = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label=${JSON.stringify(EX_NAMES['ex-001'])}]'))`, 5000);
    await wait(250);
    const histBtnEx = await evalJs(ws, `(() => { const b = document.querySelector('[data-view="exercises"] [data-action="ver-historico-exercicio"]'); if (!b) return { found: false }; const r = b.getBoundingClientRect(); b.click(); return { found: true, w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    const exSheetOk = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'))`, 5000);
    await wait(450);
    const exSheet = await evalJs(ws, `(() => { const d = document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'); if (!d) return { error: 'no-sheet' }; return { title: d.querySelector('#cf-sheet-title')?.innerText.trim() || '', ths: d.querySelectorAll('thead th').length, text: d.innerText.replace(/\\s+/g, ' ') }; })()`);
    check('F6 Exercicios: tocar no exercicio + Ver historico e comparacao abre o sheet com as sessoes do exercicio', exCard.clicked && detailOpen && histBtnEx.found && histBtnEx.h >= 44 && exSheetOk && /Remada Invertida na Barra/.test(exSheet.title) && exSheet.ths === 4 && /Repetir|Reps:|vs/.test(exSheet.text), JSON.stringify({ exCard, detailOpen, histBtnEx, sheet: exSheet.title, ths: exSheet.ths }));
    await evalJs(ws, `(() => { const d = document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'); const b = d?.querySelector('button[aria-label="Fechar"]'); if (b) b.click(); return true; })()`);
    await wait(200);

    // ===== Semeia IDB (medidas + recordes) para F7/F8 =====
    const seededIdb = await evalJs(ws, `new Promise(resolve => {
      const request = indexedDB.open('calisteflow_db_v2', 4);
      request.onupgradeneeded = () => {};
      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(['measurements', 'records'], 'readwrite');
        const ms = tx.objectStore('measurements'); const rs = tx.objectStore('records');
        const localKey = off => { const d = new Date(Date.now() - off * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const iso = off => { const d = new Date(Date.now() - off * 86400000); d.setHours(12, 0, 0, 0); return d.toISOString(); };
        const mkM = (id, off, weightKg, heightCm, waist) => ({ id, date: localKey(off), measuredAt: iso(off), weightKg, ...(heightCm ? { heightCm } : {}), circumferencesCm: { waist }, source: 'manual', createdAt: iso(off), updatedAt: iso(off), schemaVersion: 3 });
        ms.put(mkM('m1', 30, 82, 175, 88)); ms.put(mkM('m2', 15, 80.8, null, 86.5)); ms.put(mkM('m3', 0, 80, null, 85));
        const mkR = (id, exId, value, off) => ({ id, exerciseId: exId, exerciseName: ${JSON.stringify(EX_NAMES)}[exId] || exId, type: 'reps', value, unit: 'reps', achievedAt: iso(off), source: 'session', createdAt: iso(off), updatedAt: iso(off), schemaVersion: 3 });
        rs.put(mkR('rec-1', 'ex-001', 8, 40)); rs.put(mkR('rec-2', 'ex-001', 10, 20)); rs.put(mkR('rec-3', 'ex-001', 12, 2));
        rs.put(mkR('rec-4', 'ex-002', 10, 5)); rs.put(mkR('rec-5', 'ex-003', 15, 12));
        tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false);
      };
    })`);
    check('F7/F8 preparacao: medidas e recordes semeados no IDB', seededIdb === true, String(seededIdb));
    await openHome();
    const fisicoOpen = await navToFisico();
    await wait(350);

    // ===== F8: evolucao do recorde + historico completo por exercicio =====
    const phys = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="fisico"]');
      const rows = [...root.querySelectorAll('[data-block="recordes"] li[data-record-key]')];
      const first = rows[0] || null;
      const evo = first?.querySelector('[data-record-evolution]');
      const peso = root.querySelector('[data-delta="peso"]');
      const cintura = root.querySelector('[data-delta="cintura"]');
      const chart = root.querySelector('[data-block="grafico-semanal"]');
      const histBtn = first?.querySelector('[data-action="historico-recorde"]');
      const histBtnSize = histBtn ? { w: Math.round(histBtn.getBoundingClientRect().width), h: Math.round(histBtn.getBoundingClientRect().height) } : null;
      if (histBtn) histBtn.click();
      return {
        rowCount: rows.length, firstText: first?.innerText.replace(/\\s+/g, ' ').trim() || '', evoText: evo?.innerText.replace(/\\s+/g, ' ').trim() || '', evoArrow: Boolean(evo?.querySelector('svg')),
        pesoText: peso?.innerText.replace(/\\s+/g, ' ').trim() || '', pesoArrow: Boolean(peso?.querySelector('svg')), cinturaText: cintura?.innerText.replace(/\\s+/g, ' ').trim() || '',
        bars: chart ? [...chart.querySelectorAll('[data-week-bar]')].map(b => ({ value: Number(b.getAttribute('data-value')), current: b.getAttribute('data-current-week') })) : [],
        metricTreinos: chart?.querySelector('[data-metric="treinos"]')?.getAttribute('aria-pressed') || '',
        histBtnSize,
        smallRecordes: window.__o4.smallTargets('[data-block="recordes"]'), smallComp: window.__o4.smallTargets('[data-block="composicao"]'), smallChart: window.__o4.smallTargets('[data-block="grafico-semanal"]'),
        cRecordes: window.__o4.contrast('[data-block="recordes"]'), cComp: window.__o4.contrast('[data-block="composicao"]'), cChart: window.__o4.contrast('[data-block="grafico-semanal"]'),
        overflow: window.__o4.overflow(), viewText: root.innerText.replace(/\\s+/g, ' ').slice(0, 260),
      };
    })()`);
    await wait(250);
    const recHist = await evalJs(ws, `(() => {
      const root = document.querySelector('[data-view="fisico"]');
      const first = root.querySelector('[data-block="recordes"] li[data-record-key]');
      const btn = first?.querySelector('[data-action="historico-recorde"]');
      const list = root.querySelector('[data-record-history]');
      return { expanded: btn?.getAttribute('aria-expanded') || '', rows: list ? [...list.querySelectorAll('li')].map(li => li.innerText.replace(/\\s+/g, ' ').trim()) : [] };
    })()`);
    check('F8 Recordes: evolucao anterior 10 -> atual 12 (+2 reps) com seta no primeiro recorde', fisicoOpen && phys.rowCount === 3 && /Remada Invertida na Barra/.test(phys.firstText) && /anterior 10/.test(phys.evoText) && /atual 12/.test(phys.evoText) && /\(\+2 reps\)/.test(phys.evoText) && phys.evoArrow, JSON.stringify({ fisicoOpen, rowCount: phys.rowCount, evo: phys.evoText, arrow: phys.evoArrow }));
    check('F8 Recordes: Ver historico lista o historico completo do exercicio (12, 10, 8) com deltas e datas', recHist.expanded === 'true' && recHist.rows.length === 3 && /12 reps/.test(recHist.rows[0]) && /10 reps/.test(recHist.rows[1]) && /8 reps/.test(recHist.rows[2]) && /início/.test(recHist.rows[2]) && /\+2/.test(recHist.rows[0]) && phys.histBtnSize && phys.histBtnSize.h >= 44 && phys.histBtnSize.w >= 44, JSON.stringify({ expanded: recHist.expanded, rows: recHist.rows, btn: phys.histBtnSize }));
    check('F7 Composicao: deltas com seta (-2 kg em 30d e -3 cm em 30d) calculados das medidas reais', /-2 kg em 30d/.test(phys.pesoText) && phys.pesoArrow && /-3 cm em 30d/.test(phys.cinturaText), JSON.stringify({ peso: phys.pesoText, pesoArrow: phys.pesoArrow, cintura: phys.cinturaText }));
    check('F7 Grafico semanal: 8 barras de frequencia com a semana atual igual ao historico real', phys.bars.length === 8 && phys.metricTreinos === 'true' && phys.bars.some(b => b.current === 'true' && b.value === expectedWeekSessions), JSON.stringify({ bars: phys.bars, expectedWeekSessions }));
    const volume = await evalJs(ws, `(() => { const btn = document.querySelector('[data-block="grafico-semanal"] [data-metric="volume"]'); if (!btn) return null; btn.click(); return true; })()`);
    await wait(250);
    const vol = await evalJs(ws, `(() => { const block = document.querySelector('[data-block="grafico-semanal"]'); const bars = [...block.querySelectorAll('[data-week-bar]')].map(b => ({ value: Number(b.getAttribute('data-value')), current: b.getAttribute('data-current-week') })); return { bars, text: block.innerText.replace(/\\s+/g, ' ').slice(0, 240), pressed: block.querySelector('[data-metric="volume"]')?.getAttribute('aria-pressed'), c: window.__o4.contrast('[data-block="grafico-semanal"]') }; })()`);
    check('F7 Grafico semanal: alternar para Volume (reps) mostra a soma real de repeticoes da semana atual', Boolean(volume) && vol.pressed === 'true' && vol.bars.some(b => b.current === 'true' && b.value === expectedCurrentWeekReps) && /repetições registradas/.test(vol.text) && vol.c.fails.length === 0, JSON.stringify({ expectedCurrentWeekReps, vol: { bars: vol.bars, text: vol.text, pressed: vol.pressed } }));
    check('F7/F8 Meu fisico: 0 alvo <44 nos blocos novos, sem overflow e contraste >=4.5:1 em Recordes/Composicao/Grafico', phys.smallRecordes.length === 0 && phys.smallComp.length === 0 && phys.smallChart.length === 0 && !phys.overflow && phys.cRecordes.fails.length === 0 && phys.cComp.fails.length === 0 && phys.cChart.fails.length === 0, JSON.stringify({ small: [phys.smallRecordes, phys.smallComp, phys.smallChart], c: [phys.cRecordes, phys.cComp, phys.cChart], overflow: phys.overflow }));

    // ===== F3: revisar/corrigir serie concluida no WorkoutPlayer + regressao das 2 series =====
    await openShortcut('routines', '[data-view="routines"]');
    const startedF3 = await evalJs(ws, `(() => { const art = [...document.querySelectorAll('[data-view="routines"] article')].find(a => a.innerText.includes('Revisao F3')); if (!art) return false; const b = [...art.querySelectorAll('button')].find(x => /^Treinar$/.test(x.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    const f3Open = startedF3 && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
    await wait(450);
    const f3Initial = await evalJs(ws, `(() => { const root = document.querySelector('[data-player-root="workout"]'); const p1 = root?.querySelector('[data-set-pill="1"]'); const p2 = root?.querySelector('[data-set-pill="2"]'); return { p1state: p1?.getAttribute('data-set-state') || '', p1role: p1?.getAttribute('role') || '', p2state: p2?.getAttribute('data-set-state') || '', summary: root?.querySelector('[data-block="series-feitas"]')?.innerText.replace(/\\s+/g, ' ').trim() || '' }; })()`);
    const clickCta = () => evalJs(ws, `(() => { const b = [...document.querySelectorAll('footer button')].find(x => /^CONCLUIR SÉRIE/i.test(x.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    const firstClicked = await clickCta();
    const restShown = firstClicked && await waitFor(ws, `[...document.querySelectorAll('button')].some(b => /^Pular$/i.test((b.innerText || '').trim()))`, 5000);
    if (restShown) await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => /^Pular$/i.test((x.innerText || '').trim())); if (b) b.click(); return true; })()`);
    const secondReady = restShown && await waitFor(ws, `Boolean([...document.querySelectorAll('footer button')].find(x => /^CONCLUIR SÉRIE/i.test(x.textContent.trim())))`, 5000);
    await wait(300);
    const f3Ready = await evalJs(ws, `(() => { const root = document.querySelector('[data-player-root="workout"]'); const p1 = root?.querySelector('[data-set-pill="1"]'); return { p1state: p1?.getAttribute('data-set-state') || '', p1role: p1?.getAttribute('role') || '', p1label: p1?.getAttribute('aria-label') || '', p1h: Math.round(p1?.getBoundingClientRect().height || 0), p1w: Math.round(p1?.getBoundingClientRect().width || 0), summary: root?.querySelector('[data-block="series-feitas"]')?.innerText.replace(/\\s+/g, ' ').trim() || '', editor: Boolean(root?.querySelector('[data-block="editar-serie"]')) }; })()`);
    check('F3 Player: serie concluida vira controle acessivel (role=button, >=44 px) e mini-resumo mostra S1 8 reps', f3Open && f3Initial.p1state === 'atual' && f3Initial.p2state === 'pendente' && /Nenhuma série concluída ainda/.test(f3Initial.summary) && secondReady && f3Ready.p1state === 'concluida' && f3Ready.p1role === 'button' && f3Ready.p1h >= 44 && f3Ready.p1w >= 44 && /S1 8 reps/.test(f3Ready.summary) && !f3Ready.editor, JSON.stringify({ initial: f3Initial, ready: f3Ready }));
    await evalJs(ws, `(() => { const p = document.querySelector('[data-player-root="workout"] [data-set-pill="1"]'); if (p) p.click(); return true; })()`);
    const editorOpen = await waitFor(ws, `Boolean(document.querySelector('[data-block="editar-serie"]'))`, 3000);
    await wait(200);
    const editorInfo = await evalJs(ws, `(() => { const e = document.querySelector('[data-block="editar-serie"]'); if (!e) return { error: 'no-editor' }; const input = e.querySelector('input'); const r = e.getBoundingClientRect(); return { value: input?.value || '', label: input?.getAttribute('aria-label') || '', inputH: Math.round(input?.getBoundingClientRect().height || 0), btnApprove: Boolean(e.querySelector('[data-action="salvar-correcao"]')), small: window.__o4.smallTargets('[data-block="editar-serie"]'), c: window.__o4.contrast('[data-block="editar-serie"]'), overflow: window.__o4.overflow(), text: e.innerText.replace(/\\s+/g, ' ').slice(0, 160) }; })()`);
    check('F3 Player: tocar na pilula concluida abre editor com valor real (8), alvos >=44, contraste >=4.5:1 e sem overflow', editorOpen && editorInfo.value === '8' && /repetições/.test(editorInfo.label) && editorInfo.inputH >= 44 && editorInfo.btnApprove && editorInfo.small.length === 0 && editorInfo.c.fails.length === 0 && !editorInfo.overflow, JSON.stringify(editorInfo));
    await evalJs(ws, `(() => { const input = document.querySelector('[data-block="editar-serie"] input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(input, '11'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await wait(120);
    await evalJs(ws, `(() => { const b = document.querySelector('[data-block="editar-serie"] [data-action="salvar-correcao"]'); if (b) b.click(); return true; })()`);
    await wait(300);
    const f3Edited = await evalJs(ws, `(() => { const root = document.querySelector('[data-player-root="workout"]'); const p1 = root?.querySelector('[data-set-pill="1"]'); return { aria: p1?.getAttribute('aria-label') || '', summary: root?.querySelector('[data-block="series-feitas"]')?.innerText.replace(/\\s+/g, ' ').trim() || '', editor: Boolean(root?.querySelector('[data-block="editar-serie"]')) }; })()`);
    check('F3 Player: salvar correcao atualiza a pilula e o mini-resumo para 11 reps', !f3Edited.editor && /11 reps/.test(f3Edited.aria) && /S1 11 reps/.test(f3Edited.summary), JSON.stringify(f3Edited));
    const secondClicked = await clickCta();
    const summaryF3 = secondClicked && await waitFor(ws, `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(250);
    await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Salvar no Histórico')); if (b) b.click(); return true; })()`);
    await wait(500);
    const f3Saved = await evalJs(ws, `(() => { const hist = JSON.parse(localStorage.getItem('calistheflow_history_v1') || '[]'); const s = hist.find(x => x.routineId === 'r-f3'); if (!s) return null; const sets = s.exercises[0].sets.map(st => ({ completed: st.completed, reps: st.completedReps, sec: st.completedSeconds })); return { id: s.id, totalSetsCompleted: s.totalSetsCompleted, totalRepsCompleted: s.totalRepsCompleted, sets }; })()`);
    check('F3 + regressao 2 series: concluir a 2a serie pelo CTA salva as 2 series, com a correcao de 11 reps preservada (11+8=19)', summaryF3 && Boolean(f3Saved) && f3Saved.totalSetsCompleted === 2 && f3Saved.totalRepsCompleted === 19 && f3Saved.sets.length === 2 && f3Saved.sets.every(s => s.completed) && f3Saved.sets[0].reps === 11 && f3Saved.sets[0].sec === undefined && f3Saved.sets[1].reps === 8, JSON.stringify(f3Saved));

    // ===== F3 isometrico: corrigir segundos registrados pela pilula concluida =====
    await openShortcut('routines', '[data-view="routines"]');
    const startedIso = await evalJs(ws, `(() => { const art = [...document.querySelectorAll('[data-view="routines"] article')].find(a => a.innerText.includes('Isometria F3')); if (!art) return false; const b = [...art.querySelectorAll('button')].find(x => /^Treinar$/.test(x.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
    const isoOpen = startedIso && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
    await wait(450);
    const isoFirst = isoOpen && await clickCta();
    const isoRest = isoFirst && await waitFor(ws, `[...document.querySelectorAll('button')].some(b => /^Pular$/i.test((b.innerText || '').trim()))`, 5000);
    if (isoRest) await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => /^Pular$/i.test((x.innerText || '').trim())); if (b) b.click(); return true; })()`);
    const isoSecond = isoRest && await waitFor(ws, `Boolean(document.querySelector('[data-set-pill="1"][data-set-state="concluida"]'))`, 5000);
    await wait(250);
    const isoPillText = await evalJs(ws, `document.querySelector('[data-set-pill="1"]')?.getAttribute('aria-label') || ''`);
    await evalJs(ws, `(() => { const p = document.querySelector('[data-set-pill="1"]'); if (p) p.click(); return true; })()`);
    const isoEditorOpen = await waitFor(ws, `Boolean(document.querySelector('[data-block="editar-serie"]'))`, 3000);
    await wait(150);
    const isoEditor = await evalJs(ws, `(() => { const e = document.querySelector('[data-block="editar-serie"]'); if (!e) return {}; const input = e.querySelector('input'); return { value: input?.value || '', label: input?.getAttribute('aria-label') || '' }; })()`);
    await evalJs(ws, `(() => { const input = document.querySelector('[data-block="editar-serie"] input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(input, '25'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await wait(120);
    await evalJs(ws, `(() => { const b = document.querySelector('[data-block="editar-serie"] [data-action="salvar-correcao"]'); if (b) b.click(); return true; })()`);
    await wait(250);
    const isoAfter = await evalJs(ws, `(() => { const root = document.querySelector('[data-player-root="workout"]'); return { aria: root?.querySelector('[data-set-pill="1"]')?.getAttribute('aria-label') || '', summary: root?.querySelector('[data-block="series-feitas"]')?.innerText.replace(/\\s+/g, ' ').trim() || '' }; })()`);
    const isoDoneClick = await clickCta();
    const isoSummary = isoDoneClick && await waitFor(ws, `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(250);
    await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Salvar no Histórico')); if (b) b.click(); return true; })()`);
    await wait(450);
    const isoSaved = await evalJs(ws, `(() => { const hist = JSON.parse(localStorage.getItem('calistheflow_history_v1') || '[]'); const s = hist.find(x => x.routineId === 'r-iso'); if (!s) return null; return { totalSetsCompleted: s.totalSetsCompleted, totalIsometricSeconds: s.totalIsometricSeconds, sets: s.exercises[0].sets.map(st => ({ sec: st.completedSeconds, reps: st.completedReps })) }; })()`);
    check('F3 isometrico: pilula concluida mostra 18 s, editor corrige para 25 s e o resumo/historico salva 2 series com 25+18=43 s', isoOpen && isoSecond && /18 s/.test(isoPillText) && isoEditorOpen && isoEditor.value === '18' && /segundos/.test(isoEditor.label || '') && /25 s/.test(isoAfter.aria) && /S1 25 s/.test(isoAfter.summary) && isoSummary && Boolean(isoSaved) && isoSaved.totalSetsCompleted === 2 && isoSaved.totalIsometricSeconds === 43 && isoSaved.sets.length === 2 && isoSaved.sets[0].sec === 25 && isoSaved.sets[1].sec === 18, JSON.stringify({ pill: isoPillText, editor: isoEditor, after: isoAfter, saved: isoSaved }));

    // ===== B1/B2/B3 (reauditoria): PR real no IDB, correcao refletida no PR, vazio honesto =====
    const startRevisaoF3 = async () => {
      await openShortcut('routines', '[data-view="routines"]');
      const started = await evalJs(ws, `(() => { const art = [...document.querySelectorAll('[data-view="routines"] article')].find(a => a.innerText.includes('Revisao F3')); if (!art) return false; const b = [...art.querySelectorAll('button')].find(x => /^Treinar$/.test(x.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
      const open = started && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
      await wait(450);
      return open;
    };
    const skipRest = async () => {
      const shown = await waitFor(ws, `[...document.querySelectorAll('button')].some(b => /^Pular$/i.test((b.innerText || '').trim()))`, 5000);
      if (shown) await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => /^Pular$/i.test((x.innerText || '').trim())); if (b) b.click(); return true; })()`);
      return shown;
    };
    const saveSummary = async () => {
      const shown = await waitFor(ws, `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Salvar no Histórico'))`, 8000);
      await wait(250);
      if (shown) await evalJs(ws, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Salvar no Histórico')); if (b) b.click(); return true; })()`);
      await wait(650);
      return shown;
    };
    const readIdbRecords = () => evalJs(ws, `new Promise(resolve => { const req = indexedDB.open('calisteflow_db_v2', 4); req.onerror = () => resolve([]); req.onsuccess = () => { const db = req.result; const tx = db.transaction('records', 'readonly'); const rq = tx.objectStore('records').getAll(); rq.onsuccess = () => resolve(rq.result || []); rq.onerror = () => resolve([]); }; })`);

    // Base limpa para B1/B2: sem records no IDB e PR local apenas legado (so em localStorage).
    await evalJs(ws, `new Promise(resolve => { const req = indexedDB.open('calisteflow_db_v2', 4); req.onerror = () => resolve(false); req.onsuccess = () => { const db = req.result; const tx = db.transaction('records', 'readwrite'); tx.objectStore('records').clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }; })`);
    await evalJs(ws, `(() => { const legacy = { 'ex-002': { exerciseId: 'ex-002', exerciseName: 'Flexão Inclinada', type: 'reps', value: 9, achievedAt: new Date(Date.now() - 10 * 86400000).toISOString(), sessionId: 'legacy-s1' } }; localStorage.setItem('calistheflow_prs_v1', JSON.stringify(legacy)); return true; })()`);
    await openHome();
    await wait(700);
    const legacySynced = await readIdbRecords();
    check('B1 compat: PR que so existia em localStorage (Onda 4) e migrado para a loja records do IDB sem perder dado', Array.isArray(legacySynced) && legacySynced.some(r => r.exerciseId === 'ex-002' && r.type === 'reps' && r.value === 9) && legacySynced.length === 1, JSON.stringify(legacySynced));

    // B1: rotina real 2x8 (ex-001) concluida pelo CTA -> PR 8 gravado tambem no IDB.
    const b1Open = await startRevisaoF3();
    const b1First = b1Open && await clickCta();
    const b1Rest = b1First && await skipRest();
    const b1SecondReady = b1Rest && await waitFor(ws, `Boolean([...document.querySelectorAll('footer button')].find(x => /^CONCLUIR SÉRIE/i.test(x.textContent.trim())))`, 5000);
    await wait(250);
    const b1Second = b1SecondReady && await clickCta();
    const b1SummaryShown = b1Second && await saveSummary();
    const b1AfterSave = await evalJs(ws, `(() => { const prs = JSON.parse(localStorage.getItem('calistheflow_prs_v1') || '{}'); const hist = JSON.parse(localStorage.getItem('calistheflow_history_v1') || '[]'); const s = hist.find(x => x.routineId === 'r-f3'); return { pr: prs['ex-001'] || null, sessionId: s?.id || null, sets: s?.exercises?.[0]?.sets?.length || 0, reps: s?.totalRepsCompleted || 0 }; })()`);
    const b1Records = await readIdbRecords();
    const b1Entry = Array.isArray(b1Records) ? b1Records.find(r => r.exerciseId === 'ex-001' && r.type === 'reps') : null;
    check('B1: rotina real 2x8 grava o PR 8 na loja records do IDB (mesma sessao do historico), alem do localStorage', b1SummaryShown && b1AfterSave.pr && b1AfterSave.pr.value === 8 && b1AfterSave.sets === 2 && b1AfterSave.reps === 16 && Boolean(b1Entry) && b1Entry.value === 8 && b1Entry.unit === 'reps' && b1Entry.sessionId === b1AfterSave.sessionId && b1Entry.id.includes(b1AfterSave.sessionId), JSON.stringify({ pr: b1AfterSave, entry: b1Entry }));

    // Reload real: Meu fisico > Recordes mostra o PR novo e o legado migrado.
    await send(ws, 'Page.reload');
    await wait(900);
    const b1Reloaded = await waitFor(ws, `document.readyState === 'complete' && Boolean(document.querySelector('nav')) && !document.querySelector('[data-player-root]')`, 25000);
    await wait(700);
    const b1Fisico = await navToFisico();
    await wait(500);
    const b1Recordes = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="fisico"] [data-block="recordes"]'); if (!root) return { error: 'no-recordes' }; return { text: root.innerText.replace(/\\s+/g, ' ').trim(), empty: Boolean(root.querySelector('[data-empty="recordes"]')), rows: [...root.querySelectorAll('li[data-record-key]')].map(li => li.innerText.replace(/\\s+/g, ' ').trim()) }; })()`);
    check('B1 reload: Meu fisico > Recordes exibe o PR novo (Remada Invertida 8 reps) e o PR legado migrado (Flexão Inclinada 9 reps)', b1Reloaded && b1Fisico && !b1Recordes.empty && /Remada Invertida na Barra/.test(b1Recordes.text) && /8\s*reps/.test(b1Recordes.text) && /Flexão Inclinada/.test(b1Recordes.text) && /9\s*reps/.test(b1Recordes.text), JSON.stringify(b1Recordes));

    // B2: corrigir a serie 1 de 8 para 11 pela pilula -> PR vira 11 (local + IDB) e nasce do registro corrigido.
    const b2Open = await startRevisaoF3();
    const b2First = b2Open && await clickCta();
    const b2Rest = b2First && await skipRest();
    const b2SecondReady = b2Rest && await waitFor(ws, `Boolean(document.querySelector('[data-set-pill="1"][data-set-state="concluida"]'))`, 5000);
    await wait(250);
    await evalJs(ws, `(() => { const p = document.querySelector('[data-player-root="workout"] [data-set-pill="1"]'); if (p) p.click(); return true; })()`);
    const b2EditorOpen = await waitFor(ws, `Boolean(document.querySelector('[data-block="editar-serie"]'))`, 3000);
    await wait(150);
    await evalJs(ws, `(() => { const input = document.querySelector('[data-block="editar-serie"] input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(input, '11'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await wait(120);
    await evalJs(ws, `(() => { const b = document.querySelector('[data-block="editar-serie"] [data-action="salvar-correcao"]'); if (b) b.click(); return true; })()`);
    await wait(500);
    const b2Mid = await evalJs(ws, `(() => { const prs = JSON.parse(localStorage.getItem('calistheflow_prs_v1') || '{}'); const root = document.querySelector('[data-player-root="workout"]'); return { pr: prs['ex-001'] || null, pill: root?.querySelector('[data-set-pill="1"]')?.getAttribute('aria-label') || '', summary: root?.querySelector('[data-block="series-feitas"]')?.innerText.replace(/\\s+/g, ' ').trim() || '' }; })()`);
    const b2MidRecords = await readIdbRecords();
    const b2MidEntries = Array.isArray(b2MidRecords) ? b2MidRecords.filter(r => r.exerciseId === 'ex-001' && r.type === 'reps').sort((a, b) => b.value - a.value) : [];
    check('B2: corrigir a serie 1 de 8 para 11 atualiza o PR (localStorage e IDB) para 11 antes mesmo de finalizar', b2SecondReady && b2EditorOpen && Boolean(b2Mid.pr) && b2Mid.pr.value === 11 && b2Mid.pr.previousValue === 8 && b2MidEntries.length === 2 && b2MidEntries[0].value === 11 && /11 reps/.test(b2Mid.pill) && /S1 11 reps/.test(b2Mid.summary), JSON.stringify({ mid: b2Mid, entries: b2MidEntries.map(e => ({ value: e.value, sessionId: e.sessionId })) }));

    const b2Second = await clickCta();
    const b2Summary = b2Second && await waitFor(ws, `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(250);
    const b2SummaryText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g, ' ').slice(0, 1200)`);
    const b2Saved = b2Summary && await saveSummary();
    const b2History = await evalJs(ws, `(() => { const hist = JSON.parse(localStorage.getItem('calistheflow_history_v1') || '[]'); const s = hist.find(x => x.routineId === 'r-f3'); if (!s) return null; return { totalSetsCompleted: s.totalSetsCompleted, totalRepsCompleted: s.totalRepsCompleted, newPRs: (s.newPRs || []).map(p => p.value), firstReps: s.exercises?.[0]?.sets?.[0]?.completedReps }; })()`);
    check('B2: resumo e historico guardam 11+8=19 reps e o newPR da sessao e 11', b2Saved && Boolean(b2History) && b2History.totalSetsCompleted === 2 && b2History.totalRepsCompleted === 19 && b2History.firstReps === 11 && b2History.newPRs.length === 1 && b2History.newPRs[0] === 11 && /11 reps/.test(b2SummaryText), JSON.stringify({ history: b2History, summary: b2SummaryText.slice(0, 260) }));

    await send(ws, 'Page.reload');
    await wait(900);
    const b2Reloaded = await waitFor(ws, `document.readyState === 'complete' && Boolean(document.querySelector('nav')) && !document.querySelector('[data-player-root]')`, 25000);
    await wait(700);
    const b2Fisico = await navToFisico();
    await wait(500);
    const b2Recordes = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="fisico"] [data-block="recordes"]'); if (!root) return { error: 'no-recordes' }; const row = root.querySelector('li[data-record-key="ex-001:reps"]'); return { rowText: row?.innerText.replace(/\\s+/g, ' ').trim() || '', evoText: row?.querySelector('[data-record-evolution]')?.innerText.replace(/\\s+/g, ' ').trim() || '', text: root.innerText.replace(/\\s+/g, ' ').trim() }; })()`);
    check('B2 reload: Meu fisico > Recordes mostra a evolucao do PR corrigido (anterior 8 -> atual 11, +3 reps)', b2Reloaded && b2Fisico && /Remada Invertida na Barra/.test(b2Recordes.rowText) && /anterior 8/.test(b2Recordes.evoText) && /atual 11/.test(b2Recordes.evoText) && /\(\+3 reps\)/.test(b2Recordes.evoText) && /11\s*reps/.test(b2Recordes.rowText), JSON.stringify(b2Recordes));

    // B3: ExerciseHistorySheet com 0 sessoes tem UMA frase honesta + icone 24 px + acao.
    await openShortcut('exercises', '[data-view="exercises"]');
    const b3Card = await evalJs(ws, `(() => { const b = [...document.querySelectorAll('[data-view="exercises"] li button')].find(x => x.innerText.includes(${JSON.stringify(EX_NAMES['ex-003'])})); if (!b) return false; b.click(); return true; })()`);
    const b3Detail = b3Card && await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label=${JSON.stringify(EX_NAMES['ex-003'])}]'))`, 5000);
    await wait(250);
    const b3Btn = await evalJs(ws, `(() => { const b = document.querySelector('[data-view="exercises"] [data-action="ver-historico-exercicio"]'); if (!b) return false; b.click(); return true; })()`);
    const b3SheetOpen = b3Btn && await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"] [data-empty="historico-exercicio"]'))`, 5000);
    await wait(300);
    const b3 = await evalJs(ws, `(() => {
      const d = document.querySelector('[role="dialog"][aria-labelledby="cf-sheet-title"]'); if (!d) return { error: 'no-sheet' };
      const empty = d.querySelector('[data-empty="historico-exercicio"]'); if (!empty) return { error: 'no-empty' };
      const svg = empty.querySelector('svg'); const sr = svg?.getBoundingClientRect();
      const ps = [...empty.querySelectorAll('p')].map(p => p.innerText.replace(/\\s+/g, ' ').trim());
      const btn = empty.querySelector('button'); const br = btn?.getBoundingClientRect();
      return { title: d.querySelector('#cf-sheet-title')?.innerText.trim() || '', subtitle: d.querySelector('header p')?.innerText.trim() || '', icon: sr ? [Math.round(sr.width), Math.round(sr.height)] : null, iconColor: svg ? getComputedStyle(svg).color : '', ps, text: d.innerText.replace(/\\s+/g, ' ').trim(), btnText: btn?.innerText.trim() || '', btnH: br ? Math.round(br.height) : 0, small: window.__o4.smallTargets('[role="dialog"][aria-labelledby="cf-sheet-title"]'), c: window.__o4.contrast('[role="dialog"][aria-labelledby="cf-sheet-title"]'), overflow: window.__o4.overflow() };
    })()`);
    check('B3: exercicio com 0 sessoes mostra vazio honesto (icone 24 px --cf-muted, 1 frase coerente, botao >=44) sem a frase contraditoria', b3Detail && b3SheetOpen && Boolean(b3.title) && /^Histórico de /.test(b3.title) && /^0 sessões no período$/.test(b3.subtitle) && b3.icon && b3.icon[0] === 24 && b3.icon[1] === 24 && b3.iconColor === 'rgb(163, 163, 163)' && b3.ps.length === 1 && /Nenhuma sessão registrada ainda\./.test(b3.ps[0]) && !/Só uma sessão registrada/.test(b3.text) && /^Voltar$/.test(b3.btnText) && b3.btnH >= 44 && b3.small.length === 0 && b3.c.fails.length === 0 && !b3.overflow, JSON.stringify(b3));
    await evalJs(ws, `(() => { const b = document.querySelector('[data-empty="historico-exercicio"] button'); if (b) b.click(); return true; })()`);
    await wait(200);

    // ===== Reauditoria: base anterior corrompida nao contamina PR nem derruba Recordes =====
    const corruptCases = [
      { label: '"9" (texto numerico)', literal: JSON.stringify('9') },
      { label: 'null', literal: 'null' },
      { label: 'undefined', literal: 'undefined' },
      { label: '"abc" (texto)', literal: JSON.stringify('abc') },
      { label: 'Infinity', literal: 'Infinity' },
      { label: '-Infinity', literal: '-Infinity' },
      { label: 'NaN', literal: 'NaN' },
      { label: '0', literal: '0' },
      { label: '-5', literal: '-5' },
    ];
    for (const corrupt of corruptCases) {
      await evalJs(ws, `new Promise(resolve => { const req = indexedDB.open('calisteflow_db_v2', 4); req.onerror = () => resolve(false); req.onsuccess = () => { const db = req.result; const tx = db.transaction('records', 'readwrite'); tx.objectStore('records').clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }; })`);
      await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_prs_v1'); return true; })()`);
      await openShortcut('routines', '[data-view="routines"]');
      // Injecao feita apos o boot e sem reload: o recalculo le a base corrompida diretamente.
      const seededCorrupt = await evalJs(ws, `new Promise(resolve => { const req = indexedDB.open('calisteflow_db_v2', 4); req.onerror = () => resolve(false); req.onsuccess = () => { const db = req.result; const tx = db.transaction('records', 'readwrite'); const store = tx.objectStore('records'); const iso = new Date(Date.now() - 3 * 86400000).toISOString(); store.put({ id: 'corrupt-ex001', exerciseId: 'ex-001', exerciseName: 'Remada Invertida na Barra', type: 'reps', value: ${corrupt.literal}, unit: 'reps', achievedAt: iso, sessionId: 'corrupt-prior', source: 'session', createdAt: iso, updatedAt: iso, schemaVersion: 3 }); store.put({ id: 'valid-ex002', exerciseId: 'ex-002', exerciseName: 'Flexão Inclinada', type: 'reps', value: 9, unit: 'reps', achievedAt: iso, sessionId: 'legacy-valid', source: 'session', createdAt: iso, updatedAt: iso, schemaVersion: 3 }); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }; })`);
      const cStarted = await evalJs(ws, `(() => { const art = [...document.querySelectorAll('[data-view="routines"] article')].find(a => a.innerText.includes('Revisao F3')); if (!art) return false; const b = [...art.querySelectorAll('button')].find(x => /^Treinar$/.test(x.textContent.trim())); if (!b) return false; b.click(); return true; })()`);
      const cOpen = cStarted && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]'))`, 10000);
      await wait(400);
      const cFirst = cOpen && await clickCta();
      const cRest = cFirst && await skipRest();
      const cReady = cRest && await waitFor(ws, `Boolean(document.querySelector('[data-set-pill="1"][data-set-state="concluida"]'))`, 5000);
      await wait(200);
      await evalJs(ws, `(() => { const p = document.querySelector('[data-player-root="workout"] [data-set-pill="1"]'); if (p) p.click(); return true; })()`);
      const cEditor = await waitFor(ws, `Boolean(document.querySelector('[data-block="editar-serie"]'))`, 3000);
      await wait(120);
      await evalJs(ws, `(() => { const input = document.querySelector('[data-block="editar-serie"] input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(input, '11'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      await wait(100);
      await evalJs(ws, `(() => { const b = document.querySelector('[data-block="editar-serie"] [data-action="salvar-correcao"]'); if (b) b.click(); return true; })()`);
      await wait(450);
      const cMid = await evalJs(ws, `(() => { const prs = JSON.parse(localStorage.getItem('calistheflow_prs_v1') || '{}'); const p = prs['ex-001'] || null; return { value: p?.value, previousValue: p?.previousValue, hasPrev: Boolean(p && Object.prototype.hasOwnProperty.call(p, 'previousValue') && p.previousValue !== undefined), pill: document.querySelector('[data-player-root="workout"] [data-set-pill="1"]')?.getAttribute('aria-label') || '' }; })()`);
      const cSecond = await clickCta();
      const cSummary = cSecond && await saveSummary();
      await send(ws, 'Page.reload');
      await wait(900);
      const cReloaded = await waitFor(ws, `document.readyState === 'complete' && Boolean(document.querySelector('nav')) && !document.querySelector('[data-player-root]')`, 25000);
      await wait(700);
      const cFisico = await navToFisico();
      await wait(450);
      const cUi = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="fisico"] [data-block="recordes"]'); const text = root ? root.innerText.replace(/\\s+/g, ' ').trim() : ''; const row = root?.querySelector('li[data-record-key="ex-001:reps"]'); const ex002 = root?.querySelector('li[data-record-key="ex-002:reps"]'); const bodyText = document.body.innerText.replace(/\\s+/g, ' '); return { text, rowText: row?.innerText.replace(/\\s+/g, ' ').trim() || '', ex002Text: ex002?.innerText.replace(/\\s+/g, ' ').trim() || '', boundary: /Algo falhou ao abrir o app/.test(bodyText) }; })()`);
      const cIdb = await readIdbRecords();
      const cValidAfter = Array.isArray(cIdb) ? cIdb.filter(r => r && r.exerciseId === 'ex-001' && r.type === 'reps') : [];
      const cEx002 = Array.isArray(cIdb) ? cIdb.find(r => r && r.exerciseId === 'ex-002' && r.type === 'reps') : null;
      const cCorruptGone = Array.isArray(cIdb) ? !cIdb.some(r => r && r.id === 'corrupt-ex001') : false;
      const cPrevOk = cMid.hasPrev === false || (typeof cMid.previousValue === 'number' && Number.isFinite(cMid.previousValue) && cMid.previousValue > 0);
      const cOk = seededCorrupt && cOpen && cReady && cEditor && cSummary && cReloaded && cFisico && cMid.value === 11 && cPrevOk && cValidAfter.length === 1 && cValidAfter[0].value === 11 && cValidAfter[0].unit === 'reps' && cEx002 && cEx002.value === 9 && cCorruptGone && !cUi.boundary && /Remada Invertida na Barra/.test(cUi.rowText) && /11\s*reps/.test(cUi.rowText) && /Flexão Inclinada/.test(cUi.ex002Text) && /9\s*reps/.test(cUi.ex002Text) && !/Infinity|NaN|undefined|null|"9"|"abc"/.test(cUi.text) && !/anterior\s+(-\d|0\b)/.test(cUi.text);
      check(`Corrupcao base anterior ${corrupt.label}: correcao 8->11 gera PR finito 11, saneia o invalido no boot, preserva o valido e Recordes abre sem erro`, cOk, JSON.stringify({ mid: cMid, validAfter: cValidAfter.map(e => ({ id: e.id, value: e.value })), ex002: cEx002 && cEx002.value, corruptGone: cCorruptGone, ui: { rowText: cUi.rowText, ex002Text: cUi.ex002Text, boundary: cUi.boundary, text: cUi.text.slice(0, 220) } }));
    }

    // ===== 3 temas: contraste, overflow e alvos nas superficies novas =====
    for (const theme of ['dark', 'light', 'high-contrast']) {
      await setSettings({ theme, largeText: false });
      await openHome();
      const h = await evalJs(ws, `({ c1: window.__o4.contrast('[data-block="semana-atual"]'), c2: window.__o4.contrast('[data-block="estatisticas-home"]'), small: window.__o4.smallTargets('[data-view="home"]'), overflow: window.__o4.overflow() })`);
      await openShortcut('planner', '[data-view="planner"]');
      const p = await evalJs(ws, `({ c: window.__o4.contrast('[data-view="planner"]'), small: window.__o4.smallTargets('[data-view="planner"]'), overflow: window.__o4.overflow() })`);
      const selPrev = await evalJs(ws, `(() => { const b = document.querySelector('[data-view="planner"] [data-action="semana-anterior"]'); if (b) b.click(); return true; })()`);
      await wait(200);
      const pv = await evalJs(ws, `({ c: window.__o4.contrast('[data-view="planner"]'), small: window.__o4.smallTargets('[data-view="planner"]'), overflow: window.__o4.overflow() })`);
      await openHome();
      const ficoOk = await navToFisico();
      await wait(250);
      const f = await evalJs(ws, `({ cRec: window.__o4.contrast('[data-block="recordes"]'), cComp: window.__o4.contrast('[data-block="composicao"]'), cChart: window.__o4.contrast('[data-block="grafico-semanal"]'), small: [...window.__o4.smallTargets('[data-block="recordes"]'), ...window.__o4.smallTargets('[data-block="composicao"]'), ...window.__o4.smallTargets('[data-block="grafico-semanal"]')], overflow: window.__o4.overflow() })`);
      check(`Tema ${theme}: Home (F1/F2), Semana (F4/F5 com passada) e Meu fisico (F7/F8) com contraste >=4.5:1, 0 alvo <44 e sem overflow`, h.c1.fails.length === 0 && h.c2.fails.length === 0 && h.small.length === 0 && !h.overflow && p.c.fails.length === 0 && p.small.length === 0 && !p.overflow && Boolean(selPrev) && pv.c.fails.length === 0 && pv.small.length === 0 && !pv.overflow && ficoOk && f.cRec.fails.length === 0 && f.cComp.fails.length === 0 && f.cChart.fails.length === 0 && f.small.length === 0 && !f.overflow, JSON.stringify({ h, p: { fails: p.c.fails, small: p.small }, pv: { fails: pv.c.fails, small: pv.small }, f: { rec: f.cRec.fails, comp: f.cComp.fails, chart: f.cChart.fails, small: f.small } }));
    }

    // ===== Texto grande na Home (novos blocos) =====
    await setSettings({ theme: 'dark', largeText: true });
    await openHome();
    const largeHome = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="home"]'); const clipped = [...root.querySelectorAll('*')].filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && el.innerText.trim()).map(el => el.innerText.trim().slice(0, 24)); return { overflow: window.__o4.overflow(), clipped, small: window.__o4.smallTargets('[data-view="home"]') }; })()`);
    check('Home com Texto grande: faixa da semana e mini-cards sem overflow nem corte', !largeHome.overflow && largeHome.clipped.length === 0, JSON.stringify(largeHome));
    await setSettings({ largeText: false });

    // ===== Grafico semanal: estado vazio honesto sem historico =====
    await evalJs(ws, `new Promise(resolve => { const r = indexedDB.open('calisteflow_db_v2', 4); r.onerror = () => resolve(false); r.onsuccess = () => { const db = r.result; const tx = db.transaction('sessions', 'readwrite'); tx.objectStore('sessions').clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }; })`);
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_history_v1', '[]'); return true; })()`);
    await openHome();
    const emptyFis = await navToFisico();
    await wait(350);
    const emptyChart = await evalJs(ws, `(() => { const root = document.querySelector('[data-view="fisico"]'); const e = root?.querySelector('[data-empty="grafico-semanal"]'); if (!e) return { exists: false }; const svg = e.querySelector('svg'); const r = svg?.getBoundingClientRect(); const cs = svg ? getComputedStyle(svg) : null; const btn = e.querySelector('button'); return { exists: true, icon: r ? [Math.round(r.width), Math.round(r.height)] : null, color: cs?.color || '', text: e.innerText.replace(/\\s+/g, ' ').trim(), btnH: btn ? Math.round(btn.getBoundingClientRect().height) : 0 }; })()`);
    check('F7 Grafico semanal: sem historico mostra vazio honesto com icone 24 px, 1 frase e botao >=44 px', emptyFis && emptyChart.exists && emptyChart.icon && emptyChart.icon[0] === 24 && emptyChart.icon[1] === 24 && emptyChart.color === 'rgb(163, 163, 163)' && /Sem treinos registrados nas últimas 8 semanas\./.test(emptyChart.text) && emptyChart.btnH >= 44, JSON.stringify(emptyChart));

    // ===== Desktop 1280x800: container 840 px e sem overflow nas superficies novas =====
    await setSettings({ theme: 'dark', largeText: false });
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await openHome();
    const deskHome = await evalJs(ws, `(() => { const main = document.querySelector('main'); const r = main.getBoundingClientRect(); return { mainW: Math.round(r.width), overflow: window.__o4.overflow(), stripW: Math.round(document.querySelector('[data-block="semana-atual"]').getBoundingClientRect().width), statsW: Math.round(document.querySelector('[data-block="estatisticas-home"]').getBoundingClientRect().width) }; })()`);
    await openShortcut('planner', '[data-view="planner"]');
    const deskPlanner = await evalJs(ws, `(() => { const main = document.querySelector('main'); const r = main.getBoundingClientRect(); const btns = [...document.querySelectorAll('[data-block="semana-seletor"] button')].map(b => { const br = b.getBoundingClientRect(); return { left: Math.round(br.left), right: Math.round(br.right) }; }); return { mainW: Math.round(r.width), overflow: window.__o4.overflow(), btnsIn: btns.every(b => b.left >= 0 && b.right <= window.innerWidth) }; })()`);
    const deskFis = await navToFisico();
    await wait(250);
    const deskPhys = await evalJs(ws, `(() => { const main = document.querySelector('main'); const r = main.getBoundingClientRect(); const comp = document.querySelector('[data-block="composicao"]').getBoundingClientRect(); return { mainW: Math.round(r.width), overflow: window.__o4.overflow(), compW: Math.round(comp.width), chartW: Math.round(document.querySelector('[data-block="grafico-semanal"]').getBoundingClientRect().width) }; })()`);
    check('Desktop 1280x800: Home, Semana e Meu fisico em container 840 px, sem overflow, seletor de semanas dentro da tela', deskHome.mainW === 840 && !deskHome.overflow && deskPlanner.mainW === 840 && !deskPlanner.overflow && deskPlanner.btnsIn && deskFis && deskPhys.mainW === 840 && !deskPhys.overflow && deskPhys.chartW <= deskPhys.mainW, JSON.stringify({ deskHome, deskPlanner, deskPhys }));
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });

    // ===== Console e rede =====
    check('console limpo em toda a sonda', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('zero HTTP >= 400 em toda a sonda', badHttp.length === 0, badHttp.slice(0, 3).join(' | '));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(failed.length === 0 ? 'F8 Onda 4: TODOS OS CHECKS PASSARAM' : `F8 Onda 4: ${failed.length} falha(s): ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });
