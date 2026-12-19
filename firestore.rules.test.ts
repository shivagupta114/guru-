/**
 * Security Rules Verification Suite (Phase 0 TDD specification)
 * Verifies the "Dirty Dozen" adversarial payloads against Guru's Firestore rules.
 */

export interface SecurityTestCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const dirtyDozenPayloads: SecurityTestCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated user attempts to read sessions',
    collectionPath: '/sessions/sess_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Unverified email user attempts to create a session',
    collectionPath: '/sessions/sess_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_a', status: 'active' },
  },
  {
    id: 'DD-03',
    description: 'Identity spoofing: user_a creates session with ownerId = user_b',
    collectionPath: '/sessions/sess_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_b', problemTitle: '2x + 5 = 15', status: 'active' },
  },
  {
    id: 'DD-04',
    description: 'Shadow field injection on session creation',
    collectionPath: '/sessions/sess_shadow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_a', isVerified: true, status: 'active' },
  },
  {
    id: 'DD-05',
    description: 'Path variable poisoning with oversized invalid ID',
    collectionPath: `/sessions/${'a'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Cross-user list query without ownerId filter',
    collectionPath: '/sessions',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Orphaned step write under non-existent parent session',
    collectionPath: '/sessions/nonexistent/steps/step_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { sessionId: 'nonexistent', ownerId: 'user_a', stepNumber: 1 },
  },
  {
    id: 'DD-08',
    description: 'Terminal state violation: updating a completed session',
    collectionPath: '/sessions/completed_sess',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'active' },
  },
  {
    id: 'DD-09',
    description: 'Client timestamp forgery on weakSpotReport creation',
    collectionPath: '/weakSpotReports/rep_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-10',
    description: 'Immutable ownerId mutation on existing session',
    collectionPath: '/sessions/sess_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_b' },
  },
  {
    id: 'DD-11',
    description: 'Unbounded array payload on weakSpotReports',
    collectionPath: '/weakSpotReports/rep_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'user_a',
      recurringMistakes: Array.from({ length: 15 }, (_, i) => `Mistake ${i}`),
    },
  },
  {
    id: 'DD-12',
    description: 'PII / Profile isolation breach: user_a reads user_b profile',
    collectionPath: '/users/user_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
];
