import type { WeeklyPlan, WorkoutSession } from '../types';

export type AttributeId = 'forca' | 'resistencia' | 'mobilidade' | 'controle' | 'consistencia';

export interface AttributeResult {
  id: AttributeId;
  /** 0–100 com 1 casa decimal, ou null quando o mínimo de dados não foi atingido. */
  valor: number | null;
  /** Motivo legível quando valor é null. */
  motivo?: string;
  janelaDias: number;
  fontes: string[];
}

export interface AttributeBand {
  palavra: 'Não avaliado' | 'Inicial' | 'Evoluindo' | 'Sólido' | 'Avançado';
  /** Texto curto de leitura, nunca um nível de jogo. */
  leitura: string;
}

const DAY_MS = 86400000;

export function bandFor(valor: number | null): AttributeBand {
  if (valor === null) return { palavra: 'Não avaliado', leitura: 'Sem dados suficientes' };
  if (valor < 25) return { palavra: 'Inicial', leitura: 'Base construindo' };
  if (valor < 50) return { palavra: 'Evoluindo', leitura: 'Ainda irregular' };
  if (valor < 75) return { palavra: 'Sólido', leitura: 'Consistente no período' };
  return { palavra: 'Avançado', leitura: 'Alto e mantido' };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Sessões válidas: id único, data real e duração > 0. */
export function validSessions(history: WorkoutSession[], now: Date): WorkoutSession[] {
  const seen = new Set<string>();
  const until = now.getTime();
  return history.filter(s => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    const t = new Date(s.endTime || s.startTime).getTime();
    if (!Number.isFinite(t) || t > until) return false;
    return s.durationSeconds > 0;
  });
}

/**
 * Consistência (28 dias): 40% frequência + 25% semanas ativas +
 * 20% sequência + 15% adesão ao plano (ou frequência, se não houver plano).
 * Sem 14 dias desde a primeira sessão: null, "ainda coletando".
 */
export function computeConsistency(
  history: WorkoutSession[],
  plan: WeeklyPlan | null,
  currentStreakDays: number,
  now: Date = new Date()
): AttributeResult {
  const janelaDias = 28;
  const sessions = validSessions(history, now);
  const first = sessions.reduce<number | null>((min, s) => {
    const t = new Date(s.endTime || s.startTime).getTime();
    return min === null || t < min ? t : min;
  }, null);

  if (sessions.length < 3) {
    return {
      id: 'consistencia',
      valor: null,
      motivo: 'menos de 3 sessões registradas',
      janelaDias,
      fontes: ['sessões', 'plano semanal', 'sequência atual'],
    };
  }

  if (first === null || now.getTime() - first < 14 * DAY_MS) {
    return {
      id: 'consistencia',
      valor: null,
      motivo: 'ainda coletando: precisa de 14 dias desde a primeira sessão',
      janelaDias,
      fontes: ['sessões', 'plano semanal', 'sequência atual'],
    };
  }

  const from = now.getTime() - janelaDias * DAY_MS;
  const recent = sessions.filter(s => {
    const t = new Date(s.endTime || s.startTime).getTime();
    return t >= from;
  });

  // Semanas seg–dom com pelo menos uma sessão, dentro dos 28 dias.
  const weekKeys = new Set<string>();
  recent.forEach(s => {
    const d = new Date(s.endTime || s.startTime);
    const monday = new Date(d);
    const offset = d.getDay() === 0 ? 6 : d.getDay() - 1;
    monday.setDate(d.getDate() - offset);
    monday.setHours(0, 0, 0, 0);
    weekKeys.add(`${monday.getFullYear()}-${monday.getMonth()}-${monday.getDate()}`);
  });

  const sFreq = clamp((recent.length / 8) * 100, 0, 100);
  const sSemanas = clamp((weekKeys.size / 4) * 100, 0, 100);
  const sStreak = clamp((currentStreakDays / 21) * 100, 0, 100);

  const activeDays = plan ? plan.days.filter(d => d.isActive).length : 0;
  const planned = activeDays * 4;
  const sAdesao = planned > 0 ? clamp((recent.length / planned) * 100, 0, 100) : null;

  const valor = round1(
    0.4 * sFreq +
      0.25 * sSemanas +
      0.2 * sStreak +
      0.15 * (sAdesao === null ? sFreq : sAdesao)
  );

  return {
    id: 'consistencia',
    valor: clamp(valor, 0, 100),
    janelaDias,
    fontes: ['sessões', 'plano semanal', 'sequência atual'],
  };
}