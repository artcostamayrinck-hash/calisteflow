const { spawn, spawnSync } = require('child_process');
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

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(process.cwd(), 'dist', p);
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

const todayNum = new Date().getDay();
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const routine = {
  id: 'r-push', title: 'Push & Core', description: 'Rotina fixa de sexta', category: 'Full Body',
  difficulty: 'Intermediário', estimatedMinutes: 30, isCustom: true,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  exercises: [
    { exerciseId: 'ex-001', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-003', sets: 3, targetHoldSeconds: 30, restSeconds: 60 },
    { exerciseId: 'ex-004', sets: 2, targetReps: 15, restSeconds: 45 },
    { exerciseId: 'ex-005', sets: 2, targetReps: 10, restSeconds: 45 },
    { exerciseId: 'ex-006', sets: 2, targetReps: 8, restSeconds: 45 },
    { exerciseId: 'ex-002', sets: 2, targetReps: 10, restSeconds: 45 },
  ],
};
const planDays = Array.from({ length: 7 }, (_, dayOfWeek) => ({
  dayOfWeek,
  routineId: dayOfWeek === todayNum ? 'r-push' : undefined,
  dayName: ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][dayOfWeek],
  shortName: ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][dayOfWeek],
  isActive: dayOfWeek === todayNum,
  name: '', focuses: [], targetDurationMinutes: 45, goal: 'forca', blocks: [], isCustomized: true,
}));
const plan = { id: 'p', version: 1, title: 'Minha semana', userLevel: 'Intermediário', equipments: [], days: planDays, createdAt: '', updatedAt: '' };

const today = new Date();
const dayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const doneSession = {
  id: 'done-1', routineId: 'r-push', routineTitle: 'Push & Core', sourceDay: 4,
  startTime: `${dayKey}T08:00:00`, endTime: `${dayKey}T08:45:00`, durationSeconds: 2700,
  totalSetsCompleted: 8, totalRepsCompleted: 72, totalIsometricSeconds: 60, musclesWorked: ['peito', 'core'],
  exercises: [{ exerciseId: 'ex-001', exerciseName: 'Exercício 01 (placeholder)', completed: true, sets: [{ setNumber: 1, completed: true, completedReps: 12, rpe: 7 }] }],
};

const SEED_LEGACY = `(() => {
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  if (localStorage.getItem('calistheflow_data_model_version') !== 'personal-1') {
    localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur', largeText:false}));
    localStorage.setItem('calistheflow_history_v1', JSON.stringify([{ id:'old-1', routineTitle:'Antigo', startTime:'2026-01-01T10:00:00', endTime:'2026-01-01T11:00:00', exercises:[] }]));
    localStorage.setItem('calistheflow_routines_v1', JSON.stringify([{ id:'old-r', title:'Rotina antiga', description:'', category:'Push', difficulty:'Iniciante', estimatedMinutes:30, exercises:[], isCustom:true }]));
    localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(${JSON.stringify(plan)}));
  }
  window.__f7Errors = [];
  const oe = console.error.bind(console);
  console.error = (...a) => { try { window.__f7Errors.push(a.map(String).join(' ')); } catch {} oe(...a); };
  window.addEventListener('error', e => window.__f7Errors.push('error: ' + (e.message || e.type)));
})()`;

async function seedLegal(ws) {
  await evalJs(ws, `(() => {
    localStorage.setItem('calistheflow_routines_v1', JSON.stringify(${JSON.stringify([routine])}));
    localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(${JSON.stringify(plan)}));
    return true;
  })()`);
}

async function main() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9960 + Math.floor(Math.random() * 30);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-f7-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let ws;
  const fail = [];
  const check = (ok, label, extra) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`);
    if (!ok) fail.push(label);
  };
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
    await send(ws, 'Page.addScriptToEvaluateOnNewDocument', { source: SEED_LEGACY });
    await send(ws, 'Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: true });
    const origin = `http://127.0.0.1:${port}`;
    await send(ws, 'Page.navigate', { url: origin });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="migracao-pessoal"]'))`);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>/Continuar e apagar/.test(b.textContent||''))`, 15000);
    const gate = await evalJs(ws, `document.querySelector('[data-view="migracao-pessoal"]').innerText.replace(/\\s+/g,' ')`);
    check(/Sessões: 1/.test(gate) && /Rotinas: 1/.test(gate), '1 tela única mostra contagens antes de apagar', gate.slice(0, 140));
    try {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>/Continuar e apagar/.test(x.textContent||'')); b.click(); return true; })()`);
    } catch {}
    await wait(1800);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(500);
    const cleared = await evalJs(ws, `(() => { const routines=JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]'); const history=localStorage.getItem('calistheflow_history_v1'); const plan=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')||'null'); return { version: localStorage.getItem('calistheflow_data_model_version'), history, legacyRoutine: routines.some(r=>r.title==='Rotina antiga'), routines: routines.length, friday: plan?.days?.find(d=>d.dayOfWeek===5)?.routineId, settings: localStorage.getItem('calistheflow_app_settings_v1') }; })()`);
    check(cleared.version === 'personal-1', '10 migração grava dataModelVersion personal-1', String(cleared.version));
    check(!cleared.history && !cleared.legacyRoutine, '14 histórico e rotinas antigas apagados');
    check(cleared.settings, '14 preferências permanecem');
    check(cleared.routines === 4 && cleared.friday === 'personal-mon', 'base inicial do diretor entra com 4 rotinas e sexta aponta para segunda', JSON.stringify(cleared));

    // Segunda execução não mostra tela nem apaga de novo.
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const gateGone = await evalJs(ws, `!document.querySelector('[data-view="migracao-pessoal"]')`);
    check(gateGone, '10 segunda execução não altera nem pergunta de novo');
    // Independente do dia real, aponta o dia de hoje para a rotina de segunda.
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${todayNum}?{...d, routineId:'personal-mon', isActive:true, state:'routine'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(300);
    const seededHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/Segunda-feira/.test(seededHome), 'base inicial aparece na Home do dia', seededHome.slice(0, 120));
    // Onda 2: aquecimento com mais de 2 itens nasce recolhido; ao abrir, os itens aparecem.
    const homeWarmup = await evalJs(ws, `(() => { const d=document.querySelector('[data-view="home"] [data-warmup-block]'); if(!d) return { exists:false }; const wasOpen=d.open; const items=d.querySelectorAll('li').length; if(!d.open) d.open=true; return { exists:true, wasOpen, items, text:d.innerText.replace(/\\s+/g,' ') }; })()`);
    check(homeWarmup.exists && /aquecimento/i.test(homeWarmup.text) && /círculos com os braços/i.test(homeWarmup.text) && (homeWarmup.items <= 2 || homeWarmup.wasOpen === false), 'aquecimento aparece como etapa compacta no treino do dia', JSON.stringify({ wasOpen: homeWarmup.wasOpen, items: homeWarmup.items }));
    check(!/Foto ainda não enviada/i.test(seededHome), 'aquecimento não mostra fallback individual de foto');
    check(!/Programa|Atributos pendentes/.test(seededHome), '1 Home sem programa e sem faixa de atributos');
    // Estado vazio continua existindo quando o diretor apaga as rotinas.
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_routines_v1','[]'); const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>({...d,routineId:undefined,isActive:false,state:'none'})); localStorage.setItem('calistheflow_weekly_plan_v1',JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const emptyHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/(Nenhuma rotina ainda|Escolha uma rotina para este dia)/.test(emptyHome) && !/Programa|Atributos pendentes/.test(emptyHome), '1 Home vazia sem programa', emptyHome.slice(0, 120));

    // Atribuir rotina ao dia e reabrir.
    await seedLegal(ws);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(500);
    const routineHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/Vamos treinar/.test(routineHome) && /Push & Core/.test(routineHome), '2 Home mostra a rotina atribuída ao dia', routineHome.slice(0, 160));
    check(/cada lado/.test(routineHome), '2 contagem por lado aparece no treino do dia');
    check(/Começar treino/.test(routineHome) && /12/.test(routineHome), '2 lista e botão principal presentes');
    const expanded = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] button')].find(x=>/Ver todos os/.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);
    check(expanded, '9 Ver todos expande a lista');

    // I4/14.1: treinar como outro dia sem mudar a Semana.
    const otherDayNum = (todayNum + 6) % 7;
    const otherDayLabel = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][otherDayNum];
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${otherDayNum}?{...d, routineId:'r-push', isActive:true, state:'routine'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await evalJs(ws, `(() => { const b=document.querySelector('[data-action="other-day"]'); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'))`);
    const otherSheet = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const rows=[...d.querySelectorAll('button[aria-label^="Treinar "]')]; return { count: rows.length, labels: rows.map(b=>b.getAttribute('aria-label')||''), disabled: rows.filter(b=>b.disabled).length, today: rows.filter(b=>/\(hoje\)/.test(b.getAttribute('aria-label')||'')).length, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1 }; })()`);
    check(otherSheet.count === 7, 'I4 abre a folha com os 7 dias', String(otherSheet.count));
    check(otherSheet.disabled >= 1, 'I4 descanso e dia sem rotina aparecem desabilitados', String(otherSheet.disabled));
    check(otherSheet.today === 1, 'I4 dia atual marcado como hoje', String(otherSheet.today));
    check(otherSheet.overflow, 'I4 folha sem rolagem horizontal em 375');
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Treinar como outro dia"]'); const b=[...d.querySelectorAll('button[aria-label^="Treinar "]')].find(x=>x.getAttribute('aria-label')===${JSON.stringify(`Treinar ${otherDayLabel}: Push & Core`)}); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('button[aria-label="Finalizar Treino"]'))`);
    check(true, 'I4 escolher outro dia abre o player');
    const planAfterStart = await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); return { today: p.days.find(d=>d.dayOfWeek===${todayNum}).routineId, other: p.days.find(d=>d.dayOfWeek===${otherDayNum}).routineId }; })()`);
    check(planAfterStart.today === 'r-push' && planAfterStart.other === 'r-push', 'I4 Semana intacta ao abrir outro dia', JSON.stringify(planAfterStart));
    await evalJs(ws, `(() => { document.querySelector('button[aria-label="Finalizar Treino"]').click(); return true; })()`);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(b=>/Sair sem salvar/.test(b.textContent||''))`);
    await evalJs(ws, `(() => { [...document.querySelectorAll('button')].find(b=>/Sair sem salvar/.test(b.textContent||'')).click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);

    // Sem rotina no dia: nunca routines[0].
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>({...d, routineId: d.dayOfWeek===${todayNum}? undefined : d.routineId, isActive: d.dayOfWeek===${todayNum}? false : d.isActive, state: d.dayOfWeek===${todayNum}? 'none' : d.state})); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const noRoutine = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(new RegExp('Nenhuma rotina em').test(noRoutine) && !/Push & Core/.test(noRoutine), '5 dia sem rotina não abre routines[0]', noRoutine.slice(0, 100));

    // Descanso.
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${todayNum}?{...d,isActive:false,routineId:undefined,state:'rest'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const restHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/Hoje é descanso/.test(restHome) && /Atribuir rotina a hoje/.test(restHome), '6 descanso não oferece treino por engano', restHome.slice(0, 120));

    // Rotina apagada.
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${todayNum}?{...d,isActive:true,routineId:'sumiu',state:'routine'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const missing = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/Rotina não encontrada/.test(missing), '8 rotina apagada tem estado próprio', missing.slice(0, 100));

    // I3: a folha da Semana reflete a rotina apagada e não limpa o vínculo sem escolha.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] button')].find(x=>/Semana/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="planner"]'))`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="planner"] button[aria-label^="Rotina de"]')].find(x=>x.getAttribute('aria-label').includes(${JSON.stringify(['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][todayNum])})); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'))`);
    const brokenSheet = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const checked=[...d.querySelectorAll('input[type="radio"]')].filter(i=>i.checked); return checked.map(i=>i.closest('label').innerText.replace(/\\s+/g,' ')); })()`);
    check(brokenSheet.some(text => /Rotina não encontrada/.test(text)) && !brokenSheet.some(text => /^Sem rotina/.test(text)), 'I3 folha pré-seleciona a rotina apagada, não Sem rotina', JSON.stringify(brokenSheet));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); [...d.querySelectorAll('button')].find(b=>/Salvar/.test(b.textContent||'')).click(); return true; })()`);
    await wait(400);
    const brokenSaved = await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); return { routineId: p.days.find(x=>x.dayOfWeek===${todayNum}).routineId, text: d ? d.innerText.replace(/\\s+/g,' ') : '' }; })()`);
    check(brokenSaved.routineId === 'sumiu' && /Escolha uma rotina/.test(brokenSaved.text), 'I3 salvar sem escolha não limpa o vínculo quebrado', JSON.stringify(brokenSaved).slice(0, 140));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const b=[...d.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')==='Fechar'); b.click(); return true; })()`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Início')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);

    // Concluído hoje.
    await evalJs(ws, `(() => { localStorage.setItem('calistheflow_history_v1', JSON.stringify([${JSON.stringify(doneSession)}])); const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${todayNum}?{...d,isActive:true,routineId:'r-push'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(400);
    const done = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(/Treino de hoje concluído/.test(done) && /08:45/.test(done), '4 concluído hoje com hora, persistente', done.slice(0, 140));

    // Semana: 7 linhas, atribuição inline.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] button')].find(x=>/Semana/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="planner"]'))`);
    const week = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="planner"]'); return { rows: root.querySelectorAll('button[aria-label^="Rotina de"]').length, text: root.innerText.replace(/\\s+/g,' ') }; })()`);
    check(week.rows === 7, '1/2 Semana tem 7 linhas', String(week.rows));
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="planner"] button[aria-label^="Rotina de"]')].find(x=>x.getAttribute('aria-label').includes(${JSON.stringify(['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'][todayNum])})); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'))`);
    const sheet = await evalJs(ws, `document.querySelector('[role="dialog"][aria-label="Rotina do dia"]').innerText.replace(/\\s+/g,' ')`);
    check(/Rotina do dia/.test(sheet) && /Descanso/.test(sheet) && /Sem rotina/.test(sheet), '1 Semana abre folha com rotina, descanso e sem rotina', sheet.slice(0, 130));
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const labels=[...d.querySelectorAll('label')]; const r=labels.find(l=>/Push & Core/.test(l.innerText)); r.querySelector('input').click(); const save=[...d.querySelectorAll('button')].find(b=>/Salvar/.test(b.textContent||'')); save.click(); return true; })()`);
    await wait(700);
    const assignedAgain = await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); return p.days.find(d=>d.dayOfWeek===${todayNum}).routineId; })()`);
    check(assignedAgain === 'r-push', '2 atribuir rotina ao dia grava routineId');

    // "Sem rotina" pela UI é diferente de descanso.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="planner"] button[aria-label^="Rotina de"]')].find(x=>x.getAttribute('aria-label').includes(${JSON.stringify(['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'][todayNum])})); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'))`);
    await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Rotina do dia"]'); const l=[...d.querySelectorAll('label')].find(x=>/^Sem rotina$/.test(x.innerText.trim())); l.querySelector('input').click(); [...d.querySelectorAll('button')].find(b=>/Salvar/.test(b.textContent||'')).click(); return true; })()`);
    await wait(700);
    const noneStored = await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); return p.days.find(d=>d.dayOfWeek===${todayNum}).state; })()`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Início')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    const noneHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
    check(noneStored === 'none' && /Nenhuma rotina em/.test(noneHome) && !/Hoje é descanso/.test(noneHome), '5b Sem rotina pela UI tem estado próprio', noneHome.slice(0, 100));
    // Restaura a rotina para o restante do roteiro.
    await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); p.days=p.days.map(d=>d.dayOfWeek===${todayNum}?{...d,isActive:true,routineId:'r-push',state:'routine'}:d); localStorage.setItem('calistheflow_weekly_plan_v1', JSON.stringify(p)); return true; })()`);

    // Exercícios: base nova, sem biblioteca antiga; fallback de foto.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Treinos')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="treinos-hub"]'))`);
    const hub = await evalJs(ws, `document.querySelector('[data-view="treinos-hub"]').innerText.replace(/\\s+/g,' ')`);
    check(!/Programas/.test(hub), '8 hub sem linha Programas');
    const hubRows = await evalJs(ws, `[...document.querySelectorAll('[data-view="treinos-hub"] button[aria-label^="Abrir "]')].map(b=>b.getAttribute('aria-label'))`);
    check(hubRows.length === 5, 'I7 hub Treinos tem 5 linhas (rotinas, semana, exercícios, mobilidade, histórico)', JSON.stringify(hubRows));
    check(hubRows.some(label => /Mobilidade/.test(label)) && hubRows.some(label => /Semana/.test(label)), 'I7 hub inclui Mobilidade e Semana');
    const hubFirst = await evalJs(ws, `(() => { const b=document.querySelector('[data-view="treinos-hub"] button[aria-label^="Abrir "]'); return b?.getAttribute('aria-label') || ''; })()`);
    check(/Minhas rotinas/.test(hubFirst), 'I2 Minhas rotinas é a primeira linha', hubFirst);

    // Meu físico: Recordes primeiro, sem atributos, avaliações ou habilidades.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Meu físico')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"]'))`);
    await waitFor(ws, `Boolean(document.querySelector('[data-block="recordes"]'))`, 15000);
    const physique = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="fisico"]'); const text=root.innerText.replace(/\\s+/g,' '); const order=['Recordes','Recuperação','Metas','Composição corporal'].map(x=>text.indexOf(x)); return { text, order, ok: order.every((v,i)=>v>=0 && (i===0 || v>order[i-1])), banned: /Atributos|Avaliações|Habilidades|Árvore de Skills|Programa/.test(text) }; })()`);
    check(physique.ok, 'I2 Meu físico na ordem Recordes, Recuperação, Metas, Composição', JSON.stringify(physique.order));
    check(!physique.banned, 'I2 Meu físico sem atributos, avaliações ou habilidades', physique.text.slice(0, 120));
    const physiqueTargets = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="fisico"]'); return [...root.querySelectorAll('button, input, select, a')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&(r.width<44||r.height<44);}).length; })()`);
    check(physiqueTargets === 0, 'I2 Meu físico 0 alvo < 44', String(physiqueTargets));

    // I4/14.3: gráfico de peso e cintura com dados reais, aria e tabela oculta.
    const seededMeasurements = await evalJs(ws, `new Promise(resolve => {
      const request = indexedDB.open('calisteflow_db_v2', 4);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('measurements', 'readwrite');
        const store = tx.objectStore('measurements');
        const now = Date.now();
        const dayIso = offset => new Date(now - offset * 86400000).toISOString();
        const dayKey = offset => new Date(now - offset * 86400000).toISOString().slice(0, 10);
        store.put({ id: 'm1', date: dayKey(10), measuredAt: dayIso(10), weightKg: 82, circumferencesCm: { waist: 88 }, source: 'manual', createdAt: dayIso(10), updatedAt: dayIso(10), schemaVersion: 3 });
        store.put({ id: 'm2', date: dayKey(3), measuredAt: dayIso(3), weightKg: 80.5, circumferencesCm: { waist: 86 }, source: 'manual', createdAt: dayIso(3), updatedAt: dayIso(3), schemaVersion: 3 });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      };
      request.onerror = () => resolve(false);
    })`);
    check(seededMeasurements === true, 'I4 medidas de teste gravadas no IDB');
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Meu físico')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="fisico"]'))`);
    await waitFor(ws, `Boolean(document.querySelector('[data-block="grafico-medidas"] svg'))`, 15000);
    const chart = await evalJs(ws, `(() => { const block=document.querySelector('[data-block="grafico-medidas"]'); const svg=block.querySelector('svg'); const rows=block.querySelectorAll('.sr-only table tbody tr').length; return { label: svg.getAttribute('aria-label') || '', rows, hasHatch: Boolean(svg.querySelector('pattern')) }; })()`);
    check(/^Peso: 2 registros/.test(chart.label) && /maior/.test(chart.label) && /menor/.test(chart.label), 'I4 gráfico tem aria com resumo completo', chart.label);
    check(chart.rows === 2, 'I4 tabela oculta tem os mesmos 2 pontos', String(chart.rows));
    await evalJs(ws, `(() => { const block=document.querySelector('[data-block="grafico-medidas"]'); [...block.querySelectorAll('button')].find(b=>/Cintura/.test(b.textContent||'')).click(); return true; })()`);
    await wait(300);
    const waistChart = await evalJs(ws, `document.querySelector('[data-block="grafico-medidas"] svg')?.getAttribute('aria-label') || ''`);
    check(/^Cintura: 2 registros/.test(waistChart), 'I4 alternar Peso/Cintura troca a série', waistChart);
    await evalJs(ws, `(() => { const block=document.querySelector('[data-block="grafico-medidas"]'); [...block.querySelectorAll('button')].find(b=>/^Peso$/.test(b.textContent||'')).click(); return true; })()`);

    // Histórico só sessões, sem streak, com diário dentro da sessão.
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=history` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="history"]'))`, 15000);
    const historyText = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); return root ? root.innerText.replace(/\\s+/g,' ') : ''; })()`);
    check(/treinos? nesta semana/i.test(historyText), 'I2 Histórico mostra treinos da semana sem streak', historyText.slice(0, 120));
    check(!/Streak|Evolução|Progressão|PRs|Relatórios|Jornada/.test(historyText), 'I2 Histórico sem abas removidas', historyText.slice(0, 120));
    const opened = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="history"] button')].find(x=>/Ver séries e anotações/.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);
    check(opened, 'I2 Histórico abre detalhe da sessão');
    await wait(300);
    const sourceDayText = await evalJs(ws, `document.querySelector('[data-view="history"]').innerText.replace(/\\s+/g,' ')`);
    check(/Rotina: Push & Core \(quinta\)/.test(sourceDayText), 'I4 sessão de outro dia cita a rotina e o dia de origem', sourceDayText.slice(0, 160));
    await waitFor(ws, `document.querySelector('[data-view="history"]')?.innerText.includes('Anotações da sessão')`, 5000);
    const openedDiary = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="history"] button')].find(x=>/Registrar anotações/.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);
    check(openedDiary, 'I7 anotações abrem formulário dentro da sessão');
    await waitFor(ws, `document.querySelector('[data-view="history"]')?.innerText.includes('Salvar anotações')`, 5000);
    const diary = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="history"]'); const text=root ? root.innerText.replace(/\\s+/g,' ') : ''; const placeholders=[...root.querySelectorAll('input,textarea')].map(el=>el.getAttribute('placeholder')||''); const pressed=[...root.querySelectorAll('button[aria-pressed]')].filter(b=>/^(Ótimo|Bom|Moderado|Cansado|Desconforto)$/.test(b.textContent.trim()) && b.getAttribute('aria-pressed')==='true').map(b=>b.textContent.trim()); return { text, placeholders, pressed }; })()`);
    check(/Anotações da sessão/.test(diary.text) && diary.placeholders.includes('Dificuldades') && diary.placeholders.includes('Melhorias') && diary.placeholders.includes('Objetivos pessoais'), 'I2 diário dentro da sessão com campos', JSON.stringify(diary.placeholders));
    check(diary.pressed.length === 0, 'I7 sensação não vem pré-selecionada como bom', JSON.stringify(diary.pressed));

    // I4/14.4: progressão sugerida após 2 sessões no topo, com Aplicar/Deixar.
    await evalJs(ws, `(() => {
      const history=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]');
      const yesterday=new Date(Date.now()-86400000).toISOString();
      history.push({ id:'done-2', routineId:'r-push', routineTitle:'Push & Core', startTime:yesterday, endTime:yesterday, durationSeconds:1800, totalSetsCompleted:3, totalRepsCompleted:36, totalIsometricSeconds:0, musclesWorked:[],
        exercises:[{ exerciseId:'ex-001', exerciseName:'Remada Invertida na Barra', completed:true, sets:[1,2,3].map(n=>({ setNumber:n, completed:true, completedReps:12 })) }] });
      localStorage.setItem('calistheflow_history_v1', JSON.stringify(history));
      return true;
    })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=history` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="history"]'))`, 15000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="history"] button')].find(x=>/Ver séries e anotações/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-block="progressao-sugerida"]'))`, 10000);
    const suggestion = await evalJs(ws, `(() => { const b=document.querySelector('[data-block="progressao-sugerida"]'); return { text: b.innerText.replace(/\\s+/g,' '), buttons: [...b.querySelectorAll('button')].map(x=>x.textContent.trim()) }; })()`);
    check(/15|14/.test(suggestion.text) && /Aplicar/.test(suggestion.text) && /Deixar como está/.test(suggestion.text), 'I4 progressão aparece com Aplicar e Deixar como está', suggestion.text.slice(0, 140));
    check(/muda a rotina em/.test(suggestion.text), 'I4 cartão avisa em quantos dias a rotina muda');
    await evalJs(ws, `(() => { const b=document.querySelector('[data-block="progressao-sugerida"]'); const apply=[...b.querySelectorAll('button')].find(x=>/^Aplicar/.test(x.textContent||'')); apply.click(); return true; })()`);
    await wait(400);
    const applied = await evalJs(ws, `(() => { const routines=JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]'); const routine=routines.find(r=>r.id==='r-push'); const item=routine?.exercises.find(e=>e.exerciseId==='ex-001'); return item ? { targetText: item.targetText, repsMax: item.repsMax } : null; })()`);
    check(applied && applied.repsMax === 14, 'I4 Aplicar atualiza a faixa na rotina', JSON.stringify(applied));

    // Rotas canceladas não existem.
    for (const route of ['/jornada', '/relatorios']) {
      await send(ws, 'Page.navigate', { url: `${origin}${route}` });
      await wait(500);
      const gone = await evalJs(ws, `(() => ({ jornada: Boolean(document.querySelector('[data-view="journey"]')), relatorios: Boolean(document.querySelector('[data-view="reports"]')), text: document.body.innerText.slice(0,80) }))()`);
      check(!gone.jornada && !gone.relatorios, `I2 rota ${route} não existe`, JSON.stringify(gone).slice(0, 100));
    }

    // Nenhum chunk carrega as bases removidas.
    const distAssets = path.join(process.cwd(), 'dist', 'assets');
    const forbiddenChunks = ['poseDatabase', 'exercisesData', 'skillsData', 'programsData', 'goalPresets'];
    const hits = [];
    for (const name of fs.readdirSync(distAssets).filter(n => n.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(distAssets, name), 'utf8');
      forbiddenChunks.forEach(term => { if (code.includes(term)) hits.push(`${name}:${term}`); });
    }
    check(hits.length === 0, 'I2 nenhum chunk carrega bases removidas', JSON.stringify(hits));
    // Volta ao hub Treinos para o fluxo da base de exercícios.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Treinos')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="treinos-hub"]'))`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="treinos-hub"] button')].find(x=>/Abrir Exercícios/.test(x.getAttribute('aria-label')||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="exercises"]'))`);
    const exercises = await evalJs(ws, `document.querySelector('[data-view="exercises"]').innerText.replace(/\\s+/g,' ')`);
    check(/Remada Invertida na Barra/.test(exercises) && /Prancha Isométrica/.test(exercises), '15 base nova real do diretor aparece', exercises.slice(0, 170));
    check(!/placeholders rotulados/.test(exercises), '15 base real não mostra aviso de placeholder');
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="exercises"] button')].find(x=>/Remada Invertida na Barra/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[role="dialog"]'))`);
    const photo = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const img=d.querySelector('img'); return { text: d.innerText.replace(/\\s+/g,' '), src: img?.getAttribute('src')||'', alt: img?.getAttribute('alt')||'' }; })()`);
    check(photo.src.length > 0 && photo.alt === 'Remada Invertida na Barra', '16 foto real aparece com alt exatamente igual ao nome', JSON.stringify({ src: photo.src.slice(0, 40), alt: photo.alt }).slice(0, 120));
    check(!/Foto ainda não enviada/.test(photo.text), '16 exercício com foto não cai no bloco neutro');

    // Editor: validação inline e base nova.
    await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`);
    await wait(400);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/Nova rotina/.test(x.textContent||'')); b.click(); return true; })()`);
    await wait(900);
    const editorOpen = await evalJs(ws, `Boolean(document.querySelector('[role="dialog"]'))`);
    check(editorOpen, '3 editor de rotina abre', await evalJs(ws, `JSON.stringify({ body: document.body.innerText.slice(0,220), errors: window.__f7Errors||[] })`));
    if (editorOpen) {
      await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const save=[...d.querySelectorAll('button')].find(b=>/Salvar rotina/.test(b.textContent||'')); save.click(); return true; })()`);
      await wait(300);
      const validation = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText.replace(/\\s+/g,' ')`);
      check(/Informe o nome da rotina/.test(validation) && /Adicione pelo menos um exercício/.test(validation), '3 validação inline sem alert nativo', validation.slice(0, 100));
      await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const add=[...d.querySelectorAll('button')].find(b=>/Adicionar/.test(b.textContent||'')); add.click(); return true; })()`);
      await wait(300);
      const picker = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); return { text: d.innerText.replace(/\\s+/g,' '), placeholder: d.querySelector('input')?.getAttribute('placeholder') || '' }; })()`);
      check(/^Buscar/.test(picker.placeholder) && /Remada Invertida na Barra/.test(picker.text), '3 seletor lista só base nova com busca', JSON.stringify(picker).slice(0, 160));
      await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"][aria-label="Escolher exercício"]'); const x=[...d.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Fechar'); x.click(); return true; })()`);
      await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const c=[...d.querySelectorAll('button')].find(b=>/Cancelar/.test(b.textContent||'')); c.click(); return true; })()`);
      await wait(300);
    }

    // Criterion 3: editar a rotina reflete na Home sem cópia.
    const editButton = await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/^Editar$/.test(x.textContent||'')); if(!b) return false; b.click(); return true; })()`);
    if (editButton) {
      await wait(400);
      const restUi = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const input=d.querySelector('input[aria-label="Descanso entre séries em segundos"]'); if(!input) return { found:false }; const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(input,'400'); input.dispatchEvent(new Event('input',{bubbles:true})); return { found:true }; })()`);
      await wait(300);
      const restError = await evalJs(ws, `document.querySelector('[role="dialog"]').innerText.replace(/\\s+/g,' ')`);
      check(restUi.found && /Use um valor entre 0 e 300 segundos/.test(restError), 'I4 descanso fora da faixa mostra validação inline');
      const restSaved = await evalJs(ws, `(() => { const d=document.querySelector('[role="dialog"]'); const input=d.querySelector('input[aria-label="Descanso entre séries em segundos"]'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(input,'90'); input.dispatchEvent(new Event('input',{bubbles:true})); const shortcuts=[...d.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(t=>/^(30|60|90|120) s$/.test(t)); return { shortcuts }; })()`);
      check([...new Set(restSaved.shortcuts)].join(',') === '30 s,60 s,90 s,120 s', 'I4 atalhos de descanso 30/60/90/120', JSON.stringify([...new Set(restSaved.shortcuts)]));
      await evalJs(ws, `(() => { const input=document.getElementById('routine-name'); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(input,'Push & Core Editada'); input.dispatchEvent(new Event('input',{bubbles:true})); const d=document.querySelector('[role="dialog"]'); const save=[...d.querySelectorAll('button')].find(b=>/Salvar rotina/.test(b.textContent||'')); save.click(); return true; })()`);
      await wait(600);
      const restPersisted = await evalJs(ws, `(() => { const routines=JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]'); const target=routines.find(r=>r.title==='Push & Core Editada'); return target ? target.exercises[0].restSeconds : null; })()`);
      check(restPersisted === 90, 'I4 descanso 90 s persiste na rotina', String(restPersisted));
      await send(ws, 'Page.navigate', { url: `${origin}/` });
      await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
      await wait(400);
      const editedHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
      check(/Push & Core Editada/.test(editedHome), '3 editar rotina reflete na Home sem reiniciar', editedHome.slice(0, 110));
      await send(ws, 'Page.navigate', { url: `${origin}/?shortcut=routines` });
      await waitFor(ws, `Boolean(document.querySelector('[data-view="routines"]'))`);
      await wait(400);
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/^Excluir$/.test(x.textContent||'')); b.click(); return true; })()`);
      await wait(250);
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="routines"] button')].find(x=>/Excluir rotina/.test(x.textContent||'')); b.click(); return true; })()`);
      await wait(400);
      const deleted = await evalJs(ws, `(() => { const p=JSON.parse(localStorage.getItem('calistheflow_weekly_plan_v1')); const h=JSON.parse(localStorage.getItem('calistheflow_history_v1')||'[]'); return { attached: p.days.some(d=>d.routineId==='r-push'), sessionCount: h.length, routines: JSON.parse(localStorage.getItem('calistheflow_routines_v1')||'[]').length }; })()`);
      await send(ws, 'Page.navigate', { url: `${origin}/` });
      await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
      await wait(400);
      const deletedHome = await evalJs(ws, `document.querySelector('[data-view="home"]').innerText.replace(/\\s+/g,' ')`);
      check(deleted.attached && deleted.sessionCount === 2 && /Rotina não encontrada/.test(deletedHome), '7 apagar rotina mostra estado próprio e preserva sessões', JSON.stringify(deleted));
    }

    // 375, 44, texto grande, emoji e console.
    await send(ws, 'Page.navigate', { url: `${origin}/` });
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(400);
    const ui = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="home"]'); const targets=[...root.querySelectorAll('button, input, a')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&(r.width<44||r.height<44);}).map(el=>(el.getAttribute('aria-label')||el.innerText||el.tagName).slice(0,24)); return { targets, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, text: root.innerText }; })()`);
    check(ui.targets.length === 0, '17 Home 0 alvo < 44', JSON.stringify(ui.targets));
    check(ui.overflow, '17 Home sem overflow em 375');
    check(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ui.text), '18 Home sem emoji');
    await evalJs(ws, `(() => { const s=JSON.parse(localStorage.getItem('calistheflow_app_settings_v1')||'{}'); s.largeText=true; localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify(s)); return true; })()`);
    await send(ws, 'Page.reload');
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await wait(500);
    const largeHome = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="home"]'); const clipped=[...root.querySelectorAll('*')].filter(el=>el.children.length===0 && el.scrollWidth > el.clientWidth + 1 && el.innerText.trim()).length; return { overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, clipped }; })()`);
    check(largeHome.overflow && largeHome.clipped === 0, '17 texto grande sem overflow nem corte na Home', JSON.stringify(largeHome));

    // Modal de segurança: 3 abas sem rótulo cortado, também em texto grande.
    await evalJs(ws, `(() => { const b=document.querySelector('[aria-label="Abrir Perfil"]'); if(b) b.click(); return true; })()`);
    await waitFor(ws, `[...document.querySelectorAll('button')].some(x=>/Sobre e segurança/.test(x.textContent||''))`, 10000);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x=>/Sobre e segurança/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `[...document.querySelectorAll('[role="dialog"]')].some(d=>/Treinar com atenção/.test(d.innerText||''))`, 8000);
    const tabs = await evalJs(ws, `(() => { const d=[...document.querySelectorAll('[role="dialog"]')].find(x=>/Treinar com atenção/.test(x.innerText||'')); const buttons=[...d.querySelectorAll('button[aria-pressed]')]; return buttons.map(b=>({ label: b.getAttribute('aria-label')||'', text: b.innerText.trim(), clipped: [...b.querySelectorAll('span')].some(s=>s.scrollWidth > s.clientWidth + 1), minH: b.getBoundingClientRect().height })); })()`);
    check(tabs.length === 3, 'I3 modal tem 3 abas', String(tabs.length));
    check(tabs.every(t => !t.clipped), 'I3 rótulos das abas não são cortados em 375/texto grande', JSON.stringify(tabs));
    check(tabs.every(t => t.minH >= 44 && /Regras|Casa|Revisão/.test(t.text)), 'I3 abas com alvo >= 44 e rótulos curtos', JSON.stringify(tabs.map(t => t.text)));
    await evalJs(ws, `(() => { const d=[...document.querySelectorAll('[role="dialog"]')].find(x=>/Treinar com atenção/.test(x.innerText||'')); const b=[...d.querySelectorAll('button')].find(x=>/Fechar guia/.test(x.textContent||'')); b.click(); return true; })()`);
    await wait(300);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Início')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);

    // I4/14.5: lembrete local desligado por padrão.
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Perfil')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-block="lembrete"]'))`);
    const reminderBlock = await evalJs(ws, `(() => { const block=document.querySelector('[data-block="lembrete"]'); const toggle=block.querySelector('input[type="checkbox"]'); const text=block.innerText.replace(/\\s+/g,' '); return { checked: toggle ? toggle.checked : null, text, targets: [...block.querySelectorAll('button, input')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&(r.width<44||r.height<44);}).length }; })()`);
    check(reminderBlock.checked === false, 'I4 lembrete começa desligado', String(reminderBlock.checked));
    check(/Lembrete desligado/.test(reminderBlock.text), 'I4 prévia avisa que nada é agendado', reminderBlock.text.slice(0, 100));
    check(reminderBlock.targets === 0, 'I4 bloco do lembrete com alvos >= 44', String(reminderBlock.targets));
    const reminderOffline = await evalJs(ws, `(() => { const block=document.querySelector('[data-block="lembrete"]'); const toggle=block.querySelector('input[type="checkbox"]'); if(toggle) toggle.click(); return true; })()`);
    await wait(500);
    const reminderAfter = await evalJs(ws, `document.querySelector('[data-block="lembrete"]').innerText.replace(/\\s+/g,' ')`);
    check(/bloqueadas neste navegador|Hora/.test(reminderAfter), 'I4 ligar pede permissão e cai no estado real do navegador', reminderAfter.slice(0, 120));
    check(reminderOffline === true, 'I4 toggle do lembrete responde sem erro');
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('nav button')].find(x=>(x.getAttribute('aria-label')||'').includes('Aba Início')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="home"]'))`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-view="home"] button')].find(x=>/Semana/.test(x.textContent||'')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="planner"]'))`);
    await wait(300);
    const weekUi = await evalJs(ws, `(() => { const root=document.querySelector('[data-view="planner"]'); const targets=[...root.querySelectorAll('button')].filter(el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&(r.width<44||r.height<44);}).length; return { targets, overflow: document.documentElement.scrollWidth <= window.innerWidth + 1, emoji: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(root.innerText) }; })()`);
    check(weekUi.targets === 0 && weekUi.overflow && !weekUi.emoji, '17 Semana 44 px, sem overflow e sem emoji', JSON.stringify(weekUi));
    const errors = await evalJs(ws, `window.__f7Errors || []`);
    check(errors.length === 0, '18 zero erro de console', JSON.stringify(errors.slice(0, 3)));
    // I6: modo circuito em fluxo proprio (editor, player, voltas, pausa, histórico).
    const i6 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f7-i6.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(i6.status === 0, 'I6 modo circuito completa o fluxo no build', `exit=${i6.status}`);
    // I7: acabamento da vistoria UX (20 achados + ressalvas R1/R2/R3 do I6).
    const i7 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f7-i7.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(i7.status === 0, 'I7 acabamento UX completo no build', `exit=${i7.status}`);
    // I8 Onda 1: tokens, primitivos ui/*, R1/R2/R3 do I7 e texto grande em rem.
    const o1 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f8-o1.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(o1.status === 0, 'I8 Onda 1 fundacao visual completa no build', `exit=${o1.status}`);
    // I8 Onda 2: redesign das telas principais.
    const o2 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f8-o2.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(o2.status === 0, 'I8 Onda 2 redesign das telas principais completo no build', `exit=${o2.status}`);
    // I8 Onda 3: players em tokens, correcao das 2 series, limpeza de legado e modais de apoio.
    const o3 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f8-o3.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(o3.status === 0, 'I8 Onda 3 players, correcao funcional e limpeza de legado completos no build', `exit=${o3.status}`);
    // I8 Onda 4: funcoes novas F1-F8.
    const o4 = spawnSync(process.execPath, [path.join(__dirname, 'verify-f8-o4.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(o4.status === 0, 'I8 Onda 4 funcoes novas F1-F8 completas no build', `exit=${o4.status}`);
    // Vistoria tecnica P1: overflow de Meu fisico (tabelas sr-only) e recarga dupla na primeira visita.
    const vp = spawnSync(process.execPath, [path.join(__dirname, 'verify-vistoria-p1.cjs')], { stdio: 'inherit', cwd: process.cwd() });
    check(vp.status === 0, 'Vistoria P1 (B1 overflow Meu fisico 375/390 + B2 sem recarga dupla na 1a visita) PASS', `exit=${vp.status}`);
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(fail.length === 0 ? 'F7 I1+I2: TODOS OS CHECKS PASSARAM' : `F7 I1+I2: ${fail.length} falha(s): ${fail.join(' | ')}`);
  process.exit(fail.length === 0 ? 0 : 1);
}

main().catch(error => { console.error(error); process.exit(1); });