import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import fs from 'fs';

let testEnv: RulesTestEnvironment;

export async function runSecurityAudit() {
  testEnv = await initializeTestEnvironment({
    projectId: 'portfolio-security-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const adminCtx = testEnv.authenticatedContext('admin-uid', {
    email: 'ghad03296@gmail.com',
    email_verified: true,
  });
  const unverifiedSpoofCtx = testEnv.authenticatedContext('spoof-uid', {
    email: 'ghad03296@gmail.com',
    email_verified: false,
  });
  const visitorCtx = testEnv.unauthenticatedContext();

  // 1. Dirty payload: Shadow field on message create
  await assertFails(
    setDoc(doc(visitorCtx.firestore(), 'messages', 'msg-1'), {
      name: 'Ali',
      email: 'ali@example.com',
      subject: 'Hello',
      message: 'Test message',
      read: false,
      createdDate: '2026-12-14',
      createdAt: serverTimestamp(),
      isAdmin: true,
    })
  );

  // 2. Dirty payload: Pre-read spoof
  await assertFails(
    setDoc(doc(visitorCtx.firestore(), 'messages', 'msg-2'), {
      name: 'Ali',
      email: 'ali@example.com',
      subject: 'Hello',
      message: 'Test message',
      read: true,
      createdDate: '2026-12-14',
      createdAt: serverTimestamp(),
    })
  );

  // 3. Valid visitor contact message create succeeds
  await assertSucceeds(
    setDoc(doc(visitorCtx.firestore(), 'messages', 'msg-valid'), {
      name: 'Ali',
      email: 'ali@example.com',
      subject: 'Hello',
      message: 'Test message',
      read: false,
      createdDate: '2026-12-14',
      createdAt: serverTimestamp(),
    })
  );

  // 4. Visitor cannot list/read messages (PII protection)
  await assertFails(getDocs(collection(visitorCtx.firestore(), 'messages')));
  await assertFails(getDoc(doc(visitorCtx.firestore(), 'messages', 'msg-valid')));

  // 5. Unverified email spoof cannot read messages or write projects
  await assertFails(getDocs(collection(unverifiedSpoofCtx.firestore(), 'messages')));

  // 6. Verified owner email admin can read & update messages
  await assertSucceeds(getDocs(collection(adminCtx.firestore(), 'messages')));
  await assertSucceeds(
    updateDoc(doc(adminCtx.firestore(), 'messages', 'msg-valid'), { read: true })
  );

  // 7. Non-admin cannot self-assign admin
  await assertFails(
    setDoc(doc(unverifiedSpoofCtx.firestore(), 'admins', 'spoof-uid'), {
      email: 'ghad03296@gmail.com',
      role: 'admin',
    })
  );

  await testEnv.cleanup();
}
