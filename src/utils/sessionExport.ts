/**
 * Exportação local de sessões de treino em CSV e JSON (Plano B para Apple Health / Google Fit em PWA)
 */

import type { WorkoutSession } from '../types';

function sanitizeSpreadsheetCell(value: string): string {
  const str = String(value ?? '');
  // Neutraliza eventual formula injection em planilhas (=, +, -, @, tab)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function summarizeSessionWeights(session: WorkoutSession): { avgKg: number; totalLiftedKg: number } {
  let weightSum = 0;
  let weightCount = 0;
  let totalLifted = 0;

  session.exercises.forEach(ex => {
    ex.sets.forEach(s => {
      if (s.completed && typeof s.weightKg === 'number' && s.weightKg > 0) {
        weightSum += s.weightKg;
        weightCount += 1;
        const reps = s.completedReps || 1;
        totalLifted += s.weightKg * reps;
      }
    });
  });

  return {
    avgKg: weightCount > 0 ? Math.round((weightSum / weightCount) * 10) / 10 : 0,
    totalLiftedKg: Math.round(totalLifted * 10) / 10,
  };
}

/**
 * Converte o histórico de sessões para CSV UTF-8 (com BOM para Excel em PT-BR).
 */
export function exportSessionsCSV(history: WorkoutSession[]): string {
  const headers = [
    'id_sessao',
    'data_inicio',
    'data_fim',
    'rotina',
    'duracao_segundos',
    'series_concluidas',
    'repeticoes_totais',
    'isometria_segundos',
    'carga_adicional_media_kg',
    'carga_adicional_levantada_kg',
    'rpe',
    'dores_articulares',
    'musculos_trabalhados',
    'exercicios_resumo',
    'observacoes',
  ];

  const rows = history.map(session => {
    const weights = summarizeSessionWeights(session);
    const exercisesSummary = session.exercises
      .map(ex => {
        const doneSets = ex.sets.filter(s => s.completed).length;
        return `${ex.exerciseName} (${doneSets}s)`;
      })
      .join(' | ');

    const values = [
      session.id,
      session.startTime,
      session.endTime || session.startTime,
      session.routineTitle,
      String(session.durationSeconds || 0),
      String(session.totalSetsCompleted || 0),
      String(session.totalRepsCompleted || 0),
      String(session.totalIsometricSeconds || 0),
      String(weights.avgKg),
      String(weights.totalLiftedKg),
      session.perceivedEffort ? String(session.perceivedEffort) : '',
      (session.jointPainFeedback || []).join(';'),
      (session.musclesWorked || []).join(';'),
      exercisesSummary,
      session.userNotes || '',
    ];

    return values.map(sanitizeSpreadsheetCell).join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export interface SessionsExportJSON {
  schema: 'calisteflow-sessions-export-v1';
  exportedAt: string;
  profileName: string;
  disclaimer: string;
  sessionsCount: number;
  sessions: WorkoutSession[];
}

export function exportSessionsJSON(history: WorkoutSession[], profileName: string = 'Perfil Principal'): string {
  const payload: SessionsExportJSON = {
    schema: 'calisteflow-sessions-export-v1',
    exportedAt: new Date().toISOString(),
    profileName,
    disclaimer:
      'Métricas exportadas são registros e estimativas locais de treino. Não substituem avaliação de profissional de Educação Física (CREF) ou médico.',
    sessionsCount: history.length,
    sessions: history,
  };
  return JSON.stringify(payload, null, 2);
}

function triggerFileDownload(content: string, fileName: string, mimeType: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const anchor = document.createElement('a');
    let objectUrl: string | null = null;
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([content], { type: mimeType });
      objectUrl = URL.createObjectURL(blob);
      anchor.setAttribute('href', objectUrl);
    } else {
      anchor.setAttribute('href', `data:${mimeType},` + encodeURIComponent(content));
    }
    anchor.setAttribute('download', fileName);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (objectUrl) {
      setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
    }
    return true;
  } catch {
    return false;
  }
}

export function downloadSessionsCSV(history: WorkoutSession[]): boolean {
  const dateStr = new Date().toISOString().split('T')[0];
  return triggerFileDownload(
    exportSessionsCSV(history),
    `calisteflow-sessoes-${dateStr}.csv`,
    'text/csv;charset=utf-8'
  );
}

export function downloadSessionsJSON(history: WorkoutSession[], profileName?: string): boolean {
  const dateStr = new Date().toISOString().split('T')[0];
  return triggerFileDownload(
    exportSessionsJSON(history, profileName),
    `calisteflow-sessoes-${dateStr}.json`,
    'application/json;charset=utf-8'
  );
}

