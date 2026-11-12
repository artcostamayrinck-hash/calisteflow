/**
 * Codec compacto offline para compartilhamento de Fichas e Modo Consultoria (1.7 / 5.5)
 * + Geração de Relatório do Aluno (JSON / PDF local sem servidor).
 */

import type {
  ExerciseCategory,
  ExerciseDifficulty,
  PersonalRecord,
  Routine,
  RoutineExercise,
  WorkoutSession,
} from '../types';
import { getExerciseById } from '../data/exercisesData';
import { generateQrMatrix } from './qrCodeGenerator';

export interface ConsultoriaMeta {
  coachName?: string;
  coachCref?: string;
  studentName?: string;
  assignedAt?: string;
  notes?: string;
}

interface CompactSharePayloadV1 {
  v: 1;
  k: 'routine' | 'consultoria';
  t: string;
  c: ExerciseCategory;
  d: ExerciseDifficulty;
  m: number;
  desc?: string;
  notes?: string;
  coach?: {
    n?: string;
    cref?: string;
    stu?: string;
    at?: string;
    obs?: string;
  };
  ex: Array<[string, number, number | null, number | null, number, string?]>;
}

export type DecodedRoutineResult =
  | {
      valid: true;
      kind: 'routine' | 'consultoria';
      routine: Routine;
      consultoria?: ConsultoriaMeta;
      missingExerciseIds: string[];
    }
  | {
      valid: false;
      error: string;
    };

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string): Uint8Array {
  const normalized = token.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getShareBaseOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://calistenflow.vercel.app';
}

const SHARE_CATEGORIES: ExerciseCategory[] = ['Push', 'Pull', 'Legs', 'Core', 'Skill', 'Full Body'];
const SHARE_DIFFICULTIES: ExerciseDifficulty[] = ['Iniciante', 'Intermediário', 'Avançado', 'Elite'];

function buildCompactV2Tuple(
  routine: Routine,
  consultoria: ConsultoriaMeta | undefined,
  options: { includeMetaText: boolean; includeExerciseNotes: boolean }
) {
  const hasConsultoria = Boolean(
    consultoria &&
      (consultoria.coachName?.trim() ||
        consultoria.coachCref?.trim() ||
        consultoria.studentName?.trim() ||
        consultoria.notes?.trim())
  );

  const catIdx = Math.max(0, SHARE_CATEGORIES.indexOf(routine.category));
  const diffIdx = Math.max(0, SHARE_DIFFICULTIES.indexOf(routine.difficulty));
  const estMin = Math.max(5, Math.min(180, Math.round(routine.estimatedMinutes || 20)));

  const coachTuple = hasConsultoria
    ? [
        consultoria?.coachName?.trim().slice(0, 50) || '',
        consultoria?.coachCref?.trim().slice(0, 28) || '',
        consultoria?.studentName?.trim().slice(0, 50) || '',
        consultoria?.assignedAt || new Date().toISOString().split('T')[0],
        consultoria?.notes?.trim().slice(0, 140) || '',
      ]
    : 0;

  const exTuples = routine.exercises.slice(0, 40).map((ex) => {
    const reps = typeof ex.targetReps === 'number' && ex.targetReps > 0 ? ex.targetReps : 0;
    const hold = typeof ex.targetHoldSeconds === 'number' && ex.targetHoldSeconds > 0 ? ex.targetHoldSeconds : 0;
    const note = options.includeExerciseNotes ? ex.notes?.trim().slice(0, 60) || '' : '';
    const weight =
      typeof ex.targetWeightKg === 'number' && ex.targetWeightKg > 0
        ? Number(ex.targetWeightKg.toFixed(1))
        : 0;
    const blockLabel = ex.blockLabel?.trim().slice(0, 32) || '';
    const base: Array<string | number> = [ex.exerciseId, ex.sets, reps, hold, ex.restSeconds];
    if (blockLabel) {
      base.push(note, weight, blockLabel);
    } else if (weight > 0) {
      base.push(note, weight);
    } else if (note) {
      base.push(note);
    }
    return base;
  });

  const payload: unknown[] = [
    2,
    hasConsultoria ? 1 : 0,
    routine.title.slice(0, 80),
    catIdx,
    diffIdx,
    estMin,
    coachTuple,
    exTuples,
  ];

  const desc = options.includeMetaText ? routine.description?.trim().slice(0, 160) || '' : '';
  const notes = options.includeMetaText ? routine.safetyNotes?.trim().slice(0, 160) || '' : '';
  if (desc || notes) {
    payload.push(desc);
    if (notes) payload.push(notes);
  }

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const token = bytesToBase64Url(bytes);
  const paramName = hasConsultoria ? 'consultoria' : 'importRoutine';
  const url = `${getShareBaseOrigin()}/?${paramName}=${token}`;
  return { token, url };
}

/**
 * Codifica uma ficha (com metadados opcionais de consultoria) em link curto offline + checa suporte a QR.
 */
export function encodeSharedRoutine(
  routine: Routine,
  consultoria?: ConsultoriaMeta
): {
  token: string;
  url: string;
  qrSuitable: boolean;
  length: number;
} {
  // Tentativa 1: payload completo com descrição e notas individuais
  let candidate = buildCompactV2Tuple(routine, consultoria, {
    includeMetaText: true,
    includeExerciseNotes: true,
  });
  let matrix = generateQrMatrix(candidate.url);

  // Tentativa 2: se ultrapassar capacidade do QR v20, remove descrição/aviso padrão mantendo exercícios e notas do profissional
  if (!matrix) {
    const slimMeta = buildCompactV2Tuple(routine, consultoria, {
      includeMetaText: false,
      includeExerciseNotes: true,
    });
    const slimMatrix = generateQrMatrix(slimMeta.url);
    if (slimMatrix) {
      candidate = slimMeta;
      matrix = slimMatrix;
    } else {
      // Tentativa 3: para fichas muito longas (ex.: 10-15 exercícios), prioriza caber no QR sem cortar exercícios
      const ultraSlim = buildCompactV2Tuple(routine, consultoria, {
        includeMetaText: false,
        includeExerciseNotes: false,
      });
      const ultraMatrix = generateQrMatrix(ultraSlim.url);
      if (ultraMatrix) {
        candidate = ultraSlim;
        matrix = ultraMatrix;
      }
    }
  }

  return {
    token: candidate.token,
    url: candidate.url,
    qrSuitable: Boolean(matrix),
    length: candidate.url.length,
  };
}

/**
 * Extrai token de uma URL completa, query string ou código colado pelo usuário.
 */
export function extractShareTokenFromInput(rawInput: string): string | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  if (trimmed.includes('consultoria=') || trimmed.includes('importRoutine=')) {
    try {
      const qs = trimmed.includes('?') ? trimmed.slice(trimmed.indexOf('?')) : `?${trimmed}`;
      const params = new URLSearchParams(qs);
      return params.get('consultoria') || params.get('importRoutine');
    } catch {
      return null;
    }
  }

  return trimmed;
}

const VALID_CATEGORIES = new Set<ExerciseCategory>(['Push', 'Pull', 'Legs', 'Core', 'Skill', 'Full Body']);
const VALID_DIFFICULTIES = new Set<ExerciseDifficulty>(['Iniciante', 'Intermediário', 'Avançado', 'Elite']);

/**
 * Decodifica e valida um link/token ou arquivo JSON de ficha compartilhada ou consultoria.
 */
export function decodeSharedRoutine(rawInput: string): DecodedRoutineResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Nenhum link, código ou arquivo fornecido.' };
  }

  // Caso 1: JSON estruturado (arquivo .json exportado como plano B)
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        schema?: string;
        routine?: Partial<Routine>;
        consultoria?: ConsultoriaMeta;
      };
      const candidate = parsed.routine || (parsed as unknown as Partial<Routine>);
      if (!candidate || typeof candidate.title !== 'string' || !Array.isArray(candidate.exercises) || candidate.exercises.length === 0) {
        return { valid: false, error: 'Arquivo JSON não contém uma ficha válida do CalisteFlow.' };
      }

      const missingExerciseIds: string[] = [];
      const exercises: RoutineExercise[] = candidate.exercises.slice(0, 50).map((ex) => {
        const exId = String(ex.exerciseId || '');
        if (exId && !getExerciseById(exId)) {
          missingExerciseIds.push(exId);
        }
        return {
          exerciseId: exId,
          sets: Math.max(1, Math.min(20, Number(ex.sets) || 3)),
          ...(typeof ex.targetReps === 'number' ? { targetReps: Math.max(1, Math.min(200, ex.targetReps)) } : {}),
          ...(typeof ex.targetHoldSeconds === 'number'
            ? { targetHoldSeconds: Math.max(1, Math.min(600, ex.targetHoldSeconds)) }
            : {}),
          ...(typeof ex.targetWeightKg === 'number' && ex.targetWeightKg >= 0
            ? { targetWeightKg: Math.min(300, ex.targetWeightKg) }
            : {}),
          ...(typeof ex.blockLabel === 'string' && ex.blockLabel.trim()
            ? { blockLabel: ex.blockLabel.trim().slice(0, 40) }
            : {}),
          restSeconds: Math.max(0, Math.min(600, Number(ex.restSeconds) || 60)),
          ...(ex.notes ? { notes: String(ex.notes).slice(0, 120) } : {}),
        };
      });

      const consultoria = parsed.consultoria;
      const coachBanner = consultoria?.coachName
        ? `Consultoria: ${consultoria.coachName}${consultoria.coachCref ? ` (${consultoria.coachCref})` : ''}${consultoria.notes ? ` — ${consultoria.notes}` : ''}`
        : undefined;

      return {
        valid: true,
        kind: consultoria ? 'consultoria' : 'routine',
        consultoria,
        missingExerciseIds: Array.from(new Set(missingExerciseIds)),
        routine: {
          id: `shared-${Date.now()}`,
          title: candidate.title.trim().slice(0, 80),
          description:
            (candidate.description && String(candidate.description).trim()) ||
            coachBanner ||
            'Ficha importada localmente no CalisteFlow.',
          category: VALID_CATEGORIES.has(candidate.category as ExerciseCategory)
            ? (candidate.category as ExerciseCategory)
            : 'Full Body',
          difficulty: VALID_DIFFICULTIES.has(candidate.difficulty as ExerciseDifficulty)
            ? (candidate.difficulty as ExerciseDifficulty)
            : 'Intermediário',
          estimatedMinutes: Math.max(5, Math.min(180, Number(candidate.estimatedMinutes) || 25)),
          exercises,
          safetyNotes:
            (candidate.safetyNotes && String(candidate.safetyNotes)) ||
            'Pare imediatamente se houver dor aguda. Não substitui avaliação profissional (CREF).',
          isCustom: true,
        },
      };
    } catch {
      return { valid: false, error: 'Não foi possível ler o arquivo JSON da ficha.' };
    }
  }

  // Caso 2: Token Base64url compacto (de URL ou QR Code)
  const token = extractShareTokenFromInput(trimmed);
  if (!token) {
    return { valid: false, error: 'Link de ficha não reconhecido.' };
  }

  try {
    const bytes = base64UrlToBytes(token);
    const jsonText = new TextDecoder().decode(bytes);
    const parsedUnknown = JSON.parse(jsonText) as unknown;

    // Formato compacto v2 (tupla de array para máxima densidade no QR offline)
    if (Array.isArray(parsedUnknown) && parsedUnknown[0] === 2) {
      const isConsultoria = parsedUnknown[1] === 1;
      const title = typeof parsedUnknown[2] === 'string' ? parsedUnknown[2].trim() : '';
      const cat = SHARE_CATEGORIES[Number(parsedUnknown[3])] || 'Full Body';
      const diff = SHARE_DIFFICULTIES[Number(parsedUnknown[4])] || 'Intermediário';
      const estMin = Math.max(5, Math.min(180, Number(parsedUnknown[5]) || 25));
      const rawCoach = Array.isArray(parsedUnknown[6]) ? parsedUnknown[6] : null;
      const rawEx = Array.isArray(parsedUnknown[7]) ? parsedUnknown[7] : [];
      const descStr = typeof parsedUnknown[8] === 'string' ? parsedUnknown[8].trim() : '';
      const safetyStr = typeof parsedUnknown[9] === 'string' ? parsedUnknown[9].trim() : '';

      if (!title || rawEx.length === 0) {
        return { valid: false, error: 'Código v2 inválido ou sem exercícios.' };
      }

      const missingExerciseIds: string[] = [];
      const exercises: RoutineExercise[] = rawEx.slice(0, 50).map((tuple: unknown[]) => {
        const exId = String(tuple[0] || '');
        if (!exId || !getExerciseById(exId)) {
          if (exId) missingExerciseIds.push(exId);
        }
        const sets = Math.max(1, Math.min(20, Number(tuple[1]) || 3));
        const reps = typeof tuple[2] === 'number' && tuple[2] > 0 ? Math.min(200, tuple[2]) : undefined;
        const hold = typeof tuple[3] === 'number' && tuple[3] > 0 ? Math.min(600, tuple[3]) : undefined;
        const rest = Math.max(0, Math.min(600, Number(tuple[4]) || 60));
        const notes = typeof tuple[5] === 'string' && tuple[5].trim() ? tuple[5].trim() : undefined;
        const weightKg = typeof tuple[6] === 'number' && tuple[6] > 0 ? Math.min(300, tuple[6]) : undefined;
        const blockLabel = typeof tuple[7] === 'string' && tuple[7].trim() ? tuple[7].trim().slice(0, 40) : undefined;

        return {
          exerciseId: exId,
          sets,
          ...(reps !== undefined ? { targetReps: reps } : {}),
          ...(hold !== undefined ? { targetHoldSeconds: hold } : {}),
          ...(weightKg !== undefined ? { targetWeightKg: weightKg } : {}),
          ...(blockLabel ? { blockLabel } : {}),
          restSeconds: rest,
          ...(notes ? { notes } : {}),
        };
      });

      const consultoria: ConsultoriaMeta | undefined = rawCoach
        ? {
            ...(rawCoach[0] ? { coachName: String(rawCoach[0]) } : {}),
            ...(rawCoach[1] ? { coachCref: String(rawCoach[1]) } : {}),
            ...(rawCoach[2] ? { studentName: String(rawCoach[2]) } : {}),
            ...(rawCoach[3] ? { assignedAt: String(rawCoach[3]) } : {}),
            ...(rawCoach[4] ? { notes: String(rawCoach[4]) } : {}),
          }
        : undefined;

      const coachSummary = consultoria?.coachName
        ? `Ficha enviada por ${consultoria.coachName}${consultoria.coachCref ? ` (${consultoria.coachCref})` : ''}${consultoria.notes ? `. Orientações: ${consultoria.notes}` : ''}`
        : 'Ficha recebida offline via link/QR no CalisteFlow.';

      return {
        valid: true,
        kind: isConsultoria || consultoria ? 'consultoria' : 'routine',
        consultoria,
        missingExerciseIds: Array.from(new Set(missingExerciseIds)),
        routine: {
          id: `shared-${Date.now()}`,
          title,
          description: descStr || coachSummary,
          category: cat,
          difficulty: diff,
          estimatedMinutes: estMin,
          exercises,
          safetyNotes:
            safetyStr ||
            consultoria?.notes?.trim() ||
            'Pare imediatamente se houver dor aguda. Este app não substitui profissional (CREF).',
          isCustom: true,
        },
      };
    }

    const data = parsedUnknown as Partial<CompactSharePayloadV1>;

    if (data.v !== 1 || typeof data.t !== 'string' || !Array.isArray(data.ex) || data.ex.length === 0) {
      return { valid: false, error: 'Código inválido ou versão incompatível de ficha.' };
    }

    const missingExerciseIds: string[] = [];
    const exercises: RoutineExercise[] = data.ex.slice(0, 50).map((tuple) => {
      const exId = String(tuple[0] || '');
      if (!exId || !getExerciseById(exId)) {
        if (exId) missingExerciseIds.push(exId);
      }
      const sets = Math.max(1, Math.min(20, Number(tuple[1]) || 3));
      const reps = typeof tuple[2] === 'number' && tuple[2] > 0 ? Math.min(200, tuple[2]) : undefined;
      const hold = typeof tuple[3] === 'number' && tuple[3] > 0 ? Math.min(600, tuple[3]) : undefined;
      const rest = Math.max(0, Math.min(600, Number(tuple[4]) || 60));
      const notes = typeof tuple[5] === 'string' && tuple[5].trim() ? tuple[5].trim() : undefined;

      return {
        exerciseId: exId,
        sets,
        ...(reps !== undefined ? { targetReps: reps } : {}),
        ...(hold !== undefined && reps === undefined ? { targetHoldSeconds: hold } : {}),
        ...(hold !== undefined && reps !== undefined ? { targetHoldSeconds: hold } : {}),
        restSeconds: rest,
        ...(notes ? { notes } : {}),
      };
    });

    const consultoria: ConsultoriaMeta | undefined = data.coach
      ? {
          coachName: data.coach.n,
          coachCref: data.coach.cref,
          studentName: data.coach.stu,
          assignedAt: data.coach.at,
          notes: data.coach.obs,
        }
      : undefined;

    const coachSummary = consultoria?.coachName
      ? `Ficha enviada por ${consultoria.coachName}${consultoria.coachCref ? ` (${consultoria.coachCref})` : ''}${consultoria.notes ? `. Orientações: ${consultoria.notes}` : ''}`
      : 'Ficha recebida offline via link/QR no CalisteFlow.';

    return {
      valid: true,
      kind: data.k === 'consultoria' || consultoria ? 'consultoria' : 'routine',
      consultoria,
      missingExerciseIds: Array.from(new Set(missingExerciseIds)),
      routine: {
        id: `shared-${Date.now()}`,
        title: data.t.trim(),
        description: data.desc?.trim() || coachSummary,
        category: VALID_CATEGORIES.has(data.c as ExerciseCategory) ? (data.c as ExerciseCategory) : 'Full Body',
        difficulty: VALID_DIFFICULTIES.has(data.d as ExerciseDifficulty)
          ? (data.d as ExerciseDifficulty)
          : 'Intermediário',
        estimatedMinutes: Math.max(5, Math.min(180, Number(data.m) || 25)),
        exercises,
        safetyNotes:
          data.notes?.trim() ||
          consultoria?.notes?.trim() ||
          'Pare imediatamente se houver dor aguda. Este app não substitui profissional (CREF).',
        isCustom: true,
      },
    };
  } catch {
    return { valid: false, error: 'Não foi possível decodificar o link ou QR Code informado.' };
  }
}

export function exportSharedRoutineJSON(routine: Routine, consultoria?: ConsultoriaMeta): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const payload = {
      schema: 'calisteflow-routine-share-v1',
      exportedAt: new Date().toISOString(),
      ...(consultoria ? { consultoria } : {}),
      routine,
    };
    const json = JSON.stringify(payload, null, 2);
    const slug = routine.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const fileName = `calisteflow-ficha-${slug || 'treino'}.json`;

    const anchor = document.createElement('a');
    let objectUrl: string | null = null;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      anchor.setAttribute('href', objectUrl);
    } else {
      anchor.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(json));
    }
    anchor.setAttribute('download', fileName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
    return true;
  } catch {
    return false;
  }
}

// ==========================================
// RELATÓRIO DO ALUNO (CONSULTORIA JSON / PDF)
// ==========================================

export interface StudentConsultoriaReport {
  schema: 'calisteflow-consultoria-report-v1';
  generatedAt: string;
  periodLabel: string;
  periodDays: 7 | 30 | 90 | 'all';
  studentName: string;
  studentLevel?: string;
  coachName?: string;
  studentNotes?: string;
  disclaimer: string;
  summary: {
    workoutsCount: number;
    totalMinutes: number;
    totalSets: number;
    totalReps: number;
    totalIsometricSeconds: number;
    avgRpe: number | null;
    painJointCounts: Record<string, number>;
  };
  personalRecords: Array<{
    exerciseName: string;
    type: PersonalRecord['type'];
    value: number;
    achievedAt: string;
  }>;
  sessions: Array<{
    date: string;
    routineTitle: string;
    durationMinutes: number;
    setsCompleted: number;
    repsCompleted: number;
    isometricSeconds: number;
    rpe?: number;
    painFeedback?: string[];
    notes?: string;
  }>;
}

export function buildStudentConsultoriaReport(params: {
  studentName: string;
  studentLevel?: string;
  history: WorkoutSession[];
  personalRecords: Record<string, PersonalRecord>;
  periodDays?: 7 | 30 | 90 | 'all';
  coachName?: string;
  studentNotes?: string;
}): StudentConsultoriaReport {
  const periodDays = params.periodDays ?? 30;
  const now = Date.now();
  const filteredSessions = params.history.filter((s) => {
    if (periodDays === 'all') return true;
    const t = new Date(s.endTime || s.startTime).getTime();
    return now - t <= periodDays * 86400000;
  });

  let totalSeconds = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalIsometricSeconds = 0;
  let rpeSum = 0;
  let rpeCount = 0;
  const painJointCounts: Record<string, number> = {};

  filteredSessions.forEach((s) => {
    totalSeconds += s.durationSeconds || 0;
    totalSets += s.totalSetsCompleted || 0;
    totalReps += s.totalRepsCompleted || 0;
    totalIsometricSeconds += s.totalIsometricSeconds || 0;
    if (typeof s.perceivedEffort === 'number' && s.perceivedEffort > 0) {
      rpeSum += s.perceivedEffort;
      rpeCount += 1;
    }
    (s.jointPainFeedback || []).forEach((j) => {
      if (j && j !== 'nenhum') {
        painJointCounts[j] = (painJointCounts[j] || 0) + 1;
      }
    });
  });

  const periodLabels: Record<string, string> = {
    '7': 'Últimos 7 dias',
    '30': 'Últimos 30 dias',
    '90': 'Últimos 90 dias',
    all: 'Todo o histórico',
  };

  return {
    schema: 'calisteflow-consultoria-report-v1',
    generatedAt: new Date().toISOString(),
    periodLabel: periodLabels[String(periodDays)] || 'Últimos 30 dias',
    periodDays,
    studentName: params.studentName,
    ...(params.studentLevel ? { studentLevel: params.studentLevel } : {}),
    ...(params.coachName?.trim() ? { coachName: params.coachName.trim() } : {}),
    ...(params.studentNotes?.trim() ? { studentNotes: params.studentNotes.trim() } : {}),
    disclaimer:
      'Métricas e volumes registrados localmente como estimativas de treino. Pare se houver dor aguda. Não substitui acompanhamento de profissional (CREF) ou médico.',
    summary: {
      workoutsCount: filteredSessions.length,
      totalMinutes: Math.round(totalSeconds / 60),
      totalSets,
      totalReps,
      totalIsometricSeconds,
      avgRpe: rpeCount > 0 ? Math.round((rpeSum / rpeCount) * 10) / 10 : null,
      painJointCounts,
    },
    personalRecords: Object.values(params.personalRecords)
      .sort((a, b) => b.value - a.value)
      .slice(0, 15)
      .map((pr) => ({
        exerciseName: pr.exerciseName,
        type: pr.type,
        value: pr.value,
        achievedAt: pr.achievedAt,
      })),
    sessions: filteredSessions.map((s) => ({
      date: s.endTime || s.startTime,
      routineTitle: s.routineTitle,
      durationMinutes: Math.max(1, Math.round((s.durationSeconds || 0) / 60)),
      setsCompleted: s.totalSetsCompleted || 0,
      repsCompleted: s.totalRepsCompleted || 0,
      isometricSeconds: s.totalIsometricSeconds || 0,
      ...(s.perceivedEffort ? { rpe: s.perceivedEffort } : {}),
      ...(s.jointPainFeedback && s.jointPainFeedback.length > 0 ? { painFeedback: s.jointPainFeedback } : {}),
      ...(s.userNotes ? { notes: s.userNotes } : {}),
    })),
  };
}

export function downloadStudentConsultoriaReportJSON(report: StudentConsultoriaReport): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const json = JSON.stringify(report, null, 2);
    const slug = report.studentName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const dateStr = new Date().toISOString().split('T')[0];
    const fileName = `calisteflow-relatorio-${slug || 'aluno'}-${dateStr}.json`;

    const anchor = document.createElement('a');
    let objectUrl: string | null = null;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      objectUrl = URL.createObjectURL(blob);
      anchor.setAttribute('href', objectUrl);
    } else {
      anchor.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(json));
    }
    anchor.setAttribute('download', fileName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
    return true;
  } catch {
    return false;
  }
}

export function parseStudentConsultoriaReport(rawJson: string): {
  valid: boolean;
  report?: StudentConsultoriaReport;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<StudentConsultoriaReport>;
    if (
      parsed.schema !== 'calisteflow-consultoria-report-v1' ||
      !parsed.summary ||
      !Array.isArray(parsed.sessions) ||
      typeof parsed.studentName !== 'string'
    ) {
      return { valid: false, error: 'Arquivo não corresponde a um Relatório de Aluno do CalisteFlow.' };
    }
    return { valid: true, report: parsed as StudentConsultoriaReport };
  } catch {
    return { valid: false, error: 'Falha ao ler JSON do relatório do aluno.' };
  }
}

