const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');
const MANIFEST = path.join(DIST_DIR, '.vite', 'manifest.json');

// Teto da primeira carga (caminho critico: entry + imports estaticos + CSS).
const BUDGETS = {
  maxInitialJsGzipKb: 330,
  maxInitialCssGzipKb: 50,
  // Teto do app inteiro, incluindo os chunks sob demanda (Biblioteca, Historico,
  // WorkoutPlayer). Separado de proposito: eles nao atrasam a primeira tela.
  maxTotalGzipKb: 380,
};

console.log('\n--- CALISTEFLOW PERFORMANCE BUDGET AUDITOR ---');

if (!fs.existsSync(DIST_DIR) || !fs.existsSync(MANIFEST)) {
  console.error('Error: dist/.vite/manifest.json not found. Please run "npm run build" first.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf-8'));
const entryKey = Object.keys(manifest).find(key => manifest[key].isEntry);
if (!entryKey) {
  console.error('Error: entry chunk not found in manifest.');
  process.exit(1);
}

const initialFiles = new Set();
const initialCss = new Set();
function collectStatic(key) {
  const item = manifest[key];
  if (!item || initialFiles.has(item.file)) return;
  initialFiles.add(item.file);
  (item.css || []).forEach(css => initialCss.add(css));
  (item.imports || []).forEach(imp => {
    if (imp !== entryKey) collectStatic(imp);
  });
}
collectStatic(entryKey);

const sizeOf = file => {
  const full = path.join(DIST_DIR, file);
  if (!fs.existsSync(full)) return { raw: 0, gzip: 0 };
  const content = fs.readFileSync(full);
  return { raw: content.length, gzip: zlib.gzipSync(content).length };
};

let initialJsRaw = 0;
let initialJsGzip = 0;
let initialCssRaw = 0;
let initialCssGzip = 0;

console.log('\n[PRIMEIRA CARGA - caminho critico]');
for (const file of [...initialFiles].sort()) {
  const s = sizeOf(file);
  initialJsRaw += s.raw;
  initialJsGzip += s.gzip;
  console.log(`[JS]  ${file.padEnd(45)} Raw: ${(s.raw / 1024).toFixed(2).padStart(9)} KB | Gzip: ${(s.gzip / 1024).toFixed(2).padStart(9)} KB`);
}
for (const file of [...initialCss].sort()) {
  const s = sizeOf(file);
  initialCssRaw += s.raw;
  initialCssGzip += s.gzip;
  console.log(`[CSS] ${file.padEnd(45)} Raw: ${(s.raw / 1024).toFixed(2).padStart(9)} KB | Gzip: ${(s.gzip / 1024).toFixed(2).padStart(9)} KB`);
}

let totalJsGzip = 0;
let totalCssGzip = 0;
let allRaw = 0;
let mainJs = null;
for (const file of fs.readdirSync(ASSETS_DIR)) {
  const full = path.join(ASSETS_DIR, file);
  if (!fs.statSync(full).isFile()) continue;
  const content = fs.readFileSync(full);
  const gzip = zlib.gzipSync(content).length;
  allRaw += content.length;
  if (file.endsWith('.js')) {
    totalJsGzip += gzip;
    if (file === path.basename(manifest[entryKey].file)) {
      mainJs = { file, raw: content.length, gzip };
    }
  } else if (file.endsWith('.css')) {
    totalCssGzip += gzip;
  }
}

const totalGzipKb = (totalJsGzip + totalCssGzip) / 1024;
const initialJsGzipKb = initialJsGzip / 1024;
const initialCssGzipKb = initialCssGzip / 1024;

console.log('\n--- BUDGET COMPLIANCE VERIFICATION ---');
console.log(`JS primeira carga: ${initialJsGzipKb.toFixed(2)} KB / Budget: ${BUDGETS.maxInitialJsGzipKb} KB -> ${initialJsGzipKb <= BUDGETS.maxInitialJsGzipKb ? 'PASS' : 'FAIL'}`);
console.log(`CSS primeira carga: ${initialCssGzipKb.toFixed(2)} KB / Budget: ${BUDGETS.maxInitialCssGzipKb} KB -> ${initialCssGzipKb <= BUDGETS.maxInitialCssGzipKb ? 'PASS' : 'FAIL'}`);
console.log(`Total com sob demanda: ${totalGzipKb.toFixed(2)} KB / Budget: ${BUDGETS.maxTotalGzipKb} KB -> ${totalGzipKb <= BUDGETS.maxTotalGzipKb ? 'PASS' : 'FAIL'}`);
if (mainJs) {
  console.log(`Divida registrada: chunk principal ${(mainJs.raw / 1024).toFixed(2)} KB crus (${(mainJs.gzip / 1024).toFixed(2)} KB gzip); CSS ${(initialCssRaw / 1024).toFixed(2)} KB crus.`);
}
console.log(`Total bruto emitido: ${(allRaw / 1024).toFixed(2)} KB.`);

const ok = initialJsGzipKb <= BUDGETS.maxInitialJsGzipKb &&
  initialCssGzipKb <= BUDGETS.maxInitialCssGzipKb &&
  totalGzipKb <= BUDGETS.maxTotalGzipKb;

if (!ok) {
  console.error('\nPerformance budget exceeded!');
  process.exit(1);
}
console.log('\nAll performance budgets passed.\n');