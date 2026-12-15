# FlatMate Security Specification

## 1. Data Invariants

1. **PII Isolation (`users/{uid}` vs `publicProfiles/{uid}`)**:
   - `users/{uid}` holds private contact fields (`phone`, `whatsapp`, `workEmail`) and can ONLY be read or written by `request.auth.uid == uid`.
   - `publicProfiles/{uid}` holds non-PII flatmate attributes readable by signed-in users and strictly forbids `phone`, `whatsapp`, or `workEmail` keys.
2. **Listing Ownership (`listings/{listingId}`)**:
   - Only verified signed-in users can create listings, and `incoming().hostUid` must equal `request.auth.uid`.
   - Only the listing owner (`existing().hostUid == request.auth.uid`) can edit, pause, mark filled, or delete their listing.
   - Non-owners can only read or list listings whose `status == 'active'`.
3. **Interest Privacy & Contact Reveal (`interests/{interestId}` & `privateContacts/{partyUid}`)**:
   - Only `seekerUid` and `hostUid` may read or list an interest document.
   - An interest starts in `status: 'pending'`. Once transitioned to terminal state (`accepted` or `declined`), no further status updates are permitted.
   - On live listings (`isDemo == false`), only `hostUid` can accept or decline.
   - `interests/{interestId}/privateContacts/{partyUid}` is readable by the counterparty ONLY when the parent interest has `status == 'accepted'`.
4. **Daily Rate Limiting (`rateLimits/{uid}/daily/{dateKey}`)**:
   - Creating an interest requires an atomic increment of `rateLimits/{uid}/daily/{todayUtcKey}`.
   - Counter `count` can only increment by `+1` and is hard-capped at `<= 10` per UTC day.
5. **Search, Block & Report Integrity**:
   - `searches/{searchId}` documents are strictly private to `seekerUid`.
   - `blocks/{uid}/blocked/{blockedUid}` documents are strictly private to `uid`.
   - `reports/{reportId}` are create-only by verified users with `reporterUid == request.auth.uid` and immutable thereafter.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Expected Result |
|---|--------------|-------------|-----------------|
| 1 | PII Blanket Read | `GET /users/victim_uid` as `attacker_uid` | `PERMISSION_DENIED` |
| 2 | Shadow Field Injection | `CREATE /publicProfiles/attacker_uid` with `phone: "+919999999999"` | `PERMISSION_DENIED` |
| 3 | Listing Host Spoofing | `CREATE /listings/lst_fake` with `hostUid: "victim_uid"` | `PERMISSION_DENIED` |
| 4 | Unauthorized Listing Edit | `UPDATE /listings/lst_1` by non-owner | `PERMISSION_DENIED` |
| 5 | ID Poisoning (>128 chars / bad chars) | `CREATE /listings/../../../evil` | `PERMISSION_DENIED` |
| 6 | Unsolicited Interest Snoop | `GET /interests/int_1` as third-party user `outsider_uid` | `PERMISSION_DENIED` |
| 7 | Premature Contact Leak | `GET /interests/int_pending/privateContacts/seeker_uid` by host while `status == 'pending'` | `PERMISSION_DENIED` |
| 8 | Seeker Self-Accept on Live Listing | `UPDATE /interests/int_live` (`status: 'accepted'`) by `seekerUid` | `PERMISSION_DENIED` |
| 9 | Terminal State Tampering | `UPDATE /interests/int_declined` (`status: 'accepted'`) after already declined | `PERMISSION_DENIED` |
| 10 | Rate Limit Bypass (No Counter Increment) | `CREATE /interests/int_bypass` without incrementing `rateLimits/{uid}/daily/{today}` | `PERMISSION_DENIED` |
| 11 | Rate Limit Overflow (>10/day) | `UPDATE /rateLimits/uid/daily/2026-12-14` setting `count: 11` | `PERMISSION_DENIED` |
| 12 | Value Poisoning (Oversized Bio >500 chars) | `UPDATE /users/attacker_uid` with 2,000-char `bio` string | `PERMISSION_DENIED` |
