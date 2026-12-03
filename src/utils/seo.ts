import type { Exercise } from '../types';
import { getExerciseById } from '../data/exercisesData';

const DEFAULT_TITLE = 'CalisteFlow — Plataforma Pessoal de Calistenia, Anatomia & Treino';
const DEFAULT_DESC =
  'Biblioteca com 208 exercícios ilustrados em vista frontal, lateral e posterior, programas estruturados, mobilidade articular e diário offline de calistenia.';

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

function upsertExerciseJsonLd(exercise: Exercise | null, canonicalUrl: string): void {
  if (typeof document === 'undefined') return;
  const scriptId = 'calisteflow-dynamic-jsonld';
  const existing = document.getElementById(scriptId);
  if (!exercise) {
    if (existing) existing.remove();
    return;
  }
  const el = existing || document.createElement('script');
  el.id = scriptId;
  el.setAttribute('type', 'application/ld+json');
  el.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: exercise.name,
    description: exercise.description,
    url: canonicalUrl,
    inLanguage: 'pt-BR',
    step: exercise.executionSteps.map(s => ({
      '@type': 'HowToStep',
      position: s.step,
      name: s.title,
      text: s.description,
    })),
  });
  if (!existing) document.head.appendChild(el);
}

const TAB_SEO: Record<string, { title: string; desc: string }> = {
  home: {
    title: DEFAULT_TITLE,
    desc: DEFAULT_DESC,
  },
  routines: {
    title: 'Rotinas & Treinos de Calistenia — CalisteFlow',
    desc: 'Monte rotinas personalizadas ou inicie sequências prontas para força, resistência, mobilidade e habilidades com peso corporal.',
  },
  planner: {
    title: 'Planejamento Semanal de Calistenia — CalisteFlow',
    desc: 'Organize sua divisão semanal (PPL, Upper/Lower, Full Body), verifique volume muscular e equilibre dias de treino e recuperação.',
  },
  exercises: {
    title: 'Biblioteca de 208 Exercícios & Anatomia — CalisteFlow',
    desc: 'Pesquise exercícios de calistenia com modelo anatômico frontal, lateral e posterior, análise biomecânica e regressões seguras.',
  },
  history: {
    title: 'Evolução, Recordes & Diário de Treino — CalisteFlow',
    desc: 'Acompanhe sessões realizadas, compare períodos, consulte gráficos de evolução muscular e registre anotações no diário pessoal.',
  },
};

export function syncSeoMetadata(tab: string, exerciseId?: string | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const base = `${window.location.origin}${window.location.pathname.replace(/\/exercicios\/[^/]+$/, '/')}`;
  const ex = exerciseId ? getExerciseById(exerciseId) : undefined;

  if (ex) {
    const title = `${ex.name} — Execução, Músculos & Biomecânica | CalisteFlow`;
    const desc = `${ex.description} Dificuldade: ${ex.difficulty}. Inclui passo a passo, erros comuns e variações.`;
    const canonical = `${base}?ex=${encodeURIComponent(ex.id)}`;
    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertCanonical(canonical);
    upsertExerciseJsonLd(ex, canonical);
    return;
  }

  const info = TAB_SEO[tab] || TAB_SEO.home;
  document.title = info.title;
  upsertMeta('name', 'description', info.desc);
  upsertMeta('property', 'og:title', info.title);
  upsertMeta('property', 'og:description', info.desc);
  upsertCanonical(tab === 'home' ? base : `${base}?shortcut=${encodeURIComponent(tab)}`);
  upsertExerciseJsonLd(null, base);
}
