const DEFAULT_TITLE = 'CalisteFlow — Treino pessoal de calistenia';
const DEFAULT_DESC =
  'App pessoal com rotina do dia, execução guiada, histórico offline e recuperação. Base de exercícios e fotos do diretor.';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

const TAB_SEO: Record<string, { title: string; desc: string }> = {
  home: {
    title: DEFAULT_TITLE,
    desc: DEFAULT_DESC,
  },
  routines: {
    title: 'Minhas rotinas — CalisteFlow',
    desc: 'Rotinas fixas de treino pessoal, com séries em repetições ou segundos.',
  },
  planner: {
    title: 'Planejamento semanal — CalisteFlow',
    desc: 'Atribua uma rotina a cada dia da semana e marque os dias de descanso.',
  },
  exercises: {
    title: 'Exercícios pessoais — CalisteFlow',
    desc: 'A base de exercícios do diretor, com foto real quando enviada.',
  },
  history: {
    title: 'Histórico de treino — CalisteFlow',
    desc: 'Sessões realizadas, séries e registros salvos no aparelho.',
  },
};

export function syncSeoMetadata(tab: string, _exerciseId?: string | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const base = `${window.location.origin}${window.location.pathname.replace(/\/exercicios\/[^/]+$/, '/')}`;
  const info = TAB_SEO[tab] || TAB_SEO.home;
  document.title = info.title;
  upsertMeta('name', 'description', info.desc);
  upsertMeta('property', 'og:title', info.title);
  upsertMeta('property', 'og:description', info.desc);
  upsertCanonical(tab === 'home' ? base : `${base}?shortcut=${encodeURIComponent(tab)}`);
}