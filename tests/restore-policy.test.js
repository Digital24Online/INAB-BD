import test from 'node:test';
import assert from 'node:assert/strict';
import restorePolicy from '../functions/restore-policy.cjs';

const { isImmutableRestoreCollection, isSafeRestoreDocumentId, shouldImportRestoreCollection, shouldWriteRestoreRecord } = restorePolicy;

test('untrusted uploaded JSON cannot import invoice, payment or audit history', () => {
  for (const collection of ['invoices', 'payments', 'auditLogs']) {
    assert.equal(shouldImportRestoreCollection(collection), false);
    assert.equal(shouldImportRestoreCollection(collection, false), false);
    assert.equal(shouldImportRestoreCollection(collection, true), true);
  }
});

test('untrusted uploaded JSON can restore editable workspace collections', () => {
  for (const collection of ['customers', 'plans', 'expenses', 'settings']) {
    assert.equal(shouldImportRestoreCollection(collection), true);
  }
});

test('trusted server-generated Cloud Backup can restore missing immutable financial and audit records', () => {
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


test('restore document IDs reject markup, path separators and oversized values', () => {
  for (const value of ['<img src=x>', 'x/y', 'a" onclick="x', '', 'x'.repeat(151), null, 42]) {
    assert.equal(isSafeRestoreDocumentId(value), false);
  }
  for (const value of ['customer_2026-12', 'AbC123_-', 'a'.repeat(150)]) {
    assert.equal(isSafeRestoreDocumentId(value), true);
  }
});
