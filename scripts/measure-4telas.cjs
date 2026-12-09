// Mede alvos de toque, texto miudo, contraste e altura nas 4 telas restantes.
// Uso: node scripts/measure-4telas.cjs [saida.json]
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIST_DIR = path.resolve(__dirname, '../dist');
const OUT = process.argv[2] || path.resolve(__dirname, '../measure-4telas.json');

const wait = ms => new Promise(r => setTimeout(r, ms));

function startServer(port) {
  const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.json':'application/json', '.webp':'image/webp', '.ico':'image/x-icon' };
  const server = http.createServer((req, res) => {
    let cleanUrl = req.url.split('?')[0];
    if (cleanUrl.startsWith('/calisteflow/')) cleanUrl = cleanUrl.replace('/calisteflow/', '/');
    let filePath = path.join(DIST_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!fs.existsSync(filePath)) filePath = path.join(DIST_DIR, 'index.html');
    fs.readFile(filePath, (err, content) => {
      if (err) { res.writeHead(500); res.end('err'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(content);
    });
  });
  return new Promise(resolve => server.listen(port, () => resolve(server)));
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
  const r = await send(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result.value;
}

async function waitFor(ws, expr, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(250);
  }
  return false;
}

function seedHistory() {
  const now = Date.now();
  const day = 86400000;
  const mk = (i, title, daysAgo, dur) => ({
    id: `seed-${i}`,
    routineId: 'seed-routine',
    routineTitle: title,
    startTime: new Date(now - daysAgo * day).toISOString(),
    endTime: new Date(now - daysAgo * day + dur * 1000).toISOString(),
    durationSeconds: dur,
    exercises: [],
    totalSetsCompleted: 9,
    totalRepsCompleted: 88,
    totalIsometricSeconds: 30,
    perceivedEffort: 7,
    musclesWorked: ['peito', 'ombro', 'triceps'],
  });
  const history = [
    mk(1, 'Push (Peito, Ombro e Tríceps)', 1, 2700),
    mk(2, 'Pull (Costas e Bíceps)', 3, 2400),
    mk(3, 'Pernas Completo', 5, 3000),
    mk(4, 'Push (Peito, Ombro e Tríceps)', 8, 2550),
    mk(5, 'Core e Mobilidade', 11, 1500),
    mk(6, 'Pull (Costas e Bíceps)', 15, 2280),
  ];
  const seeded = {
    'calistheflow_history_v1': JSON.stringify(history),
    'calistheflow_health_disclaimer_accepted_v1': 'true',
    'calistheflow_onboarding_dismissed': 'true',
    'calistheflow_user_profile_v1': JSON.stringify({ name: 'Atlas', level: 'intermediario', goals: ['forca'] }),
  };
  return 'if(!localStorage.getItem("calistheflow_app_settings_v1")) localStorage.setItem("calistheflow_app_settings_v1", JSON.stringify({theme:"dark"}));\n' +
    Object.entries(seeded).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n');
}

const MEASURE = `(() => {
  const vw = innerWidth;
  const scope = window.__measureRoot || document;
  const isModal = Boolean(window.__measureRoot);
  const docH = isModal ? innerHeight : document.documentElement.scrollHeight;
  const isVisible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0) return false;
    if (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0') return false;
    if (el.closest('[hidden],[aria-hidden="true"]')) return false;
    return r.bottom > 0 && r.top < docH;
  };
  const label = el => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 46);

  const interactive = Array.from(scope.querySelectorAll('button,a,[role="button"],input,select,textarea'))
    .filter(isVisible)
    .map(el => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), label: label(el), w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(1), html: el.outerHTML.slice(0, 150) };
    });
  const smallTargets = interactive.filter(t => t.w < 43.9 || t.h < 43.9);

  const parseRGB = s => {
    if (!s || s === 'none' || s === 'transparent') return null;
    try {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#010203';
      ctx.fillStyle = s;
      if (ctx.fillStyle === '#010203' && s.replace(/\s/g, '').toLowerCase() !== '#010203') return null;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (!d[3]) return null;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    } catch { return null; }
  };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return +( (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) ).toFixed(2); };
  const bgOf = el => {
    const layers = [];
    let base = null;
    let node = el;
    while (node) {
      const s = getComputedStyle(node);
      const img = s.backgroundImage;
      if (img && img !== 'none') {
        const m = img.match(/rgba?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|#[0-9a-fA-F]{6}/);
        if (m) {
          const c = parseRGB(m[0]);
          if (c && c.a >= 0.99) { base = c; break; }
        }
      }
      const c = parseRGB(s.backgroundColor);
      if (c && c.a >= 0.99) { base = c; break; }
      if (c && c.a > 0.01) layers.push(c);
      if (node === document.body) break;
      node = node.parentElement;
    }
    if (!base) {
      const bodyColor = parseRGB(getComputedStyle(document.body).backgroundColor);
      base = bodyColor && bodyColor.a >= 0.99 ? bodyColor : { r: 248, g: 250, b: 252, a: 1 };
    }
    base = { ...base, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) {
      const top = layers[i];
      base = {
        r: Math.round(top.r * top.a + base.r * (1 - top.a)),
        g: Math.round(top.g * top.a + base.g * (1 - top.a)),
        b: Math.round(top.b * top.a + base.b * (1 - top.a)),
        a: 1,
      };
    }
    return base;
  };

  const textNodes = Array.from(scope.querySelectorAll('*')).filter(el => {
    const hasOwnText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!hasOwnText || !isVisible(el)) return false;
    return true;
  });
  const smallText = [];
  const readingSmall = [];
  const lowContrast = [];
  const contrastUnknown = [];
  const allRatios = [];
  for (const el of textNodes) {
    const s = getComputedStyle(el);
    const size = parseFloat(s.fontSize);
    const txt = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
    const upper = s.textTransform === 'uppercase' || (txt === txt.toUpperCase() && /[A-ZÀ-Ú]/.test(txt));
    const isMicro = upper && txt.length <= 24;
    if (size < 12) {
      smallText.push({ text: txt, size, micro: isMicro });
      if (!(isMicro && size >= 11)) readingSmall.push({ text: txt, size });
    }
    if (s.visibility === 'hidden' || s.color === 'rgba(0, 0, 0, 0)') continue;
    const fg = parseRGB(s.color);
    const bg = bgOf(el);
    if (!fg) continue;
    if (!bg) { contrastUnknown.push({ text: txt, size, color: s.color }); continue; }
    const r = ratio(fg, bg);
    allRatios.push({ text: txt, size, ratio: r, color: s.color, bg: 'rgb(' + bg.r + ',' + bg.g + ',' + bg.b + ')' });
    if (r < 4.5) lowContrast.push({ text: txt, size, ratio: r, color: s.color, bg: 'rgb(' + bg.r + ',' + bg.g + ',' + bg.b + ')', bgc: s.backgroundColor, match: el.matches('html.theme-light .bg-slate-950\\\\/85'), cls: String(el.className || '').slice(0, 160), parentCls: String(el.parentElement?.className || '').slice(0, 160) });
  }

  const clipped = textNodes.map(el => {
    const cs = getComputedStyle(el);
    if (cs.textOverflow === 'ellipsis' || el.classList.contains('truncate')) return null;
    const over = el.scrollWidth - el.clientWidth;
    if (over <= 1) return null;
    return { text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 46), over, w: +el.getBoundingClientRect().width.toFixed(1), need: el.scrollWidth, cls: String(el.className || '').slice(0, 80) };
  }).filter(Boolean);

  return {
    nameCols: Array.from(scope.querySelectorAll('.truncate')).map(el=>({w:+el.getBoundingClientRect().width.toFixed(1),text:(el.textContent||'').trim().slice(0,40)})),
    footerButtons: Array.from(scope.querySelectorAll('button')).filter(b=>/Cancelar|Salvar/.test(b.textContent||'')).map(b=>{const r=b.getBoundingClientRect();return {t:(b.textContent||'').trim().slice(0,20),top:+r.top.toFixed(1),bottom:+r.bottom.toFixed(1),h:+r.height.toFixed(1)};}),
    fieldBorders: (() => {
      const fields = Array.from(scope.querySelectorAll('input,select,textarea')).filter(isVisible).filter(el => !['range','checkbox','radio','hidden'].includes(el.type));
      return fields.map(el => {
        const cs = getComputedStyle(el);
        const bc = parseRGB(cs.borderTopColor) || parseRGB(cs.borderLeftColor);
        const pbg = bgOf(el.parentElement || el);
        const br = bc && pbg ? ratio(bc, pbg) : null;
        return { tag: el.tagName.toLowerCase(), type: el.type || '', border: cs.borderTopColor, bw: cs.borderTopWidth, ratio: br, low: br !== null && br < 1.5 };
      });
    })(),
    clipped,
    clippedCount: clipped.length,
    viewport: vw + 'x' + innerHeight,
    isModal,
    scrollHeight: isModal ? scope.scrollHeight : docH,
    panelClientHeight: isModal ? scope.clientHeight : null,
    horizontalOverflow: document.documentElement.scrollWidth - vw,
    interactiveCount: interactive.length,
    smallTargets,
    smallTargetCount: smallTargets.length,
    smallTextCount: smallText.length,
    readingSmall,
    readingSmallCount: readingSmall.length,
    lowContrastCount: lowContrast.length,
    lowContrast: lowContrast.slice(0, 12),
    contrastUnknownCount: contrastUnknown.length,
    probe: ['oklch(0.98 0.005 240 / 0.95)', 'rgba(255,255,255,0.95)', 'oklch(0.7 0.15 160)'].map(s => [s, parseRGB(s)]),
    probeEls: (() => { const g = document.querySelector('.glass-card'); return g ? [getComputedStyle(document.body).backgroundColor, getComputedStyle(g).backgroundColor, getComputedStyle(g).backgroundImage] : []; })(),
    worst: allRatios.sort((a, b) => a.ratio - b.ratio).slice(0, 8),
    dock: (() => { const n = document.querySelector('nav'); if (!n) return null; const r = n.getBoundingClientRect(); return { top: +r.top.toFixed(1), height: +r.height.toFixed(1), bottom: +r.bottom.toFixed(1) }; })(),
    bodyText: document.body.innerText.slice(0, 120).replace(/\\s+/g, ' '),
  };
})()`;

const TABS = [
  { key: 'rotinas', label: 'Aba Rotinas' },
  { key: 'semana', label: 'Aba Planejador da Semana' },
  { key: 'biblioteca', label: 'Aba Biblioteca de Exercícios' },
  { key: 'historico', label: 'Aba Histórico e Progresso' },
  { key: 'home', label: 'Home - Treinar hoje' },
];
const VIEWPORTS = [
  { w: 375, h: 844 },
  { w: 1265, h: 800 },
];

const MODALS = [
  { key: 'rotinas-detalhe', tab: 'rotinas', open: `(() => { const h=document.querySelector('.view-4telas h2, .view-4telas h3'); if(!h) return false; h.click(); return true; })()` },
  { key: 'rotinas-editor', tab: 'rotinas', open: `(() => { const b=[...document.querySelectorAll('.view-4telas button')].find(x=>x.textContent.includes('Nova Rotina')); if(!b) return false; b.click(); return true; })()` },
  { key: 'rotinas-share', tab: 'rotinas', open: `(() => { const b=document.querySelector('.view-4telas [aria-label="Compartilhar ficha"]'); if(!b) return false; b.click(); return true; })()` },
  { key: 'semana-dia', tab: 'semana', open: `(() => { const b=[...document.querySelectorAll('.view-4telas button')].find(x=>x.textContent.trim()==='Editar'); if(!b) return false; b.click(); return true; })()` },
  { key: 'biblioteca-detalhe', tab: 'biblioteca', open: `(() => { const b=[...document.querySelectorAll('.view-4telas button')].find(x=>x.textContent.includes('Detalhes')); if(!b) return false; b.click(); return true; })()` },
  { key: 'historico-expandido', tab: 'historico', inline: true, open: `(() => { const b=[...document.querySelectorAll('.view-4telas button')].find(x=>x.textContent.includes('Ver detalhamento')); if(!b) return false; b.click(); return true; })()` },
];

const SCOPE_SET = `(() => {
  const overlays = Array.from(document.querySelectorAll('div')).filter(el => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.position === 'fixed' && r.width > 100 && r.height > 100 && s.visibility !== 'hidden' && Number(s.zIndex) >= 50;
  });
  const ov = overlays[overlays.length - 1];
  if (!ov) return false;
  const cands = Array.from(ov.querySelectorAll('*')).filter(el => {
    const s = getComputedStyle(el);
    return (s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2;
  });
  window.__measureRoot = ov;
  return true;
})()`;

const SCOPE_INLINE = `(() => { window.__measureRoot = document.querySelector('.view-4telas'); return Boolean(window.__measureRoot); })()`;

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-measure-'));
  let server, chrome, ws;
  const result = { dark: {}, light: {} };
  try {
    server = await startServer(0);
    const port = server.address().port;
    const cdp = await getFreePort();
    const url = `http://127.0.0.1:${port}/calisteflow/`;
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
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: seedHistory() });

    const seeded = await waitFor(ws, `Boolean(document.querySelector('#root')?.children.length)`, 25000);
    if (!seeded) throw new Error('app not ready');
    await evalJs(ws, `localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true'); localStorage.setItem('calistheflow_onboarding_dismissed','true'); location.reload(); true`);
    await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Aba Rotinas"]'))`, 25000);

    for (const theme of ['dark', 'light']) {
      await evalJs(ws, `(() => { const k='calistheflow_app_settings_v1'; const s=JSON.parse(localStorage.getItem(k)||'{}'); s.theme='${theme}'; localStorage.setItem(k, JSON.stringify(s)); location.reload(); return true; })()`).catch(() => null);
      await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Aba Rotinas"]'))`, 25000);
      await wait(600);
      result[theme][`html.class`] = await evalJs(ws, `document.documentElement.className`);

      for (const vp of VIEWPORTS) {
        await send(ws, 'Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.w < 600 });
        await wait(500);
        for (const tab of TABS) {
          if (process.env.MODALS_ONLY) break;
          const ok = await evalJs(ws, `(() => { const want=${JSON.stringify(tab.label)}; const b=Array.from(document.querySelectorAll('nav button')).find(x=>x.getAttribute('aria-label')===want) || Array.from(document.querySelectorAll('nav button')).find(x=>(x.getAttribute('aria-label')||'').startsWith(want.split(' ')[0])); if(!b) return false; b.click(); return true; })()`);
          if (!ok) throw new Error('tab missing ' + tab.label);
          await wait(450);
          const m = await evalJs(ws, MEASURE);
          if (process.env.SHOT) {
            const shot = await send(ws, 'Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(path.resolve(__dirname, `../shot-${theme}-${tab.key}-${vp.w}.png`), Buffer.from(shot.data, 'base64'));
          }
          result[theme][tab.key] = result[theme][tab.key] || {};
          result[theme][tab.key][vp.w + 'x' + vp.h] = m;
          console.log(`[${theme}] ${tab.key} ${vp.w}x${vp.h}: scroll=${m.scrollHeight} alvos<44=${m.smallTargetCount} texto<12=${m.readingSmallCount} contraste<4.5=${m.lowContrastCount} cortados=${m.clippedCount}`);
          if (m.readingSmallCount) console.log('   texto:', m.readingSmall.map(t => `${t.size}px "${t.text}"`).join(' | '));
          if (m.smallTargetCount) console.log('   alvos:', m.smallTargets.map(t => `${t.w}x${t.h} "${t.label}"`).join(' | '));
        }

        for (const md of MODALS) {
          const tabDef = TABS.find(t => t.key === md.tab);
          await evalJs(ws, `window.__measureRoot=null; true`);
          await send(ws, 'Page.reload');
          await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Aba Rotinas"]'))`, 25000);
          await wait(400);
          const tabOk = await evalJs(ws, `(() => { const want=${JSON.stringify(tabDef.label)}; const b=Array.from(document.querySelectorAll('nav button')).find(x=>x.getAttribute('aria-label')===want) || Array.from(document.querySelectorAll('nav button')).find(x=>(x.getAttribute('aria-label')||'').startsWith(want.split(' ')[0])); if(!b) return false; b.click(); return true; })()`);
          if (!tabOk) throw new Error('modal tab missing ' + md.key);
          await wait(400);
          const opened = await evalJs(ws, md.open);
          await wait(650);
          const scoped = opened && await evalJs(ws, md.inline ? SCOPE_INLINE : SCOPE_SET);
          if (!scoped) {
            console.log(`[${theme}] ${md.key} ${vp.w}x${vp.h}: ABRIU=${opened} escopo=false`);
            continue;
          }
          const mm = await evalJs(ws, MEASURE);
          await evalJs(ws, `window.__measureRoot=null; true`).catch(() => null);
          result[theme][md.key] = result[theme][md.key] || {};
          result[theme][md.key][vp.w + 'x' + vp.h] = mm;
          console.log(`[${theme}] ${md.key} ${vp.w}x${vp.h}: scroll=${mm.scrollHeight} client=${mm.panelClientHeight} alvos<44=${mm.smallTargetCount} texto<12=${mm.readingSmallCount} contraste<4.5=${mm.lowContrastCount} cortados=${mm.clippedCount}`);
          if (mm.readingSmallCount) console.log('   texto:', mm.readingSmall.map(t => `${t.size}px "${t.text}"`).join(' | '));
          if (mm.smallTargetCount) console.log('   alvos:', mm.smallTargets.map(t => `${t.w}x${t.h} "${t.label}"`).join(' | '));
        }
      }
    }
    } finally {
    try { fs.writeFileSync(OUT, JSON.stringify(result, null, 2)); console.log('saved', OUT); } catch (e) { console.error(e); }
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) chrome.kill();
    if (server) await new Promise(r => server.close(r));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch(e => { console.error(e); process.exitCode = 1; });