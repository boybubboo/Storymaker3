# StoryMaker Cloud Sync — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Tenant User Isolation**: Every collection lives under `/users/{userId}`. Only the authenticated user with a verified email (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read, list, create, update, or delete their own documents.
2. **Master Gate Parent Authority**: Every subcollection (`private`, `projects`, `assets`, `motionPresets`, `mediaBlobs`, `studioDocs`) verifies via `get(/databases/$(database)/documents/users/$(userId)).data.ownerId == request.auth.uid` that the parent `/users/{userId}` document exists and is owned by `request.auth.uid`.
3. **PII Isolation**: User email is strictly isolated into `/users/{userId}/private/account` (`docId == 'account'`) and never leaked into `/users/{userId}` or other subcollections.
4. **Validation Blueprints & Shadow-Key Defense**: Every `create` validates exact required and allowed key sets (`hasAll` + `hasOnly`), exact field types, string/map size bounds, regex IDs (`^[a-zA-Z0-9_\-]+$`), and path/data ID equality (`projectId == incoming().projectId`, `ownerId == request.auth.uid`). Every `update` re-runs the full `isValid*` blueprint AND restricts modified keys via named action branches using `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
5. **Immutable Identity & Temporal Integrity**: `ownerId`, `createdAt`, and canonical entity IDs (`projectId`, `assetId`, `presetId`, `blobId`, `docId`) cannot change after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update.

---

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/List**: Anonymous request to `get(/users/{uid}/projects/{pid})` or `list(/users/{uid}/projects)`.
2. **Unverified Email Bypass**: Authenticated request where `request.auth.token.email_verified == false` creating `/users/{uid}/projects/{pid}`.
3. **Cross-Tenant Ownership Spoof**: User `attacker` reading/listing `/users/victim/projects` or writing `/users/victim/projects/p1` with `ownerId: "victim"`.
4. **Owner Hijack Inside Subcollection**: User `attacker` creating `/users/attacker/projects/p1` with `ownerId: "victim"`.
5. **Path vs Body ID Mismatch**: Writing `/users/{uid}/projects/p1` with body `projectId: "p2"`.
6. **ID Poisoning**: Creating `/users/{uid}/projects/bad$id..slash` or a 200-character document ID (`isValidId` rejects).
7. **Shadow Ghost Field Injection on Create**: Creating `/users/{uid}/projects/p1` with all valid fields plus extra `isAdmin: true`.
8. **Shadow Field Injection on Update**: Updating `/users/{uid}/projects/p1` with `affectedKeys` including `isVerified: true` or `ownerId: "other"`.
9. **Immutable Field Mutation**: Updating `createdAt` or `projectId` or `ownerId` on an existing document.
10. **Client Clock Forgery**: Creating `/users/{uid}/projects/p1` with `createdAt` / `updatedAt` set to a past client timestamp instead of `request.time`.
11. **Value Poisoning / Type Mismatch**: Creating `/users/{uid}/assets/a1` with `byteSize: -5`, or `name: ""`, or `storageMode: "s3"` instead of `'firestore' | 'drive'`.
12. **Orphan Subcollection Write / Invalid Private Doc**: Creating `/users/{uid}/projects/p1` before parent `/users/{uid}` exists, or creating `/users/{uid}/private/arbitraryId` where `docId != 'account'`.
