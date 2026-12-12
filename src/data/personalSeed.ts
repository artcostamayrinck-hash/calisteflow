/**
 * Semana inicial do diretor (12/12/2026). Conteúdo de exemplo removível:
 * após a migração, o app nasce com estas 3 rotinas fixas e a atribuição
 * Segunda/Terça/Quinta; Sexta repete a rotina de Segunda.
 */

import type { Routine, WeeklyPlan, WeeklyDayPlan } from '../types';

const NOW = '2026-12-12T00:00:00.000Z';

function routine(id: string, title: string, exercises: Routine['exercises']): Routine {
  return {
    id,
    title,
    description: 'Rotina fixa do diretor.',
    category: 'Full Body',
    difficulty: 'Intermediário',
    estimatedMinutes: 30,
    exercises,
    isCustom: true,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

export const PERSONAL_INITIAL_ROUTINES: Routine[] = [
  routine('personal-mon', 'Segunda-feira', [
    { exerciseId: 'ex-023', sets: 2, targetReps: 12, targetText: '10-15', restSeconds: 60, isWarmup: true, notes: 'Para frente e para trás' },
    { exerciseId: 'ex-024', sets: 2, targetHoldSeconds: 18, targetText: '15-20 s', restSeconds: 60, isWarmup: true, notes: 'Cada sentido; abra e feche as mãos' },
    { exerciseId: 'ex-025', sets: 1, targetHoldSeconds: 10, targetText: '1 série leve ou suspensão curta', restSeconds: 60, isWarmup: true },
    { exerciseId: 'ex-001', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-002', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-003', sets: 3, targetReps: 10, restSeconds: 60 },
    { exerciseId: 'ex-004', sets: 3, targetReps: 10, restSeconds: 60 },
  ]),
  routine('personal-tue', 'Terça-feira', [
    { exerciseId: 'ex-020', sets: 2, targetReps: 8, restSeconds: 60, isWarmup: true },
    { exerciseId: 'ex-021', sets: 2, targetReps: 8, restSeconds: 60, isWarmup: true, notes: 'Aquecimento · cada direção' },
    { exerciseId: 'ex-022', sets: 2, targetReps: 6, restSeconds: 60, isWarmup: true, notes: 'Aquecimento · cada lado' },
    { exerciseId: 'ex-005', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-006', sets: 3, targetReps: 10, restSeconds: 60 },
    { exerciseId: 'ex-007', sets: 3, targetReps: 15, restSeconds: 60 },
    { exerciseId: 'ex-008', sets: 3, targetReps: 15, restSeconds: 60 },
  ]),
  routine('personal-wed', 'Quarta-feira · Mobilidade/Alongamento', [
    { exerciseId: 'ex-013', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
    { exerciseId: 'ex-014', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
    { exerciseId: 'ex-015', sets: 2, targetHoldSeconds: 35, restSeconds: 0 },
    { exerciseId: 'ex-016', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
    { exerciseId: 'ex-017', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
    { exerciseId: 'ex-018', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
    { exerciseId: 'ex-019', sets: 2, targetHoldSeconds: 25, restSeconds: 0 },
  ]),
  routine('personal-thu', 'Quinta-feira', [
    { exerciseId: 'ex-026', sets: 2, targetReps: 8, targetText: '6-10 ciclos', restSeconds: 60, isWarmup: true },
    { exerciseId: 'ex-027', sets: 2, targetReps: 6, targetText: '5-8 respirações', restSeconds: 60, isWarmup: true },
    { exerciseId: 'ex-028', sets: 1, targetHoldSeconds: 15, targetText: '15-20 s', restSeconds: 60, isWarmup: true },
    { exerciseId: 'ex-009', sets: 3, targetHoldSeconds: 30, restSeconds: 60 },
    { exerciseId: 'ex-010', sets: 3, targetReps: 8, restSeconds: 60 },
    { exerciseId: 'ex-011', sets: 3, targetReps: 12, restSeconds: 60 },
    { exerciseId: 'ex-012', sets: 3, targetReps: 10, restSeconds: 60 },
  ]),
];

const DAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const ROUTINE_BY_DAY: Array<string | undefined> = [undefined, 'personal-mon', 'personal-tue', 'personal-wed', 'personal-thu', 'personal-mon', undefined];

export function createPersonalInitialPlan(): WeeklyPlan {
  return {
    id: 'personal-plan',
    version: 1,
    title: 'Semana do diretor',
    userLevel: 'Intermediário',
    equipments: [],
    days: DAY_NAMES.map((dayName, dayOfWeek): WeeklyDayPlan => ({
      dayOfWeek,
      routineId: ROUTINE_BY_DAY[dayOfWeek],
      dayName,
      shortName: SHORT[dayOfWeek],
      isActive: Boolean(ROUTINE_BY_DAY[dayOfWeek]),
      state: ROUTINE_BY_DAY[dayOfWeek] ? 'routine' : 'rest',
      name: '',
      focuses: [],
      targetDurationMinutes: 30,
      goal: 'forca',
      blocks: [],
      isCustomized: true,
    })),
    createdAt: NOW,
    updatedAt: NOW,
  };
}