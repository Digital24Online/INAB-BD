'use strict';

const IMMUTABLE_RESTORE_COLLECTIONS = new Set(['invoices', 'payments', 'auditLogs']);

function isImmutableRestoreCollection(collectionName) {
  return IMMUTABLE_RESTORE_COLLECTIONS.has(collectionName);
}

function isSafeRestoreDocumentId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(value);
}

function shouldImportRestoreCollection(collectionName, trustedCloudBackup = false) {
  return trustedCloudBackup || !isImmutableRestoreCollection(collectionName);
}

function shouldWriteRestoreRecord(collectionName, alreadyExists) {
  return !alreadyExists || !isImmutableRestoreCollection(collectionName);
}

module.exports = { isImmutableRestoreCollection, isSafeRestoreDocumentId, shouldImportRestoreCollection, shouldWriteRestoreRecord };
