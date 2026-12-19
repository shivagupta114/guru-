# Guru Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every `UserProfile`, `TutoringSession`, `SessionStep`, and `WeakSpotReport` belongs strictly to one verified authenticated user (`request.auth.uid` with `email_verified == true`).
2. **Master Gate on Subcollections**: A `SessionStep` at `/sessions/{sessionId}/steps/{stepId}` cannot exist or be accessed unless its parent `/sessions/{sessionId}` exists and `parent.ownerId == request.auth.uid`.
3. **Terminal State Locking**: Once a `TutoringSession` reaches `status == "completed"`, it cannot be modified back to `"active"` or have its step/mistake counters altered, and new steps cannot be appended to a completed session.
4. **Temporal & Identity Integrity**: `createdAt` and `updatedAt` must equal `request.time`. `ownerId` and `createdAt` are immutable after creation.
5. **Bounded Payloads**: All strings and arrays have explicit upper bounds to prevent storage exhaustion.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Request without `request.auth`.
2. **Unverified email write**: Authenticated user with `email_verified: false`.
3. **Identity spoofing on session create**: `ownerId` set to another user's UID.
4. **Shadow field injection**: Session create containing extra undocumented field `isAdmin: true`.
5. **Path variable poisoning**: Document ID exceeding 128 chars or containing invalid characters (`../bad`).
6. **Cross-user list scraping**: Querying `/sessions` without `where('ownerId', '==', uid)`.
7. **Orphaned step creation**: Creating `/sessions/missing/steps/s1` when parent session does not exist.
8. **Mutating completed session**: Updating a `TutoringSession` after `status == "completed"`.
9. **Client timestamp forgery**: Setting `createdAt` to a client-chosen past timestamp instead of `request.time`.
10. **Owner reassignment**: Updating `ownerId` on an existing session or report.
11. **Unbounded array payload**: Submitting `recurringMistakes` with 25 items (`> 8` limit) or non-string first element.
12. **Blanket profile read**: Authenticated user A reading `/users/userB`.
