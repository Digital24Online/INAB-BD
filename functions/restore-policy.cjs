'use strict';

const IMMUTABLE_RESTORE_COLLECTIONS = new Set(['invoices', 'payments', 'auditLogs']);

function isImmutableRestoreCollection(collectionName) {
  return IMMUTABLE_RESTORE_COLLECTIONS.has(collectionName);
}

function shouldImportRestoreCollection(collectionName, trustedCloudBackup = false) {
  return trustedCloudBackup || !isImmutableRestoreCollection(collectionName);
}

function shouldWriteRestoreRecord(collectionName, alreadyExists) {
  return !alreadyExists || !isImmutableRestoreCollection(collectionName);
}

module.exports = { isImmutableRestoreCollection, shouldImportRestoreCollection, shouldWriteRestoreRecord };
