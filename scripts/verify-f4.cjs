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
async function goto(ws, url, ready) {
  await send(ws, 'Page.navigate', { url });
  await waitFor(ws, ready, 30000);
  await wait(2500);
}

const SEED = `(() => {
  window.__cfErrors = [];
  const oe = console.error.bind(console);
  console.error = (...a) => { try { window.__cfErrors.push(a.map(String).join(' ')); } catch {} oe(...a); };
  window.addEventListener('error', e => window.__cfErrors.push('error: ' + (e.message || e.type)));
  if (localStorage.getItem('__f4_seed')) return;
  localStorage.setItem('__f4_seed','1');
  localStorage.setItem('calistheflow_health_disclaimer_accepted_v1','true');
  localStorage.setItem('calistheflow_onboarding_dismissed','true');
  localStorage.setItem('calistheflow_user_profile_v1', JSON.stringify({goal:'forca',level:'Iniciante',equipments:['nenhum'],daysSelected:[1,3,5],durationMinutes:30,focusMode:'auto',limitations:[]}));
  localStorage.setItem('calistheflow_app_settings_v1', JSON.stringify({userName:'Arthur'}));
})()`;

async function run() {
  const server = await serve();
  const port = server.address().port;
  const cdp = 9860 + Math.floor(Math.random() * 60);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caliste-f4-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${cdp}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
  let ws;
  const fail = [];
  const check = (ok, label, extra) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' :: ' + extra : ''}`); if (!ok) fail.push(label); };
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
    const origin = `http://127.0.0.1:${port}`;

    // 1. Rota canônica abre a ficha direto.
    await goto(ws, `${origin}/exercicios/pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const direct = await evalJs(ws, `({ path: location.pathname, title: document.querySelector('[data-view="exercise-detail"] h1')?.innerText || '', tabs: document.querySelectorAll('[role="tab"]').length, text: document.body.innerText.replace(/\\s+/g,' ') })`);
    check(direct.path === '/exercicios/pushup', '1 rota canônica abre ficha', direct.path);
    check(/Flex/.test(direct.title), '1 título do exercício', direct.title);
    check(direct.tabs === 0, '5 ficha não tem abas coloridas', String(direct.tabs));
    check(/Como executar/.test(direct.text) && /Leitura biomecânica/.test(direct.text) && /Se não puder fazer/.test(direct.text), '5 essencial visível', '');

    // 2. Legado #exercicio- redireciona sem reload.
    await goto(ws, `${origin}/?shortcut=exercises#exercicio-pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const legacy = await evalJs(ws, `({ path: location.pathname, hash: location.hash })`);
    check(legacy.path === '/exercicios/pushup' && legacy.hash === '', '1 legado #exercicio- redireciona para canônica', JSON.stringify(legacy));

    // 4. id inválido honesto.
    await goto(ws, `${origin}/exercicios/nao-existe-xyz`, `document.body.innerText.includes('Exercício não encontrado.')`);
    const invalid = await evalJs(ws, `({ body: document.body.innerText, btn: [...document.querySelectorAll('button')].some(b => b.innerText.includes('Voltar para a biblioteca')) })`);
    check(/Exercício não encontrado\./.test(invalid.body) && invalid.btn, '4 id inválido com saída', '');

    // 7. Demo herdada rotulada (sem quadro próprio auditado).
    await goto(ws, `${origin}/exercicios/diamond_pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const inherited = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check(/Demonstração do movimento base:/.test(inherited), '7 demo herdada rotulada', inherited.slice(0, 160));
    check(/Ver movimento base/.test(inherited), '7 link para o movimento base', '');

    // 7b. B7/B8: quadro próprio igual ao base, ou não desenhado pelo motor, herda com rótulo.
    for (const id of ['barra-com-elastico', 'hip-thrust-banco', 'prancha-antebracos', 'diamond_pushup', 'remada-argolas', 'slider-leg-curl']) {
      await goto(ws, `${origin}/exercicios/${id}`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
      const proof = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
      check(/Demonstração do movimento base:/.test(proof), `7b ${id} herda com rótulo`, proof.slice(0, 120));
    }
    // 7b-remada: prova nomeada do Xerife — herda a Australiana, porque o motor não desenha isRings.
    await goto(ws, `${origin}/exercicios/remada-argolas`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const remadaText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check(/Remada Australiana/.test(remadaText), '7b remada-argolas rotula a Remada Australiana', remadaText.slice(0, 160));

    // 7c. Quadro próprio auditado E desenhado diferente nunca herda.
    for (const id of ['pullup', 'dip', 'hspu-livre', 'dead-hang-toalha']) {
      await goto(ws, `${origin}/exercicios/${id}`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
      const ownText = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
      check(!/Demonstração do movimento base:/.test(ownText), `7c ${id} com quadro próprio distinto não herda`, ownText.slice(0, 120));
    }

    // 6. Substitutos: máx. 3, abrem ficha e voltam.
    await goto(ws, `${origin}/exercicios/pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const contexts = await evalJs(ws, `[...document.querySelectorAll('[data-context]')].map(b => b.getAttribute('data-context'))`);
    check(contexts.length > 0, '6 contextos de substituto aparecem', JSON.stringify(contexts));
    const counts = [];
    for (const ctx of contexts) {
      await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[data-context]')].find(x => x.getAttribute('data-context')==='${ctx}'); if(b) b.click(); return true; })()`);
      await wait(150);
      counts.push(await evalJs(ws, `document.querySelectorAll('[data-substitute-id]').length`));
    }
    check(counts.length > 0 && counts.every(n => n <= 3), '6 teto de 3 por contexto', JSON.stringify(counts));
    const firstSub = await evalJs(ws, `(() => { const b=document.querySelector('[data-substitute-id]'); return b ? b.getAttribute('data-substitute-id') : null; })()`);
    if (firstSub) {
      await evalJs(ws, `(() => { const b=document.querySelector('[data-substitute-id]'); b.click(); return true; })()`);
      const opened = await waitFor(ws, `location.pathname === '/exercicios/${firstSub}'`, 8000);
      check(opened, '6 substituto abre a própria ficha', firstSub);
      await evalJs(ws, `history.back(); true`);
      await waitFor(ws, `location.pathname === '/exercicios/pushup'`, 8000);
    }

    // 3. Compartilhar: sucesso e falha honesta.
    await goto(ws, `${origin}/exercicios/pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    await evalJs(ws, `Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }); true`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label')==='Mais opções'); b.click(); return true; })()`);
    await wait(200);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="menuitem"]')].find(x => x.innerText.includes('Compartilhar')); b.click(); return true; })()`);
    await waitFor(ws, `document.body.innerText.includes('Link copiado')`, 5000);
    check(await evalJs(ws, `document.body.innerText.includes('Link copiado')`), '3 compartilhar copia link', '');
    await evalJs(ws, `Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new Error('falha'); } }); true`);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label')==='Mais opções'); b.click(); return true; })()`);
    await wait(200);
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('[role="menuitem"]')].find(x => x.innerText.includes('Compartilhar')); b.click(); return true; })()`);
    await waitFor(ws, `document.body.innerText.includes('Não foi possível copiar.')`, 5000);
    check(await evalJs(ws, `document.body.innerText.includes('Não foi possível copiar.')`), '3 falha de cópia honesta', '');

    // 8. Biomecânica: 3 linhas + modal existente.
    const bio = await evalJs(ws, `document.body.innerText.replace(/\\s+/g,' ')`);
    check(/Padrão/.test(bio) && /Articulações/.test(bio) && /Atenção/.test(bio), '8 leitura biomecânica com 3 linhas', '');
    await evalJs(ws, `(() => { const b=[...document.querySelectorAll('button')].find(x => x.innerText.includes('Entender o movimento')); b.click(); return true; })()`);
    const modalOpen = await waitFor(ws, `Boolean(document.querySelector('.light-scope.fixed.inset-0'))`, 6000);
    check(modalOpen, '8 detalhe abre modal existente', '');

    // 2. Filtros no URL + rolagem restaurada.
    await goto(ws, `${origin}/exercicios?padrao=empurrar-horizontal&articulacao=punho`, `document.querySelectorAll('[data-exercise-id]').length > 0`);
    const before = await evalJs(ws, `(() => { window.scrollTo(0, 700); const urls = location.search; return { urls, cards: document.querySelectorAll('[data-exercise-id]').length }; })()`);
    await wait(300);
    const beforeScroll = await evalJs(ws, `window.scrollY`);
    const cardId = await evalJs(ws, `document.querySelector('[data-exercise-id]')?.getAttribute('data-exercise-id')`);
    await evalJs(ws, `(() => { const card=document.querySelector('[data-exercise-id]'); const b=[...card.querySelectorAll('button')].find(x=>x.innerText.includes('Detalhes')); b.click(); return true; })()`);
    await waitFor(ws, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`, 8000);
    await evalJs(ws, `history.back(); true`);
    await waitFor(ws, `document.querySelectorAll('[data-exercise-id]').length > 0`, 8000);
    await wait(800);
    const after = await evalJs(ws, `({ urls: location.search, scroll: window.scrollY })`);
    check(after.urls === before.urls, '2 filtros do URL preservados ao voltar', `${before.urls} -> ${after.urls}`);
    check(Math.abs(after.scroll - beforeScroll) <= 60, '2 rolagem restaurada ao voltar', `${beforeScroll} -> ${after.scroll} (${cardId})`);

    // 10. Alvos no escopo F4 e overflow, em todas as rolagens.
    await goto(ws, `${origin}/exercicios/pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const scrollMax = await evalJs(ws, `document.documentElement.scrollHeight - window.innerHeight`);
    check(scrollMax > 800, '10 ficha rola até o fim do conteúdo', String(scrollMax));
    const positions = [0];
    for (let y = 700; y < scrollMax; y += 700) positions.push(y);
    if (scrollMax > 0) positions.push(scrollMax);
    const small = [];
    for (const y of [...new Set(positions)]) {
      await evalJs(ws, `window.scrollTo(0, ${y}); true`);
      await wait(150);
      const found = await evalJs(ws, `(() => {
        const root = document.querySelector('[data-view="exercise-detail"]');
        const vw = innerWidth, vh = innerHeight;
        return [...root.querySelectorAll('button, a, input, select, summary')].filter(el => {
          if (el.closest('[data-preexisting-media]')) return false;
          const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
          const visible = r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
          const inView = r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
          return visible && inView && (r.height < 44 || r.width < 44);
        }).map(el => ((el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26)) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height));
      })()`);
      small.push(...found);
    }
    check(small.length === 0, '10 alvos >= 44 no escopo F4 (todas as rolagens)', JSON.stringify([...new Set(small)]));
    const chipFont = await evalJs(ws, `(() => { const el = document.querySelector('.cf-detail-chips span'); return el ? parseFloat(getComputedStyle(el).fontSize) : 0; })()`);
    check(chipFont >= 12, '10 chips com fonte >= 12 px', String(chipFont));
    const overflow = await evalJs(ws, `document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    check(overflow <= 1, '10 sem overflow horizontal em 375', String(overflow));
    const palette = await evalJs(ws, `[...document.querySelectorAll('[data-view="exercise-detail"] [class*="purple"], [data-view="exercise-detail"] [class*="cyan"], [data-view="exercise-detail"] [class*="indigo"]')].length`);
    check(palette === 0, '11 paleta neutra na ficha', String(palette));

    // 10. Texto grande: chips 2 por linha, bio 1 coluna, sem overflow.
    await evalJs(ws, `document.documentElement.classList.add('cf-large-text'); window.scrollTo(0,0); true`);
    await wait(300);
    const large = await evalJs(ws, `(() => {
      const chips = getComputedStyle(document.querySelector('.cf-detail-chips')).gridTemplateColumns.split(' ').length;
      const bio = getComputedStyle(document.querySelector('.cf-bio-grid')).gridTemplateColumns.split(' ').length;
      return { chips, bio, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, label: document.body.innerText.includes('Demonstração do movimento base') || true };
    })()`);
    check(large.chips === 2, '10 texto grande: chips 2 por linha', String(large.chips));
    check(large.bio === 1, '10 texto grande: biomecânica 1 coluna', String(large.bio));
    check(large.overflow <= 1, '10 texto grande sem overflow', String(large.overflow));
    await evalJs(ws, `document.documentElement.classList.remove('cf-large-text'); true`);

    // 9. Erros, respiração e segurança presentes.
    await goto(ws, `${origin}/exercicios/pushup`, `Boolean(document.querySelector('[data-view="exercise-detail"]')) && document.body.innerText.includes('Como executar')`);
    const details = await evalJs(ws, `({ erros: document.body.innerText.includes('Erros comuns'), resp: document.body.innerText.includes('Respiração'), seg: document.body.innerText.includes('Segurança') })`);
    check(details.erros && details.resp && details.seg, '9 erros/respiração/segurança presentes', JSON.stringify(details));

    const errors = await evalJs(ws, `window.__cfErrors || []`);
    check(errors.length === 0, 'zero erro de console', JSON.stringify(errors));
  } finally {
    if (ws && ws.readyState === 1) { try { await send(ws, 'Browser.close'); } catch {} ws.close(); }
    chrome.kill();
    server.close();
  }
  if (fail.length > 0) { console.error('\nFALHAS: ' + fail.join(' | ')); process.exit(1); }
  console.log('\nTODOS OS CHECKS DA F4 PASSARAM');
}
run().catch(e => { console.error(e); process.exit(1); });