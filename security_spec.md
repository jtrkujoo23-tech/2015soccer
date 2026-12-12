# Firestore Security Specification (`QuickMatchRoom`)

## 1. Data Invariants
1. Every document under `/quickMatchRooms/{roomCode}` must have a document ID `{roomCode}` matching `^[A-Z0-9]{4,10}$` and equal to `data.roomCode`.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can read or write a specific room by exact `roomCode`. Blanket collection `list` queries are forbidden (`allow list: if false`).
3. On `create`, `hostUid == request.auth.uid`, `participantUids == [request.auth.uid]`, `phase == 'LOBBY'`, `version == 1`, `createdAt == request.time`, and `updatedAt == request.time`.
4. `roomCode`, `hostUid`, and `createdAt` are immutable across all updates; `updatedAt` must always equal `request.time`.
5. `participantUids` and `participants` are strictly bounded between 1 and 4 entries, `npcClubIds` <= 16, `clubsState` <= 16, `fixtures` <= 64, `ties` <= 16, `feedLog` <= 30.
6. Terminal State Locking: Once `existing().phase == 'FINISHED'`, all match updates, joins, and participant actions are blocked; only `hostUid` may trigger a clean reset back to `LOBBY` (`currentRoundNumber == 0`, empty `fixtures`/`ties`).

## 2. Dirty Dozen Security Test Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated get/create**: Reading or creating `/quickMatchRooms/AB12CD` with `request.auth == null`.
2. **Unverified email write**: Creating/updating a room with `email_verified: false`.
3. **Collection list scraping**: Calling `list` on `/quickMatchRooms`.
4. **Identity spoofing on create**: Setting `hostUid` to another user's UID or pre-stuffing extra UIDs in `participantUids`.
5. **Path-ID poisoning**: Creating `/quickMatchRooms/bad..id` or mismatched `data.roomCode != roomCode`.
6. **Shadow / ghost field injection**: Sending an update with an undeclared field such as `isAdmin: true`.
7. **Immutable field tampering**: Changing `hostUid`, `roomCode`, or `createdAt` during an update.
8. **Timestamp forgery**: Sending a client-provided `Date` instead of `request.time` for `updatedAt`.
9. **Unauthorized room hijack**: A non-participant sending a `LOBBY` or `GROUP` update pretending to be a participant without joining properly.
10. **Host privilege escalation**: A non-host participant trying to change `tournamentSize`, `phase`, or force-simulate/reset.
11. **Terminal state mutation**: A participant modifying `fixtures`, `championClubId`, or `feedLog` after `phase == 'FINISHED'`.
12. **Array / String bloat**: Passing `feedLog.size() > 30`, `participantUids.size() > 4`, or a 10KB string in `championSummary` / `roomCode`.
