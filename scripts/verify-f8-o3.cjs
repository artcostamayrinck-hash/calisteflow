// Verificacao E2E da Onda 3 do I8: players em tokens, correcao funcional (2 series),
// limpeza de legado, ressalvas R1/R2/R3 da Onda 2 e modais de apoio.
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
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(process.cwd(), 'dist', clean === '/' ? 'index.html' : clean);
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
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 280) : ''}`);
}

// Helpers injetados na pagina: contraste e classes legadas.
function helpers() {
  const parseColor = c => { if (!c) return null; const nums = (c.match(/rgba?\([^)]*\)/g) || []).slice(-1)[0]; if (!nums) return null; const p = (nums.match(/[\d.]+/g) || []).map(Number); if (p.length < 3) return null; return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l = [lum(a), lum(b)].sort((x, y) => y - x); return (l[0] + 0.05) / (l[1] + 0.05); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  window.__o3 = {
    contrast(sel) {
      const root = document.querySelector(sel); if (!root) return { error: 'no-root' };
      const rootBg = () => parseColor(getComputedStyle(document.documentElement).backgroundColor) || parseColor(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 };
      const bgOf = el => { const stack = []; let p = el; while (p) { const cs = getComputedStyle(p); if (cs.backgroundImage && cs.backgroundImage !== 'none') return { gradient: true }; const c = parseColor(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 0.999) break; } p = p.parentElement; } let base = rootBg(); for (let i = stack.length - 1; i >= 0; i--) base = blend(stack[i], base); return base; };
      const els = [...root.querySelectorAll('*')].filter(el => { if (el instanceof SVGElement) return false; if (['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(el.tagName)) return false; if (el.closest('.sr-only') || el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return false; if (el.closest('[disabled]') || el.getAttribute('aria-disabled') === 'true') return false; const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0); if (!own) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; });
      const fails = []; let checked = 0;
      for (const el of els) { const cs = getComputedStyle(el); const fg = parseColor(cs.color); if (!fg || fg.a === 0) continue; checked++; const bg = bgOf(el); if (bg.gradient) { fails.push({ text: (el.innerText || '').trim().slice(0, 26), gradient: true }); continue; } const solidBg = bg.a < 0.999 ? blend(bg, rootBg()) : bg; const solidFg = fg.a < 0.999 ? blend(fg, solidBg) : fg; const size = parseFloat(cs.fontSize); const weight = parseInt(cs.fontWeight, 10) || 400; const large = size >= 24 || (size >= 18.66 && weight >= 700); const min = large ? 3 : 4.5; const r = ratio(solidFg, solidBg); if (r + 0.02 < min) fails.push({ text: (el.innerText || '').trim().slice(0, 26), cls: String(el.className).slice(0, 70), ratio: Number(r.toFixed(2)), min }); }
      return { checked, fails };
    },
    legacy(sel) {
      const root = document.querySelector(sel); if (!root) return { error: 'no-root' };
      const banned = /(^|\s)(bg|text|border|from|via|to|ring|fill|stroke)-(slate|cyan|sky|blue|emerald|teal|amber|yellow|orange|rose|purple|violet|indigo|lime)-(|\d)/;
      const banned2 = /(^|\s)(glass-card|glass-panel|view-4telas|light-scope|glow-[a-z]+)(\s|$)/;
      const out = [];
      for (const el of [root, ...root.querySelectorAll('*')]) { if (el instanceof SVGElement) continue; const cls = typeof el.className === 'string' ? el.className : ''; if (banned.test(cls) || banned2.test(cls) || /bg-black\/\d/.test(cls)) out.push({ tag: el.tagName, cls: cls.slice(0, 100) }); }
      return { count: out.length, hits: out.slice(0, 5) };
    },
  };
}

const dayKey = (offset = 0) => { const d = new Date(Date.now() - offset * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nowIso = new Date().toISOString();
const mkRoutine = (id, title, exercises, extra = {}) => ({ id, title, description: 'Rotina de verificacao da Onda 3.', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 15, isCustom: true, createdAt: nowIso, updatedAt: nowIso, exercises, ...extra });
const rTwo = mkRoutine('r-two', 'Duas Series Onda3', [{ exerciseId: 'ex-001', sets: 2, targetReps: 8, restSeconds: 20 }]);
const rIso = mkRoutine('r-iso', 'Isometria Onda3', [{ exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 18, restSeconds: 20 }]);
const rCirc = mkRoutine('r-circ', 'Circuito 30/30/2 Onda3', [
  { exerciseId: 'ex-033', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
  { exerciseId: 'ex-036', sets: 1, targetHoldSeconds: 30, restSeconds: 0 },
], { circuit: { workSeconds: 30, restSeconds: 30, rounds: 2 } });
const routines = [rTwo, rIso, rCirc];
const todayNum = new Date().getDay();
const weekNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const shortNames = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const day = (offset, kind, routineId) => { const dow = (todayNum + offset) % 7; return { dayOfWeek: dow, routineId, dayName: weekNames[dow], shortName: shortNames[dow], isActive: kind === 'routine', state: kind === 'routine' ? 'routine' : kind, name: '', focuses: [], targetDurationMinutes: 30, goal: 'forca', blocks: [], isCustomized: true }; };
const plan = { id: 'p', version: 1, title: 'Minha semana', userLevel: 'Iniciante', equipments: [], createdAt: '', updatedAt: '', days: [day(0, 'routine', 'r-two'), day(1, 'rest'), day(2, 'none'), day(3, 'routine', 'r-iso'), day(4, 'routine', 'r-circ'), day(5, 'rest'), day(6, 'none')] };
const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg', wakeLockEnabled: false }),
  calistheflow_routines_v1: JSON.stringify(routines),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
  calistheflow_history_v1: '[]',
  calistheflow_diary_v1: '[]',
};
const circRecords = () => rCirc.exercises.map(re => ({ exerciseId: re.exerciseId, exerciseName: re.exerciseId, isWarmup: false, completed: false, sets: Array.from({ length: 2 }, (_, i) => ({ setNumber: i + 1, completed: false })) }));

async function main() {
  // ===== 0. Varredura estatica =====
  const srcFiles = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css)$/.test(e.name)) srcFiles.push(p); } })(path.join(process.cwd(), 'src'));
  const bannedTokens = ['#060913', '#0b1120', 'text-cyan-', 'bg-cyan-', 'from-cyan-', 'sky-500', 'animate-bounce', 'glow-cyan', 'glow-amber'];
  const bannedHits = [];
  for (const f of srcFiles) { const s = fs.readFileSync(f, 'utf8'); for (const pat of bannedTokens) if (s.includes(pat)) bannedHits.push(`${path.relative(process.cwd(), f)}:${pat}`); }
  check('varredura src: 0 ocorrencias de #060913/#0b1120/text-cyan/bg-cyan/from-cyan/sky-500/animate-bounce/glow-cyan/glow-amber', bannedHits.length === 0, bannedHits.slice(0, 5).join(', '));
  const brokenFrag = [];
  for (const f of srcFiles) { const s = fs.readFileSync(f, 'utf8'); if (/(^|[\s"'`])-(emerald|cyan|amber|sky|slate|teal|blue|green|rose|indigo|violet|yellow|orange|red|purple|pink|lime|zinc|neutral|stone|gray)-\d/.test(s)) brokenFrag.push(path.relative(process.cwd(), f)); }
  check('varredura src: 0 fragmento invalido de classe (ex.: -emerald-500/20, -cyan-500/20)', brokenFrag.length === 0, brokenFrag.slice(0, 5).join(', '));
  const backupSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'pwa', 'BackupRestoreModal.tsx'), 'utf8');
  const backupExportOk = backupSrc.includes('bg-[var(--cf-green-bg)] border border-[var(--cf-green-line)] space-y-3') && !backupSrc.includes('bg-[var(--cf-accent)] border border-[var(--cf-green-line)] space-y-3');
  check('BackupRestoreModal secao Exportar: cartao em --cf-green-bg (nao --cf-accent solido), botao e titulo em --cf-accent legiveis', backupExportOk, JSON.stringify({ backupExportOk }));
  const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  const cssChecks = {
    noView4: !/\.view-4telas\b/.test(css),
    noLightScope: !/\.light-scope\b/.test(css),
    noGlow: !/\.glow-/.test(css),
    lightBody: /html\.theme-light body\s*\{\s*background-color:\s*var\(--cf-bg\);\s*color:\s*var\(--cf-text\);\s*\}/.test(css) && !/radial-gradient/.test(css) && !/#f8fafc/.test(css),
    hcBody: !/background-image:\s*none/.test(css) || !/mode-outdoor/.test(css),
    scrollbar: /::-webkit-scrollbar-track\s*\{\s*background:\s*var\(--cf-bg\)/.test(css) && /::-webkit-scrollbar-thumb\s*\{\s*background:\s*var\(--cf-track\)/.test(css),
  };
  check('index.css: 0 .view-4telas/.light-scope/.glow-*, tema claro usa --cf-bg sem gradiente, scrollbar neutra', Object.values(cssChecks).every(Boolean), JSON.stringify(cssChecks));
  const readSrc = rel => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
  const wpSrc = readSrc('src/components/workout/WorkoutPlayer.tsx');
  const cpSrc = readSrc('src/components/workout/CircuitPlayer.tsx');
  const wpLegacy = /text-cyan|bg-cyan|sky-|\bemerald-|\bteal-|\bamber-|\brose-|\bpurple-|\bslate-|glass-|glow-|light-scope|bg-black\/|#060913|#0b1120|animate-bounce|from-emerald-|to-cyan|from-cyan/.test(wpSrc);
  const cpLegacy = /text-cyan|bg-cyan|sky-|\bemerald-|\bteal-|\bamber-|\brose-|\bpurple-|\bslate-|glass-|glow-|light-scope|bg-black\/|#060913|#0b1120|animate-bounce|from-emerald-|to-cyan|from-cyan/.test(cpSrc);
  check('WorkoutPlayer e CircuitPlayer 100% --cf-* (0 classe legada/hex antigo/glow/gradiente ciano) e pausa usa tokens', !wpLegacy && !cpLegacy && wpSrc.includes('--cf-rest') && cpSrc.includes('--cf-rest') && cpSrc.includes('--cf-green-line') && wpSrc.includes('data-player-root="workout"'), JSON.stringify({ wpLegacy, cpLegacy }));
  check('WorkoutPlayer: botao isometrico duplicado do corpo removido (so o CTA fixo do rodape)', (wpSrc.match(/CONCLUIR SÉRIE ISOMÉTRICA/g) || []).length === 1 && (wpSrc.match(/Concluir Série Isométrica/g) || []).length === 0, (wpSrc.match(/CONCLUIR SÉRIE ISOMÉTRICA/g) || []).length);
  const support = ['src/components/mobility/MobilityModal.tsx', 'src/components/layout/GlobalSearchModal.tsx', 'src/components/profile/TrainingProfileModal.tsx', 'src/components/workout/IntervalTimerModal.tsx', 'src/components/workout/CadenceMetronome.tsx'];
  const supportBad = [];
  for (const rel of support) { const s = readSrc(rel); for (const pat of ['bg-slate-', 'text-slate-', 'border-slate-', 'text-cyan', 'bg-cyan', 'glow-', 'glass-', 'light-scope', 'bg-black/', 'from-emerald', 'from-cyan', 'amber-400', 'text-white', 'border-white']) if (s.includes(pat)) supportBad.push(`${path.basename(rel)}:${pat}`); }
  check('modais de apoio (Mobility/GlobalSearch/TrainingProfile/IntervalTimer/Cadence) 0 classe legada', supportBad.length === 0, supportBad.slice(0, 6).join(', '));
  const editorSrc = readSrc('src/components/routines/RoutineEditorModal.tsx');
  const homeSrc = readSrc('src/components/home/HomeView.tsx');
  const r3Ok = !editorSrc.includes('Rotina salva.');
  const r2Ok = /bg-\[var\(--cf-overlay\)\]/.test(homeSrc) && /bg-\[var\(--cf-overlay\)\]/.test(editorSrc) && /rounded-t-\[var\(--cf-radius-xl\)\] sm:rounded-\[var\(--cf-radius-xl\)\]/.test(homeSrc) && /sm:rounded-\[var\(--cf-radius-xl\)\]/.test(editorSrc);
  check('Onda 2 R2/R3: overlays de outro dia e editor em --cf-overlay com raio xl; faixa "Rotina salva." removida', r2Ok && r3Ok, JSON.stringify({ r2Ok, r3Ok }));
  const distAssets = path.join(process.cwd(), 'dist', 'assets');
  const cssFile = fs.existsSync(distAssets) ? fs.readdirSync(distAssets).find(f => /^index-.*\.css$/.test(f)) : null;
  const cssKB = cssFile ? fs.statSync(path.join(distAssets, cssFile)).size / 1024 : 999;
  check('build CSS reduzido (<= 80 KB crus; baseline Onda 2 tinha 100,47 KB)', cssKB <= 80, cssKB.toFixed(2) + ' KB');

  // ===== Servidor + Chrome =====
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f8o3-'));
  const cdpServer = http.createServer();
  await new Promise(res => cdpServer.listen(0, '127.0.0.1', res));
  const cdp = cdpServer.address().port;
  await new Promise(res => cdpServer.close(res));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=375,844', 'about:blank'], { stdio: 'ignore' });
  const errors = [];
  let ws;
  try {
    let targets = [];
    for (let i = 0; i < 60; i++) { try { targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json(); if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break; } catch {} await wait(300); }
    ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    await send(ws, 'Page.enable'); await send(ws, 'Runtime.enable');
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });
    ws.addEventListener('message', event => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.method === 'Runtime.exceptionThrown') errors.push((msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || '').slice(0, 240));
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') errors.push((msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ').slice(0, 240));
      } catch {}
    });
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: `(() => { (${helpers.toString()})(); if (sessionStorage.getItem('__o3_seeded')) return; sessionStorage.setItem('__o3_seeded','1'); const seed = ${JSON.stringify(baseSeed)}; for (const [k,v] of Object.entries(seed)) localStorage.setItem(k, v); })()` });

    const goto = async (url, view) => { await send(ws, 'Page.navigate', { url }); const ok = await waitFor(ws, `Boolean(document.querySelector('[data-view="${view}"]'))`, 30000); await wait(500); return ok; };
    const openHome = () => goto(`${origin}/`, 'home');
    const openShortcut = (s, view) => goto(`${origin}/?shortcut=${s}`, view);
    const navTo = async (labelPrefix, view) => { await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').startsWith(${JSON.stringify(labelPrefix)})); if(!b) return false; b.click(); return true; })()`); await waitFor(ws, `Boolean(document.querySelector('[data-view="${view}"]'))`, 12000); await wait(350); };
    const setTheme = theme => evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.theme=${JSON.stringify(theme)}; s.largeText=false; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    const clearBackup = () => evalJs(ws, `(() => { localStorage.removeItem('calistheflow_active_workout_backup_v1'); return true; })()`);
    const clickCta = () => evalJs(ws, `(() => { const b=[...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const train = async title => {
      await openShortcut('routines', 'routines');
      const clicked = await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>a.innerText.includes(${JSON.stringify(title)})); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
      const opened = clicked && await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"]') || document.querySelector('[data-circuit-phase]'))`, 10000);
      await wait(350);
      return opened;
    };
    const exitDiscard = async () => { await evalJs(ws, `(() => { const b=document.querySelector('[aria-label="Finalizar Treino"]'); if(b) b.click(); return Boolean(b); })()`); await waitFor(ws, `Boolean([...document.querySelectorAll('[role="dialog"] button')].find(b=>x=>x))`, 2000).catch(() => {}); await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.includes('Sair sem salvar')); if(b) b.click(); return Boolean(b); })()`); await wait(250); await clearBackup(); };

    // ===== 1. Tema claro: body computa #f6f6f6 sem gradiente =====
    await openHome();
    await setTheme('light');
    await openHome();
    const lightBody = await evalJs(ws, `(() => { const cs=getComputedStyle(document.body); return { bg: cs.backgroundColor, img: cs.backgroundImage, token: getComputedStyle(document.documentElement).getPropertyValue('--cf-bg').trim(), classLight: document.documentElement.classList.contains('theme-light') }; })()`);
    check('Tema claro: html.theme-light body computa rgb(246,246,246) = #f6f6f6, sem gradiente', lightBody.classLight && lightBody.bg === 'rgb(246, 246, 246)' && lightBody.img === 'none' && lightBody.token === '#f6f6f6', JSON.stringify(lightBody));

    // ===== 2. Players no Tema Claro e Escuro: tokens, contraste, cronometro na 1a dobra =====
    for (const theme of ['dark', 'light']) {
      await setTheme(theme);
      await clearBackup();
      await openHome();
      const rootBg = theme === 'dark' ? 'rgb(10, 10, 10)' : 'rgb(246, 246, 246)';
      const restColor = theme === 'dark' ? 'rgb(212, 212, 212)' : 'rgb(51, 51, 51)';
      const opened = await train('Duas Series Onda3');
      const ex = await evalJs(ws, `(() => { const root=document.querySelector('[data-player-root="workout"]'); if(!root) return { open:false }; const cs=getComputedStyle(root); const cont=window.__o3.contrast('[data-player-root="workout"]'); const lg=window.__o3.legacy('[data-player-root="workout"]'); const meta=[...root.querySelectorAll('[aria-label="Série, repetições e descanso"]')][0]; const mcs=meta ? getComputedStyle(meta) : null; const big=[...root.querySelectorAll('main span')].find(s=>/^\\d+$/.test(s.textContent.trim()) && parseFloat(getComputedStyle(s).fontSize)>=40); const br=big ? big.getBoundingClientRect() : null; const footer=[...root.querySelectorAll('footer button')].find(b=>/^CONCLUIR SÉRIE/i.test(b.textContent.trim())); const fr=footer ? footer.getBoundingClientRect() : null; const prog=root.querySelector('[role="progressbar"] > div'); return { open:true, bg:cs.backgroundColor, color:cs.color, checked:cont.checked, fails:cont.fails||[], legacy:lg.count, metaText:meta ? meta.innerText.replace(/\\s+/g,' ') : '', metaFont: mcs ? mcs.fontSize : '', metaMono: meta ? meta.className.includes('cf-mono') : false, bigText: big ? big.textContent.trim() : '', bigTop: br ? Math.round(br.top) : -1, bigBottom: br ? Math.round(br.bottom) : -1, footerTop: fr ? Math.round(fr.top) : -1, footerBottom: fr ? Math.round(fr.bottom) : -1, innerH: window.innerHeight, progBg: prog ? getComputedStyle(prog).backgroundColor : '', progImg: prog ? getComputedStyle(prog).backgroundImage : '', overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
      check(`Tema ${theme} player exercicio: root em --cf-bg (${rootBg}), contraste >= 4.5:1, 0 legado, contador e CTA na 1a dobra`, opened && ex.open && ex.bg === rootBg && ex.checked > 5 && ex.fails.length === 0 && ex.legacy === 0 && ex.bigTop >= 0 && ex.bigBottom <= ex.innerH && ex.footerBottom <= ex.innerH && ex.overflow, JSON.stringify({ open: opened, bg: ex.bg, checked: ex.checked, fails: ex.fails.slice(0, 2), legacy: ex.legacy, big: [ex.bigTop, ex.bigBottom], footer: [ex.footerTop, ex.footerBottom], innerH: ex.innerH }));
      check(`Tema ${theme} player: linha Serie · Reps · Descanso em cf-mono 13-14 px e barra de progresso solida sem gradiente`, /^Série 1\/2/.test(ex.metaText) && /8 reps/.test(ex.metaText) && /Descanso 20 s/.test(ex.metaText) && ex.metaMono && parseFloat(ex.metaFont) >= 13 && parseFloat(ex.metaFont) <= 14.01 && ex.progImg === 'none', JSON.stringify({ meta: ex.metaText, font: ex.metaFont, mono: ex.metaMono, progBg: ex.progBg, progImg: ex.progImg }));
      // Conclui a 1a serie e audita o descanso.
      await clickCta();
      const restShown = await waitFor(ws, `Boolean(document.querySelector('[data-player-root="workout"] [role="timer"]'))`, 5000);
      await wait(250);
      const rest = await evalJs(ws, `(() => { const root=document.querySelector('[data-player-root="workout"]'); const cont=window.__o3.contrast('[data-player-root="workout"]'); const lg=window.__o3.legacy('[data-player-root="workout"]'); const timer=root.querySelector('[role="timer"]'); const tr=timer ? timer.getBoundingClientRect() : null; const tcs=timer ? getComputedStyle(timer) : null; const circles=[...root.querySelectorAll('svg circle[r="80"]')]; const ring=circles.find(c=>c.getAttribute('stroke-dasharray'))?.getAttribute('stroke') || ''; const track=circles.find(c=>!c.getAttribute('stroke-dasharray'))?.getAttribute('stroke') || ''; return { bg:getComputedStyle(root).backgroundColor, fails:cont.fails||[], checked:cont.checked, legacy:lg.count, timerTop:tr ? Math.round(tr.top) : -1, timerBottom:tr ? Math.round(tr.bottom) : -1, timerColor:tcs ? tcs.color : '', timerFont:tcs ? tcs.fontSize : '', ring, track, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
      check(`Tema ${theme} player descanso: --cf-rest (${restColor}), anel --cf-green-line, contraste >= 4.5:1, cronometro visivel na 1a dobra`, restShown && rest.bg === rootBg && rest.timerColor === restColor && rest.ring.includes('--cf-green-line') && rest.track.includes('--cf-track') && rest.checked > 5 && rest.fails.length === 0 && rest.legacy === 0 && rest.timerTop >= 0 && rest.timerBottom <= 844 && rest.overflow, JSON.stringify({ restShown, bg: rest.bg, timerColor: rest.timerColor, ring: rest.ring, track: rest.track, checked: rest.checked, fails: rest.fails.slice(0, 2), timer: [rest.timerTop, rest.timerBottom] }));
      await openHome(); await clearBackup();
    }

    // ===== 3. Pilulas de serie + BUG das 2 series (regressao) =====
    await setTheme('dark');
    await clearBackup();
    const openedBug = await train('Duas Series Onda3');
    await clickCta();
    const restBug = await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Pular Descanso"]'))`, 5000);
    if (restBug) await evalJs(ws, `document.querySelector('button[aria-label="Pular Descanso"]').click()`);
    await waitFor(ws, `Boolean([...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE/i.test(x.textContent.trim())))`, 5000);
    await wait(300);
    const pills = await evalJs(ws, `(() => { const root=document.querySelector('[data-player-root="workout"]'); const pills=[...root.querySelectorAll('div')].filter(d=>/^Série \\d$/.test((d.textContent||'').trim())); const info=p=>{const cs=getComputedStyle(p); return { text:p.textContent.trim(), bg:cs.backgroundColor, color:cs.color, svg:Boolean(p.querySelector('svg'))};}; return pills.map(info); })()`);
    const p1 = pills.find(p => p.text === 'Série 1'); const p2 = pills.find(p => p.text === 'Série 2');
    check('Pilulas de serie: concluida = --cf-green-bg + check, atual = --cf-accent solido, pendente = --cf-surface-2', Boolean(p1 && p2) && p1.bg === 'rgb(18, 48, 36)' && p1.svg && p2.bg === 'rgb(52, 211, 153)' && p2.color === 'rgb(4, 18, 12)', JSON.stringify(pills));
    const clickedSecond = await clickCta();
    const summaryBug = clickedSecond && await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(300);
    const summarySnap = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Resumo do treino"]'); const txt=d ? d.innerText.replace(/\\s+/g,' ') : document.body.innerText.replace(/\\s+/g,' '); return { found:Boolean(d), hasTwo: /\\b2\\b/.test(txt), txt: txt.slice(0,220) }; })()`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); if(b) b.click(); return Boolean(b); })()`);
    await wait(700);
    const savedBug = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); const s=h.find(x=>x.routineId==='r-two'); if(!s) return null; const ex=(s.exercises||[])[0]; return { totalSetsCompleted:s.totalSetsCompleted, totalRepsCompleted:s.totalRepsCompleted, setsCompleted: ex ? ex.sets.filter(x=>x.completed).length : 0, backup: localStorage.getItem('calistheflow_active_workout_backup_v1') }; })()`);
    check('BUG 2 series: concluir pelo CTA abre o resumo e salva as 2 series completas (16 reps), sem backup pendente', openedBug && summaryBug && summarySnap.found && savedBug && savedBug.totalSetsCompleted === 2 && savedBug.totalRepsCompleted === 16 && savedBug.setsCompleted === 2 && savedBug.backup === null, JSON.stringify({ openedBug, summaryBug, summary: summarySnap.txt, saved: savedBug }));

    // ===== 4. Isometrico: so CTA fixo, conclui e salva =====
    await clearBackup();
    const openedIso = await train('Isometria Onda3');
    const isoChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-player-root="workout"]'); const footer=root.querySelector('footer'); const cta=footer ? [...footer.querySelectorAll('button')].find(b=>/CONCLUIR SÉRIE ISOMÉTRICA/i.test(b.textContent||'')) : null; const r=cta ? cta.getBoundingClientRect() : null; const inline=[...root.querySelectorAll('main button')].find(b=>/Concluir Série Isométrica/i.test(b.textContent||'')); const timer=[...root.querySelectorAll('main span')].find(s=>/^18s$/.test(s.textContent.trim())); const tr=timer ? timer.getBoundingClientRect() : null; return { cta: cta ? cta.textContent.replace(/\\s+/g,' ').trim() : '', top:r?Math.round(r.top):-1, bottom:r?Math.round(r.bottom):-1, innerH:window.innerHeight, inline:Boolean(inline), timerTop:tr?Math.round(tr.top):-1, timerBottom:tr?Math.round(tr.bottom):-1, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check('Isometrico: CTA unico no rodape fixo na 1a dobra, sem botao duplicado no corpo, cronometro visivel', openedIso && /ISOMÉTRICA/.test(isoChk.cta) && isoChk.top >= 0 && isoChk.bottom <= isoChk.innerH && !isoChk.inline && isoChk.timerTop >= 0 && isoChk.timerBottom <= isoChk.innerH && isoChk.overflow, JSON.stringify(isoChk));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('footer button')].find(x=>/^CONCLUIR SÉRIE ISOMÉTRICA/i.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    const summaryIso = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(250);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); if(b) b.click(); return Boolean(b); })()`);
    await wait(700);
    const savedIso = await evalJs(ws, `(() => { const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); const s=h.find(x=>x.routineId==='r-iso'); if(!s) return null; const ex=(s.exercises||[])[0]; return { totalSetsCompleted:s.totalSetsCompleted, totalIsometricSeconds:s.totalIsometricSeconds, setsCompleted: ex ? ex.sets.filter(x=>x.completed).length : 0, backup: localStorage.getItem('calistheflow_active_workout_backup_v1') }; })()`);
    check('Isometrico: concluir pelo CTA do rodape salva a serie no historico e limpa backup', summaryIso && savedIso && savedIso.totalSetsCompleted === 1 && savedIso.setsCompleted === 1 && savedIso.totalIsometricSeconds >= 1 && savedIso.backup === null, JSON.stringify(savedIso));

    // ===== 5. Circuito 30/30/2: tokens e contraste nos temas Escuro/Claro =====
    for (const theme of ['dark', 'light']) {
      await setTheme(theme);
      await clearBackup();
      const openedCirc = await train('Circuito 30/30/2 Onda3');
      const circOpen = openedCirc && await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase="work"]'))`, 8000);
      await wait(250);
      const circ = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); if(!root) return { open:false }; const cs=getComputedStyle(root); const cont=window.__o3.contrast('[data-circuit-phase]'); const lg=window.__o3.legacy('[data-circuit-phase]'); const banner=root.querySelector('[data-circuit-banner]'); const roundEl=root.querySelector('[data-circuit-round]'); const timer=root.querySelector('[role="timer"]'); const tr=timer ? timer.getBoundingClientRect() : null; const circles=[...root.querySelectorAll('svg circle[r="64"]')]; const prog=root.querySelector('[role="progressbar"] > div'); return { open:true, bg:cs.backgroundColor, checked:cont.checked, fails:cont.fails||[], legacy:lg.count, banner: banner ? banner.innerText.replace(/\\s+/g,' ') : '', bannerBg: banner ? getComputedStyle(banner).backgroundColor : '', bannerColor: banner ? getComputedStyle(banner).color : '', round: roundEl ? roundEl.textContent.trim() : '', timerTop: tr ? Math.round(tr.top) : -1, timerBottom: tr ? Math.round(tr.bottom) : -1, ring: circles.find(c=>c.getAttribute('stroke-dasharray'))?.getAttribute('stroke') || '', track: circles.find(c=>!c.getAttribute('stroke-dasharray'))?.getAttribute('stroke') || '', progImg: prog ? getComputedStyle(prog).backgroundImage : '', progBg: prog ? getComputedStyle(prog).backgroundColor : '', overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
      check(`Tema ${theme} circuito 30/30/2: root em --cf-bg, banner Esforco em green-bg/line, contraste >= 4.5:1, 0 legado, timer na 1a dobra`, circOpen && circ.open && circ.bg === (theme === 'dark' ? 'rgb(10, 10, 10)' : 'rgb(246, 246, 246)') && /ESFORÇO/i.test(circ.banner) && circ.bannerBg === (theme === 'dark' ? 'rgb(18, 48, 36)' : 'rgb(217, 242, 230)') && circ.checked > 5 && circ.fails.length === 0 && circ.legacy === 0 && circ.timerTop >= 0 && circ.timerBottom <= 844 && circ.overflow, JSON.stringify({ open: circOpen, rootOpen: circ.open, bg: circ.bg, expectedBg: theme === 'dark' ? 'rgb(10, 10, 10)' : 'rgb(246, 246, 246)', banner: circ.banner, bannerBg: circ.bannerBg, checked: circ.checked, fails: circ.fails.slice(0, 2), legacy: circ.legacy, timer: [circ.timerTop, circ.timerBottom], overflow: circ.overflow }));
      check(`Tema ${theme} circuito: "Volta 1 de 2", anel de esforco em --cf-accent, trilho --cf-track e barra de progresso solida`, circ.round === 'Volta 1 de 2' && circ.ring.includes('--cf-accent') && circ.track.includes('--cf-track') && circ.progImg === 'none' && circ.progBg === (theme === 'dark' ? 'rgb(52, 211, 153)' : 'rgb(4, 120, 87)'), JSON.stringify({ round: circ.round, ring: circ.ring, track: circ.track, progBg: circ.progBg, progImg: circ.progImg }));
      await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair do circuito"]'); if(b) b.click(); return Boolean(b); })()`);
      await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Sair do circuito"]'))`, 4000);
      await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair e descartar"]'); if(b) b.click(); return Boolean(b); })()`);
      await wait(350); await clearBackup();
    }

    // ===== 6. Retomada do circuito 30/30/2 pelo backup: trabalho -> descanso automatico =====
    await setTheme('dark');
    await openHome();
    const circBackup = {
      routine: rCirc, sourceDay: undefined, exerciseIndex: 0, setIndex: 0, phase: 'exercise', totalElapsedSeconds: 5,
      completedRecords: circRecords(), sessionStartTime: nowIso, timestamp: Date.now(), restTargetTimestamp: null, isWorkoutPaused: false,
      circuit: { round: 0, exerciseIndex: 0, phase: 'work', secondsLeft: 1, paused: false, elapsedSeconds: 5, records: circRecords(), sessionStartTime: nowIso },
    };
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_active_workout_backup_v1', ${JSON.stringify(JSON.stringify(circBackup))}); return true; })()`);
    await send(ws, 'Page.navigate', { url: `${origin}/` });
    const bannerOk = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Retomar Treino'))`, 15000);
    await wait(350);
    const bannerText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Retomar Treino')); if(!b) return false; b.click(); return true; })()`);
    const resumedCircuit = await waitFor(ws, `Boolean(document.querySelector('[data-circuit-phase]'))`, 8000);
    const restAuto = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'rest'`, 6000);
    await wait(300);
    const restCirc = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); if(!root) return { open:false }; const cont=window.__o3.contrast('[data-circuit-phase]'); const banner=root.querySelector('[data-circuit-banner]'); const timer=root.querySelector('[role="timer"]'); const circles=[...root.querySelectorAll('svg circle[r="64"]')]; const sec=root.querySelector('[data-circuit-seconds]'); const exit=root.querySelector('button[aria-label="Sair do circuito"]'); return { open:true, phase:root.getAttribute('data-circuit-phase'), banner: banner ? banner.innerText.replace(/\\s+/g,' ') : '', bannerBg: banner ? getComputedStyle(banner).backgroundColor : '', bannerColor: banner ? getComputedStyle(banner).color : '', exercise: root.querySelector('[data-circuit-exercise]')?.textContent || '', round: root.querySelector('[data-circuit-round]')?.textContent.trim() || '', seconds: sec ? sec.textContent.trim() : '', secColor: sec ? getComputedStyle(sec).color : '', ring: circles.find(c=>c.getAttribute('stroke-dasharray'))?.getAttribute('stroke') || '', fails: cont.fails||[], checked: cont.checked, exitW: exit ? Math.round(exit.getBoundingClientRect().width) : 0, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check('Retomada circuito 30/30/2: banner de retomada mostra o circuito, reabre e alterna sozinho para Descanso (30 s) destacando Polichinelo', bannerOk && resumedCircuit && restAuto && restCirc.open && /Circuito 30\/30\/2 Onda3/.test(bannerText) && restCirc.phase === 'rest' && /Descanso/.test(restCirc.banner) && restCirc.exercise === 'Polichinelo' && /Volta 1 de 2/.test(restCirc.round) && Number(restCirc.seconds) >= 28 && restCirc.overflow, JSON.stringify({ bannerOk, resumedCircuit, restAuto, banner: restCirc.banner, exercise: restCirc.exercise, round: restCirc.round, seconds: restCirc.seconds }));
    check('Circuito no descanso: tokens --cf-rest/--cf-rest-bg, anel --cf-green-line e contraste >= 4.5:1', restCirc.bannerBg === 'rgb(28, 28, 28)' && restCirc.bannerColor === 'rgb(212, 212, 212)' && restCirc.secColor === 'rgb(212, 212, 212)' && restCirc.ring.includes('--cf-green-line') && restCirc.checked > 3 && restCirc.fails.length === 0, JSON.stringify({ bannerBg: restCirc.bannerBg, bannerColor: restCirc.bannerColor, secColor: restCirc.secColor, ring: restCirc.ring, checked: restCirc.checked, fails: restCirc.fails.slice(0, 2) }));
    // Pausa, retomada e pular descanso.
    await evalJs(ws, `document.querySelector('button[aria-label="Pausar circuito"]').click()`);
    await wait(250);
    const pausedChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-circuit-phase]'); const p=[...root.querySelectorAll('[role="status"]')].find(x=>/Circuito pausado/.test(x.innerText||'')); return { paused:Boolean(p), btn:Boolean(root.querySelector('button[aria-label="Retomar circuito"]')) }; })()`);
    await evalJs(ws, `document.querySelector('button[aria-label="Retomar circuito"]').click()`);
    await wait(250);
    await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Pular descanso"]'); if(b) b.click(); return Boolean(b); })()`);
    const workAgain = await waitFor(ws, `document.querySelector('[data-circuit-phase]')?.getAttribute('data-circuit-phase') === 'work' && (document.querySelector('[data-circuit-exercise]')?.textContent || '').includes('Polichinelo')`, 5000);
    check('Circuito: pausa mostra "Circuito pausado" com botao Retomar; pular descanso volta ao esforco no proximo exercicio (Polichinelo)', pausedChk.paused && pausedChk.btn && workAgain, JSON.stringify({ pausedChk, workAgain }));
    await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair do circuito"]'); if(b) b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Sair do circuito"]'))`, 4000);
    await evalJs(ws, `(() => { const b=document.querySelector('button[aria-label="Sair e descartar"]'); if(b) b.click(); return true; })()`);
    await wait(350); await clearBackup();

    // ===== 7. R1: vazio de Recordes com icone 24 px, frase e botao =====
    // Onda 4 (B1): treino real agora grava PR na loja records; limpa recordes para medir o vazio.
    await evalJs(ws, `new Promise(resolve => { const r = indexedDB.open('calisteflow_db_v2', 4); r.onerror = () => resolve(false); r.onsuccess = () => { const db = r.result; const tx = db.transaction('records', 'readwrite'); tx.objectStore('records').clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }; })`);
    await evalJs(ws, `(() => { localStorage.removeItem('calistheflow_prs_v1'); return true; })()`);
    await openHome();
    await navTo('Aba Meu físico', 'fisico');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-block="recordes"]'))`, 12000);
    await wait(500);
    const recEmpty = await evalJs(ws, `(() => { const block=document.querySelector('[data-block="recordes"]'); const empty=block ? block.querySelector('[data-empty="recordes"]') : null; if(!empty) return { found:false }; const icon=empty.querySelector('svg'); const ir=icon ? icon.getBoundingClientRect() : null; const btn=empty.querySelector('button'); const br=btn ? btn.getBoundingClientRect() : null; const p=empty.querySelector('p'); return { found:true, iconW: ir ? Math.round(ir.width) : 0, iconH: ir ? Math.round(ir.height) : 0, iconColor: icon ? getComputedStyle(icon).color : '', phrase: p ? p.textContent.trim() : '', buttons: empty.querySelectorAll('button').length, btnText: btn ? btn.textContent.trim() : '', btnH: br ? Math.round(br.height) : 0 }; })()`);
    check('R1 vazio de Recordes: icone 24 px em --cf-muted, 1 frase e 1 botao >= 44 px', recEmpty.found && recEmpty.iconW === 24 && recEmpty.iconH === 24 && recEmpty.iconColor === 'rgb(163, 163, 163)' && recEmpty.phrase.length > 10 && recEmpty.buttons === 1 && /Registrar medida/.test(recEmpty.btnText) && recEmpty.btnH >= 44, JSON.stringify(recEmpty));
    await evalJs(ws, `(() => { const b=document.querySelector('[data-empty="recordes"] button'); if(b) b.click(); return true; })()`);
    const sheetOpened = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 4000);
    check('R1 botao do vazio abre a folha de medidas', sheetOpened, await evalJs(ws, `document.querySelector('[role="dialog"]')?.getAttribute('aria-label') || 'sem dialog'`));
    await openHome();

    // ===== 8. R2 runtime: overlay em --cf-overlay e raio xl (outro dia e editor) =====
    const otherOpen = await evalJs(ws, `(() => { const b=document.querySelector('[data-action="other-day"]'); if(!b) return false; b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'))`, 5000);
    await wait(200);
    const otherStyle = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const overlay=d ? d.parentElement : null; if(!d) return { open:false }; return { open:true, overlayBg: overlay ? getComputedStyle(overlay).backgroundColor : '', radius: getComputedStyle(d).borderRadius }; })()`);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const b=d ? [...d.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')==='Fechar') : null; if(b) b.click(); return Boolean(b); })()`);
    await openShortcut('routines', 'routines');
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>/Nova rotina/.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Criar rotina"]'))`, 6000);
    await wait(200);
    const editorStyle = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Criar rotina"]'); const overlay=d ? d.parentElement : null; if(!d) return { open:false }; return { open:true, overlayBg: overlay ? getComputedStyle(overlay).backgroundColor : '', radius: getComputedStyle(d).borderRadius, hasSavedBanner: /Rotina salva\\./.test(document.body.innerText) }; })()`);
    check('R2 overlays de "Treinar como outro dia" e editor em --cf-overlay (rgba 0,0,0,0.72) com raio xl 20 px; R3 sem faixa "Rotina salva."', otherOpen && otherStyle.open && otherStyle.overlayBg === 'rgba(0, 0, 0, 0.72)' && /^20px 20px/.test(otherStyle.radius) && editorStyle.open && editorStyle.overlayBg === 'rgba(0, 0, 0, 0.72)' && /^20px 20px/.test(editorStyle.radius) && !editorStyle.hasSavedBanner, JSON.stringify({ otherStyle, editorStyle }));

    // ===== 9. Modal de apoio em runtime: Mobilidade =====
    await openHome();
    await navTo('Aba Treinos', 'treinos-hub');
    await evalJs(ws, `(() => { const b=document.querySelector('[data-view="treinos-hub"] button[aria-label="Abrir Mobilidade"]'); if(!b) return false; b.click(); return true; })()`);
    const mobOpen = await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-labelledby="mobility-modal-title"]'))`, 6000);
    await wait(300);
    const mob = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-labelledby="mobility-modal-title"]'); if(!d) return { open:false }; const panel=d.querySelector('[tabindex="-1"]') || d.firstElementChild; const overlay=getComputedStyle(d); const pcs=panel ? getComputedStyle(panel) : null; const lg=window.__o3.legacy('[role="dialog"][aria-labelledby="mobility-modal-title"]'); const cont=window.__o3.contrast('[role="dialog"][aria-labelledby="mobility-modal-title"]'); return { open:true, overlayBg: overlay.backgroundColor, panelBg: pcs ? pcs.backgroundColor : '', radius: pcs ? pcs.borderRadius : '', legacy: lg.count, hits: lg.hits.slice(0, 3), fails: cont.fails || [], overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check('MobilityModal em runtime: overlay --cf-overlay, painel --cf-bg raio xl, 0 classe legada, contraste ok', mobOpen && mob.open && mob.overlayBg === 'rgba(0, 0, 0, 0.72)' && mob.panelBg === 'rgb(10, 10, 10)' && mob.radius === '20px' && mob.legacy === 0 && mob.fails.length === 0 && mob.overflow, JSON.stringify(mob));

    check('console sem erros', errors.length === 0, errors.slice(0, 4).join(' | '));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(failed.length === 0 ? `F8 Onda 3: TODOS OS CHECKS PASSARAM (${results.length})` : `F8 Onda 3: ${failed.length} falha(s) de ${results.length}: ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}
main().catch(error => { console.error(error); process.exit(1); });
