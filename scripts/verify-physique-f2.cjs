/**
 * Prova em navegador da UI da Fase 2 (Meu físico):
 * atributos reais, detalhe, avaliações (mobilidade), medidas com validação,
 * alvos >= 44 px, sem overflow horizontal e sem palavra gamer.
 * Uso: npm run build && node scripts/verify-physique-f2.cjs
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

const SEED = `if (!localStorage.getItem('calistheflow_f2_seeded')) {
  localStorage.setItem('calistheflow_f2_seeded','1');
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
  const mk = (id, daysAgo) => {
    const t = new Date(Date.now() - daysAgo*86400000).toISOString();
    return { id, routineId:'r1', routineTitle:'Treino', startTime:t, endTime:t, durationSeconds:1800,
      exercises:[{exerciseId:'plank', exerciseName:'Prancha', completed:true, sets:[{setNumber:1, completedSeconds:60, completed:true}]}],
      totalSetsCompleted:12, totalRepsCompleted:80, totalIsometricSeconds:60, musclesWorked:['peito'], newPRs:[] };
  };
  localStorage.setItem('calistheflow_history_v1', JSON.stringify([
    mk('s1',36), mk('s2',30), mk('s3',24), mk('s4',18), mk('s5',12), mk('s6',6), mk('s7',2)
  ]));
  localStorage.setItem('calistheflow_strength_assessments_v1', JSON.stringify([
    { id:'sa_seed', date:new Date(Date.now()-10*86400000).toISOString(),
      scores:{push:50,pull:50,core:50,legs:50,dip:50},
      rawValues:{pushups:30,pullups:8,dips:12,squats:40,plankSeconds:120},
      overallScore:50, level:'Intermediário' }
  ]));
}`;

const SEED_IDB = `(async () => {
  await new Promise(r => setTimeout(r, 300));
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('calisteflow_db_v2');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const now = new Date().toISOString();
  const d30 = new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  const today = new Date().toISOString().slice(0,10);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['assessments','measurements'], 'readwrite');
    tx.objectStore('assessments').put({ id:'mob_seed', date:today, kind:'mobility', protocol:'mobility-2-v1',
      raw:{sitReachCm:15, shoulderReachLCm:-20, shoulderReachRCm:-5}, context:{sex:'female',age:30},
      createdAt:now, updatedAt:now, schemaVersion:3 });
    tx.objectStore('assessments').put({ id:'ctrl_seed', date:today, kind:'control', protocol:'control-3-holds-v1',
      raw:{hollowSeconds:45, lsitSeconds:20, shoulderTapSeconds:15}, createdAt:now, updatedAt:now, schemaVersion:3 });
    tx.objectStore('measurements').put({ id:'bm_seed', date:d30, measuredAt:new Date(Date.now()-30*86400000).toISOString(),
      weightKg:76.1, heightCm:178, circumferencesCm:{waist:84}, source:'manual', createdAt:now, updatedAt:now, schemaVersion:3 });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return true;
})()`;

const PAGE_STATE = `(() => {
  const q = s => document.querySelector(s);
  const txt = el => el ? el.innerText.replace(/\\s+/g,' ').trim() : '';
  const attrs = {};
  document.querySelectorAll('[data-attribute]').forEach(el => {
    attrs[el.getAttribute('data-attribute')] = { text: txt(el), h: +el.getBoundingClientRect().height.toFixed(1), w: +el.getBoundingClientRect().width.toFixed(1) };
  });
  const small = [...document.querySelectorAll('[data-view="fisico"] button, [data-view="fisico"] a, [data-view="fisico"] input, [data-view="fisico"] select, [data-view="fisico"] summary')]
    .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44); })
    .map(el => ({ label:(el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,30), h:+el.getBoundingClientRect().height.toFixed(1), w:+el.getBoundingClientRect().width.toFixed(1) }));
  const body = getComputedStyle(document.body).backgroundColor;
  return {
    title: txt(q('[data-view="fisico"] h1')),
    attrs,
    mainText: txt(q('[data-view="fisico"]')),
    small,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    body,
    hasPending: /pendente/i.test(txt(q('[data-view="fisico"]'))),
    gridCols: (() => { const g = q('.attr-grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0; })(),
  };
})()`;

const SHEET_STATE = `(() => {
  const d = document.querySelector('[role="dialog"]');
  if (!d) return null;
  const txt = d.innerText.replace(/\\s+/g,' ').trim();
  const big = [...d.querySelectorAll('p')].find(p => parseFloat(getComputedStyle(p).fontSize) >= 38);
  return {
    text: txt.slice(0, 240),
    has30: /30 dias:|Sem comparação no período/.test(txt),
    has90: /90 dias:/.test(txt),
    big: big ? { text: big.textContent, size: getComputedStyle(big).fontSize } : null,
    chart: Boolean(d.querySelector('[role="img"]')),
    buttons: [...d.querySelectorAll('button')].map(b => (b.getAttribute('aria-label')||b.textContent||'').trim()).filter(Boolean),
    small: [...d.querySelectorAll('button, input, select, summary')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44);
    }).map(el => ({ label:(el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,24), h:+el.getBoundingClientRect().height.toFixed(1), w:+el.getBoundingClientRect().width.toFixed(1) })),
  };
})()`;

function setInputExpr(labelText, value, kind = 'input') {
  return `(() => {
    const d = document.querySelector('[role="dialog"]');
    const label = [...d.querySelectorAll('label')].find(l => l.textContent.trim().startsWith(${JSON.stringify(labelText)}))
      || [...d.querySelectorAll('label')].find(l => l.textContent.includes(${JSON.stringify(labelText)}));
    const el = label && label.querySelector(${JSON.stringify(kind)});
    if (!el) throw new Error('campo nao encontrado: ' + ${JSON.stringify(labelText)});
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return el.value;
  })()`;
}

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9600 + Math.floor(Math.random() * 300);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-f2-'));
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

    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await waitFor(ws, `localStorage.getItem('calistheflow_schema_version') === '3'`);
    await evalJs(ws, SEED_IDB);

    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Meu f')); if(!b) throw new Error('aba fisico'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-attribute]'))`);
    await wait(500);

    const main = await evalJs(ws, PAGE_STATE);
    console.log('\n=== Meu fisico 375x844 ===');
    console.log(JSON.stringify({ title: main.title, attrs: Object.fromEntries(Object.entries(main.attrs).map(([k,v])=>[k, v.text])), small: main.small, overflowX: main.overflowX, body: main.body }, null, 1));
    check(main.title === 'Meu físico', 'titulo Meu fisico', main.title);
    check(Object.keys(main.attrs).length === 5, '5 atributos na grade', Object.keys(main.attrs).join(','));
    check(/\d/.test(main.attrs.forca.text), 'Forca com numero real', main.attrs.forca.text);
    check(/\d/.test(main.attrs.mobilidade.text), 'Mobilidade com numero apos bateria', main.attrs.mobilidade.text);
    check(/\d/.test(main.attrs.controle.text), 'Controle com numero apos teste formal', main.attrs.controle.text);
    check(!/\b(XP|level|desbloquear|badge|medalha|subir de n[ií]vel)\b/i.test(main.mainText), 'sem palavra gamer', '');
    check(main.small.length === 0, 'alvos >= 44 px na tela principal', JSON.stringify(main.small));
    check(main.overflowX <= 1, 'sem overflow horizontal', String(main.overflowX));
    check(main.body === 'rgb(10, 10, 10)', 'body neutro', main.body);

    // Texto grande: grade 2 colunas e sem overflow horizontal
    await evalJs(ws, `document.documentElement.classList.add('cf-large-text'); true`);
    const large = await evalJs(ws, PAGE_STATE);
    check(large.gridCols === 2, 'texto grande deixa a grade em 2 colunas', String(large.gridCols));
    check(large.overflowX <= 1, 'texto grande sem overflow horizontal', String(large.overflowX));
    await evalJs(ws, `document.documentElement.classList.remove('cf-large-text'); true`);

    // Detalhe de Força
    await evalJs(ws, `document.querySelector('[data-attribute="forca"]').click()`);
    await waitFor(ws, `document.querySelector('[role="dialog"]') && /Como é calculado/.test(document.querySelector('[role="dialog"]').innerText)`);
    const detail = await evalJs(ws, SHEET_STATE);
    console.log('\n=== Detalhe Forca ===');
    console.log(JSON.stringify({ big: detail.big, chart: detail.chart, text: detail.text.slice(0,160), small: detail.small }, null, 1));
    check(detail.big && parseFloat(detail.big.size) >= 38, 'numero grande no detalhe', detail.big && detail.big.size);
    check(detail.chart, 'grafico de 8 semanas com role img', '');
    check(detail.has30, 'comparacao de 30 dias', '');
    check(detail.small.length === 0, 'alvos >= 44 px no detalhe', JSON.stringify(detail.small));
    await evalJs(ws, `[...document.querySelectorAll('[role="dialog"] button')].find(b => b.getAttribute('aria-label') === 'Fechar').click()`);
    await wait(300);

    // Hub + Mobilidade
    await evalJs(ws, `document.querySelector('[data-action="assessments"]').click()`);
    await waitFor(ws, `document.querySelectorAll('[data-assessment]').length === 3`);
    check(true, 'hub com 3 avaliacoes', '');
    await evalJs(ws, `document.querySelector('[data-assessment="mobility"]').click()`);
    await waitFor(ws, `document.querySelector('[role="dialog"]') && document.querySelector('[data-action="save-assessment"]')`);
    const formSmall = await evalJs(ws, SHEET_STATE);
    check(formSmall.small.length === 0, 'alvos >= 44 px no formulario de avaliacao', JSON.stringify(formSmall.small));
    await evalJs(ws, `document.querySelector('[data-action="save-assessment"]').click()`);
    await wait(300);
    const invalidMob = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText`);
    check(/Alcance sentado/.test(invalidMob), 'mobilidade bloqueia campo vazio', '');
    await evalJs(ws, setInputExpr('Sentar e alcançar', '12'));
    await evalJs(ws, setInputExpr('Esquerdo', '-8'));
    await evalJs(ws, setInputExpr('Direito', '-4'));
    await evalJs(ws, setInputExpr('Sexo', 'female', 'select'));
    await evalJs(ws, setInputExpr('Idade', '32'));
    await evalJs(ws, `document.querySelector('[data-action="save-assessment"]').click()`);
    await wait(1200);
    check(!(await evalJs(ws, `Boolean(document.querySelector('[role="dialog"]'))`)), 'formulario de mobilidade fecha ao salvar', '');
    const afterMob = await evalJs(ws, PAGE_STATE);
    check(/\d/.test(afterMob.attrs.mobilidade.text), 'mobilidade recalcula apos salvar', afterMob.attrs.mobilidade.text);

    // Controle: cronometro nos 3 holds
    await evalJs(ws, `document.querySelector('[data-action="assessments"]').click()`);
    await waitFor(ws, `document.querySelector('[data-assessment="control"]')`);
    await evalJs(ws, `document.querySelector('[data-assessment="control"]').click()`);
    await waitFor(ws, `document.querySelectorAll('[data-action^="timer-"]').length === 3`);
    const timers = await evalJs(ws, `document.querySelectorAll('[data-action^="timer-"]').length`);
    check(timers === 3, 'cronometro nos 3 holds do controle', String(timers));
    check(/Iniciar cronômetro/.test(await evalJs(ws, `document.querySelector('[role="dialog"]').innerText`)), 'botao de cronometro visivel', '');
    await evalJs(ws, `document.querySelector('[role="dialog"] header button[aria-label="Fechar"]').click()`);
    await wait(300);

    // Medidas: validacao e grafico
    await evalJs(ws, `document.querySelector('[data-action="measurements"]').click()`);
    await waitFor(ws, `document.querySelector('[data-action="open-measurement-form"]')`);
    await evalJs(ws, `document.querySelector('[data-action="open-measurement-form"]').click()`);
    await waitFor(ws, `document.querySelector('[data-action="save-measurement"]')`);
    await evalJs(ws, setInputExpr('Peso', '500'));
    await evalJs(ws, `document.querySelector('[data-action="save-measurement"]').click()`);
    await wait(300);
    const invalidWeight = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText`);
    check(/Peso deve ficar entre 20 e 400/.test(invalidWeight), 'medida bloqueia peso fora da faixa', '');
    await evalJs(ws, setInputExpr('Peso', '74,2'));
    await evalJs(ws, setInputExpr('Altura', '178'));
    await evalJs(ws, setInputExpr('Cintura', '82'));
    const fatBefore = await evalJs(ws, `[...document.querySelectorAll('[role="dialog"] label')].some(l => l.textContent.trim().startsWith('% de gordura'))`);
    check(!fatBefore, '% de gordura escondido sem metodo', '');
    await evalJs(ws, setInputExpr('Método de % de gordura', 'bioimpedância', 'select'));
    await wait(200);
    const fatAfter = await evalJs(ws, `[...document.querySelectorAll('[role="dialog"] label')].some(l => l.textContent.trim().startsWith('% de gordura'))`);
    check(fatAfter, '% de gordura aparece apos escolher metodo', '');
    await evalJs(ws, setInputExpr('% de gordura', '18'));
    await evalJs(ws, `document.querySelector('[data-action="save-measurement"]').click()`);
    await wait(1200);
    const listText = await evalJs(ws, `document.querySelector('[role="dialog"]') ? document.querySelector('[role="dialog"]').innerText : ''`);
    check(/74,2 kg/.test(listText), 'medida salva aparece na lista', '');
    check(/Medida salva/.test(listText), 'faixa Medida salva no sucesso', '');
    check(Boolean(await evalJs(ws, `Boolean(document.querySelector('[role="dialog"] [role="img"]'))`)), 'grafico de medidas presente', '');
    const listSmall = await evalJs(ws, `(() => [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] input, [role="dialog"] select')].filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && r.height>0 && (r.height<44 || r.width<44); }).map(el => (el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,24)))()`);
    check(listSmall.length === 0, 'alvos >= 44 px nas medidas', JSON.stringify(listSmall));

    // B1: sem bateria, mobilidade é rotulada como prática e sai do ranking
    await evalJs(ws, `(() => {
      const key = 'calistheflow_history_v1';
      const h = JSON.parse(localStorage.getItem(key) || '[]');
      const mk = (id, daysAgo) => { const t = new Date(Date.now() - daysAgo*86400000).toISOString();
        return { id, routineId:'mob', routineTitle:'Mobilidade', startTime:t, endTime:t, durationSeconds:1800,
          exercises:[], totalSetsCompleted:0, totalRepsCompleted:0, totalIsometricSeconds:0,
          musclesWorked:['ombros','quadriceps','lombar'], newPRs:[] }; };
      ['m1','m2','m3','m4'].forEach((id, i) => h.push(mk(id, 1 + i*4)));
      localStorage.setItem(key, JSON.stringify(h));
      return h.length;
    })()`);
    await evalJs(ws, `new Promise((resolve, reject) => {
      const req = indexedDB.open('calisteflow_db_v2');
      req.onsuccess = () => { const db = req.result; const tx = db.transaction('assessments', 'readwrite');
        tx.objectStore('assessments').clear(); tx.oncomplete = () => resolve(true); tx.onerror = () => reject(tx.error); };
      req.onerror = () => reject(req.error);
    })`);
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Meu f')); if(!b) throw new Error('aba fisico'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"] [data-attribute]'))`);
    await wait(500);
    const practice = await evalJs(ws, PAGE_STATE);
    console.log('\n=== Mobilidade sem bateria ===');
    console.log(JSON.stringify({ mobilidade: practice.attrs.mobilidade && practice.attrs.mobilidade.text, resumo: practice.mainText.match(/Ponto forte[^.]*\./)?.[0] || '' }, null, 1));
    check(/^Mobilidade \(prática\) Índice de prática \d+/.test(practice.attrs.mobilidade.text), 'mobilidade sem bateria rotulada como pratica', practice.attrs.mobilidade.text);
    check(/Mobilidade \(prática\)/.test(practice.mainText), 'rotulo de pratica tambem no detalhe/resumo', '');
    check(!/Ponto forte:\s*Mobilidade/.test(practice.mainText), 'mobilidade pratica fora do ranking de ponto forte', practice.mainText.match(/Ponto forte[^.]*\./)?.[0] || '');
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