// Garante que dist/ existe e esta mais novo que as fontes que o alimentam.
// Usado pelos testes que servem o build (test:player, test:frames:render).
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const WATCH_PATHS = ['src', 'scripts', 'public', 'index.html', 'package.json', 'vite.config.ts', 'tsconfig.json'];

function newestMtime(target) {
  if (!fs.existsSync(target)) return 0;
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = 0;
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const child = path.join(target, entry.name);
    const childTime = entry.isDirectory() ? newestMtime(child) : fs.statSync(child).mtimeMs;
    if (childTime > newest) newest = childTime;
  }
  return newest;
}

function distIsStale() {
  if (!fs.existsSync(DIST_INDEX)) return 'dist ausente';
  const distTime = fs.statSync(DIST_INDEX).mtimeMs;
  let newest = 0;
  let newestPath = '';
  for (const rel of WATCH_PATHS) {
    const full = path.join(ROOT, rel);
    const time = newestMtime(full);
    if (time > newest) {
      newest = time;
      newestPath = rel;
    }
  }
  return newest > distTime ? `${newestPath} mais novo que dist` : null;
}

/** Constroi o dist quando ele falta ou esta velho. Devolve { built, reason, ms }. */
function ensureDist(label = 'dist') {
  const reason = distIsStale();
  if (!reason) return { built: false, reason: null, ms: 0 };
  console.log(`[${label}] ${reason}, rodando build...`);
  const started = Date.now();
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  const ms = Date.now() - started;
  console.log(`[${label}] build concluido em ${(ms / 1000).toFixed(1)}s`);
  return { built: true, reason, ms };
}

module.exports = { ROOT, DIST_DIR, ensureDist };