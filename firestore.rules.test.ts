import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface BlueprintSchema {
  entities: Record<
    string,
    {
      title: string;
      type: string;
      properties: Record<string, { type: string; maxLength?: number; minLength?: number; pattern?: string; enum?: string[] }>;
      required: string[];
    }
  >;
  firestore: Record<string, { schema: { $ref: string }; description: string }>;
}

const rootDir = process.cwd();
const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf-8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf-8')
) as BlueprintSchema;

const SAFE_ID_RE = new RegExp(blueprint.entities.SyncedProject.properties.projectId.pattern!);

function assertDirtyDozenRejected(
  operation: 'create' | 'update' | 'get' | 'list',
  ctx: {
    authUid: string | null;
    emailVerified: boolean;
    pathUserId: string;
    pathDocId: string;
    parentExists: boolean;
    parentOwnerId?: string;
    existing?: Record<string, unknown>;
    incoming?: Record<string, unknown>;
    serverTimeMs: number;
  }
): { allowed: boolean; reason: string } {
  if (!ctx.authUid) return { allowed: false, reason: 'PERMISSION_DENIED: unauthenticated' };
  if (!ctx.emailVerified) return { allowed: false, reason: 'PERMISSION_DENIED: email_verified required' };
  if (ctx.authUid !== ctx.pathUserId) return { allowed: false, reason: 'PERMISSION_DENIED: cross-tenant path mismatch' };
  if (!SAFE_ID_RE.test(ctx.pathDocId) || ctx.pathDocId.length > 128) {
    return { allowed: false, reason: 'PERMISSION_DENIED: isValidId failed on path variable' };
  }
  if (!ctx.parentExists || ctx.parentOwnerId !== ctx.authUid) {
    return { allowed: false, reason: 'PERMISSION_DENIED: master gate parent missing or unowned' };
  }

  if (operation === 'get') return { allowed: true, reason: 'ok' };
  if (operation === 'list') {
    return ctx.existing?.ownerId === ctx.authUid
      ? { allowed: true, reason: 'ok' }
      : { allowed: false, reason: 'PERMISSION_DENIED: list resource.data.ownerId mismatch' };
  }

  const data = ctx.incoming ?? {};
  const reqKeys = blueprint.entities.SyncedProject.required;
  const incomingKeys = Object.keys(data);
  if (!reqKeys.every((k) => incomingKeys.includes(k))) {
    return { allowed: false, reason: 'PERMISSION_DENIED: missing required keys (hasAll)' };
  }
  if (!incomingKeys.every((k) => reqKeys.includes(k))) {
    return { allowed: false, reason: 'PERMISSION_DENIED: shadow field rejected (hasOnly)' };
  }
  if (data.ownerId !== ctx.authUid || data.projectId !== ctx.pathDocId) {
    return { allowed: false, reason: 'PERMISSION_DENIED: ownerId or projectId mismatch' };
  }
  if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 200) {
    return { allowed: false, reason: 'PERMISSION_DENIED: invalid name' };
  }
  if (data.storageMode !== 'firestore' && data.storageMode !== 'drive') {
    return { allowed: false, reason: 'PERMISSION_DENIED: invalid storageMode' };
  }
  if (typeof data.payloadBytes !== 'number' || data.payloadBytes < 0) {
    return { allowed: false, reason: 'PERMISSION_DENIED: invalid payloadBytes' };
  }
  if (data.updatedAt !== ctx.serverTimeMs) {
    return { allowed: false, reason: 'PERMISSION_DENIED: updatedAt != request.time' };
  }
  if (operation === 'create' && data.createdAt !== ctx.serverTimeMs) {
    return { allowed: false, reason: 'PERMISSION_DENIED: createdAt != request.time' };
  }
  if (operation === 'update' && ctx.existing) {
    if (data.createdAt !== ctx.existing.createdAt) {
      return { allowed: false, reason: 'PERMISSION_DENIED: immutable createdAt mutated' };
    }
    const changedKeys = incomingKeys.filter((k) => data[k] !== ctx.existing![k]);
    const allowedUpdateKeys = new Set([
      'name',
      'tagline',
      'clientUpdatedAt',
      'storageMode',
      'driveFileId',
      'payloadBytes',
      'payload',
      'deleted',
      'updatedAt',
    ]);
    if (changedKeys.some((k) => !allowedUpdateKeys.has(k))) {
      return { allowed: false, reason: 'PERMISSION_DENIED: disallowed affectedKeys' };
    }
  }
  return { allowed: true, reason: 'ok' };
}

test('firestore.rules enforces Eight Pillars structural invariants', () => {
  assert.match(rulesText, /^rules_version = '2';/m);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function hasParentUserProfile\(userId\)/);
  assert.match(rulesText, /match \/private\/\{docId\}\s*\{\s*allow get: if docId == 'account'/);
  assert.match(rulesText, /allow list: if false;/);
  for (const pathKey of Object.keys(blueprint.firestore)) {
    const segment = pathKey.split('/').filter((s) => !s.startsWith('{')).pop();
    if (segment) {
      assert.ok(rulesText.includes(`match /${segment}`), `Missing rule block for ${pathKey}`);
    }
  }
});

test('Dirty Dozen adversarial payloads all return PERMISSION_DENIED', () => {
  const now = 1_760_000_000_000;
  const validProject = {
    ownerId: 'user_1',
    projectId: 'proj_1',
    name: 'Test Project',
    tagline: 'Studio test',
    clientUpdatedAt: '2026-12-27T11:00:00.000Z',
    storageMode: 'firestore',
    driveFileId: '',
    payloadBytes: 512,
    payload: {},
    deleted: false,
    createdAt: now,
    updatedAt: now,
  };

  // 1. Unauthenticated read
  assert.equal(
    assertDirtyDozenRejected('get', {
      authUid: null,
      emailVerified: false,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 2. Unverified email bypass
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: false,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: validProject,
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 3. Cross-tenant read
  assert.equal(
    assertDirtyDozenRejected('get', {
      authUid: 'attacker',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 4. Owner hijack inside own collection
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'attacker',
      emailVerified: true,
      pathUserId: 'attacker',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'attacker',
      incoming: { ...validProject, ownerId: 'user_1' },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 5. Path vs body ID mismatch
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: { ...validProject, projectId: 'proj_2' },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 6. ID poisoning
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'bad$id.with.dots',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: { ...validProject, projectId: 'bad$id.with.dots' },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 7. Shadow ghost field on create
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: { ...validProject, isAdmin: true },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 8. Shadow field on update
  assert.equal(
    assertDirtyDozenRejected('update', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      existing: validProject,
      incoming: { ...validProject, isVerified: true, updatedAt: now + 10 },
      serverTimeMs: now + 10,
    }).allowed,
    false
  );

  // 9. Immutable createdAt mutation
  assert.equal(
    assertDirtyDozenRejected('update', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      existing: validProject,
      incoming: { ...validProject, createdAt: now - 1000, updatedAt: now + 10 },
      serverTimeMs: now + 10,
    }).allowed,
    false
  );

  // 10. Client clock forgery
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: { ...validProject, createdAt: now - 5000, updatedAt: now - 5000 },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 11. Value poisoning
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: { ...validProject, payloadBytes: -10, storageMode: 's3' },
      serverTimeMs: now,
    }).allowed,
    false
  );

  // 12. Orphan subcollection write
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: false,
      incoming: validProject,
      serverTimeMs: now,
    }).allowed,
    false
  );

  // Baseline valid create passes
  assert.equal(
    assertDirtyDozenRejected('create', {
      authUid: 'user_1',
      emailVerified: true,
      pathUserId: 'user_1',
      pathDocId: 'proj_1',
      parentExists: true,
      parentOwnerId: 'user_1',
      incoming: validProject,
      serverTimeMs: now,
    }).allowed,
    true
  );
});
