#!/usr/bin/env node
/**
 * CalisteFlow Static Site Generator (SSG) & SEO Pre-Renderer
 * Gera páginas públicas estáticas e pré-renderizadas para todos os 208 exercícios do catálogo,
 * com meta tags dedicadas, dados estruturados JSON-LD (HowTo, ExercisePlan), Open Graph,
 * links internos semânticos e sitemap.xml completo.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CONTENT_CATALOG = path.join(ROOT_DIR, 'content/exercises-catalog.json');
const BASE_DOMAIN = 'https://calistenflow.vercel.app';

if (!fs.existsSync(DIST_DIR)) {
  console.error('❌ Diretório dist/ não encontrado. Execute "vite build" primeiro.');
  process.exit(1);
}

// 1. Carrega o catálogo de exercícios
let exercises = [];
if (fs.existsSync(CONTENT_CATALOG)) {
  exercises = JSON.parse(fs.readFileSync(CONTENT_CATALOG, 'utf8'));
} else {
  // Fallback: executa o pipeline para gerar o catálogo
  const { execSync } = require('child_process');
  execSync('node scripts/content-pipeline.cjs export', { stdio: 'inherit' });
  exercises = JSON.parse(fs.readFileSync(CONTENT_CATALOG, 'utf8'));
}

console.log(`🚀 [SSG Pre-Renderer] Gerando páginas públicas estáticas para ${exercises.length} exercícios...`);

// 2. Lê o index.html base do build
const baseHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');

// Cria mapa para links internos rápidos
const exerciseMap = new Map(exercises.map(e => [e.id, e]));

// 3. Itera e gera cada página individual
let generatedCount = 0;
const sitemapUrls = [
  { loc: `${BASE_DOMAIN}/`, priority: '1.0', changefreq: 'daily' },
  { loc: `${BASE_DOMAIN}/?shortcut=exercises`, priority: '0.9', changefreq: 'weekly' },
  { loc: `${BASE_DOMAIN}/?shortcut=today`, priority: '0.8', changefreq: 'daily' },
  { loc: `${BASE_DOMAIN}/?shortcut=timer`, priority: '0.8', changefreq: 'monthly' },
];

function generateDemonstrationSvg(ex) {
  const isPull = ex.category === 'Pull' || ex.id.includes('pullup') || ex.id.includes('barra');
  const isLegs = ex.category === 'Legs' || ex.id.includes('squat') || ex.id.includes('agachamento') || ex.id.includes('afundo');
  const isCore = ex.category === 'Core' || ex.id.includes('plank') || ex.id.includes('lsit') || ex.id.includes('abdomen');
  const isDip = ex.id.includes('dip') || ex.id.includes('paralela');

  let motionDesc = 'Empurrar Horizontal • Extensão de Cotovelo & Flexão Horizontal de Ombro';
  let pathD = 'M 90 140 L 150 140 L 230 140 L 310 140';
  let arrowY = 110;

  if (isPull) {
    motionDesc = 'Tração Vertical • Depressão Escapular & Flexão de Cotovelo';
    pathD = 'M 200 40 L 200 120 L 200 190';
    arrowY = 70;
  } else if (isLegs) {
    motionDesc = 'Cadeia Tripla • Flexão & Extensão de Quadril, Joelho e Tornozelo';
    pathD = 'M 200 60 L 180 120 L 210 170 L 200 210';
    arrowY = 140;
  } else if (isCore) {
    motionDesc = 'Isometria de Core • Retroversão Pélvica & Estabilidade Espinhal';
    pathD = 'M 90 150 L 180 145 L 260 148 L 310 150';
    arrowY = 125;
  } else if (isDip) {
    motionDesc = 'Empurrar Vertical para Baixo • Flexão a 90° & Extensão Total';
    pathD = 'M 170 80 L 170 140 L 170 190';
    arrowY = 100;
  }

  return `
    <div style="margin: 20px 0; background: #0b132b; border-radius: 16px; border: 1px solid rgba(56, 189, 248, 0.2); padding: 16px; text-align: center;">
      <div style="font-size: 11px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">
        📐 Demonstração do Vetor Biomecânico
      </div>
      <svg viewBox="0 0 400 180" style="width: 100%; max-width: 380px; height: auto; margin: 0 auto; display: block;" role="img" aria-label="Diagrama biomecânico do exercício ${ex.name}">
        <defs>
          <linearGradient id="neonGlow-${ex.id}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#10b981" />
            <stop offset="100%" stop-color="#06b6d4" />
          </linearGradient>
          <pattern id="grid-${ex.id}" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1" />
          </pattern>
        </defs>
        <rect width="400" height="180" rx="12" fill="url(#grid-${ex.id})" />
        
        <!-- Linha do Vetor de Força -->
        <path d="${pathD}" stroke="url(#neonGlow-${ex.id})" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="6,6" />
        
        <!-- Articulações Marcadas -->
        <circle cx="100" cy="140" r="6" fill="#10b981" />
        <circle cx="170" cy="120" r="7" fill="#38bdf8" />
        <circle cx="240" cy="130" r="6" fill="#10b981" />
        <circle cx="310" cy="140" r="5" fill="#a855f7" />

        <!-- Vetor de Movimento Indicativo -->
        <line x1="200" y1="${arrowY + 20}" x2="200" y2="${arrowY - 10}" stroke="#34d399" stroke-width="2.5" marker-end="url(#arrow)" />
        <text x="200" y="${arrowY - 15}" fill="#34d399" font-size="10" font-family="sans-serif" font-weight="bold" text-anchor="middle">VETOR DE CARGA</text>

        <!-- Legenda Inferior -->
        <rect x="20" y="152" width="360" height="20" rx="6" fill="rgba(15, 23, 42, 0.7)" />
        <text x="200" y="166" fill="#94a3b8" font-size="9.5" font-family="sans-serif" text-anchor="middle">${motionDesc}</text>
      </svg>
    </div>
  `;
}

for (const ex of exercises) {
  const exDir = path.join(DIST_DIR, 'exercicios', ex.id);
  fs.mkdirSync(exDir, { recursive: true });

  const pageUrl = `${BASE_DOMAIN}/exercicios/${ex.id}/`;
  sitemapUrls.push({
    loc: pageUrl,
    priority: '0.8',
    changefreq: 'weekly',
  });

  const pageTitle = `${ex.name} • CalisteFlow — Biomecânica & Calistenia`;
  const cleanDesc = ex.description.replace(/"/g, '&quot;');
  const metaDesc = cleanDesc.length > 155 ? `${cleanDesc.slice(0, 152)}...` : cleanDesc;

  // JSON-LD Estruturado (HowTo + ExercisePlan + BreadcrumbList + SoftwareApplication)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Início',
            item: `${BASE_DOMAIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Biblioteca de Exercícios',
            item: `${BASE_DOMAIN}/?shortcut=exercises`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: ex.name,
            item: pageUrl,
          },
        ],
      },
      {
        '@type': 'HowTo',
        '@id': `${pageUrl}#howto`,
        name: `Como fazer ${ex.name} com Postura Correta`,
        description: ex.description,
        totalTime: `PT${ex.defaultRestSeconds}S`,
        inLanguage: 'pt-BR',
        step: ex.executionSteps.map(s => ({
          '@type': 'HowToStep',
          name: s.title,
          text: s.description,
          position: s.step,
        })),
      },
      {
        '@type': 'ExercisePlan',
        name: ex.name,
        exerciseType: ex.category,
        workload: `${ex.defaultSets} séries x ${ex.type === 'isometric' ? `${ex.defaultHoldSeconds}s` : `${ex.defaultReps} reps`}`,
      },
      {
        '@type': 'SoftwareApplication',
        name: 'CalisteFlow',
        applicationCategory: 'HealthApplication',
        operatingSystem: 'All',
        inLanguage: 'pt-BR',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'BRL',
        },
      },
    ],
  };

  // Monta HTML Semântico Pré-Renderizado (indexável por buscadores e leitores de tela)
  const regressionsHtml = ex.regressoes.length > 0
    ? `
      <div style="margin-top: 16px; padding: 14px; background: rgba(245, 158, 11, 0.08); border-radius: 12px; border: 1px solid rgba(245, 158, 11, 0.25);">
        <strong style="color: #fbbf24; font-size: 13px; text-transform: uppercase;">Degrau Anterior (Regressões):</strong>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px;">
          ${ex.regressoes.map(rId => {
      const ref = exerciseMap.get(rId);
      const name = ref ? ref.name : rId;
      return `<a href="/exercicios/${rId}/" style="color: #fde68a; text-decoration: none; background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 8px; font-size: 12px; border: 1px solid rgba(245,158,11,0.3);">← ${name}</a>`;
    }).join('')}
        </div>
      </div>
    `
    : '';

  const progressionsHtml = ex.progressoes.length > 0
    ? `
      <div style="margin-top: 16px; padding: 14px; background: rgba(16, 185, 129, 0.08); border-radius: 12px; border: 1px solid rgba(16, 185, 129, 0.25);">
        <strong style="color: #34d399; font-size: 13px; text-transform: uppercase;">Próximo Nível (Progressões):</strong>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px;">
          ${ex.progressoes.map(pId => {
      const ref = exerciseMap.get(pId);
      const name = ref ? ref.name : pId;
      return `<a href="/exercicios/${pId}/" style="color: #a7f3d0; text-decoration: none; background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 8px; font-size: 12px; border: 1px solid rgba(16,185,129,0.3);">→ ${name}</a>`;
    }).join('')}
        </div>
      </div>
    `
    : '';

  const variationsList = Array.isArray(ex.variacoes) && ex.variacoes.length > 0
    ? ex.variacoes
    : exercises.filter(o => o.category === ex.category && o.id !== ex.id).slice(0, 3).map(o => o.id);

  const relatedHtml = variationsList.length > 0
    ? `
      <div style="margin-top: 16px; padding: 14px; background: rgba(56, 189, 248, 0.08); border-radius: 12px; border: 1px solid rgba(56, 189, 248, 0.25);">
        <strong style="color: #38bdf8; font-size: 13px; text-transform: uppercase;">Exercícios Relacionados & Variações:</strong>
        <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px;">
          ${variationsList.map(vId => {
      const ref = exerciseMap.get(vId);
      const name = ref ? ref.name : vId;
      return `<a href="/exercicios/${vId}/" style="color: #bae6fd; text-decoration: none; background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 8px; font-size: 12px; border: 1px solid rgba(56,189,248,0.3);">⇄ ${name}</a>`;
    }).join('')}
        </div>
      </div>
    `
    : '';

  const advanceCriteriaHtml = ex.criterioAvanco
    ? `
      <div style="margin-top: 16px; padding: 14px; background: rgba(52, 211, 153, 0.08); border-radius: 12px; border: 1px solid rgba(52, 211, 153, 0.25);">
        <strong style="color: #34d399; font-size: 13px; text-transform: uppercase;">🎯 Critério de Domínio / Avanço:</strong>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #e2e8f0; line-height: 1.5;">${ex.criterioAvanco}</p>
      </div>
    `
    : '';

  const safetyCautionsHtml = ex.safetyCautions
    ? `
      <div style="margin-top: 16px; padding: 14px; background: rgba(239, 68, 68, 0.08); border-radius: 12px; border: 1px solid rgba(239, 68, 68, 0.25);">
        <strong style="color: #f87171; font-size: 13px; text-transform: uppercase;">🛡️ Cautelas Articulares & Segurança:</strong>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #fecaca; line-height: 1.5;">${ex.safetyCautions}</p>
      </div>
    `
    : '';

  const mistakesHtml = ex.commonMistakes && ex.commonMistakes.length > 0
    ? `
      <div style="margin-top: 24px;">
        <h3 style="font-size: 16px; font-weight: 800; color: #f87171; margin-bottom: 12px;">⚠️ Erros Críticos a Evitar:</h3>
        <ul style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px;">
          ${ex.commonMistakes.map(m => `
            <li style="padding: 12px; background: rgba(239, 68, 68, 0.06); border-radius: 10px; border-left: 3px solid #ef4444; font-size: 13px;">
              <strong style="color: #fca5a5; display: block; margin-bottom: 4px;">❌ Erro: ${m.mistake}</strong>
              <span style="color: #e2e8f0;">💡 Correção: ${m.correction}</span>
            </li>
          `).join('')}
        </ul>
      </div>
    `
    : '';
  const preRenderedContent = `
    <article style="max-width: 760px; margin: 32px auto; padding: 24px; background: #0f172a; border-radius: 24px; border: 1px solid rgba(255,255,255,0.1); color: #f8fafc; font-family: system-ui, -apple-system, sans-serif;">
      <!-- Breadcrumbs -->
      <nav aria-label="Breadcrumb" style="font-size: 12px; color: #94a3b8; margin-bottom: 16px;">
        <a href="/" style="color: #38bdf8; text-decoration: none;">Início</a> &gt;
        <a href="/?shortcut=exercises" style="color: #38bdf8; text-decoration: none;">Biblioteca</a> &gt;
        <span style="color: #cbd5e1;">${ex.name}</span>
      </nav>

      <header style="margin-bottom: 24px;">
        <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; flex-wrap: wrap;">
          <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); padding: 2px 8px; border-radius: 6px;">
            ${ex.category}
          </span>
          <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 2px 8px; border-radius: 6px;">
            ${ex.difficulty}
          </span>
          <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); padding: 2px 8px; border-radius: 6px;">
            Equipamento: ${ex.equipamento || 'Peso Corporal'}
          </span>
          <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; background: rgba(255, 255, 255, 0.08); color: #cbd5e1; padding: 2px 8px; border-radius: 6px;">
            ${ex.padrao || 'Cadeia Fechada'}
          </span>
        </div>
        <h1 style="font-size: 26px; font-weight: 900; margin: 0 0 10px 0; letter-spacing: -0.02em; color: #ffffff;">
          ${ex.name}
        </h1>
        <p style="font-size: 15px; color: #cbd5e1; line-height: 1.6; margin: 0;">
          ${ex.description}
        </p>
      </header>

      <!-- Demonstração Biomecânica em SVG Vetorial -->
      ${generateDemonstrationSvg(ex)}

      <!-- Botão CTA de Ação no PWA -->
      <div style="margin: 20px 0; text-align: center;">
        <a href="/?ex=${ex.id}" style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #06b6d4 100%); color: #020617; font-weight: 900; font-size: 14px; padding: 12px 28px; border-radius: 14px; text-decoration: none; box-shadow: 0 8px 24px -4px rgba(16,185,129,0.35);">
          🚀 Abrir e Treinar no CalisteFlow (PWA)
        </a>
      </div>

      <!-- Músculos Ativados -->
      <div style="margin: 24px 0; padding: 16px; background: rgba(255,255,255,0.03); border-radius: 16px; border: 1px solid rgba(255,255,255,0.06);">
        <h3 style="font-size: 14px; font-weight: 800; text-transform: uppercase; margin: 0 0 10px 0; color: #38bdf8;">
          🎯 Mapa de Ativação Muscular:
        </h3>
        <p style="font-size: 13px; margin: 0 0 6px 0;">
          <strong style="color: #34d399;">Músculos Alvo (Agonistas):</strong> ${ex.primaryMuscles.join(', ')}
        </p>
        ${ex.secondaryMuscles.length > 0 ? `
          <p style="font-size: 13px; margin: 0;">
            <strong style="color: #22d3ee;">Estabilizadores & Secundários:</strong> ${ex.secondaryMuscles.join(', ')}
          </p>
        ` : ''}
      </div>

      <!-- Fases de Execução -->
      <section style="margin-top: 24px;">
        <h2 style="font-size: 18px; font-weight: 800; color: #ffffff; margin-bottom: 14px;">
          📋 Passo a Passo de Execução Correta:
        </h2>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          ${ex.executionSteps.map(s => `
            <div style="padding: 14px; background: rgba(255,255,255,0.04); border-radius: 12px; border: 1px solid rgba(255,255,255,0.08);">
              <span style="font-size: 11px; font-weight: 800; color: #38bdf8; text-transform: uppercase;">Passo ${s.step}</span>
              <h4 style="font-size: 15px; font-weight: 700; margin: 4px 0 6px 0; color: #ffffff;">${s.title}</h4>
              <p style="font-size: 13px; color: #94a3b8; line-height: 1.5; margin: 0;">${s.description}</p>
            </div>
          `).join('')}
        </div>
      </section>

      ${ex.breathingTip ? `
        <div style="margin-top: 20px; padding: 12px 16px; background: rgba(56, 189, 248, 0.08); border-radius: 12px; border: 1px solid rgba(56, 189, 248, 0.2); font-size: 13px; color: #7dd3fc;">
          🌬️ <strong>Dica de Respiração:</strong> ${ex.breathingTip}
        </div>
      ` : ''}

      ${advanceCriteriaHtml}
      ${safetyCautionsHtml}
      ${mistakesHtml}
      ${regressionsHtml}
      ${progressionsHtml}
      ${relatedHtml}

      <footer style="margin-top: 32px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.1); font-size: 12px; color: #64748b; text-align: center;">
        <p>CalisteFlow • Plataforma Local-First de Calistenia • Auditado por Profissional de Educação Física (CREF)</p>
      </footer>
    </article>
  `;

  // Substituição de metadados no HTML base
  let pageHtml = baseHtml;

  // Substitui Title
  pageHtml = pageHtml.replace(/<title>.*?<\/title>/, `<title>${pageTitle}</title>`);

  // Substitui Description
  pageHtml = pageHtml.replace(
    /<meta name="description" content=".*?" \/>/,
    `<meta name="description" content="${metaDesc}" />`
  );

  // Substitui Canonical
  pageHtml = pageHtml.replace(
    /<link rel="canonical" href=".*?" \/>/,
    `<link rel="canonical" href="${pageUrl}" />`
  );

  // Substitui Open Graph
  pageHtml = pageHtml.replace(
    /<meta property="og:url" content=".*?" \/>/,
    `<meta property="og:url" content="${pageUrl}" />`
  );
  pageHtml = pageHtml.replace(
    /<meta property="og:title" content=".*?" \/>/,
    `<meta property="og:title" content="${pageTitle}" />`
  );
  pageHtml = pageHtml.replace(
    /<meta property="og:description" content=".*?" \/>/,
    `<meta property="og:description" content="${metaDesc}" />`
  );

  // Substitui Twitter
  pageHtml = pageHtml.replace(
    /<meta name="twitter:url" content=".*?" \/>/,
    `<meta name="twitter:url" content="${pageUrl}" />`
  );
  pageHtml = pageHtml.replace(
    /<meta name="twitter:title" content=".*?" \/>/,
    `<meta name="twitter:title" content="${pageTitle}" />`
  );
  pageHtml = pageHtml.replace(
    /<meta name="twitter:description" content=".*?" \/>/,
    `<meta name="twitter:description" content="${metaDesc}" />`
  );

  // Ajusta caminhos de assets relativos para páginas em subpastas (/exercicios/:id/)
  pageHtml = pageHtml.replace(/(href|src)="\.\/assets\//g, '$1="../../assets/');
  pageHtml = pageHtml.replace(/(href|src)="\.\//g, '$1="../../');

  // Injeta JSON-LD antes de </head>
  const jsonLdTag = `\n    <script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n    </script>\n  </head>`;
  pageHtml = pageHtml.replace('</head>', jsonLdTag);

  // Injeta conteúdo semântico no <noscript> e como fallback pré-renderizado no #root
  pageHtml = pageHtml.replace(
    /<div id="root">.*?<\/div>/s,
    `<div id="root">\n${preRenderedContent}\n</div>`
  );

  fs.writeFileSync(path.join(exDir, 'index.html'), pageHtml, 'utf8');
  generatedCount++;
}

// Gera páginas públicas para aliases amigáveis de URL (retrocompatibilidade & busca)
const URL_ALIASES = {
  'flexao-tradicional': 'pushup',
  'flexao-diamante': 'diamondpushup',
  'barra-fixa': 'pullup',
  'agachamento-bulgaro': 'afundo-bulgaro',
};

for (const [aliasSlug, targetId] of Object.entries(URL_ALIASES)) {
  const targetDir = path.join(DIST_DIR, 'exercicios', targetId);
  const aliasDir = path.join(DIST_DIR, 'exercicios', aliasSlug);
  if (fs.existsSync(targetDir)) {
    fs.mkdirSync(aliasDir, { recursive: true });
    let aliasHtml = fs.readFileSync(path.join(targetDir, 'index.html'), 'utf8');
    fs.writeFileSync(path.join(aliasDir, 'index.html'), aliasHtml, 'utf8');
  }
}

console.log(`✅ [SSG Pre-Renderer] ${generatedCount} páginas públicas HTML geradas com sucesso em dist/exercicios/!`);

// 3.1. Gera páginas públicas do portal híbrido (/app, /rotinas, /guias, /sobre, /contato)
const HUB_PAGES = [
  {
    slug: 'app',
    title: 'CalisteFlow App • Treino de Calistenia 100% Offline',
    desc: 'Acesse o ambiente interativo de treino do CalisteFlow. Execução guiada, cronômetro de descanso, áudio-guia e operação offline-first.',
    priority: '1.0',
    content: `
      <article style="max-width: 800px; margin: 40px auto; padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif;">
        <h1 style="font-size: 28px; font-weight: 900; color: #10b981;">CalisteFlow App • Treino Guiado Offline</h1>
        <p style="color: #94a3b8; line-height: 1.6; margin-top: 12px;">Carregando seu ambiente local-first de calistenia... Se o JavaScript estiver desativado, ative-o para acessar o player interativo.</p>
        <div style="margin-top: 24px;">
          <a href="/?shortcut=workout" style="display: inline-block; padding: 12px 24px; background: #10b981; color: #022c22; font-weight: 800; border-radius: 12px; text-decoration: none;">Acessar Treino no Navegador</a>
        </div>
      </article>
    `
  },
  {
    slug: 'rotinas',
    title: 'Programas & Rotinas de Calistenia • CalisteFlow',
    desc: 'Catálogo de rotinas de calistenia para todos os níveis: Iniciante, Intermediário, Avançado, Treinos em Casa e Correção Postural.',
    priority: '0.9',
    content: `
      <article style="max-width: 880px; margin: 40px auto; padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif;">
        <h1 style="font-size: 32px; font-weight: 900; color: #10b981;">Hub de Programas e Rotinas de Calistenia</h1>
        <p style="color: #94a3b8; font-size: 16px; line-height: 1.6; margin-top: 12px;">Selecione uma trilha de treino com base no seu nível, disponibilidade e inventário de equipamentos.</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 32px;">
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #34d399; font-size: 18px; font-weight: 800; margin-bottom: 8px;">Iniciante Absoluto</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">Construção de base de força com flexões inclinadas, remadas baixas e agachamentos.</p>
            <a href="/?shortcut=workout" style="display: inline-block; margin-top: 12px; color: #10b981; font-weight: 700; font-size: 13px;">Iniciar no App →</a>
          </div>
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #38bdf8; font-size: 18px; font-weight: 800; margin-bottom: 8px;">Intermediário: Força & Volume</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">Barras fixas pronadas, mergulhos em paralelas e flexões diamante com sobrecarga adaptativa.</p>
            <a href="/?shortcut=workout" style="display: inline-block; margin-top: 12px; color: #38bdf8; font-weight: 700; font-size: 13px;">Iniciar no App →</a>
          </div>
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #f59e0b; font-size: 18px; font-weight: 800; margin-bottom: 8px;">Sem Equipamento (Casa)</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">Treinos de corpo inteiro utilizando apenas o solo e móveis estáveis, com zero atrito de início.</p>
            <a href="/?shortcut=workout" style="display: inline-block; margin-top: 12px; color: #f59e0b; font-weight: 700; font-size: 13px;">Iniciar no App →</a>
          </div>
        </div>
      </article>
    `
  },
  {
    slug: 'guias',
    title: 'Guias Perenes de Biomecânica & Calistenia • CalisteFlow',
    desc: 'Artigos fundamentais sobre biomecânica articular, saúde dos tendões, nutrição básica e equipamentos para calistenia.',
    priority: '0.9',
    content: `
      <article style="max-width: 880px; margin: 40px auto; padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif;">
        <h1 style="font-size: 32px; font-weight: 900; color: #10b981;">Biblioteca de Guias e Biomecânica</h1>
        <p style="color: #94a3b8; font-size: 16px; line-height: 1.6; margin-top: 12px;">Educação biomecânica sólida para evoluir com segurança e longevidade articular.</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 32px;">
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #34d399; font-size: 18px; font-weight: 800;">Proteção e Saúde dos Punhos</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin-top: 8px;">Exercícios diários de mobilidade e como usar paraletes e pegada neutra para evitar sobrecarga.</p>
          </div>
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #38bdf8; font-size: 18px; font-weight: 800;">Escápulas e Ombro na Tração</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin-top: 8px;">Depressão e retração escapular na barra fixa para evitar impacto subacromial.</p>
          </div>
          <div style="padding: 20px; background: #1e293b; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <h3 style="color: #a855f7; font-size: 18px; font-weight: 800;">Periodização & Deload Tendíneo</h3>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin-top: 8px;">Por que tendões demoram mais que músculos para se adaptar e quando reduzir volume.</p>
          </div>
        </div>
      </article>
    `
  },
  {
    slug: 'sobre',
    title: 'Sobre o CalisteFlow • Metodologia & Autoria Biomecânica',
    desc: 'Metodologia científica de calistenia, responsabilidade técnica sob CREF, privacidade local-first e princípios de treino.',
    priority: '0.7',
    content: `
      <article style="max-width: 800px; margin: 40px auto; padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif; line-height: 1.7;">
        <h1 style="font-size: 32px; font-weight: 900; color: #10b981;">Sobre o CalisteFlow</h1>
        <p style="color: #94a3b8; font-size: 15px; margin-top: 14px;">O <strong>CalisteFlow</strong> nasceu com a missão de transformar a calistenia e o treinamento com peso corporal em uma prática segura, estruturada e acessível a qualquer pessoa, em qualquer lugar.</p>
        <h2 style="font-size: 20px; font-weight: 800; color: #e2e8f0; margin-top: 28px;">Diretrizes de Segurança & Auditoria Biomecânica</h2>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 8px;">Todas as rotinas, prescrições de volume e cadeias cinéticas foram desenvolvidas com base em evidências científicas de biomecânica e cinesiologia, em conformidade com as diretrizes do Conselho Regional de Educação Física (CREF).</p>
        <h2 style="font-size: 20px; font-weight: 800; color: #e2e8f0; margin-top: 28px;">Privacidade 100% Local-First</h2>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 8px;">Seus dados de treino, histórico e preferências nunca saem do seu dispositivo. Operamos sem rastreadores intrusivos e sem servidores externos armazenando seus registros pessoais.</p>
      </article>
    `
  },
  {
    slug: 'contato',
    title: 'Contato & Isenção Médica • CalisteFlow',
    desc: 'Orientações médicas, termos de responsabilidade e canal direto para sugestões e dúvidas sobre o CalisteFlow.',
    priority: '0.6',
    content: `
      <article style="max-width: 800px; margin: 40px auto; padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif; line-height: 1.7;">
        <h1 style="font-size: 32px; font-weight: 900; color: #10b981;">Contato & Diretrizes de Saúde</h1>
        <div style="margin-top: 20px; padding: 16px; background: rgba(245, 158, 11, 0.1); border-left: 4px solid #f59e0b; border-radius: 8px;">
          <h2 style="font-size: 16px; font-weight: 800; color: #fbbf24; margin: 0;">Isenção Médica Obrigatória</h2>
          <p style="color: #fde68a; font-size: 13px; margin-top: 8px; line-height: 1.5;">O CalisteFlow é uma plataforma de orientação e planejamento de treinos e não substitui diagnósticos, tratamentos ou prescrições médicas. Consulte sempre um médico e um profissional de Educação Física antes de iniciar qualquer programa de exercícios, especialmente se possuir histórico de lesões articulares ou cardiopatias.</p>
        </div>
        <h2 style="font-size: 20px; font-weight: 800; color: #e2e8f0; margin-top: 32px;">Envie seu Feedback</h2>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 8px;">Para sugestões, melhorias e relatórios de conformidade técnica, utilize o canal oficial de desenvolvimento no GitHub ou as configurações internas do aplicativo.</p>
      </article>
    `
  }
];

for (const hub of HUB_PAGES) {
  const hubDir = path.join(DIST_DIR, hub.slug);
  fs.mkdirSync(hubDir, { recursive: true });

  const pageUrl = `${BASE_DOMAIN}/${hub.slug}/`;
  sitemapUrls.push({
    loc: pageUrl,
    priority: hub.priority,
    changefreq: 'weekly',
  });

  let pageHtml = baseHtml;
  pageHtml = pageHtml.replace(/<title>.*?<\/title>/, `<title>${hub.title}<\/title>`);
  pageHtml = pageHtml.replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${hub.desc}" />`);
  pageHtml = pageHtml.replace(/<link rel="canonical" href=".*?" \/>/, `<link rel="canonical" href="${pageUrl}" />`);
  pageHtml = pageHtml.replace(/(href|src)="\.\/assets\//g, '$1="../assets/');
  pageHtml = pageHtml.replace(/(href|src)="\.\//g, '$1="../');
  pageHtml = pageHtml.replace(/<div id="root">.*?<\/div>/s, `<div id="root">\n${hub.content}\n</div>`);

  fs.writeFileSync(path.join(hubDir, 'index.html'), pageHtml, 'utf8');
}
console.log('✅ [SSG Pre-Renderer] Páginas do portal híbrido (/app, /rotinas, /guias, /sobre, /contato) geradas com sucesso!');


// 4. Gera sitemap.xml dinâmico atualizado
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
const publicSitemap = path.join(ROOT_DIR, 'public/sitemap.xml');
if (fs.existsSync(path.dirname(publicSitemap))) {
  fs.writeFileSync(publicSitemap, sitemapXml, 'utf8');
}
console.log(`🗺️ [Sitemap] sitemap.xml gerado com ${sitemapUrls.length} URLs (incluindo todos os 208 exercícios)!`);

// 5. Gera robots.txt otimizado
const robotsTxt = `User-agent: *
Allow: /
Allow: /exercicios/
Allow: /rotinas/
Allow: /guias/
Allow: /sobre/
Allow: /contato/
Allow: /app/

Sitemap: ${BASE_DOMAIN}/sitemap.xml
`;

fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf8');
const publicRobots = path.join(ROOT_DIR, 'public/robots.txt');
if (fs.existsSync(path.dirname(publicRobots))) {
  fs.writeFileSync(publicRobots, robotsTxt, 'utf8');
}
console.log(`🤖 [Robots] robots.txt atualizado com permissão para crawlers.`);
