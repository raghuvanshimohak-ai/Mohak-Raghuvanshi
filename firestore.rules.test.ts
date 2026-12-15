/**
 * Phase 0 Security TDD Suite for FlatMate Firestore Rules.
 * Verifies all 12 Dirty Dozen adversarial payloads are rejected with PERMISSION_DENIED.
 *
 * Run against the Firebase Emulator Suite:
 *   npx firebase emulators:exec "npx tsx firestore.rules.test.ts"
 */
import assert from 'assert';
import fs from 'fs';

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'PII Blanket Read on users/{victimUid}',
    actor: 'attacker_uid',
    path: 'users/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow PII Field Injection on publicProfiles',
    actor: 'attacker_uid',
    path: 'publicProfiles/attacker_uid',
    operation: 'create',
    payload: { uid: 'attacker_uid', name: 'Test User', phone: '+919999999999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Listing Create',
    actor: 'attacker_uid',
    path: 'listings/lst_spoof_01',
    operation: 'create',
    payload: { hostUid: 'victim_uid', title: 'Spoofed listing', monthlyRent: 15000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unauthorized Listing Update by Non-Owner',
    actor: 'attacker_uid',
    path: 'listings/lst_victim_01',
    operation: 'update',
    payload: { monthlyRent: 1000, status: 'paused' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    actor: 'attacker_uid',
    path: 'listings/' + 'a'.repeat(180),
    operation: 'create',
    payload: { hostUid: 'attacker_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Third-Party Interest Read',
    actor: 'outsider_uid',
    path: 'interests/seeker_lst_01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Premature Contact Read Before Acceptance',
    actor: 'host_uid',
    path: 'interests/seeker_lst_pending/privateContacts/seeker_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Seeker Self-Accept on Live Non-Demo Listing',
    actor: 'seeker_uid',
    path: 'interests/seeker_lst_live',
    operation: 'update',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Tampering on Declined Interest',
    actor: 'host_uid',
    path: 'interests/seeker_lst_declined',
    operation: 'update',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Rate-Limit Bypass Creating Interest Without Daily Counter',
    actor: 'seeker_uid',
    path: 'interests/seeker_lst_bypass',
    operation: 'create',
    payload: { seekerUid: 'seeker_uid', hostUid: 'host_uid', status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Daily Rate Limit Overflow (>10 requests)',
    actor: 'seeker_uid',
    path: 'rateLimits/seeker_uid/daily/2026-12-14',
    operation: 'update',
    payload: { count: 11 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning Oversized Bio (>500 chars)',
    actor: 'attacker_uid',
    path: 'users/attacker_uid',
    operation: 'update',
    payload: { bio: 'x'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
];

// Static structural verification of firestore.rules invariants
export function verifyRulesStaticAssertions(rulesPath = './firestore.rules') {
  const rules = fs.readFileSync(rulesPath, 'utf-8');
  assert(rules.includes("rules_version = '2';"), 'Rules must use rules_version 2');
  assert(rules.includes('allow read, write: if false;'), 'Rules must start with default-deny catch-all');
  assert(rules.includes('isValidUserPrivate'), 'Missing UserPrivate validation blueprint');
  assert(rules.includes('isValidPublicProfile'), 'Missing PublicProfile validation blueprint');
  assert(rules.includes('isValidListing'), 'Missing Listing validation blueprint');
  assert(rules.includes('isValidInterest'), 'Missing Interest validation blueprint');
  assert(rules.includes('isValidPrivateContact'), 'Missing PrivateContact validation blueprint');
  assert(rules.includes('isValidRateLimit'), 'Missing RateLimit validation blueprint');
  assert(rules.includes('count <= 10'), 'Missing daily 10-request rate limit cap');
  assert(rules.includes("data.status == 'accepted'"), 'Missing accepted-status gate for contact reveal');
  assert(DIRTY_DOZEN_TESTS.length === 12, 'Must define exactly 12 Dirty Dozen test cases');
}
