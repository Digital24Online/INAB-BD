'use strict';

const IMMUTABLE_RESTORE_COLLECTIONS = new Set(['invoices', 'payments', 'auditLogs']);

function shouldWriteRestoreRecord(collectionName, alreadyExists) {
  return !alreadyExists || !IMMUTABLE_RESTORE_COLLECTIONS.has(collectionName);
}

module.exports = { shouldWriteRestoreRecord };
