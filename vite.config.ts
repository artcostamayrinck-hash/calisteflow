import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __root = fileURLToPath(new URL('.', import.meta.url));

function versionedServiceWorkerPlugin() {
  return {
    name: 'versioned-service-worker',
    closeBundle() {
      const swDistPath = path.resolve(__root, 'dist/sw.js');
      if (fs.existsSync(swDistPath)) {
        let content = fs.readFileSync(swDistPath, 'utf-8');
        const buildHash = Date.now().toString(36);
        const cacheVersion = `calisteflow-v4.2.0-${buildHash}`;
        content = content.replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = '${cacheVersion}';`);

        // Precacheia todos os assets emitidos, inclusive os chunks sob demanda,
        // para o app continuar abrindo Biblioteca, Histórico e Player offline.
        const assetsDir = path.resolve(__root, 'dist/assets');
        const assetFiles: string[] = [];
        const walk = (dir: string) => {
          if (!fs.existsSync(dir)) return;
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (!entry.name.endsWith('.map')) {
              assetFiles.push('/' + path.relative(path.resolve(__root, 'dist'), full).split(path.sep).join('/'));
            }
          }
        };
        walk(assetsDir);
        const injected = assetFiles.sort().map(file => `  ${JSON.stringify(file)},`).join('\n');
        content = content.replace('/* __PRECACHE_MANIFEST__ */', injected);
        fs.writeFileSync(swDistPath, content, 'utf-8');
        console.log(`[SW-Plugin] Injected versioned CACHE_NAME: ${cacheVersion}`);
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify('4.2.0'),
    __BUILD_TIMESTAMP__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'react-vendor';
          }
        },
      },
    },
  },
  plugins: [react(), tailwindcss(), versionedServiceWorkerPlugin()],
});
