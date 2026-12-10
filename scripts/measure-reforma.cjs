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

async function waitFor(ws, expr, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await evalJs(ws, expr)) return true; } catch {}
    await wait(200);
  }
  return false;
}

const MEASURE = `(() => {
  const box = el => el ? (r => ({ t: +r.top.toFixed(1), b: +r.bottom.toFixed(1), h: +r.height.toFixed(1), w: +r.width.toFixed(1) }))(el.getBoundingClientRect()) : null;
  const q = s => document.querySelector(s);
  const view = q('[data-view]');
  const main = q('main');
  const header = q('header');
  const nav = q('nav[aria-label="Navegação principal"]');
  const hero = q('[data-block="treino"]');
  const shortcuts = q('[data-block="atalhos"]');
  const strip = q('[data-block="fisico"]');
  const tip = q('[data-block="dica"]');
  const saudacao = q('[data-block="saudacao"]');
  const cards = [...document.querySelectorAll('[data-view="home"] h1, [data-view="home"] > div, [data-view="home"] > nav, [data-view="home"] > button')];
  const small = [...document.querySelectorAll('button, a, input, [role="tab"]')]
    .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44); })
    .map(el => ({ tag: el.tagName, label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), h: +el.getBoundingClientRect().height.toFixed(1), w: +el.getBoundingClientRect().width.toFixed(1) }));
  const textEls = [...document.querySelectorAll('p,span,h1,h2,button,summary')].filter(el => {
    const t = (el.textContent || '').trim();
    if (!t) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && parseFloat(getComputedStyle(el).fontSize) < 12;
  }).map(el => ({ t: (el.textContent || '').trim().slice(0, 24), fs: getComputedStyle(el).fontSize }));
  return {
    view: view && view.getAttribute('data-view'),
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    main: box(main),
    header: box(header),
    nav: box(nav),
    hero: box(hero),
    saudacao: box(saudacao),
    shortcuts: box(shortcuts),
    strip: box(strip),
    tip: box(tip),
    heroText: hero ? hero.innerText.replace(/\\s+/g, ' ').slice(0, 120) : null,
    heroTitle: box(q('[data-block="treino"] h2')),
    banners: [...document.querySelectorAll('body > div > div, header + *')].filter(el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.width > 0 && el.previousElementSibling; }).slice(0, 3).map(el => ({ t: (el.textContent || '').trim().slice(0, 40), h: +el.getBoundingClientRect().height.toFixed(1) })),
    endContent: view ? +view.getBoundingClientRect().bottom.toFixed(1) : null,
    smallTargets: small,
    smallText: textEls.slice(0, 10),
    bodyText: document.body.innerText.slice(0, 80).replace(/\\s+/g, ' '),
  };
})()`;

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9300 + Math.floor(Math.random() * 300);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-reforma-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/`], { stdio: 'ignore' });

  let ws;
  try {
    let targets = [];
    for (let i = 0; i < 50; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json();
        if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch {}
      await wait(300);
    }
    const page = targets.find(t => t.type === 'page');
    ws = await connect(page.webSocketDebuggerUrl);
    await send(ws, 'Page.enable');
    await send(ws, 'Runtime.enable');
    await wait(500);
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true'); localStorage.setItem('calistheflow_onboarding_dismissed','true'); localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]})); localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
      const mk = (id, daysAgo, muscles, pr) => { const t = new Date(Date.now() - daysAgo*86400000).toISOString(); return { id, routineId: 'r1', routineTitle: 'Treino', startTime: t, endTime: t, durationSeconds: 1800, exercises: [], totalSetsCompleted: 12, totalRepsCompleted: 80, totalIsometricSeconds: 60, musclesWorked: muscles, newPRs: pr ? [{ exerciseId: pr[0], exerciseName: pr[1], type: 'reps', value: pr[2], achievedAt: t }] : [] }; };
      localStorage.setItem('calistheflow_history_v1', JSON.stringify([
        mk('s1', 18, ['peito','ombros','abdomen'], ['flexao','Flexão',20]),
        mk('s2', 12, ['costas','biceps'], ['barra','Barra fixa',5]),
        mk('s3', 5, ['quadriceps','gluteos'], null),
        mk('s4', 1, ['peito','triceps'], ['flexao','Flexão',24])
      ]));`,
    });

    let patched = false;
    for (const vp of [{ w: 375, h: 844 }, { w: 1265, h: 800 }]) {
      await send(ws, 'Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: vp.w < 600 });
      await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
      if (!await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000)) throw new Error('home não carregou');
      await wait(500);
      if (!patched) {
        await evalJs(ws, `(() => {
          const key = 'calistheflow_weekly_plan_v1';
          const p = JSON.parse(localStorage.getItem(key));
          const today = new Date().getDay();
          const d = p.days.find(x => x.dayOfWeek === today);
          const src = p.days.find(x => x.isActive && x.blocks.length > 0);
          if (d && src) { d.isActive = true; d.blocks = src.blocks; d.name = 'Empurrar e core'; d.targetDurationMinutes = 45; }
          localStorage.setItem(key, JSON.stringify(p));
          return true;
        })()`);
        patched = true;
        await send(ws, 'Page.reload');
        if (!await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`, 25000)) throw new Error('home não recarregou');
        await wait(500);
      }
      for (const tab of ['Início', 'Treinos', 'Meu físico', 'Perfil']) {
        if (tab !== 'Início') {
          await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'')==='Aba ${tab}'); b.click(); return true; })()`);
          await wait(400);
        }
        const m = await evalJs(ws, MEASURE);
        console.log(`\n=== ${vp.w}x${vp.h} · ${tab} ===`);
        console.log(JSON.stringify(m, null, 1));
      }
    }
  console.log('\n=== Rotas antigas ===');
    for (const route of ['/?shortcut=exercises', '/?shortcut=today', '/?shortcut=routines', '/?shortcut=history', '/?ex=nao-existe', '/#exercicio-nao-existe']) {
      await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}${route}` });
      await wait(1200);
      const info = await evalJs(ws, `({ url: location.pathname + location.search + location.hash, text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 90) })`);
      console.log(route, '=>', info.text);
    }
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) chrome.kill();
    await new Promise(r => server.close(r));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch(e => { console.error(e); process.exitCode = 1; });