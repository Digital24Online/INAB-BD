const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue, FieldPath } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const { isImmutableRestoreCollection, shouldImportRestoreCollection, shouldWriteRestoreRecord } = require('./restore-policy.cjs');

initializeApp();
const db = getFirestore();
const allowedCollections = new Set(['customers', 'plans', 'invoices', 'payments', 'expenses', 'auditLogs', 'settings']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CLOUD_BACKUP_BYTES = 100 * 1024 * 1024;
const MAX_DOCUMENTS = 20000;

function decodeValue(value) {
  if (Array.isArray(value)) return value.map(decodeValue);
  if (!value || typeof value !== 'object') return value;
  const seconds = Number.isInteger(value.seconds) ? value.seconds : value._seconds;
  const nanos = Number.isInteger(value.nanoseconds) ? value.nanoseconds : value._nanoseconds;
  if (Number.isInteger(seconds) && Number.isInteger(nanos) &&
      Object.keys(value).every(key => ['seconds', 'nanoseconds', '_seconds', '_nanoseconds', 'type'].includes(key))) {
    return new Timestamp(seconds, nanos);
  }
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, decodeValue(child)]));
}

function validateBackup(payload, tenantId, { trustedCloudBackup = false } = {}) {
  if (!payload || payload.format !== 'inab-bd-workspace-backup' || payload.version !== 1 ||
      payload.workspace?.id !== tenantId || !payload.collections || typeof payload.collections !== 'object') {
    throw new HttpsError('invalid-argument', 'Backup format বা workspace ID সঠিক নয়।');
  }
  let count = 0;
  const prepared = [];
  for (const name of allowedCollections) {
    const records = payload.collections[name] ?? [];
    if (!Array.isArray(records)) throw new HttpsError('invalid-argument', 'Backup collection সঠিক নয়: ' + name);
    if (!shouldImportRestoreCollection(name, trustedCloudBackup)) continue;
    const seen = new Set();
    for (const record of records) {
      if (!record || typeof record.id !== 'string' || !record.id || record.id.includes('/')) {
        throw new HttpsError('invalid-argument', 'Backup-এ অবৈধ record আছে: ' + name);
      }
      if (seen.has(record.id)) throw new HttpsError('invalid-argument', 'একই collection-এ duplicate document ID আছে।');
      seen.add(record.id);
      const recordData = record.data && typeof record.data === 'object' && !Array.isArray(record.data)
        ? record.data
        : Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'id'));
      if (!recordData || typeof recordData !== 'object' || Array.isArray(recordData)) {
        throw new HttpsError('invalid-argument', 'Backup record data সঠিক নয়: ' + name);
      }
      prepared.push({ name, id: record.id, data: decodeValue(recordData) });
      count++;
      if (count > MAX_DOCUMENTS) throw new HttpsError('resource-exhausted', 'একবারে সর্বোচ্চ ২০,০০০টি record restore করা যাবে।');
    }
  }
  return prepared;
}

async function requireWorkspaceOwner(uid, tenantId) {
  const tenantRef = db.doc(`tenants/${tenantId}`);
  const [tenantSnap, memberSnap] = await Promise.all([
    tenantRef.get(),
    tenantRef.collection('members').doc(uid).get()
  ]);
  if (!tenantSnap.exists || tenantSnap.data().ownerId !== uid ||
      !memberSnap.exists || memberSnap.data().role !== 'owner') {
    throw new HttpsError('permission-denied', 'শুধু workspace Owner এই কাজ করতে পারবেন।');
  }
  return tenantRef;
}

async function applyBackupRecords(tenantRef, tenantId, records, uid, email) {
  let written = 0;
  for (let offset = 0; offset < records.length; offset += 400) {
    const chunk = records.slice(offset, offset + 400);
    const refs = chunk.map(item => tenantRef.collection(item.name).doc(item.id));
    const chunkWrites = await db.runTransaction(async transaction => {
      const existing = await transaction.getAll(...refs);
      let writes = 0;
      for (let index = 0; index < chunk.length; index++) {
        const item = chunk[index];
        if (!shouldWriteRestoreRecord(item.name, existing[index].exists)) continue;
        if (isImmutableRestoreCollection(item.name)) {
          transaction.create(refs[index], item.data);
        } else {
          transaction.set(refs[index], item.data, { merge: true });
        }
        writes++;
      }
      return writes;
    });
    written += chunkWrites;
  }
  await tenantRef.collection('auditLogs').add({
    actorId: uid,
    actorEmail: email || '',
    action: 'workspace.restore',
    targetType: 'workspace',
    targetId: tenantId,
    summary: `Backup restore: ${written} business records`,
    createdAt: FieldValue.serverTimestamp()
  });
  return written;
}

exports.restoreWorkspaceBackup = onCall({ region: 'asia-south1', timeoutSeconds: 540, memory: '1GiB', enforceAppCheck: true }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'লগইন করুন।');
  const { tenantId, storagePath } = request.data || {};
  if (typeof tenantId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(tenantId) || typeof storagePath !== 'string' ||
      !storagePath.startsWith(`restore-requests/${request.auth.uid}/${tenantId}/`) ||
      !storagePath.endsWith('.json') || storagePath.includes('..')) {
    throw new HttpsError('invalid-argument', 'Restore request সঠিক নয়।');
  }
  const tenantRef = await requireWorkspaceOwner(request.auth.uid, tenantId);
  const bucket = getStorage().bucket();
  const file = bucket.file(storagePath);
  const [metadata] = await file.getMetadata().catch(() => [null]);
  if (!metadata || Number(metadata.size) > MAX_FILE_BYTES ||
      metadata.contentType !== 'application/json' ||
      metadata.metadata?.uid !== request.auth.uid ||
      metadata.metadata?.tenantId !== tenantId) {
    throw new HttpsError('permission-denied', 'Restore ফাইলের অনুমতি বা আকার সঠিক নয়।');
  }
  const [bytes] = await file.download();
  let payload;
  try { payload = JSON.parse(bytes.toString('utf8')); }
  catch { throw new HttpsError('invalid-argument', 'JSON backup পড়া যায়নি।'); }
  const records = validateBackup(payload, tenantId);
  const written = await applyBackupRecords(tenantRef, tenantId, records, request.auth.uid, request.auth.token.email || '');
  await file.delete({ ignoreNotFound: true });
  return { restored: written, skippedCollections: ['invoices', 'payments', 'auditLogs', 'members', 'private invitations'] };
});

exports.reassignCustomer = onCall({ region: 'asia-south1', timeoutSeconds: 540, memory: '512MiB', enforceAppCheck: true }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'লগইন করুন।');
  const { tenantId, customerId, assignedStaffId = '', assignedStaffName = '' } = request.data || {};
  if (typeof tenantId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(tenantId) || typeof customerId !== 'string' || !/^[A-Za-z0-9_-]{1,150}$/.test(customerId) ||
      typeof assignedStaffId !== 'string' || typeof assignedStaffName !== 'string' ||
      assignedStaffName.length > 120) {
    throw new HttpsError('invalid-argument', 'Customer assignment তথ্য সঠিক নয়।');
  }
  const tenantRef = db.doc(`tenants/${tenantId}`);
  const [tenantSnap, ownerSnap] = await Promise.all([
    tenantRef.get(),
    tenantRef.collection('members').doc(request.auth.uid).get()
  ]);
  if (!tenantSnap.exists || tenantSnap.data().ownerId !== request.auth.uid ||
      !ownerSnap.exists || ownerSnap.data().role !== 'owner') {
    throw new HttpsError('permission-denied', 'শুধু workspace Owner স্টাফ পরিবর্তন করতে পারবেন।');
  }
  if (assignedStaffId) {
    const target = await tenantRef.collection('members').doc(assignedStaffId).get();
    if (!target.exists || target.data().role !== 'staff') {
      throw new HttpsError('failed-precondition', 'নির্বাচিত Staff এই workspace-এর সক্রিয় সদস্য নয়।');
    }
  }
  const customerRef = tenantRef.collection('customers').doc(customerId);
  const customerSnap = await customerRef.get();
  if (!customerSnap.exists) throw new HttpsError('not-found', 'গ্রাহক পাওয়া যায়নি।');
  const oldStaffId = customerSnap.data().assignedStaffId || '';
  const oldStaffName = customerSnap.data().assignedStaffName || '';
  const customerNeedsUpdate = oldStaffId !== assignedStaffId ||
    oldStaffName !== (assignedStaffId ? assignedStaffName : '');
  const invoiceSnap = await tenantRef.collection('invoices').where('customerId', '==', customerId).get();
  const openInvoices = invoiceSnap.docs.filter(item =>
    item.data().status !== 'paid' && (item.data().assignedStaffId || '') !== assignedStaffId
  );
  if (!customerNeedsUpdate && openInvoices.length === 0) {
    return { reassignedInvoices: 0, unchanged: true };
  }
  let updated = 0;
  const chunks = [];
  for (let i = 0; i < openInvoices.length; i += 399) chunks.push(openInvoices.slice(i, i + 399));
  if (!chunks.length) chunks.push([]);
  for (let index = 0; index < chunks.length; index++) {
    const batch = db.batch();
    if (index === 0 && customerNeedsUpdate) batch.update(customerRef, {
      assignedStaffId,
      assignedStaffName: assignedStaffId ? assignedStaffName : '',
      updatedAt: FieldValue.serverTimestamp()
    });
    for (const invoice of chunks[index]) {
      batch.update(invoice.ref, {
        assignedStaffId,
        updatedAt: FieldValue.serverTimestamp()
      });
      updated++;
    }
    await batch.commit();
  }
  await tenantRef.collection('auditLogs').add({
    actorId: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    action: 'customer.reassign',
    targetType: 'customer',
    targetId: customerId,
    summary: `Assigned Staff changed; ${updated} open invoices updated`,
    createdAt: FieldValue.serverTimestamp()
  });
  return { reassignedInvoices: updated, previousStaffId: oldStaffId, assignedStaffId };
});

exports.listWorkspaceBackups = onCall({ region: 'asia-south1', enforceAppCheck: true }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'লগইন করুন।');
  const { tenantId } = request.data || {};
  if (typeof tenantId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(tenantId)) throw new HttpsError('invalid-argument', 'Workspace ID সঠিক নয়।');
  await requireWorkspaceOwner(request.auth.uid, tenantId);
  const [files] = await getStorage().bucket().getFiles({
    prefix: `inab-bd-backups/${tenantId}/`,
    maxResults: 50
  });
  const backups = files.map(file => {
    const match = file.name.match(/^inab-bd-backups\/[^/]+\/(\d{4}-\d{2}-\d{2})\.json$/);
    return match ? { date: match[1], name: file.name } : null;
  }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
  return { backups };
});

exports.restoreScheduledWorkspaceBackup = onCall({
  region: 'asia-south1',
  timeoutSeconds: 540,
  memory: '1GiB',
  enforceAppCheck: true
}, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'লগইন করুন।');
  const { tenantId, date } = request.data || {};
  if (typeof tenantId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(tenantId) ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new HttpsError('invalid-argument', 'Cloud Backup নির্বাচন সঠিক নয়।');
  }
  const tenantRef = await requireWorkspaceOwner(request.auth.uid, tenantId);
  const file = getStorage().bucket().file(`inab-bd-backups/${tenantId}/${date}.json`);
  const [metadata] = await file.getMetadata().catch(() => [null]);
  if (!metadata || metadata.contentType !== 'application/json' || Number(metadata.size) > MAX_CLOUD_BACKUP_BYTES ||
      metadata.metadata?.tenantId !== tenantId || metadata.metadata?.backupDate !== date) {
    throw new HttpsError('not-found', 'এই তারিখের Cloud Backup পাওয়া যায়নি।');
  }
  const [bytes] = await file.download();
  let payload;
  try { payload = JSON.parse(bytes.toString('utf8')); }
  catch { throw new HttpsError('invalid-argument', 'Cloud Backup JSON পড়া যায়নি।'); }
  const records = validateBackup(payload, tenantId, { trustedCloudBackup: true });
  const written = await applyBackupRecords(tenantRef, tenantId, records, request.auth.uid, request.auth.token.email || '');
  return { restored: written, date, skippedCollections: ['members', 'private invitations'] };
});

function encodeValue(value) {
  if (value instanceof Timestamp) return { seconds: value.seconds, nanoseconds: value.nanoseconds };
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, encodeValue(child)]));
  return value;
}

exports.dailyWorkspaceBackup = onSchedule({
  schedule: 'every day 02:00',
  timeZone: 'Asia/Dhaka',
  region: 'asia-south1',
  timeoutSeconds: 540,
  memory: '1GiB'
}, async () => {
  const tenants = await db.collection('tenants').get();
  const bucket = getStorage().bucket();
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  for (const tenantDoc of tenants.docs) {
    try {
      const collections = {};
      const subcollections = await tenantDoc.ref.listCollections();
      for (const collectionRef of subcollections) {
        if (collectionRef.id === 'private') continue;
        const records = [];
        let cursor = null;
        while (true) {
          let query = collectionRef.orderBy(FieldPath.documentId()).limit(500);
          if (cursor) query = query.startAfter(cursor);
          const page = await query.get();
          records.push(...page.docs.map(docSnap => ({ id: docSnap.id, data: encodeValue(docSnap.data()) })));
          if (page.size < 500) break;
          cursor = page.docs[page.docs.length - 1];
        }
        collections[collectionRef.id] = records;
      }
      const restorableCount = [...allowedCollections].reduce(
        (total, name) => total + (collections[name]?.length || 0), 0
      );
      if (restorableCount > MAX_DOCUMENTS) {
        throw new Error(`Workspace backup exceeds the ${MAX_DOCUMENTS}-record restore limit.`);
      }
      const backup = {
        format: 'inab-bd-workspace-backup',
        version: 1,
        workspace: { id: tenantDoc.id, name: tenantDoc.data().name || '' },
        exportedAt: now.toISOString(),
        collections
      };
      const serializedBackup = JSON.stringify(backup);
      if (Buffer.byteLength(serializedBackup, 'utf8') > MAX_CLOUD_BACKUP_BYTES) {
        throw new Error('Workspace backup exceeds the 100 MB Cloud Restore limit.');
      }
      const destination = bucket.file(`inab-bd-backups/${tenantDoc.id}/${date}.json`);
      await destination.save(serializedBackup, {
        resumable: false,
        metadata: { contentType: 'application/json', metadata: { tenantId: tenantDoc.id, backupDate: date } }
      });
      logger.info('Workspace backup completed', { tenantId: tenantDoc.id, collections: Object.keys(collections).length });
      const [oldFiles] = await bucket.getFiles({ prefix: `inab-bd-backups/${tenantDoc.id}/` });
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      await Promise.all(oldFiles.filter(item => item.name !== destination.name).map(async item => {
        try {
          const [meta] = await item.getMetadata();
          if (Date.parse(meta.timeCreated || '') < cutoff) await item.delete();
        } catch (error) {
          logger.warn('Backup retention cleanup failed', { file: item.name, error: String(error) });
        }
      }));
    } catch (error) {
      logger.error('Workspace backup failed', { tenantId: tenantDoc.id, error: String(error) });
    }
  }
  try {
    const [stagedFiles] = await bucket.getFiles({ prefix: 'restore-requests/', maxResults: 1000 });
    const staleBefore = Date.now() - 24 * 60 * 60 * 1000;
    await Promise.all(stagedFiles.map(async file => {
      try {
        const [meta] = await file.getMetadata();
        if (Date.parse(meta.timeCreated || '') < staleBefore) await file.delete();
      } catch (error) {
        logger.warn('Stale restore upload cleanup failed', { file: file.name, error: String(error) });
      }
    }));
  } catch (error) {
    logger.warn('Restore upload cleanup could not run', { error: String(error) });
  }
});
