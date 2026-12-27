import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import blueprint from '../../firebase-blueprint.json';

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionCheckStarted = false;

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function ensureConnectionTestOnce(): void {
  if (connectionCheckStarted || typeof window === 'undefined') return;
  connectionCheckStarted = true;
  void testConnection();
}

const VALID_ID_REGEX = new RegExp(blueprint.entities.SyncedProject.properties.projectId.pattern);
const MAX_ID_LENGTH = blueprint.entities.SyncedProject.properties.projectId.maxLength;
export const MAX_PROJECT_NAME_LEN = blueprint.entities.SyncedProject.properties.name.maxLength;
export const MAX_TAGLINE_LEN = blueprint.entities.SyncedProject.properties.tagline.maxLength;
export const MAX_ISO_LEN = blueprint.entities.SyncedProject.properties.clientUpdatedAt.maxLength;
export const MAX_DRIVE_ID_LEN = blueprint.entities.SyncedProject.properties.driveFileId.maxLength;
export const MAX_DISPLAY_NAME_LEN = blueprint.entities.UserSyncProfile.properties.displayName.maxLength;
export const MAX_ORIGIN_LEN = blueprint.entities.UserSyncProfile.properties.lastOrigin.maxLength;
export const MAX_EMAIL_LEN = blueprint.entities.AccountPrivateInfo.properties.email.maxLength;
export const MAX_CATEGORY_LEN = blueprint.entities.SyncedAsset.properties.category.maxLength;
export const MAX_MIME_LEN = blueprint.entities.SyncedMediaBlob.properties.mimeType.maxLength;

function fnv1aHash32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Guarantees any application ID strictly matches firestore.rules `isValidId` (`^[a-zA-Z0-9_-]+$`, <= 128).
 * Valid IDs pass through verbatim; legacy IDs containing dots/spaces deterministically map to a safe ID.
 */
export function toSafeFirestoreDocId(rawId: string, fallbackPrefix = 'doc'): string {
  const trimmed = String(rawId || '').trim();
  if (trimmed.length >= 1 && trimmed.length <= MAX_ID_LENGTH && VALID_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  const slug = trimmed
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  const hash = fnv1aHash32(trimmed || fallbackPrefix);
  const combined = `${fallbackPrefix}_${slug || 'item'}_${hash}`.slice(0, MAX_ID_LENGTH);
  return VALID_ID_REGEX.test(combined) ? combined : `${fallbackPrefix}_${hash}`;
}

export function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof value === 'string' ? value : fallback;
  return raw.length > maxLen ? raw.slice(0, maxLen) : raw;
}

const NESTED_ARRAY_WRAPPER_KEY = '__fsArr';

/**
 * Converts arbitrary JSON-compatible JS values into Firestore-native Maps and Lists:
 * - Recursively strips `undefined` object properties (Firestore forbids `undefined`).
 * - Wraps nested arrays (e.g., `[x, y, z][]` point lists or 2D stroke arrays) inside
 *   `{ __fsArr: [...] }` objects so Firestore never rejects nested arrays.
 * - Replaces non-finite numbers (`NaN`, `Infinity`) with `0`.
 */
export function encodeFirestoreSafeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item === undefined) return null;
      if (Array.isArray(item)) {
        return { [NESTED_ARRAY_WRAPPER_KEY]: encodeFirestoreSafeValue(item) };
      }
      return encodeFirestoreSafeValue(item);
    });
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = encodeFirestoreSafeValue(v);
    }
    return out;
  }

  return null;
}

/**
 * Losslessly restores objects converted by `encodeFirestoreSafeValue` back into standard JS arrays/objects.
 */
export function decodeFirestoreSafeValue<T = unknown>(value: unknown): T {
  if (value === null || value === undefined) return value as T;
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (
        item &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        NESTED_ARRAY_WRAPPER_KEY in (item as Record<string, unknown>) &&
        Object.keys(item as Record<string, unknown>).length === 1
      ) {
        return decodeFirestoreSafeValue((item as Record<string, unknown>)[NESTED_ARRAY_WRAPPER_KEY]);
      }
      return decodeFirestoreSafeValue(item);
    }) as unknown as T;
  }

  if (typeof value === 'object') {
    if (
      NESTED_ARRAY_WRAPPER_KEY in (value as Record<string, unknown>) &&
      Object.keys(value as Record<string, unknown>).length === 1
    ) {
      return decodeFirestoreSafeValue(
        (value as Record<string, unknown>)[NESTED_ARRAY_WRAPPER_KEY]
      ) as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = decodeFirestoreSafeValue(v);
    }
    return out as T;
  }

  return value as T;
}
