import test from 'node:test';
import assert from 'node:assert/strict';
import restorePolicy from '../functions/restore-policy.cjs';

const { isImmutableRestoreCollection, shouldWriteRestoreRecord } = restorePolicy;

test('restore adds missing immutable financial and audit records', () => {
  for (const collection of ['invoices', 'payments', 'auditLogs']) {
    assert.equal(shouldWriteRestoreRecord(collection, false), true);
  }
});

test('restore never overwrites existing invoices, payments or audit history', () => {
  for (const collection of ['invoices', 'payments', 'auditLogs']) {
    assert.equal(shouldWriteRestoreRecord(collection, true), false);
  }
});

test('restore may merge existing editable workspace records', () => {
  for (const collection of ['customers', 'plans', 'expenses', 'settings']) {
    assert.equal(shouldWriteRestoreRecord(collection, true), true);
    assert.equal(shouldWriteRestoreRecord(collection, false), true);
  }
});

test('financial and audit collections are explicitly immutable during restore', () => {
  for (const collection of ['invoices', 'payments', 'auditLogs']) assert.equal(isImmutableRestoreCollection(collection), true);
  for (const collection of ['customers', 'plans', 'expenses', 'settings']) assert.equal(isImmutableRestoreCollection(collection), false);
});
