// Verifica os quadros do boneco no app real (Chrome headless): dois temas, duas larguras,
// contraste da numeracao, comprimento da seta em px e a remada com pausa.
// Uso: node scripts/verify-motor-frames-browser.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const { DIST_DIR, ensureDist } = require('./ensure-dist.cjs');
const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const wait = ms => new Promise(r => setTimeout(r, ms));

ensureDist('frames-render');

const EXERCISES = [
  ['push-horizontal', 'pushup'],
  ['push-vertical', 'pike-pushup-joelhos'],
  ['pull-vertical', 'pullup'],
  ['pull-horizontal', 'australianpullup'],
  ['squat', 'squat'],
  ['hinge', 'ponte-gluteo'],
  ['core-flexion', 'crunch-solo'],
  ['core-plank', 'plank'],
  ['core-lever', 'dragon-flag-negativa'],
  ['mobility', 'postura-crianca'],
];
const VIEWPORTS = [
  { width: 375, height: 844 },
  { width: 1265, height: 800 },
].filter(v => !process.env.WIDTH || String(v.width) === process.env.WIDTH);
const THEMES = process.env.THEME ? process.env.THEME.split(',') : ['dark', 'light'];

const report = { runs: [], checks: [], contrast: {}, arrow: {}, stroke: {} };

// Isometricos: deslocamento real abaixo de ARROW_MOTION_FLOOR (prancha 0,5 u, mobilidade 2,4 u).
const STATIC_PATTERNS = new Set(['core-plank', 'mobility']);

function parseColor(value) {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const parts = m[1].split(',').map(Number);
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
}
function luminance({ r, g, b }) {
  const channel = c => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function startServer() {
  const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.json':'application/json', '.webp':'image/webp', '.ico':'image/x-icon', '.txt':'text/plain', '.xml':'application/xml' };
  const server = http.createServer((req, res) => {
    const cleanUrl = req.url.split('?')[0];
    let filePath = path.join(DIST_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST_DIR, 'index.html');
    fs.readFile(filePath, (err, content) => {
      if (err) { res.writeHead(500); res.end('err'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(content);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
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
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await send(ws, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
      return r.result.value;
    } catch (err) {
      lastErr = err;
      if (!/navigated or closed|Cannot find context/i.test(JSON.stringify(err))) throw err;
      await wait(500);
    }
  }
  throw lastErr;
}
async function waitFor(ws, expr, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(200);
  }
  return false;
}

async function readFrames(ws) {
  return evalJs(ws, `(() => {
    const group = document.querySelector('[role="group"][aria-label^="Movimento do padrao"]');
    if (!group) return null;
    const svgs = Array.from(group.querySelectorAll('svg[role="img"]'));
    const number = group.querySelector('.motor-frame-number');
    const numberRect = number ? number.getBoundingClientRect() : null;
    const toRgb = css => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
    };
    const arrowLine = group.querySelector('svg[aria-hidden="true"] line');
    const arrowRect = arrowLine ? arrowLine.getBoundingClientRect() : null;
    const staticDot = group.querySelector('svg[aria-hidden="true"] circle');
    const dotRect = staticDot ? staticDot.getBoundingClientRect() : null;
    const overlay = group.querySelector('svg[aria-hidden="true"]');
    const toScreen = (x, y) => {
      const p = overlay.createSVGPoint();
      p.x = x; p.y = y;
      const q = p.matrixTransform(overlay.getScreenCTM());
      return { x: q.x, y: q.y };
    };
    const lines = overlay ? Array.from(overlay.querySelectorAll('line')) : [];
    const circles = overlay ? Array.from(overlay.querySelectorAll('circle')) : [];
    const svgScale = overlay ? overlay.getScreenCTM().a : 1;
    const hexToRgb = (hex) => {
      const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
      if (!m) return { r: 0, g: 0, b: 0 };
      const n = parseInt(m[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    };
    let geom = null;
    if (lines.length) {
      const casing = lines[0];
      geom = {
        kind: 'line',
        start: toScreen(parseFloat(casing.getAttribute('x1')), parseFloat(casing.getAttribute('y1'))),
        end: toScreen(parseFloat(casing.getAttribute('x2')), parseFloat(casing.getAttribute('y2'))),
        casingWidthPx: parseFloat(casing.getAttribute('stroke-width')) * svgScale,
        greenWidthPx: parseFloat(lines[1].getAttribute('stroke-width')) * svgScale,
        casingColor: hexToRgb(casing.getAttribute('stroke')),
        greenColor: hexToRgb(lines[1].getAttribute('stroke')),
      };
    } else if (circles.length) {
      const casing = circles[0];
      const center = toScreen(parseFloat(casing.getAttribute('cx')), parseFloat(casing.getAttribute('cy')));
      geom = {
        kind: 'circle',
        center,
        radiusPx: parseFloat(casing.getAttribute('r')) * svgScale,
        casingWidthPx: parseFloat(casing.getAttribute('stroke-width')) * svgScale,
        greenWidthPx: parseFloat(circles[1].getAttribute('stroke-width')) * svgScale,
        casingColor: hexToRgb(casing.getAttribute('stroke')),
        greenColor: hexToRgb(circles[1].getAttribute('stroke')),
      };
    }
    return {
      label: group.getAttribute('aria-label'),
      number: number
        ? {
            text: number.textContent.trim(),
            color: toRgb(getComputedStyle(number).color),
            fontPx: parseFloat(getComputedStyle(number).fontSize),
            x: numberRect.left + numberRect.width / 2,
            y: numberRect.top - 2,
          }
        : null,
      arrow: arrowRect
        ? { lengthPx: Math.hypot(arrowRect.width, arrowRect.height), width: arrowRect.width, height: arrowRect.height }
        : null,
      staticMarker: dotRect
        ? { diameterPx: dotRect.width, width: dotRect.width, height: dotRect.height }
        : null,
      geom,
      frames: svgs.map((svg, index) => ({
        index,
        aria: svg.getAttribute('aria-label'),
        rendered: { width: Math.round(svg.getBoundingClientRect().width), height: Math.round(svg.getBoundingClientRect().height) },
        markup: svg.innerHTML.length,
      })),
    };
  })()`);
}

async function samplePixel(ws, x, y) {
  const shot = await send(ws, 'Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(shot.data, 'base64');
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const px = Math.max(0, Math.min(info.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(info.height - 1, Math.round(y)));
  const index = (py * info.width + px) * info.channels;
  return { r: data[index], g: data[index + 1], b: data[index + 2] };
}

async function captureRaw(ws) {
  const shot = await send(ws, 'Page.captureScreenshot', { format: 'png' });
  return sharp(Buffer.from(shot.data, 'base64')).raw().toBuffer({ resolveWithObject: true });
}

function pixelAt(img, x, y) {
  const px = Math.max(0, Math.min(img.info.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(img.info.height - 1, Math.round(y)));
  const index = (py * img.info.width + px) * img.info.channels;
  return { r: img.data[index], g: img.data[index + 1], b: img.data[index + 2] };
}

function isSkin({ r, g, b }) {
  return r > 120 && r > b + 25 && g > b && r >= g;
}

﻿/** Mede o traco sobre o cenario real: esconde a camada da seta, captura o que
 *  esta por baixo do traco e compara com as cores reais do contorno e da cor.
 *  O traco cobre exatamente esses pixels, entao a medicao e sobre pele/fundo
 *  de verdade, nao sobre o SVG. */
async function measureStroke(ws, data) {
  const geom = data.geom;
  if (!geom) return null;
  const points = [];
  if (geom.kind === 'line') {
    const dx = geom.end.x - geom.start.x;
    const dy = geom.end.y - geom.start.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const casingOffset = (geom.greenWidthPx + geom.casingWidthPx) / 4;
    for (let i = 1; i < 40; i++) {
      const t = i / 40;
      const cx = geom.start.x + dx * t;
      const cy = geom.start.y + dy * t;
      points.push({ cx, cy, sx: cx + nx * casingOffset, sy: cy + ny * casingOffset });
    }
  } else {
    const casingOffset = (geom.greenWidthPx + geom.casingWidthPx) / 4;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r = geom.radiusPx;
      points.push({
        cx: geom.center.x + Math.cos(a) * r,
        cy: geom.center.y + Math.sin(a) * r,
        sx: geom.center.x + Math.cos(a) * (r + casingOffset),
        sy: geom.center.y + Math.sin(a) * (r + casingOffset),
      });
    }
  }

  const HIDE = `(() => { const g=document.querySelector('[role="group"][aria-label^="Movimento do padrao"]'); const o=g&&g.querySelector('svg[aria-hidden="true"]'); if(o) o.style.display='none'; return true; })()`;
  const SHOW = `(() => { const g=document.querySelector('[role="group"][aria-label^="Movimento do padrao"]'); const o=g&&g.querySelector('svg[aria-hidden="true"]'); if(o) o.style.display=''; return true; })()`;
  await evalJs(ws, HIDE);
  const off = await captureRaw(ws);
  await evalJs(ws, SHOW);

  const casing = geom.casingColor;
  const green = geom.greenColor;
  const greenOverCasing = contrast(green, casing);
  const worst = { skin: Infinity, light: Infinity, dark: Infinity, all: Infinity };
  const casingWorst = { skin: Infinity, light: Infinity, dark: Infinity, all: Infinity };
  let skinPoints = 0;
  const samples = [];
  for (const p of points) {
    const bgCenter = pixelAt(off, p.cx, p.cy);
    const casingOverBg = contrast(casing, bgCenter);
    const greenOverBg = contrast(green, bgCenter);
    // Na pele e no fundo claro o contorno carrega a leitura; no fundo escuro o
    // proprio verde ja contrasta (e o contorno se funde de proposito).
    const legibility = Math.max(casingOverBg, greenOverBg);
    const cls = isSkin(bgCenter) ? 'skin' : luminance(bgCenter) < 0.06 ? 'dark' : luminance(bgCenter) > 0.45 ? 'light' : 'other';
    if (cls === 'skin') skinPoints += 1;
    for (const key of [cls, 'all']) {
      if (legibility < worst[key]) worst[key] = legibility;
      if (casingOverBg < casingWorst[key]) casingWorst[key] = casingOverBg;
    }
    if (samples.length < 3) samples.push({ cls, bgCenter, casingOverBg: +casingOverBg.toFixed(2), greenOverBg: +greenOverBg.toFixed(2) });
  }
  const round = (v) => (Number.isFinite(v) ? +v.toFixed(2) : null);
  return {
    kind: geom.kind,
    greenOverCasing: round(greenOverCasing),
    legibility: { skin: round(worst.skin), light: round(worst.light), dark: round(worst.dark), all: round(worst.all) },
    casingVsBg: { skin: round(casingWorst.skin), light: round(casingWorst.light), dark: round(casingWorst.dark), all: round(casingWorst.all) },
    skinPoints,
    points: points.length,
    samples,
  };
}

const check = (name, passed, detail = '') => {
  report.checks.push({ name, passed, detail });
  console.log(`${passed ? 'OK  ' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`);
};

async function openExercise(ws, port, exerciseId) {
  await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=exercises&ex=${exerciseId}` });
  const opened = await waitFor(ws, `Boolean(document.querySelector('[role="group"][aria-label^="Movimento do padrao"]'))`, 25000);
  if (!opened) return null;
  await wait(300);
  let data = null;
  for (let attempt = 0; attempt < 6 && !data; attempt++) {
    data = await readFrames(ws);
    if (!data) await wait(400);
  }
  if (data) {
    await evalJs(ws, `(() => { const g=document.querySelector('[role="group"][aria-label^="Movimento do padrao"]'); if(g) g.scrollIntoView({block:'center'}); return true; })()`);
    await wait(250);
    data = (await readFrames(ws)) || data;
  }
  return data;
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-frames-'));
  let server, chrome, ws;
  try {
    server = await startServer();
    const port = server.address().port;
    const cdp = await getFreePort();
    chrome = spawn(CHROME_PATH, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/`], { stdio: 'ignore' });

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
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true'); localStorage.setItem('calistheflow_onboarding_dismissed','true'); localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({name:'Teste'}));`,
    });

    for (const theme of THEMES) {
      await evalJs(ws, `(() => { const raw=localStorage.getItem('calistheflow_app_settings_v1'); const s=raw?JSON.parse(raw):{}; s.theme=${JSON.stringify(theme)}; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return s.theme; })()`);

      for (const viewport of VIEWPORTS) {
        await send(ws, 'Emulation.setDeviceMetricsOverride', { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.width < 500 });
        let frameTotal = 0;
        const patterns = [];

        for (const [patternId, exerciseId] of EXERCISES) {
          const data = await openExercise(ws, port, exerciseId);
          if (!data) { check(`${theme}/${viewport.width}: ${patternId} abriu no app`, false); continue; }

          if (process.env.SHOTS) {
            await evalJs(ws, `(() => { const g=document.querySelector('[role="group"][aria-label^="Movimento do padrao"]'); if(g) g.scrollIntoView({block:'center'}); return true; })()`);
            await wait(300);
            const shot = await send(ws, 'Page.captureScreenshot', { format: 'png' });
            fs.mkdirSync(path.join(os.tmpdir(), 'verify-motor-frames-shots'), { recursive: true });
            fs.writeFileSync(path.join(ROOT, 'verify-motor-frames-shots', `${theme}-${viewport.width}-${patternId}.png`), Buffer.from(shot.data, 'base64'));
          }

          patterns.push(data.label);
          frameTotal += data.frames.length;
          check(`${theme}/${viewport.width}: ${patternId} tem 3 quadros`, data.frames.length === 3, String(data.frames.length));

          for (const frame of data.frames) {
            check(
              `${theme}/${viewport.width}: ${patternId} quadro ${frame.index + 1} tem desenho`,
              frame.markup > 1000,
              `${frame.markup} caracteres`
            );
          }

          if (data.number) {
            const textColor = parseColor(data.number.color);
            const bg = await samplePixel(ws, data.number.x, data.number.y);
            const ratio = contrast(textColor, bg);
            const key = `${theme}/${viewport.width}`;
            report.contrast[key] ??= {};
            report.contrast[key][patternId] = { ratio: Number(ratio.toFixed(2)), color: data.number.color, fontPx: data.number.fontPx };
            check(
              `${theme}/${viewport.width}: numero de ${patternId} >= 4,5:1`,
              ratio >= 4.5,
              `${ratio.toFixed(2)}:1 (texto ${data.number.color}, fundo rgb(${bg.r},${bg.g},${bg.b}), ${data.number.fontPx}px)`
            );
          } else {
            check(`${theme}/${viewport.width}: numero de ${patternId} presente`, false);
          }

          const isStatic = STATIC_PATTERNS.has(patternId);
          if (data.arrow) {
            const key = `${theme}/${viewport.width}`;
            report.arrow[key] ??= {};
            report.arrow[key][patternId] = Number(data.arrow.lengthPx.toFixed(1));
            // Travado em px renderizado, nao na constante do SVG: baixar MIN_ARROW_UNITS
            // nao pode passar calado.
            const minPx = viewport.width === 375 ? 10 : 20;
            check(
              `${theme}/${viewport.width}: seta de ${patternId} >= ${minPx} px`,
              data.arrow.lengthPx >= minPx,
              `${data.arrow.lengthPx.toFixed(1)} px`
            );
            check(
              `${theme}/${viewport.width}: ${patternId} com deslocamento usa seta`,
              !isStatic,
              isStatic ? 'padrao isometrico desenhou seta de movimento' : 'ok'
            );
          } else if (data.staticMarker) {
            report.arrow[`${theme}/${viewport.width}`] ??= {};
            report.arrow[`${theme}/${viewport.width}`][patternId] = 0;
            const minPx = viewport.width === 375 ? 10 : 18;
            check(
              `${theme}/${viewport.width}: marcador estatico de ${patternId} >= ${minPx} px`,
              data.staticMarker.diameterPx >= minPx,
              `${data.staticMarker.diameterPx.toFixed(1)} px`
            );
            check(
              `${theme}/${viewport.width}: ${patternId} isometrico usa marcador, nao seta`,
              isStatic,
              isStatic ? 'ok' : 'padrao em movimento perdeu a seta'
            );
          } else {
            check(`${theme}/${viewport.width}: seta ou marcador de ${patternId} presente`, false);
          }

          const stroke = await measureStroke(ws, data);
          if (stroke) {
            report.stroke ??= {};
            const key = `${theme}/${viewport.width}`;
            report.stroke[key] ??= {};
            report.stroke[key][patternId] = stroke;
            check(
              `${theme}/${viewport.width}: traco de ${patternId} legivel (>= 3:1) sobre todo pixel por baixo`,
              stroke.legibility.all >= 3,
              `${stroke.legibility.all}:1 (pele ${stroke.legibility.skin ?? 'n/d'}, claro ${stroke.legibility.light ?? 'n/d'}, escuro ${stroke.legibility.dark ?? 'n/d'})`
            );
            check(
              `${theme}/${viewport.width}: contorno de ${patternId} >= 3:1 sobre a pele`,
              stroke.casingVsBg.skin === null || stroke.casingVsBg.skin >= 3,
              `${stroke.casingVsBg.skin ?? 'sem pontos de pele'}:1 em ${stroke.skinPoints} pontos`
            );
            check(
              `${theme}/${viewport.width}: cor da ${data.arrow ? 'seta' : 'argola'} de ${patternId} >= 3:1 sobre o contorno`,
              stroke.greenOverCasing >= 3,
              `${stroke.greenOverCasing}:1`
            );
          }

          report.runs.push({ theme, ...viewport, patternId, data });
        }

        check(`${theme}/${viewport.width}: 30 quadros lidos`, frameTotal === 30, String(frameTotal));
        check(`${theme}/${viewport.width}: 10 padroes`, new Set(patterns).size === 10, String(new Set(patterns).size));

        const rowData = await openExercise(ws, port, 'remada-invertida-pausa');
        check(
          `${theme}/${viewport.width}: remada com pausa e puxar horizontal`,
          Boolean(rowData) && /Puxar horizontal/i.test(rowData.label) && rowData.frames.length === 3,
          rowData ? `${rowData.label} | ${rowData.frames.length} quadros` : 'sem quadros'
        );
      }
    }

    fs.writeFileSync(path.join(os.tmpdir(), 'verify-motor-frames.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(os.tmpdir(), 'verify-motor-frames-summary.json'), JSON.stringify({ contrast: report.contrast, arrow: report.arrow, stroke: report.stroke }, null, 2));
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) chrome.kill();
    if (server) await new Promise(r => server.close(r));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  const failed = report.checks.filter(c => !c.passed);
  console.log(`\nVerificacoes: ${report.checks.length} | falhas: ${failed.length}`);
  if (failed.length > 0) { console.error(failed.map(f => '- ' + f.name + ' ' + f.detail).join('\n')); process.exit(1); }
  console.log('Quadros validados no navegador. Relatorio: ' + path.join(os.tmpdir(), 'verify-motor-frames.json'));
}

run().catch(err => { console.error(err); process.exitCode = 1; });