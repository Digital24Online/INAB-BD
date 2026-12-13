export function currentPeriod(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function isValidPeriod(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function positiveAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function remainingBalance(amount, paid = 0) {
  const total = Number(amount);
  const received = Number(paid);
  if (!Number.isFinite(total) || !Number.isFinite(received)) return 0;
  return Math.max(0, total - received);
}

export function invoiceStatus(paid, amount) {
  const received = Number(paid);
  const total = Number(amount);
  if (!Number.isFinite(received) || !Number.isFinite(total) || received <= 0) return 'unpaid';
  if (received >= total) return 'paid';
  return 'partial';
}

export function makeInvoiceId(customerId, period) {
  if (!customerId || !isValidPeriod(period)) throw new TypeError('Invalid customer or billing period');
  return `${customerId}_${period}`;
}

export function reportTotals(rows) {
  return rows.reduce((totals, row) => ({
    billed: totals.billed + Number(row.bill || 0),
    collected: totals.collected + Number(row.paid || 0),
    expenses: totals.expenses + Number(row.expense || 0)
  }), { billed: 0, collected: 0, expenses: 0 });
}
export function validateWorkspaceBackup(payload) {
  if (!payload || payload.format !== 'inab-bd-workspace-backup' || payload.version !== 1) {
    throw new TypeError('Unsupported INAB BD backup format');
  }
  if (!payload.workspace || typeof payload.workspace.id !== 'string' || !payload.collections) {
    throw new TypeError('Backup workspace metadata is missing');
  }
  const names = ['customers', 'plans', 'invoices', 'payments', 'expenses', 'members'];
  const result = {};
  for (const name of names) {
    const rows = payload.collections[name];
    if (!Array.isArray(rows)) throw new TypeError(`Backup collection is missing: ${name}`);
    const seen = new Set();
    for (const row of rows) {
      if (!row || typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,150}$/.test(row.id)) {
        throw new TypeError(`Invalid document ID in ${name}`);
      }
      if (seen.has(row.id)) throw new TypeError(`Duplicate document ID in ${name}`);
      seen.add(row.id);
    }
    result[name] = rows;
  }
  result.auditLogs = Array.isArray(payload.collections.auditLogs) ? payload.collections.auditLogs : [];
  return result;
}
