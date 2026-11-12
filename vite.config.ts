import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __root = fileURLToPath(new URL('.', import.meta.url));

function collectDistAssets(dir: string, distRoot: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistAssets(fullPath, distRoot));
    } else if (/\.(js|css|png|jpg|jpeg|webp|svg|ico|woff2?|json)$/i.test(entry.name)) {
      const rel = '/' + path.relative(distRoot, fullPath).replace(/\\/g, '/');
      results.push(rel);
    }
  }
  return results;
}

function versionedServiceWorkerPlugin() {
  return {
    name: 'versioned-service-worker',
    apply: 'build' as const,
    closeBundle() {
      const distDir = path.resolve(__root, 'dist');
      const swDistPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(swDistPath)) {
        let content = fs.readFileSync(swDistPath, 'utf-8');
        const buildHash = Date.now().toString(36);
        const cacheVersion = `calisteflow-v4.3.0-${buildHash}`;
        content = content.replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = '${cacheVersion}';`);

        const buildAssets = collectDistAssets(path.join(distDir, 'assets'), distDir)
          .sort();
        const rootIcons = fs.readdirSync(distDir)
          .filter((name) => /\.(png|ico|svg|webp)$/i.test(name) && name !== 'logo.png')
          .map((name) => `/${name}`);

        const injectedAssets = Array.from(new Set([...buildAssets, ...rootIcons]))
          .map((assetPath) => `  '${assetPath}',`)
          .join('\n');

        content = content.replace('  /* __PRECACHE_BUILD_ASSETS__ */', injectedAssets);
        fs.writeFileSync(swDistPath, content, 'utf-8');
        console.log(`[SW-Plugin] Injected CACHE_NAME (${cacheVersion}) and ${buildAssets.length + rootIcons.length} build assets.`);
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify('4.3.0'),
    __BUILD_TIMESTAMP__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
  },
  plugins: [react(), tailwindcss(), versionedServiceWorkerPlugin()],
});
