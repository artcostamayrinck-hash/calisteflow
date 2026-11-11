const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DIST_DIR = path.resolve(__dirname, '..', 'dist', 'assets');
const INDEX_HTML = path.resolve(__dirname, '..', 'dist', 'index.html');

// Performance Budgets (Gzip)
const BUDGETS = {
  maxJsGzipKb: 330,    // Hard limit: 330 kB gzipped JS inicial (208 exercícios + motor Fase 2 + base Fase 4/5/6)
  maxCssGzipKb: 50,    // Hard limit: 50 kB gzipped CSS inicial
  maxTotalGzipKb: 350, // Hard limit: 350 kB total initial payload
};

console.log('\n--- CALISTEFLOW PERFORMANCE BUDGET AUDITOR (FASE 6) ---');

if (!fs.existsSync(DIST_DIR)) {
  console.error('Error: dist/assets directory not found. Please run "npm run build" first.');
  process.exit(1);
}

// Identifica os arquivos de entrada inicial referenciados no index.html
let entryJsFile = null;
let entryCssFile = null;

if (fs.existsSync(INDEX_HTML)) {
  const html = fs.readFileSync(INDEX_HTML, 'utf8');
  const jsMatch = html.match(/src=["'](?:\.\/)?assets\/([^"']+\.js)["']/);
  if (jsMatch) entryJsFile = jsMatch[1];
  const cssMatch = html.match(/href=["'](?:\.\/)?assets\/([^"']+\.css)["']/);
  if (cssMatch) entryCssFile = cssMatch[1];
}

const files = fs.readdirSync(DIST_DIR);
let totalJsGzip = 0;
let totalCssGzip = 0;
let entryJsGzip = 0;
let entryCssGzip = 0;

files.forEach(file => {
  const filePath = path.join(DIST_DIR, file);
  if (!fs.statSync(filePath).isFile()) return;
  const content = fs.readFileSync(filePath);
  const rawSizeKb = (content.length / 1024).toFixed(2);
  const gzipSize = zlib.gzipSync(content).length;
  const gzipSizeKb = (gzipSize / 1024).toFixed(2);

  const isEntry = file === entryJsFile || file === entryCssFile;
  const entryTag = isEntry ? ' [INITIAL ENTRY]' : ' [ON-DEMAND CHUNK]';

  if (file.endsWith('.js')) {
    totalJsGzip += gzipSize;
    if (file === entryJsFile || (!entryJsFile && file.startsWith('index-'))) {
      entryJsGzip = gzipSize;
    }
    console.log(`[JS]  ${file.padEnd(35)} Raw: ${rawSizeKb.padStart(7)} KB | Gzip: ${gzipSizeKb.padStart(7)} KB${entryTag}`);
  } else if (file.endsWith('.css')) {
    totalCssGzip += gzipSize;
    if (file === entryCssFile || (!entryCssFile && file.startsWith('index-'))) {
      entryCssGzip = gzipSize;
    }
    console.log(`[CSS] ${file.padEnd(35)} Raw: ${rawSizeKb.padStart(7)} KB | Gzip: ${gzipSizeKb.padStart(7)} KB${entryTag}`);
  }
});

// Medição do Initial Payload (carregado no primeiro acesso)
const initialJsKb = (entryJsGzip || totalJsGzip) / 1024;
const initialCssKb = (entryCssGzip || totalCssGzip) / 1024;
const initialTotalKb = initialJsKb + initialCssKb;

console.log('\n--- VERIFICAÇÃO DE CONFORMIDADE DO ORÇAMENTO INICIAL ---');
console.log(`Initial JS Gzip:    ${initialJsKb.toFixed(2)} KB / Budget: ${BUDGETS.maxJsGzipKb} KB -> ${initialJsKb <= BUDGETS.maxJsGzipKb ? 'PASS' : 'FAIL'}`);
console.log(`Initial CSS Gzip:   ${initialCssKb.toFixed(2)} KB / Budget: ${BUDGETS.maxCssGzipKb} KB -> ${initialCssKb <= BUDGETS.maxCssGzipKb ? 'PASS' : 'FAIL'}`);
console.log(`Initial Payload:    ${initialTotalKb.toFixed(2)} KB / Budget: ${BUDGETS.maxTotalGzipKb} KB -> ${initialTotalKb <= BUDGETS.maxTotalGzipKb ? 'PASS' : 'FAIL'}`);

const isJsOk = initialJsKb <= BUDGETS.maxJsGzipKb;
const isCssOk = initialCssKb <= BUDGETS.maxCssGzipKb;
const isTotalOk = initialTotalKb <= BUDGETS.maxTotalGzipKb;

if (!isJsOk || !isCssOk || !isTotalOk) {
  console.error('\nPerformance budget exceeded! Optimize initial bundle before deployment.');
  process.exit(1);
} else {
  console.log('\n✅ Todos os orçamentos de performance foram aprovados com sucesso!');
  console.log('Aplicação ultra-otimizada com Code Splitting sob demanda e carregamento inicial rápido em 3G.\n');
  process.exit(0);
}
