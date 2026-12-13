import test from 'node:test';
import assert from 'node:assert/strict';
import {
  currentPeriod, isValidPeriod, positiveAmount, remainingBalance,
  invoiceStatus, makeInvoiceId, reportTotals, validateWorkspaceBackup
} from '../domain.js';

test('billing period uses the local calendar month and pads month', () => {
  assert.equal(currentPeriod(new Date(2026, 0, 2)), '2026-01');
  assert.equal(currentPeriod(new Date(2026, 11, 2)), '2026-12');
});

test('billing period validation rejects malformed and impossible months', () => {
  for (const value of ['2026-00', '2026-13', '26-01', '2026-1', '', null]) {
    assert.equal(isValidPeriod(value), false);
  }
  assert.equal(isValidPeriod('2026-12'), true);
});

test('amount validation rejects zero, negatives and non-finite values', () => {
  assert.equal(positiveAmount('12.50'), 12.5);
  for (const value of [0, -1, 'NaN', Infinity, '']) assert.equal(positiveAmount(value), null);
});

test('remaining balance never becomes negative', () => {
  assert.equal(remainingBalance(1000, 250), 750);
  assert.equal(remainingBalance(1000, 1200), 0);
});

test('invoice status is consistent with payment allocation', () => {
  assert.equal(invoiceStatus(0, 100), 'unpaid');
  assert.equal(invoiceStatus(25, 100), 'partial');
  assert.equal(invoiceStatus(100, 100), 'paid');
});

test('invoice identifiers are deterministic and period-bound', () => {
  assert.equal(makeInvoiceId('cust-101', '2026-12'), 'cust-101_2026-12');
  assert.throws(() => makeInvoiceId('cust-101', '2026-13'), TypeError);
});

test('report totals aggregate billed, collected and expenses separately', () => {
  assert.deepEqual(reportTotals([
    { bill: 100, paid: 50, expense: 10 },
    { bill: 200, paid: 200, expense: 20 }
  ]), { billed: 300, collected: 250, expenses: 30 });
});
test('workspace backup validator accepts complete version 1 export', () => {
  const collections = Object.fromEntries(
    ['customers', 'plans', 'invoices', 'payments', 'expenses', 'members'].map(name => [name, []])
  );
  const result = validateWorkspaceBackup({
    format: 'inab-bd-workspace-backup', version: 1,
    workspace: { id: 'tenant-1' }, collections
  });
  assert.deepEqual(result.customers, []);
  assert.deepEqual(result.auditLogs, []);
});

test('workspace backup validator rejects unsafe document IDs', () => {
  const collections = Object.fromEntries(
    ['customers', 'plans', 'invoices', 'payments', 'expenses', 'members'].map(name => [name, []])
  );
  collections.customers = [{ id: 'x\" onclick=\"alert(1)' }];
  assert.throws(() => validateWorkspaceBackup({
    format: 'inab-bd-workspace-backup', version: 1,
    workspace: { id: 'tenant-1' }, collections
  }), TypeError);
});

test('workspace backup validator rejects unsupported format and duplicate IDs', () => {
  assert.throws(() => validateWorkspaceBackup({ format: 'other', version: 1 }), TypeError);
  const collections = Object.fromEntries(
    ['customers', 'plans', 'invoices', 'payments', 'expenses', 'members'].map(name => [name, []])
  );
  collections.customers = [{ id: 'c1' }, { id: 'c1' }];
  assert.throws(() => validateWorkspaceBackup({
    format: 'inab-bd-workspace-backup', version: 1,
    workspace: { id: 'tenant-1' }, collections
  }), TypeError);
});
