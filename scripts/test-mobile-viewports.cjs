const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME_PATH = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const DIST_DIR = path.resolve(__dirname, '../dist');

// Simple static server for dist
function startServer(port) {
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon'
  };

  const server = http.createServer((req, res) => {
    let cleanUrl = req.url.split('?')[0];
    if (cleanUrl.startsWith('/calisteflow/')) {
      cleanUrl = cleanUrl.replace('/calisteflow/', '/');
    }
    let filePath = path.join(DIST_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(500);
        res.end(`Server Error: ${err.code}`);
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, () => resolve(server));
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(error => error ? reject(error) : resolve(port));
    });
  });
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForRuntimeCondition(ws, expression, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const result = await sendCdpCommand(ws, 'Runtime.evaluate', {
        expression,
        returnByValue: true,
      });
      if (result.result.value) return true;
    } catch (error) {
      if (!String(error?.message || error).includes('navigated or closed')) throw error;
    }
    await wait(250);
  }
  return false;
}

function sendCdpCommand(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1000000);
    const messageHandler = (event) => {
      const data = JSON.parse(event.data);
      if (data.id === id) {
        ws.removeEventListener('message', messageHandler);
        if (data.error) {
          reject(data.error);
        } else {
          resolve(data.result);
        }
      }
    };
    ws.addEventListener('message', messageHandler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function pressTab(ws, shiftKey = false) {
  const modifiers = shiftKey ? 8 : 0;
  await sendCdpCommand(ws, 'Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Tab',
    code: 'Tab',
    modifiers,
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
  await sendCdpCommand(ws, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Tab',
    code: 'Tab',
    modifiers,
    windowsVirtualKeyCode: 9,
    nativeVirtualKeyCode: 9,
  });
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calisteflow-test-'));
  let server;
  let chromeProc;
  let ws;
  let allPassed = true;

  try {
    server = await startServer(0);
    const PORT = server.address().port;
    const CDP_PORT = await getFreePort();
    const appUrl = `http://127.0.0.1:${PORT}/calisteflow/`;
    console.log(`[TEST] Starting isolated browser and static server on port ${PORT}...`);

    chromeProc = spawn(CHROME_PATH, [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--remote-debugging-address=127.0.0.1',
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      appUrl
    ]);

    let targets = [];
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
        targets = await res.json();
        if (targets.some(target => target.type === 'page' && target.webSocketDebuggerUrl)) break;
      } catch {}
      await wait(500);
    }

    const pageTarget = targets.find(target => target.type === 'page');
    if (!pageTarget) throw new Error('Could not find isolated Chrome page target.');

    console.log(`[TEST] Connecting to isolated Chrome CDP at ${pageTarget.webSocketDebuggerUrl}...`);
    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    await sendCdpCommand(ws, 'Page.enable');
    await sendCdpCommand(ws, 'Runtime.enable');
    await sendCdpCommand(ws, 'DOM.enable');

    const initialAppReady = await waitForRuntimeCondition(
      ws,
      `Boolean(navigator.serviceWorker?.controller && document.querySelector('[role="dialog"][aria-labelledby="health-disclaimer-title"]'))`,
      20000
    );
    if (!initialAppReady) throw new Error('The app did not stabilize under its service worker.');

    await sendCdpCommand(ws, 'Accessibility.enable');
    await sendCdpCommand(ws, 'Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('calistheflow_onboarding_dismissed', 'true');`,
    });
    await sendCdpCommand(ws, 'Page.reload');
    const healthDialogReady = await waitForRuntimeCondition(
      ws,
      `Boolean(navigator.serviceWorker?.controller && document.querySelector('[role="dialog"][aria-labelledby="health-disclaimer-title"]'))`
    );
    if (!healthDialogReady) throw new Error('Health warning did not open in the isolated browser.');

    const dialogTree = await sendCdpCommand(ws, 'Accessibility.getFullAXTree');
    const dialogIsExposed = dialogTree.nodes.some(node =>
      node.role?.value === 'dialog' && node.name?.value === 'Aviso Importante de Saúde'
    );
    const checkboxIsExposed = dialogTree.nodes.some(node =>
      node.role?.value === 'checkbox' &&
      typeof node.name?.value === 'string' &&
      node.name.value.includes('Li e compreendi que devo interromper o exercício')
    );
    console.log(`Health warning accessible tree: ${dialogIsExposed && checkboxIsExposed ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!dialogIsExposed || !checkboxIsExposed) allPassed = false;

    let focusStayedInDialog = true;
    for (let index = 0; index < 3; index += 1) {
      await pressTab(ws);
      const focusResult = await sendCdpCommand(ws, 'Runtime.evaluate', {
        expression: `({
          inside: document.querySelector('[role="dialog"][aria-modal="true"]')?.contains(document.activeElement) === true,
          active: document.activeElement?.outerHTML?.slice(0, 120)
        })`,
        returnByValue: true,
      });
      focusStayedInDialog = focusStayedInDialog && focusResult.result.value.inside;
    }
    await pressTab(ws, true);
    const reverseFocusResult = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `({
        inside: document.querySelector('[role="dialog"][aria-modal="true"]')?.contains(document.activeElement) === true,
        active: document.activeElement?.outerHTML?.slice(0, 120)
      })`,
      returnByValue: true,
    });
    focusStayedInDialog = focusStayedInDialog && reverseFocusResult.result.value.inside;
    console.log(`Health warning keyboard focus trap: ${focusStayedInDialog ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!focusStayedInDialog) allPassed = false;

    // Dismiss the warning in this disposable profile before exercising the app.
    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `localStorage.setItem('calistheflow_health_disclaimer_accepted_v1', 'true'); location.reload();`,
    });

    await wait(1500);

    const settingsReady = await waitForRuntimeCondition(
      ws,
      `Boolean(document.querySelector('button[aria-label="Preferências de exibição"]'))`
    );
    if (!settingsReady) throw new Error('Home settings button did not appear.');

    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `document.querySelector('button[aria-label="Preferências de exibição"]').click();`,
    });
    const settingsLoaded = await waitForRuntimeCondition(
      ws,
      `Boolean(document.body.innerText.includes('Excluir dados deste dispositivo') && document.querySelector('a[href="./privacy.html"]'))`
    );
    if (!settingsLoaded) throw new Error('Privacy or local-data controls did not load.');

    const settingsResult = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const deleteToggle = Array.from(document.querySelectorAll('button'))
          .find(button => button.textContent.includes('Excluir dados deste dispositivo'));
        const privacyLink = document.querySelector('a[href="./privacy.html"]');
        const privacyVisible = Boolean(privacyLink);
        return { privacyVisible, deleteVisible: Boolean(deleteToggle) };
      })()`,
      returnByValue: true,
    });
    const settingsChecks = settingsResult.result.value;
    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('button'))
        .find(button => button.textContent.includes('Excluir dados deste dispositivo'))?.click();`,
    });
    const confirmationReady = await waitForRuntimeCondition(
      ws,
      `Boolean(
        document.querySelector('#delete-local-data-confirmation') &&
        Array.from(document.querySelectorAll('button')).some(button => button.textContent.trim() === 'Confirmar exclusão')
      )`
    );
    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `Array.from(document.querySelectorAll('button'))
        .find(button => button.textContent.trim() === 'Cancelar')?.click();`,
    });
    const cancellationWorked = await waitForRuntimeCondition(
      ws,
      `!document.querySelector('#delete-local-data-confirmation')`
    );
    const settingsPassed = Object.values(settingsChecks).every(Boolean) && confirmationReady && cancellationWorked;
    console.log(`Settings defaults and delete confirmation: ${settingsPassed ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!settingsPassed) {
      console.log(settingsChecks);
      allPassed = false;
    }

    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `document.querySelector('button[aria-label="Preferências de exibição"]').click();`,
    });

  const viewports = [
    { width: 360, height: 640, device: 'Galaxy S8 / A12' },
    { width: 390, height: 844, device: 'iPhone 12–15' },
    { width: 430, height: 932, device: 'iPhone Pro Max / Plus' }
  ];

  for (const vp of viewports) {
    await sendCdpCommand(ws, 'Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 2,
      mobile: true
    });
    await wait(400);

    const navResult = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const nav = document.querySelector('nav');
        const rect = nav?.getBoundingClientRect();
        return {
          appReady: Boolean(document.querySelector('#root')?.children.length),
          buttons: Array.from(nav?.querySelectorAll('button') || []).map(button => {
            const box = button.getBoundingClientRect();
            return { label: button.getAttribute('aria-label'), width: box.width, height: box.height };
          }),
          navBottom: rect?.bottom ?? null,
          viewportHeight: window.innerHeight
        };
      })()`,
      returnByValue: true,
    });
    const nav = navResult.result.value;
    const navPassed = nav.appReady &&
      nav.buttons.length === 5 &&
      nav.buttons.every(button => button.width >= 47.9 && button.height >= 47.9) &&
      nav.navBottom <= nav.viewportHeight;
    console.log(`[TEST] ${vp.device} bottom navigation: ${navPassed ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!navPassed) allPassed = false;
  }

  const routinesTab = await sendCdpCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const tab = document.querySelector('button[aria-label="Aba Rotinas"]');
      if (!tab) return false;
      tab.click();
      return true;
    })()`,
    returnByValue: true,
  });
  if (!routinesTab.result.value) throw new Error('Could not open the routines tab.');
  await wait(400);

  const startWorkout = await sendCdpCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const button = Array.from(document.querySelectorAll('button'))
        .find(candidate => candidate.textContent.trim() === 'Treinar');
      if (!button) return false;
      button.click();
      return true;
    })()`,
    returnByValue: true,
  });
  if (!startWorkout.result.value) throw new Error('Could not start the first routine from the isolated profile.');
  await wait(1000);

  for (const vp of viewports) {
    console.log(`\n======================================================`);
    console.log(`[TEST] Testing ${vp.device}: ${vp.width}x${vp.height} (Portrait)`);
    console.log(`======================================================`);

    await sendCdpCommand(ws, 'Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 2,
      mobile: true
    });

    await wait(600);

    // Evaluate layout properties
    const res = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `
        (() => {
          const docWidth = document.documentElement.clientWidth;
          const docScrollWidth = document.documentElement.scrollWidth;
          const bodyWidth = document.body.clientWidth;
          const bodyScrollWidth = document.body.scrollWidth;

          // Check all elements for horizontal overflow
          const allEls = Array.from(document.querySelectorAll('*'));
          const overflowing = [];

          for (const el of allEls) {
            const style = window.getComputedStyle(el);
            // Ignore intentional scroll containers that have overflow-x auto/scroll or hidden
            if (style.overflowX === 'hidden' || style.overflowX === 'auto' || style.overflowX === 'scroll') {
              continue;
            }
            if (el.scrollWidth > el.clientWidth + 1) { // 1px threshold for subpixel anti-aliasing
              overflowing.push({
                tag: el.tagName.toLowerCase(),
                className: (el.className || '').toString().slice(0, 50),
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
                diff: el.scrollWidth - el.clientWidth
              });
            }
          }

          // Check footer buttons
          const footerBtns = Array.from(document.querySelectorAll('footer button')).map(b => {
            const rect = b.getBoundingClientRect();
            return {
              text: b.textContent.trim(),
              width: rect.width,
              height: rect.height,
              disabled: b.disabled
            };
          });

          // Check stepper buttons (- and +)
          const allButtons = Array.from(document.querySelectorAll('button'));
          const minusBtn = allButtons.find(b => b.getAttribute('aria-label') === 'Diminuir repetição');
          const plusBtn = allButtons.find(b => b.getAttribute('aria-label') === 'Aumentar repetição');

          const stepperSizes = {
            minus: minusBtn ? { width: minusBtn.getBoundingClientRect().width, height: minusBtn.getBoundingClientRect().height } : null,
            plus: plusBtn ? { width: plusBtn.getBoundingClientRect().width, height: plusBtn.getBoundingClientRect().height } : null
          };

          // Check accordion Mistakes
          const mistakesBtn = allButtons.find(b => b.textContent && b.textContent.includes('Erros Críticos'));

          return {
            docWidth,
            docScrollWidth,
            bodyWidth,
            bodyScrollWidth,
            hasDocHorizontalScroll: docScrollWidth > docWidth,
            hasBodyHorizontalScroll: bodyScrollWidth > bodyWidth,
            overflowingCount: overflowing.length,
            overflowingElements: overflowing.slice(0, 5),
            footerBtns,
            stepperSizes,
            hasMistakesAccordion: Boolean(mistakesBtn),
            mistakesExpanded: mistakesBtn ? mistakesBtn.getAttribute('aria-expanded') === 'true' : false
          };
        })()
      `,
      returnByValue: true
    });

    const data = res.result.value;

    console.log(`Document clientWidth: ${data.docWidth}px, scrollWidth: ${data.docScrollWidth}px`);
    console.log(`Body clientWidth: ${data.bodyWidth}px, scrollWidth: ${data.bodyScrollWidth}px`);
    console.log(`Horizontal document overflow: ${data.hasDocHorizontalScroll || data.hasBodyHorizontalScroll ? 'FAIL ❌' : 'PASS ✅'}`);
    console.log(`Overflowing elements count: ${data.overflowingCount} ${data.overflowingCount === 0 ? '✅' : '❌'}`);

    if (data.overflowingCount > 0 || data.hasDocHorizontalScroll || data.hasBodyHorizontalScroll) {
      console.log('Sample overflowing elements:', data.overflowingElements);
      allPassed = false;
    }

    console.log('Footer buttons touch targets:');
    if (data.footerBtns.length !== 3) {
      console.log(`Expected 3 workout navigation buttons, found ${data.footerBtns.length}.`);
      allPassed = false;
    }
    for (const b of data.footerBtns) {
      const meets48 = b.height >= 47.9;
      console.log(`  - "${b.text}": ${b.width.toFixed(1)}x${b.height.toFixed(1)}px (disabled: ${b.disabled}) -> ${meets48 ? 'PASS >= 48px ✅' : 'FAIL < 48px ❌'}`);
      if (!meets48) allPassed = false;
    }

    if (data.stepperSizes.minus && data.stepperSizes.plus) {
      const minusOk = data.stepperSizes.minus.width >= 47.9 && data.stepperSizes.minus.height >= 47.9;
      const plusOk = data.stepperSizes.plus.width >= 47.9 && data.stepperSizes.plus.height >= 47.9;
      console.log(`Reps Stepper [-]: ${data.stepperSizes.minus.width.toFixed(1)}x${data.stepperSizes.minus.height.toFixed(1)}px -> ${minusOk ? 'PASS >= 48px ✅' : 'FAIL ❌'}`);
      console.log(`Reps Stepper [+]: ${data.stepperSizes.plus.width.toFixed(1)}x${data.stepperSizes.plus.height.toFixed(1)}px -> ${plusOk ? 'PASS >= 48px ✅' : 'FAIL ❌'}`);
      if (!minusOk || !plusOk) allPassed = false;
    } else {
      console.log('Stepper buttons found:', data.stepperSizes);
      allPassed = false;
    }

    const mistakesPassed = data.hasMistakesAccordion && !data.mistakesExpanded;
    console.log(`Common Mistakes Accordion: found=${data.hasMistakesAccordion}, expanded=${data.mistakesExpanded} -> ${mistakesPassed ? 'PASS (Collapsed) ✅' : 'FAIL ❌'}`);
    if (!mistakesPassed) allPassed = false;
  }

    await sendCdpCommand(ws, 'Network.enable');
    await sendCdpCommand(ws, 'Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
      connectionType: 'none',
    });
    await sendCdpCommand(ws, 'Page.navigate', { url: appUrl });
    await wait(1500);
    const offlineApp = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `({
        offline: navigator.onLine === false,
        appLoaded: Boolean(document.querySelector('#root')?.children.length),
        title: document.title
      })`,
      returnByValue: true,
    });
    const offlineAppLoaded = offlineApp.result.value.offline &&
      offlineApp.result.value.appLoaded &&
      offlineApp.result.value.title.includes('CalisteFlow');
    console.log(`\nOffline app reload: ${offlineAppLoaded ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!offlineAppLoaded) allPassed = false;

    await sendCdpCommand(ws, 'Page.navigate', { url: `${appUrl}privacy.html` });
    await wait(1000);
    const offlinePolicy = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `({
        offline: navigator.onLine === false,
        title: document.title,
        hasPolicyHeading: document.querySelector('h1')?.textContent.includes('Política de Privacidade') === true
      })`,
      returnByValue: true,
    });
    const offlinePolicyLoaded = offlinePolicy.result.value.offline &&
      offlinePolicy.result.value.title.includes('Política de Privacidade') &&
      offlinePolicy.result.value.hasPolicyHeading;
    console.log(`Offline privacy page: ${offlinePolicyLoaded ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!offlinePolicyLoaded) allPassed = false;

    await sendCdpCommand(ws, 'Page.navigate', { url: appUrl });
    const offlineHomeReady = await waitForRuntimeCondition(
      ws,
      `Boolean(navigator.onLine === false && document.querySelector('button[aria-label="Preferências de exibição"]'))`,
      20000
    );
    if (!offlineHomeReady) throw new Error('The app home did not reopen offline for the data-removal test.');

    await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `document.querySelector('button[aria-label="Preferências de exibição"]').click();`,
    });
    const offlineSettingsReady = await waitForRuntimeCondition(
      ws,
      `Boolean(document.body.innerText.includes('Excluir dados deste dispositivo'))`
    );
    if (!offlineSettingsReady) throw new Error('Could not open offline data settings.');

    const seededData = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `new Promise((resolve, reject) => {
        localStorage.setItem('calistheflow_delete_probe', 'probe');
        localStorage.setItem('other_app_sentinel', 'keep');
        const request = indexedDB.open('calisteflow_db_v2');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('kv_store')) {
            db.close();
            reject(new Error('Expected IndexedDB kv_store for the deletion test.'));
            return;
          }
          const transaction = db.transaction('kv_store', 'readwrite');
          transaction.objectStore('kv_store').put({ key: 'calisteflow-delete-probe', value: 'probe' });
          transaction.oncomplete = () => {
            db.close();
            resolve(true);
          };
          transaction.onerror = () => reject(transaction.error);
        };
      })`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (!seededData.result.value) throw new Error('Could not seed disposable test data.');

    const openDeleteConfirmation = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const button = Array.from(document.querySelectorAll('button'))
          .find(candidate => candidate.textContent.includes('Excluir dados deste dispositivo'));
        button?.click();
        return Boolean(button);
      })()`,
      returnByValue: true,
    });
    if (!openDeleteConfirmation.result.value) throw new Error('Data deletion confirmation did not appear.');
    const offlineConfirmationReady = await waitForRuntimeCondition(
      ws,
      `Boolean(document.querySelector('#delete-local-data-confirmation'))`
    );
    if (!offlineConfirmationReady) throw new Error('Offline data deletion confirmation did not appear.');

    const confirmDeletion = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const button = Array.from(document.querySelectorAll('button'))
          .find(candidate => candidate.textContent.trim() === 'Confirmar exclusão');
        if (!button) return false;
        button.click();
        return true;
      })()`,
      returnByValue: true,
    });
    if (!confirmDeletion.result.value) throw new Error('Could not confirm data deletion in the disposable profile.');

    const deletionReloaded = await waitForRuntimeCondition(
      ws,
      `Boolean(
        localStorage.getItem('other_app_sentinel') === 'keep' &&
        localStorage.getItem('calistheflow_delete_probe') === null &&
        localStorage.getItem('calistheflow_health_disclaimer_accepted_v1') === null &&
        document.querySelector('[role="dialog"][aria-labelledby="health-disclaimer-title"]')
      )`,
      20000
    );
    const indexedDbProbeRemoved = await sendCdpCommand(ws, 'Runtime.evaluate', {
      expression: `new Promise((resolve, reject) => {
        const request = indexedDB.open('calisteflow_db_v2');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('kv_store', 'readonly');
          const get = transaction.objectStore('kv_store').get('calisteflow-delete-probe');
          get.onsuccess = () => resolve(get.result === undefined);
          get.onerror = () => reject(get.error);
          transaction.oncomplete = () => db.close();
        };
      })`,
      awaitPromise: true,
      returnByValue: true,
    });
    const deletionPassed = deletionReloaded && indexedDbProbeRemoved.result.value;
    console.log(`Confirmed local-data deletion and app isolation: ${deletionPassed ? 'PASS ✅' : 'FAIL ❌'}`);
    if (!deletionPassed) allPassed = false;
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        await Promise.race([
          sendCdpCommand(ws, 'Browser.close'),
          wait(1000),
        ]);
      } catch {}
      ws.close();
    }
    if (chromeProc && chromeProc.exitCode === null) {
      chromeProc.kill();
      await Promise.race([
        new Promise(resolve => chromeProc.once('exit', resolve)),
        wait(3000),
      ]);
    }
    if (server) {
      await new Promise(resolve => server.close(resolve));
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (error) {
      console.error('[TEST] Could not remove disposable browser profile:', error);
      allPassed = false;
    }
  }

  console.log('\n======================================================');
  console.log(allPassed ? '🎉 MOBILE VIEWPORT AND OFFLINE TESTS PASSED.' : '❌ SOME TESTS FAILED');
  if (!allPassed) process.exitCode = 1;
}

run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

