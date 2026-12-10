import assert from 'node:assert/strict';
import {
  runSchemaV3Migration,
  deriveRecordEntries,
  deriveAssessmentFromStrength,
  normalizeSessionV3,
  SCHEMA_VERSION_KEY,
} from '../src/utils/schemaV3.ts';
import { validateBackupBundle } from '../src/utils/backupValidation.ts';

const NOW = new Date('2026-12-10T12:00:00.000Z').getTime();

class FakeAdapter {
  constructor(options = {}) {
    this.storage = new Map(Object.entries(options.storage ?? {}));
    this.stores = new Map(Object.entries(options.stores ?? {}).map(([k, v]) => [k, [...v]]));
    this.meta = new Map();
    this.failAtPut = options.failAtPut ?? Infinity;
    this.putCount = 0;
    this.failMeta = options.failMeta ?? false;
    this.writes = 0;
  }
  listStorageKeys() { return [...this.storage.keys()]; }
  now() { return NOW; }
  readRaw(key) { return this.storage.has(key) ? this.storage.get(key) : null; }
  writeRaw(key, value) { this.writes += 1; this.storage.set(key, value); return true; }
  async idbGetAll(store) { return [...(this.stores.get(store) ?? [])]; }
  async idbGetMeta(key) { return this.meta.has(key) ? this.meta.get(key) : null; }
  async idbPutMeta(key, value) {
    if (this.failMeta) return false;
    this.meta.set(key, value);
    return true;
  }
  async idbCommit(entries) {
    // Simula transação: se qualquer put falhar, nada é aplicado.
    const staged = new Map();
    for (const entry of entries) {
      this.putCount += 1;
      if (this.putCount >= this.failAtPut) return false;
      if (!staged.has(entry.store)) staged.set(entry.store, []);
      staged.get(entry.store).push(entry.item);
    }
    for (const [store, items] of staged) {
      const current = this.stores.get(store) ?? [];
      const byId = new Map(current.map(item => [item.id ?? item.key, item]));
      items.forEach(item => byId.set(item.id ?? item.key, item));
      this.stores.set(store, [...byId.values()]);
    }
    return true;
  }
}

const history = [
  { id: 's1', routineId: 'r', routineTitle: 'A', startTime: '2026-12-01T10:00:00Z', endTime: '2026-12-01T10:30:00Z', durationSeconds: 1800, exercises: [], totalSetsCompleted: 3, totalRepsCompleted: 20, totalIsometricSeconds: 0, musclesWorked: [] },
  { id: 's2', routineId: 'r', routineTitle: 'A', startTime: '2026-12-03T10:00:00Z', endTime: '2026-12-03T10:30:00Z', durationSeconds: 1800, exercises: [], totalSetsCompleted: 3, totalRepsCompleted: 20, totalIsometricSeconds: 0, musclesWorked: [] },
];
const prs = {
  pushup: { exerciseId: 'pushup', exerciseName: 'Flexão', type: 'reps', value: 25, achievedAt: '2026-12-02T10:00:00Z', sessionId: 's1' },
};
const strength = [
  { id: 'sa1', date: '2026-12-02T10:00:00Z', scores: { push: 50, pull: 50, core: 50, legs: 50, dip: 50 }, rawValues: { pushups: 20, pullups: 5, dips: 8, squats: 30, plankSeconds: 60 }, overallScore: 50, level: 'Iniciante' },
];

function seed(extra = {}) {
  const { storage: extraStorage, ...rest } = extra;
  return new FakeAdapter({
    storage: {
      calistheflow_history_v1: JSON.stringify(history),
      calistheflow_prs_v1: JSON.stringify(prs),
      calistheflow_strength_assessments_v1: JSON.stringify(strength),
      ...(extraStorage ?? {}),
    },
    stores: { sessions: [], routines: [], records: [], assessments: [], meta: [] },
    ...rest,
  });
}

// ---------- Transformações puras ----------
assert.equal(normalizeSessionV3(history[0]).schemaVersion, 3);
const records = deriveRecordEntries(prs, NOW);
assert.equal(records.length, 1);
assert.equal(records[0].id, 'pr-pushup-reps', 'id determinístico para idempotência');
assert.equal(records[0].unit, 'reps');
const assessment = deriveAssessmentFromStrength(strength[0], NOW);
assert.equal(assessment.protocol, 'strength-5-v1');
assert.equal(assessment.kind, 'strength');

// ---------- Sucesso e idempotência ----------
const adapter = seed({ storage: { [SCHEMA_VERSION_KEY]: '2' } });
const first = await runSchemaV3Migration(adapter);
assert.equal(first.ok, true);
assert.equal(first.fromVersion, 2);
assert.equal(first.toVersion, 3);
assert.equal(first.counts.sessions, 2);
assert.equal(first.counts.records, 1);
assert.equal(first.counts.assessments, 1);
assert.equal(first.snapshotStored, true);
assert.equal(adapter.meta.has('pre_v3_snapshot'), true);
assert.equal(adapter.readRaw(SCHEMA_VERSION_KEY), '3');

const second = await runSchemaV3Migration(adapter);
assert.equal(second.alreadyMigrated, true);
assert.equal(adapter.stores.get('sessions').length, 2, 'rodar 2x não duplica');
assert.equal(adapter.stores.get('records').length, 1);
assert.equal(adapter.stores.get('assessments').length, 1);

// ---------- Falha no 3º put: versão antiga, contagens iguais, snapshot presente ----------
const failing = seed({ storage: { [SCHEMA_VERSION_KEY]: '2' }, failAtPut: 3 });
const beforeSessions = (await failing.idbGetAll('sessions')).length;
const failed = await runSchemaV3Migration(failing);
assert.equal(failed.ok, false);
assert.equal(failed.rollbackPerformed, true);
assert.equal(failing.readRaw(SCHEMA_VERSION_KEY), '2', 'versão antiga mantida');
assert.equal((await failing.idbGetAll('sessions')).length, beforeSessions, 'contagem inalterada');
assert.equal(failing.meta.has('pre_v3_snapshot'), true, 'snapshot sobrevive à falha');

// ---------- Snapshot obrigatório: sem ele, aborta sem escrever versão ----------
const noSnapshot = seed({ storage: { [SCHEMA_VERSION_KEY]: '2' }, failMeta: true });
const aborted = await runSchemaV3Migration(noSnapshot);
assert.equal(aborted.ok, false);
assert.equal(noSnapshot.readRaw(SCHEMA_VERSION_KEY), '2');

// ---------- Import de bundle antigo continua aceito ----------
const base = { history: [], routines: [], weeklyPlan: { days: [] } };
assert.equal(validateBackupBundle({ version: '1.2.0', ...base }).valid, true);
assert.equal(validateBackupBundle({ version: '2.0.0', schemaVersion: 2, ...base }).valid, true);
assert.equal(validateBackupBundle({ version: '4.0.0', schemaVersion: 4, ...base }).valid, false);
assert.equal(
  validateBackupBundle({
    version: '3.0.0',
    schemaVersion: 3,
    ...base,
    bodyMeasurements: [{ id: 'm', date: '2026-12-01', weightKg: 500 }],
  }).valid,
  false,
  'faixa de peso inválida é recusada'
);

console.log('Schema v3: migração, idempotência, rollback, snapshot e import antigo verificados.');