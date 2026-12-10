import type { Assessment, MuscleGroup, SkillStatus, WeeklyPlan, WorkoutSession } from '../types';

export type AttributeId = 'forca' | 'resistencia' | 'mobilidade' | 'controle' | 'consistencia';
export type AttributeConfidence = 'alta' | 'media' | 'baixa';

export interface AttributeResult {
  id: AttributeId;
  /** 0–100 com 1 casa decimal, ou null quando o mínimo de dados não foi atingido. */
  valor: number | null;
  /** Motivo legível quando valor é null. */
  motivo?: string;
  janelaDias: number;
  fontes: string[];
  /** Força da evidência. Ausente em resultados legados. */
  confianca?: AttributeConfidence;
  /** true quando o mínimo de dados foi atingido (mesmo que valor seja 0). */
  minimoAtingido?: boolean;
  /** true quando o número é índice de prática, não capacidade medida (ex.: mobilidade sem bateria). */
  pratica?: boolean;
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
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  if (first === null || now.getTime() - first < 14 * DAY_MS) {
    return {
      id: 'consistencia',
      valor: null,
      motivo: 'ainda coletando: precisa de 14 dias desde a primeira sessão',
      janelaDias,
      fontes: ['sessões', 'plano semanal', 'sequência atual'],
      confianca: 'baixa',
      minimoAtingido: false,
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
    confianca: 'alta',
    minimoAtingido: true,
  };
}

// ================= FASE 2: MOTORES DE ATRIBUTOS =================
// Todos puros: recebem dados e "hoje", não leem storage. Ausência de dado
// nunca vira zero: componentes sem medida são excluídos e os pesos
// renormalizados. Sem o mínimo, devolve null + motivo.

function sessionTime(s: WorkoutSession): number {
  return new Date(s.endTime || s.startTime).getTime();
}

function within(s: WorkoutSession, fromMs: number, untilMs: number): boolean {
  const t = sessionTime(s);
  return Number.isFinite(t) && t >= fromMs && t <= untilMs;
}

function weightedAverage(parts: Array<{ value: number; weight: number }>): number | null {
  const usable = parts.filter(p => Number.isFinite(p.value) && p.weight > 0);
  if (usable.length === 0) return null;
  const totalWeight = usable.reduce((sum, p) => sum + p.weight, 0);
  const total = usable.reduce((sum, p) => sum + p.value * p.weight, 0);
  return total / totalWeight;
}

const STRENGTH_REFS: Record<'pushups' | 'pullups' | 'dips' | 'squats' | 'plankSeconds', { k: number; weight: number }> = {
  pushups: { k: 30, weight: 0.25 },
  pullups: { k: 8, weight: 0.25 },
  dips: { k: 12, weight: 0.2 },
  squats: { k: 40, weight: 0.15 },
  plankSeconds: { k: 120, weight: 0.15 },
};

/**
 * Força: última avaliação completa dos 5 testes (janela 120 dias).
 * PRs entram só como fonte de contexto; não substituem os 5 testes.
 */
export function computeStrength(assessments: Assessment[], now: Date = new Date()): AttributeResult {
  const janelaDias = 120;
  const fontes = ['avaliação de força (5 testes)', 'recordes pessoais'];
  const until = now.getTime();

  const complete = assessments
    .filter(a => a.kind === 'strength')
    .filter(a => {
      const t = new Date(a.date || a.createdAt).getTime();
      return Number.isFinite(t) && t <= until && until - t <= janelaDias * DAY_MS;
    })
    .filter(a =>
      Object.keys(STRENGTH_REFS).every(key => Number.isFinite(a.raw?.[key]) && (a.raw[key] ?? 0) >= 0)
    )
    .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());

  if (complete.length === 0) {
    return {
      id: 'forca',
      valor: null,
      motivo: 'nenhuma avaliação de força completa nos últimos 120 dias',
      janelaDias,
      fontes,
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  const latest = complete[0];
  let score = 0;
  (Object.keys(STRENGTH_REFS) as Array<keyof typeof STRENGTH_REFS>).forEach(key => {
    const ref = STRENGTH_REFS[key];
    const value = latest.raw[key];
    score += ref.weight * (100 * value) / (value + ref.k);
  });

  const ageDays = (until - new Date(latest.date || latest.createdAt).getTime()) / DAY_MS;
  return {
    id: 'forca',
    valor: clamp(round1(score), 0, 100),
    janelaDias,
    fontes,
    confianca: ageDays <= 45 ? 'alta' : 'media',
    minimoAtingido: true,
  };
}

/**
 * Resistência (janela 60 dias): hold isométrico, densidade de reps e volume.
 * Se um componente não tem medida, ele sai da média e os pesos são
 * renormalizados (não vira zero).
 */
export function computeEndurance(history: WorkoutSession[], now: Date = new Date()): AttributeResult {
  const janelaDias = 60;
  const fontes = ['sessões concluídas', 'holds isométricos', 'densidade de repetições', 'volume semanal'];
  const until = now.getTime();
  const from = until - janelaDias * DAY_MS;
  const sessions = validSessions(history, now).filter(s => within(s, from, until));
  const longSessions = sessions.filter(s => s.durationSeconds >= 600);

  let bestHold = 0;
  longSessions.forEach(s => {
    s.exercises.forEach(ex => {
      ex.sets.forEach(set => {
        if (set.completedSeconds && set.completedSeconds > bestHold) bestHold = set.completedSeconds;
      });
    });
  });

  let bestDensity = 0;
  longSessions.forEach(s => {
    const density = (s.totalRepsCompleted || 0) / (s.durationSeconds / 60);
    if (Number.isFinite(density) && density > bestDensity) bestDensity = density;
  });

  const from28 = until - 28 * DAY_MS;
  const recent28 = sessions.filter(s => within(s, from28, until));
  const sets28 = recent28.reduce((sum, s) => sum + (s.totalSetsCompleted || 0), 0);
  const volume7d = recent28.length > 0 ? sets28 / 4 : 0;

  const hasMinimum = longSessions.length >= 3 && (bestHold > 0 || bestDensity > 0);
  if (!hasMinimum) {
    return {
      id: 'resistencia',
      valor: null,
      motivo: 'precisa de 3 sessões de 10 min ou mais, com hold isométrico ou densidade calculável',
      janelaDias,
      fontes,
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  const rHold = bestHold > 0 ? (100 * bestHold) / (bestHold + 90) : null;
  const rDensity = bestDensity > 0 ? (100 * bestDensity) / (bestDensity + 25) : null;
  const rVolume = recent28.length > 0 ? clamp((volume7d / 12) * 100, 0, 100) : null;

  const base = weightedAverage([
    { value: rHold ?? 0, weight: rHold === null ? 0 : 0.45 },
    { value: rDensity ?? 0, weight: rDensity === null ? 0 : 0.35 },
    { value: rVolume ?? 0, weight: rVolume === null ? 0 : 0.2 },
  ]) ?? 0;

  const withRpe = sessions.filter(s => Number.isFinite(s.perceivedEffort));
  const rpeMedio = withRpe.length > 0
    ? withRpe.reduce((sum, s) => sum + (s.perceivedEffort as number), 0) / withRpe.length
    : null;
  let adjusted = base;
  if (rpeMedio !== null && rpeMedio >= 8) adjusted -= 5;
  else if (rpeMedio !== null && rpeMedio <= 5) adjusted += 3;

  const rawInWindow = history.filter(s => within(s, from, until));
  const zeroDurationRatio = rawInWindow.length > 0
    ? rawInWindow.filter(s => !s.durationSeconds || s.durationSeconds <= 0).length / rawInWindow.length
    : 0;

  return {
    id: 'resistencia',
    valor: clamp(round1(adjusted), 0, 100),
    janelaDias,
    fontes,
    confianca: sessions.length < 6 || zeroDurationRatio > 0.3 ? 'baixa' : 'media',
    minimoAtingido: true,
  };
}

export interface MobilityExerciseMeta {
  fase?: string;
  category?: string;
  padrao?: string;
  muscles?: MuscleGroup[];
}

export interface MobilityInput {
  assessments: Assessment[];
  history: WorkoutSession[];
  /** Mapa exerciseId → metadados. Injetado para o motor não importar o catálogo. */
  exerciseMeta?: Record<string, MobilityExerciseMeta>;
}

interface MobilityProfile {
  sex?: 'female' | 'male' | 'other';
  age?: number;
}

interface MobilityBand {
  sit: { pior: number; melhor: number };
  shoulder: { pior: number; melhor: number };
}

/**
 * Tabela versionada de referência por sexo e faixa etária (protocolo
 * mobility-2-v1). São constantes de produto, não verdade fisiológica.
 * Sem perfil informado, usa a faixa neutra e a confiança fica limitada.
 */
const MOBILITY_REFERENCE_V1: Record<'male' | 'female', Array<{ maxAge: number; band: MobilityBand }>> = {
  male: [
    { maxAge: 39, band: { sit: { pior: -10, melhor: 35 }, shoulder: { pior: -25, melhor: 15 } } },
    { maxAge: 59, band: { sit: { pior: -15, melhor: 30 }, shoulder: { pior: -30, melhor: 10 } } },
    { maxAge: Infinity, band: { sit: { pior: -20, melhor: 25 }, shoulder: { pior: -35, melhor: 5 } } },
  ],
  female: [
    { maxAge: 39, band: { sit: { pior: -5, melhor: 40 }, shoulder: { pior: -20, melhor: 20 } } },
    { maxAge: 59, band: { sit: { pior: -10, melhor: 35 }, shoulder: { pior: -25, melhor: 15 } } },
    { maxAge: Infinity, band: { sit: { pior: -15, melhor: 30 }, shoulder: { pior: -30, melhor: 10 } } },
  ],
};

const MOBILITY_NEUTRAL: MobilityBand = {
  sit: { pior: -10, melhor: 40 },
  shoulder: { pior: -20, melhor: 20 },
};

function mobilityBand(profile?: MobilityProfile): MobilityBand {
  if (!profile || (profile.sex !== 'male' && profile.sex !== 'female') || !Number.isFinite(profile.age)) {
    return MOBILITY_NEUTRAL;
  }
  const age = profile.age as number;
  const band = MOBILITY_REFERENCE_V1[profile.sex].find(entry => age <= entry.maxAge);
  return band ? band.band : MOBILITY_NEUTRAL;
}

function worstShoulderReach(raw: Record<string, number>): number | null {
  const sides = [raw.shoulderReachLCm, raw.shoulderReachRCm].filter(Number.isFinite);
  if (sides.length > 0) return Math.min(...sides); // lado pior, conservador
  return Number.isFinite(raw.shoulderReachCm) ? raw.shoulderReachCm : null;
}

function mobilityTestScore(value: number, ref: { pior: number; melhor: number }): number {
  return clamp(((value - ref.pior) / (ref.melhor - ref.pior)) * 100, 0, 100);
}

/**
 * Mobilidade:
 * - Fase B: bateria aprovada de 2 testes (sentar-alcançar e alcance de ombro).
 * - Fase A: sem teste, só índice de prática, rotulado como prática.
 */
export function computeMobility(input: MobilityInput, now: Date = new Date()): AttributeResult {
  const janelaDias = 90;
  const fontes = ['avaliação de mobilidade', 'sessões de mobilidade', 'cobertura muscular'];
  const until = now.getTime();
  const meta = input.exerciseMeta ?? {};

  const mobilityAssessment = input.assessments
    .filter(a => a.kind === 'mobility')
    .filter(a => {
      const t = new Date(a.date || a.createdAt).getTime();
      return Number.isFinite(t) && t <= until && until - t <= janelaDias * DAY_MS;
    })
    .filter(a => Number.isFinite(a.raw?.sitReachCm) || worstShoulderReach(a.raw) !== null)
    .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())[0];

  if (mobilityAssessment) {
    const band = mobilityBand(mobilityAssessment.context);
    const scores: number[] = [];
    if (Number.isFinite(mobilityAssessment.raw.sitReachCm)) {
      scores.push(mobilityTestScore(mobilityAssessment.raw.sitReachCm, band.sit));
    }
    const shoulder = worstShoulderReach(mobilityAssessment.raw);
    if (shoulder !== null) {
      scores.push(mobilityTestScore(shoulder, band.shoulder));
    }
    const hasProfile = Boolean(
      mobilityAssessment.context &&
        (mobilityAssessment.context.sex === 'male' || mobilityAssessment.context.sex === 'female') &&
        Number.isFinite(mobilityAssessment.context.age)
    );
    return {
      id: 'mobilidade',
      valor: clamp(round1(scores.reduce((a, b) => a + b, 0) / scores.length), 0, 100),
      janelaDias: 90,
      fontes,
      // Alta exige 2 testes + idade/sexo informados.
      confianca: scores.length === 2 && hasProfile ? 'alta' : 'media',
      minimoAtingido: true,
    };
  }

  const from = until - 28 * DAY_MS;
  const sessions = validSessions(input.history, now).filter(s => within(s, from, until));
  const isMobility = (s: WorkoutSession) => {
    if (/mobilidade|alongamento|mobility|stretch/i.test(s.routineTitle || '')) return true;
    return s.exercises.some(ex => {
      const m = meta[ex.exerciseId];
      return m?.fase === 'alongamento' || m?.padrao === 'alongamento' || m?.category === 'Mobilidade';
    });
  };

  const mobilitySessions = sessions.filter(isMobility);
  const minutes28 = mobilitySessions.reduce((sum, s) => sum + s.durationSeconds / 60, 0);
  const muscles = new Set<MuscleGroup>();
  mobilitySessions.forEach(s => {
    s.musclesWorked?.forEach(m => muscles.add(m));
    s.exercises.forEach(ex => meta[ex.exerciseId]?.muscles?.forEach(m => muscles.add(m)));
  });

  if (mobilitySessions.length < 4) {
    return {
      id: 'mobilidade',
      valor: null,
      motivo: 'prática: precisa de 4 sessões de mobilidade em 28 dias ou 1 avaliação de amplitude',
      janelaDias: 28,
      fontes,
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  const pratica = clamp((minutes28 / 120) * 100, 0, 100);
  const cobertura = clamp((muscles.size / 6) * 100, 0, 100);
  return {
    id: 'mobilidade',
    valor: clamp(round1(0.7 * pratica + 0.3 * cobertura), 0, 100),
    janelaDias: 28,
    fontes: ['prática de mobilidade (28 dias)', 'cobertura muscular'],
    // É prática, não flexibilidade afirmada.
    pratica: true,
    confianca: 'media',
    minimoAtingido: true,
  };
}

export interface ControlSkill {
  status: SkillStatus;
  /** 'iniciante' | 'intermediario' | 'avancado' | 'elite'. Default 1. */
  level?: string;
}

export interface ControlExerciseMeta {
  padrao?: string;
  category?: string;
}

export interface ControlInput {
  history: WorkoutSession[];
  skills?: ControlSkill[];
  exerciseMeta?: Record<string, ControlExerciseMeta>;
  /** Teste formal opcional de 3 holds (protocolo control-3-holds-v1). */
  assessments?: Assessment[];
}

const SKILL_LEVEL_WEIGHT: Record<string, number> = {
  iniciante: 1,
  intermediario: 1.5,
  avancado: 2,
  elite: 2.5,
};

/** Controle corporal (90 dias): skills, holds, ausência de dor e qualidade. */
export function computeControl(input: ControlInput, now: Date = new Date()): AttributeResult {
  const janelaDias = 90;
  const fontes = ['skills concluídas ou em prática', 'holds de skill', 'sessões sem dor', 'esforço controlado'];
  const until = now.getTime();
  const from = until - janelaDias * DAY_MS;
  const sessions = validSessions(input.history, now).filter(s => within(s, from, until));
  const meta = input.exerciseMeta ?? {};
  const skills = (input.skills ?? []).filter(s => s.status !== 'locked');

  const isSkillExercise = (exercise: { exerciseId: string; exerciseName?: string }) => {
    const m = meta[exercise.exerciseId];
    if (m) return m.padrao === 'skills' || m.category === 'Skill';
    // Sem catálogo injetado, reconhece holds/padrões de skill pelo nome real.
    return /prancha|l-sit|lsit|hollow|parada de m|handstand|lever|planche|muscle|bandeira|v-sit|vsit|crow|frog|dragon/i
      .test(exercise.exerciseName || '');
  };

  const skillSessions = sessions.filter(s => s.exercises.some(ex => isSkillExercise(ex)));

  // Teste formal de controle (3 holds) entra como hold e como mínimo.
  const controlAssessment = (input.assessments ?? [])
    .filter(a => a.kind === 'control')
    .filter(a => {
      const t = new Date(a.date || a.createdAt).getTime();
      return Number.isFinite(t) && t <= until && until - t <= janelaDias * DAY_MS;
    })
    .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())[0];

  const assessmentHold = controlAssessment
    ? Math.max(0, ...Object.values(controlAssessment.raw ?? {}).filter(Number.isFinite))
    : 0;

  // A dor marcada no próprio teste formal também reduz o componente sem dor.
  const assessmentPain = Boolean(controlAssessment?.note && /^dor:\s*\S/i.test(controlAssessment.note.trim()) && !/^dor:\s*nenhum/i.test(controlAssessment.note.trim()));

  const hasMinimum = skills.length >= 1 || skillSessions.length >= 5 || Boolean(controlAssessment);
  if (!hasMinimum) {
    return {
      id: 'controle',
      valor: null,
      motivo: 'precisa de 1 skill tocada ou 5 sessões com padrão de skill/isometria em 90 dias',
      janelaDias,
      fontes,
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  let skillPts = 0;
  skills.forEach(skill => {
    const weight = SKILL_LEVEL_WEIGHT[skill.level || 'iniciante'] ?? 1;
    skillPts += (skill.status === 'mastered' ? 2 : 0.5) * weight;
  });
  const sSkill = skills.length > 0 ? clamp((skillPts / 10) * 100, 0, 100) : null;

  let bestHold = assessmentHold;
  skillSessions.forEach(s => {
    s.exercises.forEach(ex => {
      if (!isSkillExercise(ex)) return;
      ex.sets.forEach(set => {
        if (set.completedSeconds && set.completedSeconds > bestHold) bestHold = set.completedSeconds;
      });
    });
  });
  const sHold = bestHold > 0 ? (100 * bestHold) / (bestHold + 60) : null;

  const painFree = sessions.filter(s =>
    !s.jointPainFeedback || s.jointPainFeedback.length === 0 || s.jointPainFeedback.every(p => p === 'nenhum')
  ).length;
  const painTotal = sessions.length + (controlAssessment ? 1 : 0);
  const painFreeTotal = painFree + (controlAssessment ? (assessmentPain ? 0 : 1) : 0);
  const sNoPain = painTotal > 0 ? (painFreeTotal / painTotal) * 100 : null;

  const skillWithRpe = skillSessions.filter(s => Number.isFinite(s.perceivedEffort));
  const sQuality = skillWithRpe.length > 0
    ? (skillWithRpe.filter(s => (s.perceivedEffort as number) <= 7).length / skillWithRpe.length) * 100
    : null;

  const valor = weightedAverage([
    { value: sSkill ?? 0, weight: sSkill === null ? 0 : 0.5 },
    { value: sHold ?? 0, weight: sHold === null ? 0 : 0.3 },
    { value: sNoPain ?? 0, weight: sNoPain === null ? 0 : 0.15 },
    { value: sQuality ?? 0, weight: sQuality === null ? 0 : 0.05 },
  ]);

  if (valor === null) {
    return {
      id: 'controle',
      valor: null,
      motivo: 'dados registrados não permitem calcular controle',
      janelaDias,
      fontes,
      confianca: 'baixa',
      minimoAtingido: false,
    };
  }

  const mastered = skills.filter(s => s.status === 'mastered').length;
  const confianca: AttributeConfidence =
    mastered >= 2 && painFree >= 10 ? 'alta' : sHold !== null && sSkill !== null ? 'media' : 'baixa';

  return {
    id: 'controle',
    valor: clamp(round1(valor), 0, 100),
    janelaDias,
    fontes,
    confianca,
    minimoAtingido: true,
  };
}