import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';
import { doc, setDoc } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-inab-bd',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') }
  });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'tenants/t1'), { ownerId: 'owner1', name: 'Example ISP' });
    await setDoc(doc(db, 'tenants/t1/members/owner1'), { role: 'owner', email: 'owner@example.com' });
    await setDoc(doc(db, 'tenants/t1/members/staff1'), { role: 'staff', email: 'staff@example.com' });
  });
});
after(async () => env.cleanup());

test('only workspace owners can upload a bounded JSON restore request to their own path', async () => {
  const ownerStorage = env.authenticatedContext('owner1').storage();
  const ownerFile = ref(ownerStorage, 'restore-requests/owner1/t1/backup.json');
  await assertSucceeds(uploadBytes(ownerFile, new Uint8Array([123, 125]), {
    contentType: 'application/json',
    customMetadata: { uid: 'owner1', tenantId: 't1' }
  }));

  const staffStorage = env.authenticatedContext('staff1').storage();
  await assertFails(uploadBytes(
    ref(staffStorage, 'restore-requests/staff1/t1/backup.json'),
    new Uint8Array([123, 125]),
    { contentType: 'application/json' }
  ));
  await assertFails(uploadBytes(
    ref(ownerStorage, 'restore-requests/staff1/t1/forged.json'),
    new Uint8Array([123, 125]),
    { contentType: 'application/json' }
  ));
  await assertFails(uploadBytes(
    ref(ownerStorage, 'restore-requests/owner1/other-tenant/forged.json'),
    new Uint8Array([123, 125]),
    { contentType: 'application/json' }
  ));
});

test('restore uploads cannot be read or deleted by clients after upload', async () => {
  const storage = env.authenticatedContext('owner1').storage();
  const file = ref(storage, 'restore-requests/owner1/t1/backup-private.json');
  await assertSucceeds(uploadBytes(file, new Uint8Array([123, 125]), {
    contentType: 'application/json',
    customMetadata: { uid: 'owner1', tenantId: 't1' }
  }));
  await assertFails(getBytes(file));
  await assertFails(deleteObject(file));
});

test('restore uploads reject non-JSON content and files at or above 10 MB', async () => {
  const storage = env.authenticatedContext('owner1').storage();
  await assertFails(uploadBytes(
    ref(storage, 'restore-requests/owner1/t1/not-json.txt'),
    new Uint8Array([1, 2, 3]),
    { contentType: 'text/plain' }
  ));
  await assertFails(uploadBytes(
    ref(storage, 'restore-requests/owner1/t1/oversized.json'),
    new Uint8Array(10 * 1024 * 1024),
    { contentType: 'application/json' }
  ));
});
