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
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(path.join(process.cwd(), 'dist'), p);
      if (!file.startsWith(path.join(process.cwd(), 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(fs.readFileSync(path.join(process.cwd(), 'dist', 'index.html')));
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

const SEED = `(() => {
  window.__cfErrors = [];
  const oe = console.error.bind(console);
  console.error = (...a) => { try { window.__cfErrors.push(a.map(String).join(' ')); } catch {} oe(...a); };
  window.addEventListener('error', e => window.__cfErrors.push('error: ' + (e.message || e.type)));
  if (localStorage.getItem('__f3_seed')) return;
  localStorage.setItem('__f3_seed','1');
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
  const mkSet = (reps, rpe, rest) => ({ setNumber:1, completedReps:reps, completed:true, ...(rpe ? { rpe } : {}), ...(rest !== undefined ? { restSeconds:rest } : {}) });
  const mk = (id, daysAgo, exId, exName, reps, rpe, rest) => {
    const t = new Date(Date.now() - daysAgo*86400000).toISOString();
    return { id, routineId:'r1', routineTitle:'Treino', startTime:t, endTime:t, durationSeconds:1800,
      exercises:[{ exerciseId:exId, exerciseName:exName, completed:true, sets:[mkSet(reps, rpe, rest)] }],
      totalSetsCompleted:1, totalRepsCompleted:reps, totalIsometricSeconds:0, musclesWorked:['peito'], newPRs:[] };
  };
  const history = [];
  [30,25,20,15,10,5].forEach((d, i) => history.push(mk('pushup'+i, d, 'pushup', 'Flexão', 12, 6, 60)));
  history.push(mk('pushup-legacy', 60, 'pushup', 'Flexão', 11, null, undefined));
  const multi = mk('pushup-round', 1, 'pushup', 'Flexão', 12, 6, 60);
  multi.exercises[0].sets = [
    { setNumber:1, completedReps:12, completed:true, rpe:6, restSeconds:60 },
    { setNumber:2, completedReps:12, completed:true, rpe:7, restSeconds:60 },
    { setNumber:3, completedReps:12, completed:true, rpe:7, restSeconds:60 },
  ];
  history.push(multi);
  [40,34,28,22,16,10].forEach((d, i) => history.push(mk('pullup'+i, d, 'pullup', 'Barra fixa', 5, 8, 90)));
  localStorage.setItem('calistheflow_history_v1', JSON.stringify(history));
})()`;

const SEED_RECORDS = `(async () => {
  await new Promise(r => setTimeout(r, 400));
  const db = await new Promise((resolve, reject) => { const req = indexedDB.open('calisteflow_db_v2'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  const now = new Date().toISOString();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('records','readwrite');
    const add = (id, value, daysAgo) => tx.objectStore('records').put({ id, exerciseId:'pushup', exerciseName:'Flexão', type:'reps', value, unit:'reps', achievedAt:new Date(Date.now()-daysAgo*86400000).toISOString(), source:'session', createdAt:now, updatedAt:now, schemaVersion:3 });
    add('rec-10', 10, 30); add('rec-12', 12, 5);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
  return true;
})()`;

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9800 + Math.floor(Math.random() * 80);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-f3-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/?shortcut=history`], { stdio: 'ignore' });
  let ws;
  const fail = [];
  const check = (ok, label, extra) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`); if (!ok) fail.push(label); };

  // B2: motor legado e fallback rpe || 6 removidos de verdade.
  const storageSource = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'storage.ts'), 'utf8');
  check(!storageSource.includes('computeAdaptiveProgressionSuggestions'), 'B2 motor adaptativo legado removido');
  check(!/rpe\s*\|\|\s*6/.test(storageSource), 'B2 fallback rpe || 6 ausente');
  // B5: zero troféu na superfície de recordes.
  const historySource = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'history', 'HistoryView.tsx'), 'utf8');
  check(!/Trophy/.test(historySource), 'B5 nenhum ícone de troféu no Histórico');
  // Rápido: RPE ausente usa "não registrado"; legado perceivedEffort não vira RPE por série.
  const sheetSource = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'history', 'ExerciseHistorySheet.tsx'), 'utf8');
  check(/currentRpe\s*\?\?\s*'não registrado'/.test(sheetSource), 'comparação mostra não registrado para RPE ausente');
  check(sheetSource.includes('.setRpe'), 'tabela de RPE lê apenas RPE por série');
  // B6: média de RPE arredondada a 1 casa.
  const tiSource = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'trainingIntelligence.ts'), 'utf8');
  check(/setRpe: avgSetRpe !== null \? Math\.round\(avgSetRpe \* 10\) \/ 10 : null/.test(tiSource), 'B6 RPE arredondado a 1 casa');
  try {
    let targets = [];
    for (let i = 0; i < 60; i++) {
      try {
        targets = await (await fetch(`http://127.0.0.1:${cdp}/json`)).json();
        if (targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch {}
      await wait(300);
    }
    ws = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await send(ws, 'Page.enable');
    await send(ws, 'Runtime.enable');
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: SEED });
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: true });
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=history` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="history"]')) || document.body.innerText.includes('Histórico')`);
    await waitFor(ws, `localStorage.getItem('calistheflow_schema_version') === '3'`, 30000);
    await evalJs(ws, SEED_RECORDS);
    await send(ws, 'Page.reload');
    await waitFor(ws, `document.body.innerText.includes('Histórico')`, 30000);
    await wait(700);

    const tabs = await evalJs(ws, `[...document.querySelectorAll('button')].map(b => b.innerText.trim()).filter(t => ['Sessões','Evolução','PRs','Diário','Progressão'].some(x => t.startsWith(x)))`);
    check(tabs.some(t => t.startsWith('Progressão')), 'aba Progressão presente', JSON.stringify(tabs));

    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.trim().startsWith('Progressão')); if(!b) throw new Error('aba progressao'); b.click(); return true; })()`);
    await wait(500);
    const progressText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check(/Flexão/.test(progressText) && /Flexão (elevada|declinada)/i.test(progressText), 'sugestão com RPE aparece', progressText.slice(0, 180));
    check(/Barra fixa/.test(progressText) && /sem mudança em 3 semanas/i.test(progressText), 'estagnação neutra após 6 sessões', '');
    check(/Aceitar Progressão/.test(progressText), 'botão Aceitar presente', '');
    check(/Agora não|Dispensar/.test(progressText), 'botão de recusa presente', '');

    // B4: paleta neutra na aba nova (sem roxo/ciano).
    const progPalette = await evalJs(ws, `(() => {
      const h = [...document.querySelectorAll('h3')].find(el => /Sugestões de Progressão/.test(el.innerText));
      const panel = h ? h.closest('.glass-card')?.parentElement : null;
      if (!panel) return -1;
      return panel.querySelectorAll('[class*="purple"], [class*="cyan"]').length;
    })()`);
    check(progPalette === 0, 'B4 paleta neutra na aba Progressão', String(progPalette));

    const progressSmall = await evalJs(ws, `(() => [...document.querySelectorAll('button, a, input, select')].filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && r.height>0 && (r.height<44 || r.width<44); }).map(el => (el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,24)))()`);
    check(progressSmall.length === 0, 'alvos >= 44 px na progressão', JSON.stringify(progressSmall));
    const overflow = await evalJs(ws, `document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    check(overflow <= 1, 'sem overflow horizontal na progressão', String(overflow));

    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.trim().startsWith('Sessões')); b.click(); return true; })()`);
    await wait(400);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.includes('Ver detalhamento')); b.click(); return true; })()`);
    await wait(300);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.trim() === 'Ver histórico'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`);
    const sheetText = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText.replace(/\\s+/g,' ')`);
    check(/Histórico de Flexão/.test(sheetText), 'histórico individual abre', sheetText.slice(0, 120));
    check(/RPE médio/.test(sheetText) && /Descanso/.test(sheetText), 'colunas de RPE e descanso', '');
    check(/6\.7(?!\d)/.test(sheetText) && !/\d\.\d{2,}/.test(sheetText), 'B6 RPE médio com 1 casa (6.7, sem dízima)', '');
    check(/Comparar com anterior/.test(sheetText), 'comparação lado a lado presente', '');
    check(/Recordes/.test(sheetText) && /12 reps/.test(sheetText), 'linha do tempo de recordes usa RecordEntry', '');
    check(/não registrado/.test(sheetText) || /sem registro/.test(sheetText), 'ausência aparece como não registrado', '');
    const sheetSmall = await evalJs(ws, `(() => [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] input, [role="dialog"] select')].filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && r.height>0 && (r.height<44 || r.width<44); }).map(el => (el.textContent||'').trim().slice(0,24)))()`);
    check(sheetSmall.length === 0, 'alvos >= 44 px no histórico do exercício', JSON.stringify(sheetSmall));
    const sheetOverflow = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); return d ? d.scrollWidth - d.clientWidth : 0; })()`);
    check(sheetOverflow <= 1, 'sem overflow na página com histórico aberto', String(sheetOverflow));

    await evalJs(ws, `document.documentElement.classList.add('cf-large-text'); true`);
    await wait(300);
    const largeOverflow = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); return d ? d.scrollWidth - d.clientWidth : 0; })()`);
    check(largeOverflow <= 1, 'texto grande sem overflow no histórico', String(largeOverflow));
    const largeCols = await evalJs(ws, `(() => [...document.querySelectorAll('.cf-compare-table thead th')].filter(el => el.getBoundingClientRect().width > 0).length)()`);
    check(largeCols === 3, 'texto grande mostra 2 sessões (3 colunas)', String(largeCols));
    const olderBtn = await evalJs(ws, `(() => {
      const b = [...document.querySelectorAll('.cf-older-toggle')].find(el => el.getBoundingClientRect().width > 0);
      if (!b) return 'sem botão';
      b.click();
      return b.innerText.trim();
    })()`);
    await wait(250);
    const olderCols = await evalJs(ws, `(() => [...document.querySelectorAll('.cf-compare-table thead th')].filter(el => el.getBoundingClientRect().width > 0).length)()`);
    check(olderCols === 4, 'ver sessão anterior revela a 3ª sessão', `${olderBtn} -> ${olderCols} colunas`);
    await evalJs(ws, `(() => { const b = [...document.querySelectorAll('.cf-older-toggle')].find(el => el.getBoundingClientRect().width > 0); if (b) b.click(); return true; })()`);
    await evalJs(ws, `document.documentElement.classList.remove('cf-large-text'); true`);

    // B3: player sem alvos menores que 44 px.
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=routines` });
    await waitFor(ws, `document.body.innerText.includes('Rotinas')`, 30000);
    await wait(900);
    const started = await evalJs(ws, `(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === 'Treinar');
      if (!b) return false; b.click(); return true;
    })()`);
    check(started, 'B3 rotina disponível para iniciar', '');
    const playerOpen = started && await waitFor(ws, `Boolean(document.querySelector('.player-surface'))`, 15000);
    check(playerOpen, 'B3 player abriu para medir alvos', '');
    if (playerOpen) {
      await wait(600);
      const scanPlayer = () => evalJs(ws, `(() => {
        const root = document.querySelector('.player-surface');
        const vw = window.innerWidth, vh = window.innerHeight;
        return [...root.querySelectorAll('button, a, input, select')].filter(el => {
          if (el.closest('[data-demo-panel]')) return false;
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          const visible = r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
          const inView = r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
          return visible && inView && (r.height < 44 || r.width < 44);
        }).map(el => ((el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28)) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height));
      })()`);
      const scrollInfo = await evalJs(ws, `(() => { const m = document.querySelector('.player-surface main'); return m ? { max: m.scrollHeight - m.clientHeight, step: m.clientHeight } : { max: 0, step: 800 }; })()`);
      const positions = [0];
      for (let y = scrollInfo.step; y < scrollInfo.max; y += scrollInfo.step) positions.push(y);
      if (scrollInfo.max > 0) positions.push(scrollInfo.max);
      const playerSmall = [];
      for (const y of [...new Set(positions)]) {
        await evalJs(ws, `(() => { const m = document.querySelector('.player-surface main'); if (m) m.scrollTop = ${y}; return true; })()`);
        await wait(200);
        playerSmall.push(...await scanPlayer());
      }
      check(playerSmall.length === 0, 'B3 alvos >= 44 px no player (todas as rolagens)', JSON.stringify([...new Set(playerSmall)]));
    }

    // Sem RPE: nenhuma sugestão, mensagem honesta.
    await evalJs(ws, `(() => {
      const t = new Date(Date.now() - 3*86400000).toISOString();
      const mk = (id) => ({ id, routineId:'r1', routineTitle:'Treino', startTime:t, endTime:t, durationSeconds:1800,
        perceivedEffort: 7,
        exercises:[{ exerciseId:'pushup', exerciseName:'Flexão', completed:true, sets:[{ setNumber:1, completedReps:12, completed:true }] }],
        totalSetsCompleted:1, totalRepsCompleted:12, totalIsometricSeconds:0, musclesWorked:['peito'] });
      localStorage.setItem('calistheflow_history_v1', JSON.stringify([mk('nr1'), mk('nr2'), mk('nr3')]));
      return true;
    })()`);
    await send(ws, 'Page.navigate', { url: `http://127.0.0.1:${port}/?shortcut=history` });
    await waitFor(ws, `document.body.innerText.includes('Histórico')`, 30000);
    await wait(600);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.trim().startsWith('Progressão')); b.click(); return true; })()`);
    await wait(400);
    const noRpeText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check(/Registre o esforço para receber sugestões/.test(noRpeText), 'B1 perceivedEffort legado não gera sugestão', '');
    check(!/Aceitar Progressão/.test(noRpeText), 'B1 sem RPE de série não mostra sugestão', '');

    const errors = await evalJs(ws, `window.__cfErrors || []`);
    check(errors.length === 0, 'zero erro de console', JSON.stringify(errors));
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    chrome.kill();
    server.close();
  }
  if (fail.length > 0) { console.error('\nFALHAS: ' + fail.join(' | ')); process.exit(1); }
  console.log('\nTODOS OS CHECKS DA F3 PASSARAM');
}
run().catch(e => { console.error(e); process.exit(1); });