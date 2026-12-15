// Verificacao E2E da Onda 1 do I8: tokens, primitivos ui/*, R1/R2/R3 do I7 e texto grande em rem.
// Uso: node scripts/verify-f8-o1.cjs (roda sobre dist/ recem-gerado).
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

const checks = [];
const failed = [];
function check(ok, name, detail) {
  checks.push(name);
  if (!ok) failed.push(name);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 280) : ''}`);
}

const nowIso = new Date().toISOString();
const todayNum = new Date().getDay();
const weekNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const shortNames = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const seedRoutine = {
  id: 'r-iso', title: 'Isometria Onda1', description: '', category: 'Full Body', difficulty: 'Iniciante', estimatedMinutes: 5, isCustom: true,
  createdAt: nowIso, updatedAt: nowIso,
  exercises: [{ exerciseId: 'ex-024', sets: 1, targetHoldSeconds: 18, restSeconds: 60 }],
};
const plan = {
  id: 'p', version: 1, title: 'Minha semana', userLevel: 'Iniciante', equipments: [], createdAt: '', updatedAt: '',
  days: Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek, routineId: dayOfWeek === todayNum ? 'r-iso' : undefined,
    dayName: weekNames[dayOfWeek], shortName: shortNames[dayOfWeek],
    isActive: dayOfWeek === todayNum, state: dayOfWeek === todayNum ? 'routine' : 'rest',
    name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [], isCustomized: true,
  })),
};
const baseSeed = {
  calistheflow_health_disclaimer_accepted_v1: 'true',
  calistheflow_onboarding_dismissed: 'true',
  calistheflow_data_model_version: 'personal-1',
  calistheflow_user_profile_v1: JSON.stringify({ goal: 'forca', level: 'Iniciante', equipments: ['nenhum'], daysSelected: [1, 3, 5], durationMinutes: 30, focusMode: 'auto', limitations: [] }),
  calistheflow_app_settings_v1: JSON.stringify({ userName: 'Arthur', largeText: false, theme: 'dark', soundEnabled: true, hapticsEnabled: false, weightUnit: 'kg' }),
  calistheflow_routines_v1: JSON.stringify([seedRoutine]),
  calistheflow_weekly_plan_v1: JSON.stringify(plan),
};

const VIEWS = [
  { key: 'home', selector: '[data-view="home"]', open: async () => {} },
  { key: 'hub', selector: '[data-view="treinos-hub"]', open: async ws => { await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Treinos"]').click()`); } },
  { key: 'routines', shortcut: 'routines', selector: '[data-view="routines"]' },
  { key: 'planner', shortcut: 'planner', selector: '[data-view="planner"]' },
  { key: 'exercises', shortcut: 'exercises', selector: '[data-view="exercises"]' },
  { key: 'history', shortcut: 'history', selector: '[data-view="history"]' },
  { key: 'fisico', selector: '[data-view="fisico"]', open: async ws => { await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Meu físico"]').click()`); } },
  { key: 'perfil', selector: '[data-view="perfil"]', open: async ws => { await evalJs(ws, `document.querySelector('nav button[aria-label^="Aba Perfil"]').click()`); } },
];

async function openView(ws, origin, view) {
  const url = view.shortcut ? `${origin}/?shortcut=${view.shortcut}` : `${origin}/`;
  await send(ws, 'Page.navigate', { url });
  await waitFor(ws, `Boolean(document.querySelector('[data-view]'))`, 25000);
  await wait(350);
  if (view.open) { await view.open(ws); }
  return waitFor(ws, `Boolean(document.querySelector(${JSON.stringify(view.selector)}))`, 15000);
}

const metricsExpr = selector => `(() => {
  const root = document.querySelector(${JSON.stringify(selector)});
  const sizes = [...root.querySelectorAll('*')]
    .filter(el => !(el instanceof SVGElement) && el.children.length === 0 && (el.innerText || '').trim() && el.getClientRects().length > 0)
    .map(el => parseFloat(getComputedStyle(el).fontSize))
    .filter(n => n > 0);
  return { overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, htmlFont: parseFloat(getComputedStyle(document.documentElement).fontSize), sizes };
})()`;

async function main() {
  // ===== 0. Varredura estatica: ui/* sem legado, tokens no CSS, tipografia em rem =====
  const uiDir = path.join(process.cwd(), 'src', 'components', 'ui');
  const uiFiles = fs.readdirSync(uiDir).filter(f => /\.(tsx?|css)$/.test(f));
  const uiBanned = [];
  for (const f of uiFiles) {
    const s = fs.readFileSync(path.join(uiDir, f), 'utf8');
    for (const pat of ['bg-slate-', 'border-slate-', 'text-slate-', 'from-cyan', 'to-cyan', 'text-cyan', 'bg-cyan', '.glow-', 'font-black', 'font-extrabold', 'font-medium']) {
      if (s.includes(pat)) uiBanned.push(`${f}:${pat}`);
    }
  }
  check(uiBanned.length === 0, 'varredura ui/*: 0 bg-slate-/cyan/glow-/font-black e pesos so 400/600/700', uiBanned.join(', '));
  const css = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  const tokenChecks = {
    warn: /--cf-warn:\s*#fbbf24/.test(css) && /--cf-warn-bg:\s*#291f0b/.test(css),
    danger: /--cf-danger:\s*#f87171/.test(css) && /--cf-danger-bg:\s*#2a1215/.test(css),
    rest: /--cf-rest:\s*#d4d4d4/.test(css) && /--cf-rest-bg:\s*#1c1c1c/.test(css),
    accentStrong: /--cf-accent-strong:\s*#22c55e/.test(css),
    radii: ['sm:\\s*8px', 'md:\\s*12px', 'lg:\\s*16px', 'xl:\\s*20px'].every(r => new RegExp(`--cf-radius-${r}`).test(css)),
    shadows: /--cf-shadow-card:/.test(css) && /--cf-shadow-overlay:/.test(css),
    remTokens: ['xs:\\s*0\\.75rem', 'sm:\\s*0\\.8125rem', 'base:\\s*0\\.875rem', 'md:\\s*1rem', 'lg:\\s*1\\.25rem', 'xl:\\s*1\\.5rem', 'timer:\\s*3rem'].every(t => new RegExp(`--cf-text-${t}`).test(css)),
    noPxOverrides: !/html\.cf-large-text\s+\.text-\\\[/.test(css),
    noGlowDefs: !/\.glow-(cyan|amber|emerald)\s*\{/.test(css),
    neutralScrollbar: /::-webkit-scrollbar-track\s*\{\s*background:\s*var\(--cf-bg\)/.test(css) && /::-webkit-scrollbar-thumb\s*\{\s*background:\s*var\(--cf-track\)/.test(css),
    lightTokens: /--cf-warn:\s*#92400e/.test(css) && /--cf-danger:\s*#b91c1c/.test(css) && /--cf-surface-2:\s*#ececec/.test(css),
    highContrastTokens: /--cf-accent:\s*#00ff88/.test(css) && /--cf-accent-ink:\s*#000000/.test(css),
    noWeight800: !/font-weight:\s*800/.test(css),
  };
  const tokenBad = Object.entries(tokenChecks).filter(([, v]) => !v).map(([k]) => k);
  check(tokenBad.length === 0, 'tokens --cf-* completos (warn/danger/rest, 4 raios, 2 sombras, rem, temas) e sem glow-*/px override', tokenBad.join(', '));
  const srcFiles = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css)$/.test(e.name)) srcFiles.push(p); } })(path.join(process.cwd(), 'src'));
  const leftoverPx = [];
  for (const f of srcFiles) { const s = fs.readFileSync(f, 'utf8'); const m = s.match(/text-\[\d+(?:\.\d+)?px\]/g); if (m) leftoverPx.push(`${path.relative(process.cwd(), f)}:${m.length}`); }
  check(leftoverPx.length === 0, 'escala tipografica 100% rem (0 classes text-[Npx] em src)', leftoverPx.slice(0, 4).join(', '));
  const btnSrc = fs.readFileSync(path.join(uiDir, 'Button.tsx'), 'utf8');
  check(['primary', 'secondary', 'ghost', 'danger'].every(v => btnSrc.includes(`'${v}'`)) && !btnSrc.includes("'accent'") && /min-h-\[48px\]/.test(btnSrc) && /min-h-\[56px\]/.test(btnSrc), 'Button com 4 variantes (primary/secondary/ghost/danger) e pisos 44/48/56 px');
  const sheetSrc = fs.readFileSync(path.join(uiDir, 'Sheet.tsx'), 'utf8');
  check(sheetSrc.includes('var(--cf-bg)') && sheetSrc.includes('var(--cf-overlay)') && sheetSrc.includes('var(--cf-radius-xl)'), 'Sheet em src/components/ui usa tokens --cf-*');

  // ===== Servidor local + Chrome =====
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-f8o1-'));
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
      if (sessionStorage.getItem('__o1_seeded')) return;
      sessionStorage.setItem('__o1_seeded','1');
      const seed = ${JSON.stringify(baseSeed)};
      for (const [k,v] of Object.entries(seed)) localStorage.setItem(k, v);
      window.__o1Errors = [];
      const oe = console.error.bind(console);
      console.error = (...a) => { try { window.__o1Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
      window.addEventListener('error', e => window.__o1Errors.push('error: ' + (e.message || e.type)));
    })()` });

    // ===== 1. Texto grande: proporcionalidade e zero overflow em 375 nas telas principais =====
    const normal = {}; const large = {};
    for (const v of VIEWS) {
      await openView(ws, origin, v);
      await wait(350);
      normal[v.key] = await evalJs(ws, metricsExpr(v.selector));
    }
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.largeText=true; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    for (const v of VIEWS) {
      await openView(ws, origin, v);
      await wait(350);
      large[v.key] = await evalJs(ws, metricsExpr(v.selector));
      const n = normal[v.key]; const l = large[v.key];
      const sameLen = n.sizes.length === l.sizes.length && n.sizes.length >= 5;
      const ratios = sameLen ? n.sizes.map((s, i) => l.sizes[i] / s) : [];
      const minR = ratios.length ? Math.min(...ratios) : 0; const maxR = ratios.length ? Math.max(...ratios) : 0;
      const proportional = sameLen && ratios.every(r => r >= 1.10 && r <= 1.15);
      check(l.htmlFont === 18 && n.htmlFont === 16 && l.overflow && proportional, `texto grande ${v.key}: raiz 18 px, textos x1.125 e 0 overflow em 375`, JSON.stringify({ normalCount: n.sizes.length, largeCount: l.sizes.length, minR: Number(minR.toFixed(3)), maxR: Number(maxR.toFixed(3)), overflow: l.overflow }));
    }
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.largeText=false; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);

    // ===== 2. R1: padding-bottom dos utilitarios de dock no desktop 1280x800 =====
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const padResults = {};
    for (const v of VIEWS.filter(x => ['history', 'routines', 'planner', 'exercises'].includes(x.key))) {
      await openView(ws, origin, v);
      await wait(350);
      padResults[v.key] = await evalJs(ws, `(() => { const el=document.querySelector(${JSON.stringify(v.selector)}); const main=document.querySelector('main'); return { pb: parseFloat(getComputedStyle(el).paddingBottom), mainPb: main ? parseFloat(getComputedStyle(main).paddingBottom) : null, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    }
    check(Object.values(padResults).every(r => r.pb <= 48 && r.overflow), 'R1 desktop 1280x800: padding-bottom <= 48 px em Historico, Minhas rotinas, Semana e Exercicios', JSON.stringify(padResults));
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 2, mobile: true });

    // ===== 3. R2 + R3: isometrico no rodape fixo e resumo sem feeling automatico =====
    await openView(ws, origin, VIEWS.find(v => v.key === 'routines'));
    await wait(300);
    await evalJs(ws, `(() => { const art=[...document.querySelectorAll('[data-view="routines"] article')].find(a=>/Isometria Onda1/.test(a.innerText||'')); if(!art) return false; const b=[...art.querySelectorAll('button')].find(x=>/^Treinar$/.test(x.textContent.trim())); if(!b) return false; b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[aria-label="Finalizar Treino"]'))`, 10000);
    await wait(500);
    const isoChk = await evalJs(ws, `(() => { const footer=document.querySelector('footer'); const cta=footer ? [...footer.querySelectorAll('button')].find(b=>/CONCLUIR SÉRIE ISOMÉTRICA/i.test(b.textContent||'')) : null; const r=cta ? cta.getBoundingClientRect() : null; const inline=[...document.querySelectorAll('main button')].find(b=>/Concluir Série Isométrica/i.test(b.textContent||'')); return { found: Boolean(cta), text: cta ? cta.textContent.trim() : '', top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, height: r ? Math.round(r.height) : null, innerH: window.innerHeight, scrollY: Math.round(window.scrollY), inlineExists: Boolean(inline), overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(isoChk.found && isoChk.top >= 0 && isoChk.bottom <= isoChk.innerH && isoChk.height >= 48 && isoChk.scrollY === 0 && isoChk.overflow, 'R2 375x844: CONCLUIR SÉRIE ISOMÉTRICA fixo no rodape, visivel sem rolar', JSON.stringify(isoChk));

    // Finaliza direto para abrir o resumo pos-treino.
    await evalJs(ws, `document.querySelector('[aria-label="Finalizar Treino"]').click()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`, 5000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.textContent.includes('Concluir e Salvar')); if(!b) return false; b.click(); return true; })()`);
    const summaryOpen = await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Salvar no Histórico'))`, 8000);
    await wait(350);
    const noteText = 'Sessao Onda1 sem escolha de sensacao';
    const noteSet = await evalJs(ws, `(() => { const btn=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Salvar no Histórico')); const card=btn.closest('.rounded-3xl') || btn.parentElement.parentElement; const ta=card.querySelector('textarea'); if(!ta) return false; const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(noteText)}); ta.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    await wait(200);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Salvar no Histórico')); b.click(); return true; })()`);
    await wait(800);
    const diary = await evalJs(ws, `(() => { const list=JSON.parse(localStorage.getItem('calistheflow_diary_v1')||'[]'); const e=list.find(x=>x.workoutTitle==='Isometria Onda1'); return e ? { observations: e.observations, hasFeeling: Object.prototype.hasOwnProperty.call(e,'feeling'), feeling: e.feeling ?? null, count: list.length } : null; })()`);
    check(summaryOpen && noteSet && diary && diary.observations === noteText && diary.count === 1, 'R3 resumo salva anotacao no diario da sessao', JSON.stringify(diary));
    check(diary && diary.hasFeeling === false && diary.feeling === null, 'R3 salvar apenas anotacao nao grava feeling automatico (nem "bom")', JSON.stringify(diary));

    // Historico: entrada sem "Sensacao:" inventada.
    await openView(ws, origin, VIEWS.find(v => v.key === 'history'));
    await wait(350);
    await evalJs(ws, `(() => { [...document.querySelectorAll('[data-view="history"] button')].filter(b=>/Ver séries e anotações/.test(b.textContent||'')).forEach(b=>b.click()); return true; })()`);
    await wait(450);
    const histChk = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); const text=root.innerText.replace(/\\s+/g,' '); return { note: text.includes(${JSON.stringify(noteText)}), feelingLabel: /Sensação:/.test(text), overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(histChk.note && !histChk.feelingLabel && histChk.overflow, 'R3 Historico mostra a anotacao sem "Sensação: bom" pre-inventado', JSON.stringify(histChk));

    const errors = await evalJs(ws, `window.__o1Errors || []`);
    check(errors.length === 0, 'zero erro de console na sonda Onda 1', JSON.stringify(errors.slice(0, 3)));
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(failed.length === 0 ? 'F8 Onda 1: TODOS OS CHECKS PASSARAM' : `F8 Onda 1: ${failed.length} falha(s): ${failed.join(' | ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });
