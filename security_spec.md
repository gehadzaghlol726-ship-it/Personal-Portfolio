# Firestore Security Specification

## 1. Data Invariants
1. **Public Portfolio Content (`portfolio`, `projects`, `skills`, `certifications`, `posts`)**: Anyone may read public portfolio documents (`get`/`list`), while `create`, `update`, and `delete` operations are strictly restricted to verified administrators (`isAdmin()`).
2. **Private Contact Messages (`messages`)**: Contains visitor PII (`name`, `email`, `subject`, `message`). Public visitors may only `create` messages with `read == false`, server timestamp `createdAt == request.time`, bounded field lengths, and valid email format. Reading (`get`/`list`), updating (`read` flag only), and deleting messages are strictly restricted to `isAdmin()`.
3. **Administrator RBAC (`admins`)**: Users can only read their own `/admins/{uid}` marker (`request.auth.uid == uid`), and client writes are blocked (`if false`). Admin status requires either a verified `/admins/{uid}` document or a verified Google token (`request.auth.token.email_verified == true`) matching the owner emails (`ghad03296@gmail.com` or `gehadzaghlol726@gmail.com`).
4. **Strict Payload & Path Hardening**: Every document ID must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Every write validates exact required and allowed keys (`hasAll` + `hasOnly`), types, and bounded string/array sizes.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Shadow Field on Message Create**: `{ name: "Ali", email: "ali@test.com", subject: "Hi", message: "Hello", read: false, createdDate: "2026-12-14", createdAt: request.time, isAdmin: true }`
2. **Pre-Read Spoof on Message Create**: `{ name: "Ali", email: "ali@test.com", subject: "Hi", message: "Hello", read: true, createdDate: "2026-12-14", createdAt: request.time }`
3. **Client-Forged Timestamp on Message Create**: `{ name: "Ali", email: "ali@test.com", subject: "Hi", message: "Hello", read: false, createdDate: "2026-12-14", createdAt: "2020-01-01T00:00:00Z" }`
4. **Invalid Email on Message Create**: `{ name: "Ali", email: "not-an-email", subject: "Hi", message: "Hello", read: false, createdDate: "2026-12-14", createdAt: request.time }`
5. **1MB Resource Exhaustion String in Message**: `{ name: "Ali", email: "ali@test.com", subject: "Hi", message: "<5000+ chars>", read: false, createdDate: "2026-12-14", createdAt: request.time }`
6. **Unauthorized Visitor Read on Messages (`list`/`get`)**: Unauthenticated or non-admin user attempting `getDocs(collection(db, 'messages'))`.
7. **Email Spoofing Attack (Unverified Email)**: Authenticated user with `email: "ghad03296@gmail.com"` and `email_verified: false` attempting admin write or message read.
8. **ID Poisoning on Project Create**: Admin attempting to write `/projects/invalid$id..with.dots` or 200-char document ID.
9. **Unauthorized Project Creation by Non-Admin**: Signed-in non-admin user creating a document in `/projects/{id}`.
10. **Shadow Field on Project Update**: Admin updating `/projects/{id}` with extra unpermitted key `arbitraryFlag: true`.
11. **Self-Assigned Admin Escalation**: Signed-in non-admin attempting `setDoc(doc(db, 'admins', uid), { email: 'attacker@evil.com', role: 'admin' })`.
12. **Array Overflow on Project Stack**: Payload with `stack` array containing 25 tags (exceeding `<= 15` bound).

## 3. Test Runner Reference (`firestore.rules.test.ts`)
See `/firestore.rules.test.ts`.
