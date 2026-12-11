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