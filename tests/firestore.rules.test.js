import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertFails, assertSucceeds
} from '@firebase/rules-unit-testing';
import {
  collection, doc, getDoc, setDoc, updateDoc, deleteDoc,
  writeBatch, serverTimestamp
} from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-inab-bd',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') }
  });
});
beforeEach(async () => env.clearFirestore());
after(async () => env.cleanup());

async function seedWorkspace() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'tenants/t1'), {
      name: 'Example ISP', ownerId: 'owner1', currency: 'BDT',
      subscriptionPrice: 750, createdAt: new Date()
    });
    await setDoc(doc(db, 'tenants/t1/members/owner1'), {
      role: 'owner', email: 'owner@example.com', displayName: 'Owner'
    });
    await setDoc(doc(db, 'tenants/t1/members/staff1'), {
      role: 'staff', email: 'staff@example.com', displayName: 'Staff'
    });
    await setDoc(doc(db, 'tenants/t1/members/staff3'), {
      role: 'staff', email: 'staff3@example.com', displayName: 'Staff Three'
    });
    await setDoc(doc(db, 'tenants/t1/customers/c1'), {
      name: 'Customer One', phone: '01700000000', userId: 'pppoe-1',
      address: 'Dhaka', monthlyFee: 1000, status: 'active',
      assignedStaffId: 'staff1', assignedStaffName: 'Staff',
      createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'tenants/t1/customers/c2'), {
      name: 'Unassigned Customer', phone: '01800000000', userId: 'pppoe-2',
      address: 'Dhaka', monthlyFee: 900, status: 'active',
      assignedStaffId: '', assignedStaffName: '',
      createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'tenants/t1/invoices/i1'), {
      number: 'INV-202612-C1', customerId: 'c1', customerName: 'Customer One',
      period: '2026-12', amount: 100, paid: 0, status: 'unpaid', assignedStaffId: 'staff1',
      createdAt: new Date(), updatedAt: new Date()
    });
  });
}

test('unauthenticated users cannot read tenant data', async () => {
  await seedWorkspace();
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'tenants/t1/customers/c1')));
});

test('tenant membership isolates one ISP from another', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('outsider', { email: 'other@example.com' }).firestore();
  await assertFails(getDoc(doc(db, 'tenants/t1/customers/c1')));
});

test('staff can update connection status but cannot alter customer billing data', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  await assertSucceeds(updateDoc(doc(db, 'tenants/t1/customers/c1'), {
    status: 'inactive', updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(db, 'tenants/t1/customers/c1'), {
    monthlyFee: 1, updatedAt: serverTimestamp()
  }));
});

test('staff cannot read or modify customers assigned to another person', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  await assertFails(getDoc(doc(db, 'tenants/t1/customers/c2')));
  await assertFails(updateDoc(doc(db, 'tenants/t1/customers/c2'), {
    status: 'inactive', updatedAt: serverTimestamp()
  }));
});

test('customer staff reassignment is server-only and cannot bypass invoice reconciliation', async () => {
  await seedWorkspace();
  const owner = env.authenticatedContext('owner1', { email: 'owner@example.com' }).firestore();
  await assertFails(updateDoc(doc(owner, 'tenants/t1/customers/c1'), {
    assignedStaffId: 'staff3', assignedStaffName: 'Staff Three',
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(owner, 'tenants/t1/customers/c1'), {
    assignedStaffId: 'unknown-user', assignedStaffName: 'Unknown',
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(doc(owner, 'tenants/t1/customers/c1'), {
    name: 'Updated Customer Name', updatedAt: serverTimestamp()
  }));
});

test('workspace owners cannot alter the fixed subscription price or currency', async () => {
  await seedWorkspace();
  const owner = env.authenticatedContext('owner1', { email: 'owner@example.com' }).firestore();
  await assertFails(updateDoc(doc(owner, 'tenants/t1'), { subscriptionPrice: 1 }));
  await assertFails(updateDoc(doc(owner, 'tenants/t1'), { currency: 'USD' }));
  await assertFails(updateDoc(doc(owner, 'tenants/t1'), { ownerId: 'attacker' }));
  await assertSucceeds(updateDoc(doc(owner, 'tenants/t1'), { name: 'Updated ISP' }));
});

test('new workspace owner, initial invite and user workspace pointer are created atomically', async () => {
  const uid = 'atomic-owner';
  const db = env.authenticatedContext(uid, { email: 'atomic@example.com' }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, 'tenants/atomic-tenant'), {
    name: 'Atomic ISP', ownerId: uid, currency: 'BDT',
    subscriptionPrice: 750, createdAt: serverTimestamp()
  });
  batch.set(doc(db, 'tenants/atomic-tenant/members', uid), {
    role: 'owner', email: 'atomic@example.com',
    displayName: 'Atomic Owner', joinedAt: serverTimestamp()
  });
  batch.set(doc(db, 'tenants/atomic-tenant/private/invite/invites/INITIAL-CODE'), {
    status: 'active', createdBy: uid, createdAt: serverTimestamp()
  });
  batch.set(doc(db, 'users', uid, 'workspaces/atomic-tenant'), {
    name: 'Atomic ISP', role: 'owner', joinedAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(db, 'tenants/atomic-tenant')));
  await assertSucceeds(getDoc(doc(db, 'tenants/atomic-tenant/members', uid)));
  await assertSucceeds(getDoc(doc(db, 'users', uid, 'workspaces/atomic-tenant')));
});

test('workspace creation requires the fixed BDT subscription configuration', async () => {
  const owner = env.authenticatedContext('new-owner', { email: 'new@example.com' }).firestore();
  await assertFails(setDoc(doc(owner, 'tenants/new-invalid'), {
    name: 'Invalid ISP', ownerId: 'new-owner', currency: 'USD',
    subscriptionPrice: 100, createdAt: new Date()
  }));
  await assertSucceeds(setDoc(doc(owner, 'tenants/new-valid'), {
    name: 'Valid ISP', ownerId: 'new-owner', currency: 'BDT',
    subscriptionPrice: 750, createdAt: serverTimestamp()
  }));
});

test('customer history cannot be hard-deleted by workspace owners', async () => {
  await seedWorkspace();
  const owner = env.authenticatedContext('owner1', { email: 'owner@example.com' }).firestore();
  await assertFails(deleteDoc(doc(owner, 'tenants/t1/customers/c1')));
});

test('staff cannot create or change internet packages', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  await assertFails(setDoc(doc(db, 'tenants/t1/plans/p1'), {
    name: 'Starter', speed: '20 Mbps', price: 500
  }));
});

test('staff invitation is claimed once with membership in one atomic batch', async () => {
  await seedWorkspace();
  const owner = env.authenticatedContext('owner1', { email: 'owner@example.com' }).firestore();
  await assertSucceeds(setDoc(doc(owner, 'tenants/t1/private/invite/invites/ONE-TIME'), {
    status: 'active', createdBy: 'owner1', createdAt: serverTimestamp()
  }));
  const staff = env.authenticatedContext('staff2', { email: 'staff2@example.com' }).firestore();
  const batch = writeBatch(staff);
  batch.update(doc(staff, 'tenants/t1/private/invite/invites/ONE-TIME'), {
    status: 'used', claimedBy: 'staff2', claimedAt: serverTimestamp()
  });
  batch.set(doc(staff, 'tenants/t1/members/staff2'), {
    role: 'staff', email: 'staff2@example.com', displayName: 'Staff Two',
    inviteId: 'ONE-TIME', joinedAt: serverTimestamp()
  });
  batch.set(doc(staff, 'users/staff2/workspaces/t1'), {
    role: 'staff', joinedAt: serverTimestamp()
  });
  batch.set(doc(collection(staff, 'tenants/t1/auditLogs')), {
    actorId: 'staff2', actorEmail: 'staff2@example.com', action: 'staff.join',
    targetType: 'members', targetId: 'staff2', summary: 'Staff joined',
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  await assertFails(updateDoc(doc(staff, 'tenants/t1/private/invite/invites/ONE-TIME'), {
    status: 'used', claimedBy: 'staff2', claimedAt: serverTimestamp()
  }));
});

test('invoice payment and collector identity must be written atomically', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, 'tenants/t1/invoices/i1'), {
    paid: 40, status: 'partial', lastPaymentId: 'pay1',
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, 'tenants/t1/payments/pay1'), {
    customerId: 'c1', customerName: 'Customer One', invoiceId: 'i1',
    invoiceNumber: 'INV-202612-C1', period: '2026-12', assignedStaffId: 'staff1', amount: 40,
    method: 'নগদ', note: '', collectedBy: 'staff1',
    collectedByEmail: 'staff@example.com', collectedByName: 'Staff',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  batch.set(doc(collection(db, 'tenants/t1/auditLogs')), {
    actorId: 'staff1', actorEmail: 'staff@example.com', action: 'payment.create',
    targetType: 'payment', targetId: 'pay1', summary: 'Customer One / ৳40',
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
});

test('payment replay, forged collector and payment deletion are rejected', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, 'tenants/t1/invoices/i1'), {
    paid: 40, status: 'partial', lastPaymentId: 'pay1',
    updatedAt: serverTimestamp()
  });
  batch.set(doc(db, 'tenants/t1/payments/pay1'), {
    customerId: 'c1', customerName: 'Customer One', invoiceId: 'i1',
    invoiceNumber: 'INV-202612-C1', period: '2026-12', assignedStaffId: 'staff1', amount: 40,
    method: 'নগদ', note: '', collectedBy: 'staff1',
    collectedByEmail: 'staff@example.com', collectedByName: 'Staff',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  batch.set(doc(collection(db, 'tenants/t1/auditLogs')), {
    actorId: 'staff1', actorEmail: 'staff@example.com', action: 'payment.create',
    targetType: 'payment', targetId: 'pay1', summary: 'Payment',
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  const replay = writeBatch(db);
  replay.update(doc(db, 'tenants/t1/invoices/i1'), {
    paid: 80, status: 'partial', lastPaymentId: 'pay1',
    updatedAt: serverTimestamp()
  });
  replay.set(doc(db, 'tenants/t1/payments/pay2'), {
    customerId: 'c1', customerName: 'Customer One', invoiceId: 'i1',
    invoiceNumber: 'INV-202612-C1', period: '2026-12', amount: 40,
    method: 'নগদ', note: '', collectedBy: 'staff1',
    collectedByEmail: 'staff@example.com', collectedByName: 'Staff',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  await assertFails(replay.commit());
  await assertFails(deleteDoc(doc(db, 'tenants/t1/payments/pay1')));
  await assertFails(updateDoc(doc(db, 'tenants/t1/payments/pay1'), { amount: 1 }));
});

test('staff cannot forge another collector identity', async () => {
  await seedWorkspace();
  const db = env.authenticatedContext('staff1', { email: 'staff@example.com' }).firestore();
  await assertFails(setDoc(doc(db, 'tenants/t1/payments/forged'), {
    customerId: 'c1', customerName: 'Customer One', invoiceId: '',
    invoiceNumber: '', period: '2026-12', assignedStaffId: 'staff1', amount: 10,
    method: 'নগদ', note: '', collectedBy: 'owner1',
    collectedByEmail: 'owner@example.com', collectedByName: 'Owner',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  }));
});
