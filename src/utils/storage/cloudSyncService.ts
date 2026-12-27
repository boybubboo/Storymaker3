import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  AudioClipMeta,
  CustomAssetMeta,
  CustomMotionPreset,
  CustomTextureAssetMeta,
  GameProject,
  SavePresetEntry,
  VoiceClipMeta,
} from '../../types/maker';
import {
  auth,
  clampString,
  db,
  decodeFirestoreSafeValue,
  encodeFirestoreSafeValue,
  ensureConnectionTestOnce,
  handleFirestoreError,
  MAX_CATEGORY_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_DRIVE_ID_LEN,
  MAX_EMAIL_LEN,
  MAX_ISO_LEN,
  MAX_MIME_LEN,
  MAX_ORIGIN_LEN,
  MAX_PROJECT_NAME_LEN,
  MAX_TAGLINE_LEN,
  OperationType,
  toSafeFirestoreDocId,
} from '../firebaseClient';
import {
  downloadDriveFileAsArrayBuffer,
  downloadDriveJsonFile,
  ensureDriveFolder,
  getDriveAccessToken,
  googleDriveSignIn,
  upsertBlobToDrive,
} from '../googleDriveAuth';
import { getAssetBlob, listAssetMetas, saveAssetRecord, updateAssetMetaRecord } from '../vaults/assetVault';
import { getTextureBlobRecord, listTextureMetas, saveTextureRecord } from '../vaults/textureVault';
import { loadMotionVault, saveMotionVault, type StoredMotionVault } from '../vaults/motionVault';
import { listSavedPresets, replaceAllPresetRecords } from '../vaults/presetVault';
import { getAudioBlobRecord, listAudioMetas, saveAudioRecord } from '../audio/audioVault';
import { getVoiceBlobRecord, listVoiceMetas, saveVoiceRecord } from '../audio/voiceVault';
import {
  loadStoryGestureVault,
  saveStoryGestureVault,
  type StoredGestureVault,
} from '../../components/story/storyGestureVault';
import { STORY_ACTION_OVERRIDES_STORAGE_KEY } from '../../components/story/storyActionDesigner';
import { STARTUP_DEFAULTS_PREFS_KEY } from './startupDefaults';
import {
  collectStudioExtrasLocalStorage,
  restoreStudioExtrasLocalStorage,
  STUDIO_EXTRAS_STORAGE_KEYS,
} from './makerArchive';

const FIRESTORE_SAFE_JSON_LIMIT_BYTES = 700_000;
const SYNC_CURSOR_STORAGE_KEY = 'maker.cloudSyncCursor.v1';
const DRIVE_ROOT_FOLDER_NAME = 'StoryMaker Cloud Sync';
const QUOTA_PAUSE_DURATION_MS = 30 * 60 * 1000;

let quotaPausedUntilMs = 0;
let privateProfileCheckedForUid: string | null = null;

export function isQuotaExceededError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : JSON.stringify(err ?? '');
  return /resource-exhausted|quota exceeded|daily.*quota|too many requests/i.test(raw);
}

export function isCloudQuotaPaused(): boolean {
  return Date.now() < quotaPausedUntilMs;
}

export function pauseCloudSyncForQuota(durationMs = QUOTA_PAUSE_DURATION_MS): void {
  quotaPausedUntilMs = Math.max(quotaPausedUntilMs, Date.now() + durationMs);
}

export function clearCloudQuotaPause(): void {
  quotaPausedUntilMs = 0;
}

export function resetCloudSyncSessionCaches(): void {
  privateProfileCheckedForUid = null;
}

function handleSyncFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isQuotaExceededError(error)) {
    pauseCloudSyncForQuota();
  }
  return handleFirestoreError(error, operationType, path);
}

export type CloudConflictChoice = 'useCloud' | 'keepLocal' | 'keepBoth';

export interface CloudSyncConflict {
  id: string;
  kind: 'project';
  name: string;
  localUpdatedAt: string;
  cloudUpdatedAt: string;
  localProject: GameProject;
  cloudProject: GameProject;
  cloudDocId: string;
}

export interface CloudSyncSummary {
  syncedAt: string;
  pushedProjects: number;
  pulledProjects: number;
  pushedAssets: number;
  pulledAssets: number;
  pushedMotions: number;
  pulledMotions: number;
  pushedMedia: number;
  pulledMedia: number;
  driveNeedsReconnect: boolean;
  conflicts: CloudSyncConflict[];
}

interface SyncCursorState {
  uid: string;
  driveFolderId: string;
  subfolders: {
    models?: string;
    textures?: string;
    audio?: string;
    projects?: string;
    motions?: string;
    studio?: string;
  };
  projectHashes: Record<string, string>;
  assetHashes: Record<string, string>;
  motionHashes: Record<string, string>;
  mediaHashes: Record<string, string>;
  studioDocHashes: Record<string, string>;
  lastSyncedAt: string;
}

interface DriveFolderTree {
  rootId: string;
  models: string;
  textures: string;
  audio: string;
  projects: string;
  motions: string;
  studio: string;
}

function fnvHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

function loadSyncCursor(uid: string): SyncCursorState {
  const empty: SyncCursorState = {
    uid,
    driveFolderId: '',
    subfolders: {},
    projectHashes: {},
    assetHashes: {},
    motionHashes: {},
    mediaHashes: {},
    studioDocHashes: {},
    lastSyncedAt: '',
  };
  if (typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(SYNC_CURSOR_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SyncCursorState>;
    if (!parsed || parsed.uid !== uid) return empty;
    return {
      ...empty,
      ...parsed,
      subfolders: { ...(parsed.subfolders ?? {}) },
      projectHashes: { ...(parsed.projectHashes ?? {}) },
      assetHashes: { ...(parsed.assetHashes ?? {}) },
      motionHashes: { ...(parsed.motionHashes ?? {}) },
      mediaHashes: { ...(parsed.mediaHashes ?? {}) },
      studioDocHashes: { ...(parsed.studioDocHashes ?? {}) },
    };
  } catch {
    return empty;
  }
}

function saveSyncCursor(cursor: SyncCursorState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SYNC_CURSOR_STORAGE_KEY, JSON.stringify(cursor));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSyncCursor(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(SYNC_CURSOR_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function ensureUserRootAndPrivateProfile(
  user: User,
  driveFolderId: string,
  projectCount: number,
  assetCount: number
): Promise<string> {
  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const originStr =
    typeof window !== 'undefined' && window.location?.origin
      ? clampString(window.location.origin, MAX_ORIGIN_LEN)
      : '';
  const safeDisplayName = clampString(user.displayName ?? '', MAX_DISPLAY_NAME_LEN);

  let existingDriveFolderId = driveFolderId;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        displayName: safeDisplayName,
        driveFolderId: clampString(driveFolderId, MAX_DRIVE_ID_LEN),
        lastOrigin: originStr,
        projectCount: Math.max(0, Math.min(5000, Math.round(projectCount))),
        assetCount: Math.max(0, Math.min(5000, Math.round(assetCount))),
        lastSyncedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data() as
        | {
            driveFolderId?: string;
            displayName?: string;
            projectCount?: number;
            assetCount?: number;
          }
        | undefined;
      if (!existingDriveFolderId && typeof data?.driveFolderId === 'string') {
        existingDriveFolderId = data.driveFolderId;
      }
      const nextProjectCount = Math.max(0, Math.min(5000, Math.round(projectCount)));
      const nextAssetCount = Math.max(0, Math.min(5000, Math.round(assetCount)));
      const nextDriveId = clampString(existingDriveFolderId, MAX_DRIVE_ID_LEN);
      const profileChanged =
        data?.displayName !== safeDisplayName ||
        data?.driveFolderId !== nextDriveId ||
        data?.projectCount !== nextProjectCount ||
        data?.assetCount !== nextAssetCount;
      if (profileChanged) {
        await updateDoc(userRef, {
          displayName: safeDisplayName,
          driveFolderId: nextDriveId,
          lastOrigin: originStr,
          projectCount: nextProjectCount,
          assetCount: nextAssetCount,
          lastSyncedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleSyncFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  if (user.email && user.email.length >= 3 && privateProfileCheckedForUid !== uid) {
    const privatePath = `users/${uid}/private/account`;
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    try {
      const privSnap = await getDoc(privateRef);
      const email = clampString(user.email, MAX_EMAIL_LEN);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          ownerId: uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (privSnap.data()?.email !== email) {
        await updateDoc(privateRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
      privateProfileCheckedForUid = uid;
    } catch (error) {
      handleSyncFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }

  return existingDriveFolderId;
}

let cachedFolderTree: { uid: string; token: string; tree: DriveFolderTree } | null = null;

async function ensureSyncDriveFolders(
  uid: string,
  accessToken: string,
  cursor: SyncCursorState
): Promise<DriveFolderTree> {
  if (cachedFolderTree && cachedFolderTree.uid === uid && cachedFolderTree.token === accessToken) {
    return cachedFolderTree.tree;
  }
  const root = await ensureDriveFolder({
    accessToken,
    name: DRIVE_ROOT_FOLDER_NAME,
    parentId: null,
  });
  const [models, textures, audio, projects, motions, studio] = await Promise.all([
    ensureDriveFolder({ accessToken, name: 'models', parentId: root.id }),
    ensureDriveFolder({ accessToken, name: 'textures', parentId: root.id }),
    ensureDriveFolder({ accessToken, name: 'audio', parentId: root.id }),
    ensureDriveFolder({ accessToken, name: 'projects', parentId: root.id }),
    ensureDriveFolder({ accessToken, name: 'motions', parentId: root.id }),
    ensureDriveFolder({ accessToken, name: 'studio', parentId: root.id }),
  ]);
  const tree: DriveFolderTree = {
    rootId: root.id,
    models: models.id,
    textures: textures.id,
    audio: audio.id,
    projects: projects.id,
    motions: motions.id,
    studio: studio.id,
  };
  cursor.driveFolderId = root.id;
  cursor.subfolders = {
    models: models.id,
    textures: textures.id,
    audio: audio.id,
    projects: projects.id,
    motions: motions.id,
    studio: studio.id,
  };
  cachedFolderTree = { uid, token: accessToken, tree };
  return tree;
}

function measureJsonBytes(obj: unknown): number {
  const json = JSON.stringify(obj);
  return new TextEncoder().encode(json).byteLength;
}

function sanitizeAssetMetaForFirestore(meta: CustomAssetMeta): {
  slimMeta: CustomAssetMeta;
  hasOverflow: boolean;
} {
  const encodedSize = measureJsonBytes(meta);
  if (encodedSize <= FIRESTORE_SAFE_JSON_LIMIT_BYTES) {
    return { slimMeta: meta, hasOverflow: false };
  }
  // Keep lightweight essential metadata in Firestore; full customAnimations/sculptData overflow to Drive JSON
  const { customAnimations, sculptData, ...core } = meta;
  const reduced: CustomAssetMeta = {
    ...core,
    ...(customAnimations && customAnimations.length > 0 ? { customAnimations: [] } : {}),
    ...(sculptData ? {} : {}),
  };
  return { slimMeta: reduced, hasOverflow: true };
}

function collectStudioConfigDocs(): Record<
  string,
  { updatedAt: string; payload: Record<string, unknown> }
> {
  const docs: Record<string, { updatedAt: string; payload: Record<string, unknown> }> = {};
  const nowIso = new Date().toISOString();

  // 1. All STUDIO_EXTRAS_STORAGE_KEYS (excluding gesture vault which has its own rich IDB bucket)
  const extras = collectStudioExtrasLocalStorage();
  const parsedExtras: Record<string, unknown> = {};
  for (const key of STUDIO_EXTRAS_STORAGE_KEYS) {
    if (key === 'story_gesture_designer_vault_v2' || key === 'story_gesture_designer_overrides_v1') {
      continue;
    }
    const raw = extras[key];
    if (!raw) continue;
    try {
      parsedExtras[key] = JSON.parse(raw);
    } catch {
      parsedExtras[key] = raw;
    }
  }
  if (typeof localStorage !== 'undefined') {
    for (const extraKey of [STORY_ACTION_OVERRIDES_STORAGE_KEY, STARTUP_DEFAULTS_PREFS_KEY]) {
      try {
        const raw = localStorage.getItem(extraKey);
        if (raw) parsedExtras[extraKey] = JSON.parse(raw);
      } catch {
        // ignore parse errors
      }
    }
  }
  if (Object.keys(parsedExtras).length > 0) {
    docs.studioExtras = {
      updatedAt: nowIso,
      payload: parsedExtras,
    };
  }
  return docs;
}

function applyRemoteStudioExtras(remoteData: Record<string, unknown>): boolean {
  if (typeof localStorage === 'undefined') return false;
  let changed = false;
  const allowedExtraKeys = new Set<string>([
    ...STUDIO_EXTRAS_STORAGE_KEYS,
    STORY_ACTION_OVERRIDES_STORAGE_KEY,
    STARTUP_DEFAULTS_PREFS_KEY,
  ]);
  const standardExtras: Record<string, string> = {};
  for (const [k, v] of Object.entries(remoteData)) {
    if (!allowedExtraKeys.has(k) || v === undefined || v === null) continue;
    const serialized = typeof v === 'string' ? v : JSON.stringify(v);
    const prev = localStorage.getItem(k);
    if (prev !== serialized) {
      changed = true;
      if ((STUDIO_EXTRAS_STORAGE_KEYS as readonly string[]).includes(k)) {
        standardExtras[k] = serialized;
      } else {
        try {
          localStorage.setItem(k, serialized);
        } catch {
          // ignore
        }
      }
    }
  }
  if (Object.keys(standardExtras).length > 0) {
    restoreStudioExtrasLocalStorage(standardExtras);
  }
  return changed;
}

function safeTimestampMs(iso: string | undefined | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function cloneSafeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface RunCloudSyncParams {
  localProjects: GameProject[];
  conflictResolutions?: Record<string, CloudConflictChoice>;
  applyProjects?: (next: GameProject[]) => void;
  applyAssets?: (next: CustomAssetMeta[]) => void;
  applyTextures?: (next: CustomTextureAssetMeta[]) => void;
  applySavedPresets?: (next: SavePresetEntry[]) => void;
  interactiveDriveConnect?: boolean;
  /** Manual user click can attempt a fresh sync even if the session quota pause was latched. */
  force?: boolean;
}

export async function runFullCloudSync(params: RunCloudSyncParams): Promise<CloudSyncSummary> {
  if (!params.force && isCloudQuotaPaused()) {
    throw new Error('Quota exceeded: Cloud sync paused to avoid retries.');
  }
  if (params.force) {
    clearCloudQuotaPause();
  }
  ensureConnectionTestOnce();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to sync across devices.');
  }

  const uid = user.uid;
  const cursor = loadSyncCursor(uid);
  let accessToken = getDriveAccessToken();
  if (!accessToken && params.interactiveDriveConnect) {
    const res = await googleDriveSignIn();
    accessToken = res.accessToken;
  }

  let driveNeedsReconnect = false;
  let folderTree: DriveFolderTree | null = null;
  if (accessToken) {
    try {
      folderTree = await ensureSyncDriveFolders(uid, accessToken, cursor);
    } catch {
      driveNeedsReconnect = true;
      accessToken = null;
    }
  }

  const localAssets = await listAssetMetas();
  cursor.driveFolderId = await ensureUserRootAndPrivateProfile(
    user,
    cursor.driveFolderId,
    params.localProjects.length,
    localAssets.length
  );
  if (!folderTree && accessToken) {
    try {
      folderTree = await ensureSyncDriveFolders(uid, accessToken, cursor);
    } catch {
      driveNeedsReconnect = true;
    }
  }

  const summary: CloudSyncSummary = {
    syncedAt: new Date().toISOString(),
    pushedProjects: 0,
    pulledProjects: 0,
    pushedAssets: 0,
    pulledAssets: 0,
    pushedMotions: 0,
    pulledMotions: 0,
    pushedMedia: 0,
    pulledMedia: 0,
    driveNeedsReconnect,
    conflicts: [],
  };

  // =========================================================
  // 1. SYNC PROJECTS
  // =========================================================
  const projectsPath = `users/${uid}/projects`;
  let remoteProjectDocs: Array<{
    docId: string;
    data: Record<string, unknown>;
  }> = [];
  try {
    const snap = await getDocs(
      query(collection(db, projectsPath), where('ownerId', '==', uid), limit(500))
    );
    remoteProjectDocs = snap.docs.map((d) => ({
      docId: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleSyncFirestoreError(error, OperationType.LIST, projectsPath);
  }

  const localProjMap = new Map<string, GameProject>();
  for (const p of params.localProjects) {
    localProjMap.set(p.id, p);
  }

  const remoteByOriginalId = new Map<string, { docId: string; data: Record<string, unknown> }>();
  for (const entry of remoteProjectDocs) {
    const origId =
      typeof (entry.data.payload as { id?: unknown } | undefined)?.id === 'string'
        ? ((entry.data.payload as { id: string }).id)
        : typeof entry.data.projectId === 'string'
        ? (entry.data.projectId as string)
        : entry.docId;
    remoteByOriginalId.set(origId, entry);
  }

  const mergedProjects: GameProject[] = [];
  const handledProjIds = new Set<string>();
  let projectsChangedLocally = false;

  const hydrateRemoteProject = async (entry: {
    docId: string;
    data: Record<string, unknown>;
  }): Promise<GameProject | null> => {
    const storageMode = entry.data.storageMode;
    const driveFileId = typeof entry.data.driveFileId === 'string' ? entry.data.driveFileId : '';
    if (storageMode === 'drive' && driveFileId) {
      if (!accessToken) {
        summary.driveNeedsReconnect = true;
        return null;
      }
      try {
        return await downloadDriveJsonFile<GameProject>(accessToken, driveFileId);
      } catch {
        summary.driveNeedsReconnect = true;
        return null;
      }
    }
    const decoded = decodeFirestoreSafeValue<GameProject>(entry.data.payload);
    return decoded && Array.isArray(decoded.levels) ? decoded : null;
  };

  const pushProjectToCloud = async (proj: GameProject, existingRemoteDriveId = '') => {
    const safeDocId = toSafeFirestoreDocId(proj.id, 'proj');
    const serialized = JSON.stringify(proj);
    const hash = fnvHash(serialized);
    const docPath = `${projectsPath}/${safeDocId}`;
    const ref = doc(db, projectsPath, safeDocId);
    const encodedPayload = encodeFirestoreSafeValue(proj) as Record<string, unknown>;
    const payloadBytes = measureJsonBytes(encodedPayload);
    const useDrive = payloadBytes > FIRESTORE_SAFE_JSON_LIMIT_BYTES;

    let driveFileId = existingRemoteDriveId;
    if (useDrive) {
      if (!accessToken || !folderTree) {
        summary.driveNeedsReconnect = true;
        return;
      }
      const uploaded = await upsertBlobToDrive({
        accessToken,
        existingFileId: driveFileId || undefined,
        filename: `${safeDocId}.project.json`,
        blob: new Blob([serialized], { type: 'application/json' }),
        mimeType: 'application/json',
        folderId: folderTree.projects,
      });
      driveFileId = uploaded.id;
    }

    const existsRemote = remoteProjectDocs.some((r) => r.docId === safeDocId);
    const fields = {
      ownerId: uid,
      projectId: safeDocId,
      name: clampString(proj.name || 'Untitled Project', MAX_PROJECT_NAME_LEN, 'Untitled Project'),
      tagline: clampString(proj.tagline || '', MAX_TAGLINE_LEN),
      clientUpdatedAt: clampString(
        proj.updatedAt || new Date().toISOString(),
        MAX_ISO_LEN,
        new Date().toISOString()
      ),
      storageMode: useDrive ? 'drive' : 'firestore',
      driveFileId: clampString(driveFileId, MAX_DRIVE_ID_LEN),
      payloadBytes: Math.max(0, Math.min(50_000_000, Math.round(serialized.length))),
      payload: useDrive ? {} : encodedPayload,
      deleted: false,
      updatedAt: serverTimestamp(),
    };

    try {
      if (!existsRemote) {
        await setDoc(ref, {
          ...fields,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, fields);
      }
      cursor.projectHashes[safeDocId] = hash;
      summary.pushedProjects += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  };

  for (const localProj of params.localProjects) {
    handledProjIds.add(localProj.id);
    const safeDocId = toSafeFirestoreDocId(localProj.id, 'proj');
    const remoteEntry =
      remoteByOriginalId.get(localProj.id) ??
      remoteProjectDocs.find((r) => r.docId === safeDocId);

    const localHash = fnvHash(JSON.stringify(localProj));

    if (!remoteEntry) {
      mergedProjects.push(localProj);
      await pushProjectToCloud(localProj);
      continue;
    }

    if (remoteEntry.data.deleted === true) {
      // Remote tombstone exists; keep local only if edited strictly newer than tombstone
      const localMs = safeTimestampMs(localProj.updatedAt);
      const remoteMs = safeTimestampMs(remoteEntry.data.clientUpdatedAt as string);
      if (localMs > remoteMs + 5000) {
        mergedProjects.push(localProj);
        await pushProjectToCloud(localProj, String(remoteEntry.data.driveFileId ?? ''));
      } else {
        projectsChangedLocally = true;
      }
      continue;
    }

    const remoteProj = await hydrateRemoteProject(remoteEntry);
    if (!remoteProj) {
      mergedProjects.push(localProj);
      continue;
    }

    const remoteHash = fnvHash(JSON.stringify(remoteProj));
    if (localHash === remoteHash) {
      cursor.projectHashes[remoteEntry.docId] = localHash;
      mergedProjects.push(localProj);
      continue;
    }

    const resolution = params.conflictResolutions?.[localProj.id];
    if (resolution === 'useCloud') {
      mergedProjects.push(remoteProj);
      cursor.projectHashes[remoteEntry.docId] = remoteHash;
      projectsChangedLocally = true;
      summary.pulledProjects += 1;
      continue;
    }
    if (resolution === 'keepLocal') {
      mergedProjects.push(localProj);
      await pushProjectToCloud(localProj, String(remoteEntry.data.driveFileId ?? ''));
      continue;
    }
    if (resolution === 'keepBoth') {
      const duplicateLocal: GameProject = {
        ...localProj,
        id: cloneSafeId('proj'),
        name: `${localProj.name} (Local Copy)`,
        updatedAt: new Date().toISOString(),
      };
      mergedProjects.push(remoteProj, duplicateLocal);
      await pushProjectToCloud(duplicateLocal);
      cursor.projectHashes[remoteEntry.docId] = remoteHash;
      projectsChangedLocally = true;
      summary.pulledProjects += 1;
      continue;
    }

    const baselineHash = cursor.projectHashes[remoteEntry.docId];
    const localChangedSinceBaseline = !baselineHash || baselineHash !== localHash;
    const remoteChangedSinceBaseline = !baselineHash || baselineHash !== remoteHash;
    const localMs = safeTimestampMs(localProj.updatedAt);
    const remoteMs = safeTimestampMs(remoteProj.updatedAt || (remoteEntry.data.clientUpdatedAt as string));

    // Fresh sign-in / both diverged with meaningful edits
    if (
      baselineHash &&
      localChangedSinceBaseline &&
      remoteChangedSinceBaseline &&
      Math.abs(localMs - remoteMs) < 300_000
    ) {
      mergedProjects.push(localProj);
      summary.conflicts.push({
        id: localProj.id,
        kind: 'project',
        name: localProj.name,
        localUpdatedAt: localProj.updatedAt,
        cloudUpdatedAt: remoteProj.updatedAt || String(remoteEntry.data.clientUpdatedAt || ''),
        localProject: localProj,
        cloudProject: remoteProj,
        cloudDocId: remoteEntry.docId,
      });
      continue;
    }

    if (remoteMs > localMs) {
      mergedProjects.push(remoteProj);
      cursor.projectHashes[remoteEntry.docId] = remoteHash;
      projectsChangedLocally = true;
      summary.pulledProjects += 1;
    } else {
      mergedProjects.push(localProj);
      await pushProjectToCloud(localProj, String(remoteEntry.data.driveFileId ?? ''));
    }
  }

  // Pull cloud-only projects
  for (const remoteEntry of remoteProjectDocs) {
    if (remoteEntry.data.deleted === true) continue;
    const hydrated = await hydrateRemoteProject(remoteEntry);
    if (!hydrated) continue;
    if (handledProjIds.has(hydrated.id) || localProjMap.has(hydrated.id)) continue;
    handledProjIds.add(hydrated.id);
    mergedProjects.push(hydrated);
    cursor.projectHashes[remoteEntry.docId] = fnvHash(JSON.stringify(hydrated));
    projectsChangedLocally = true;
    summary.pulledProjects += 1;
  }

  if (projectsChangedLocally && mergedProjects.length > 0) {
    mergedProjects.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    params.applyProjects?.(mergedProjects);
  }

  // =========================================================
  // 2. SYNC 3D ASSETS (Body Map Pins, Face Rigs, GLB in Drive)
  // =========================================================
  const assetsPath = `users/${uid}/assets`;
  let remoteAssetDocs: Array<{ docId: string; data: Record<string, unknown> }> = [];
  try {
    const snap = await getDocs(
      query(collection(db, assetsPath), where('ownerId', '==', uid), limit(500))
    );
    remoteAssetDocs = snap.docs.map((d) => ({
      docId: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, assetsPath);
  }

  const assetMap = new Map<string, CustomAssetMeta>(localAssets.map((a) => [a.id, a]));
  const remoteAssetById = new Map<string, { docId: string; data: Record<string, unknown> }>();
  for (const r of remoteAssetDocs) {
    const origId =
      typeof (r.data.meta as { id?: unknown } | undefined)?.id === 'string'
        ? ((r.data.meta as { id: string }).id)
        : String(r.data.assetId || r.docId);
    remoteAssetById.set(origId, r);
  }

  let assetsChangedLocally = false;

  for (const asset of localAssets) {
    const safeDocId = toSafeFirestoreDocId(asset.id, 'asset');
    const remote = remoteAssetById.get(asset.id) ?? remoteAssetDocs.find((r) => r.docId === safeDocId);
    const localUpdatedAt = asset.createdAt || new Date().toISOString();
    const { slimMeta, hasOverflow } = sanitizeAssetMetaForFirestore(asset);
    const metaHash = fnvHash(JSON.stringify(asset));
    const remoteDriveId = typeof remote?.data?.driveFileId === 'string' ? remote.data.driveFileId : '';

    if (remote && remote.data.deleted === true) continue;

    // Ensure GLB is uploaded to Google Drive if missing on cloud
    let driveFileId = remoteDriveId;
    if (!driveFileId && accessToken && folderTree) {
      const buf = await getAssetBlob(asset.id);
      if (buf) {
        const uploaded = await upsertBlobToDrive({
          accessToken,
          filename: `${safeDocId}.glb`,
          blob: new Blob([buf], { type: 'model/gltf-binary' }),
          mimeType: 'model/gltf-binary',
          folderId: folderTree.models,
        });
        driveFileId = uploaded.id;
      }
    } else if (!driveFileId && !accessToken) {
      const buf = await getAssetBlob(asset.id);
      if (buf) summary.driveNeedsReconnect = true;
    }

    const remoteMetaDecoded = remote
      ? decodeFirestoreSafeValue<CustomAssetMeta>(remote.data.meta)
      : null;
    const remoteMetaHash = remoteMetaDecoded ? fnvHash(JSON.stringify(remoteMetaDecoded)) : '';
    const prevCursorHash = cursor.assetHashes[safeDocId];

    // Push if new on cloud or local metadata updated and differs from cloud
    if (!remote || (metaHash !== prevCursorHash && metaHash !== remoteMetaHash) || (driveFileId && driveFileId !== remoteDriveId)) {
      let overflowDriveId = '';
      if (hasOverflow && accessToken && folderTree) {
        const overflowFile = await upsertBlobToDrive({
          accessToken,
          filename: `${safeDocId}.meta.json`,
          blob: new Blob([JSON.stringify(asset)], { type: 'application/json' }),
          mimeType: 'application/json',
          folderId: folderTree.models,
        });
        overflowDriveId = overflowFile.id;
      }
      const metaToStore = overflowDriveId
        ? { ...slimMeta, driveOverflowMetaId: overflowDriveId }
        : slimMeta;
      const fields = {
        ownerId: uid,
        assetId: safeDocId,
        name: clampString(asset.name || 'Custom Asset', MAX_PROJECT_NAME_LEN, 'Custom Asset'),
        category: clampString(asset.category || 'character', MAX_CATEGORY_LEN, 'character'),
        byteSize: Math.max(0, Math.min(200_000_000, Math.round(asset.byteSize || 0))),
        driveFileId: clampString(driveFileId, MAX_DRIVE_ID_LEN),
        clientUpdatedAt: clampString(localUpdatedAt, MAX_ISO_LEN, new Date().toISOString()),
        meta: encodeFirestoreSafeValue(metaToStore) as Record<string, unknown>,
        deleted: false,
        updatedAt: serverTimestamp(),
      };
      const ref = doc(db, assetsPath, safeDocId);
      const docPath = `${assetsPath}/${safeDocId}`;
      try {
        if (!remote) {
          await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
        } else {
          await updateDoc(ref, fields);
        }
        cursor.assetHashes[safeDocId] = metaHash;
        summary.pushedAssets += 1;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, docPath);
      }
    } else if (remote && remoteMetaDecoded && remoteMetaHash !== metaHash && remoteMetaHash !== prevCursorHash) {
      // Cloud metadata is newer or updated from another device -> merge onto local asset!
      const mergedMeta: CustomAssetMeta = {
        ...asset,
        ...remoteMetaDecoded,
      };
      await updateAssetMetaRecord(mergedMeta);
      assetMap.set(mergedMeta.id, mergedMeta);
      cursor.assetHashes[safeDocId] = fnvHash(JSON.stringify(mergedMeta));
      assetsChangedLocally = true;
      summary.pulledAssets += 1;
    } else {
      cursor.assetHashes[safeDocId] = metaHash;
    }
  }

  // Pull cloud-only assets & download their .glb from Google Drive!
  for (const r of remoteAssetDocs) {
    if (r.data.deleted === true) continue;
    let remoteMeta = decodeFirestoreSafeValue<CustomAssetMeta & { driveOverflowMetaId?: string }>(
      r.data.meta
    );
    if (!remoteMeta || typeof remoteMeta.id !== 'string') continue;

    if (remoteMeta.driveOverflowMetaId && accessToken) {
      try {
        remoteMeta = await downloadDriveJsonFile<CustomAssetMeta>(
          accessToken,
          remoteMeta.driveOverflowMetaId
        );
      } catch {
        summary.driveNeedsReconnect = true;
      }
    }
    const existingLocal = assetMap.get(remoteMeta.id);
    const localBlob = await getAssetBlob(remoteMeta.id);
    const driveFileId = typeof r.data.driveFileId === 'string' ? r.data.driveFileId : '';

    if (!existingLocal || !localBlob) {
      if (driveFileId) {
        if (!accessToken) {
          summary.driveNeedsReconnect = true;
          continue;
        }
        try {
          const glbBuffer = await downloadDriveFileAsArrayBuffer(accessToken, driveFileId);
          await saveAssetRecord(remoteMeta, glbBuffer);
          assetMap.set(remoteMeta.id, remoteMeta);
          cursor.assetHashes[r.docId] = fnvHash(JSON.stringify(remoteMeta));
          assetsChangedLocally = true;
          summary.pulledAssets += 1;
        } catch {
          summary.driveNeedsReconnect = true;
        }
      }
    }
  }

  if (assetsChangedLocally) {
    params.applyAssets?.(
      Array.from(assetMap.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      )
    );
  }

  // =========================================================
  // 3. SYNC CUSTOM MOTION PRESETS & MOTION VAULT
  // =========================================================
  const localMotionVault = await loadMotionVault();
  const motionsPath = `users/${uid}/motionPresets`;
  let remoteMotionDocs: Array<{ docId: string; data: Record<string, unknown> }> = [];
  try {
    const snap = await getDocs(
      query(collection(db, motionsPath), where('ownerId', '==', uid), limit(500))
    );
    remoteMotionDocs = snap.docs.map((d) => ({
      docId: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, motionsPath);
  }

  const motionPresetMap = new Map<string, CustomMotionPreset>(
    localMotionVault.presets.map((p) => [p.id, p])
  );
  const remoteMotionById = new Map<string, { docId: string; data: Record<string, unknown> }>();
  for (const r of remoteMotionDocs) {
    const origId =
      typeof (r.data.preset as { id?: unknown } | undefined)?.id === 'string'
        ? ((r.data.preset as { id: string }).id)
        : String(r.data.presetId || r.docId);
    remoteMotionById.set(origId, r);
  }

  let motionVaultDirty = false;
  for (const preset of localMotionVault.presets) {
    const safeDocId = toSafeFirestoreDocId(preset.id, 'motion');
    const remote =
      remoteMotionById.get(preset.id) ?? remoteMotionDocs.find((r) => r.docId === safeDocId);
    const hash = fnvHash(JSON.stringify(preset));
    if (remote && cursor.motionHashes[safeDocId] === hash) continue;
    if (remote && remote.data.deleted === true) {
      motionPresetMap.delete(preset.id);
      delete cursor.motionHashes[safeDocId];
      motionVaultDirty = true;
      continue;
    }

    const encodedPreset = encodeFirestoreSafeValue(preset) as Record<string, unknown>;
    const byteSize = measureJsonBytes(encodedPreset);
    const useDrive = byteSize > FIRESTORE_SAFE_JSON_LIMIT_BYTES;
    let driveFileId = typeof remote?.data?.driveFileId === 'string' ? remote.data.driveFileId : '';
    if (useDrive) {
      if (!accessToken || !folderTree) {
        summary.driveNeedsReconnect = true;
        continue;
      }
      const uploaded = await upsertBlobToDrive({
        accessToken,
        existingFileId: driveFileId || undefined,
        filename: `${safeDocId}.motion.json`,
        blob: new Blob([JSON.stringify(preset)], { type: 'application/json' }),
        mimeType: 'application/json',
        folderId: folderTree.motions,
      });
      driveFileId = uploaded.id;
    }

    const ref = doc(db, motionsPath, safeDocId);
    const fields = {
      ownerId: uid,
      presetId: safeDocId,
      name: clampString(preset.name || 'Custom Motion', MAX_PROJECT_NAME_LEN, 'Custom Motion'),
      storageMode: useDrive ? 'drive' : 'firestore',
      driveFileId: clampString(driveFileId, MAX_DRIVE_ID_LEN),
      clientUpdatedAt: clampString(
        localMotionVault.updatedAt || new Date().toISOString(),
        MAX_ISO_LEN,
        new Date().toISOString()
      ),
      preset: useDrive ? {} : encodedPreset,
      deleted: false,
      updatedAt: serverTimestamp(),
    };
    try {
      if (!remote) {
        await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, fields);
      }
      cursor.motionHashes[safeDocId] = hash;
      summary.pushedMotions += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${motionsPath}/${safeDocId}`);
    }
  }

  for (const r of remoteMotionDocs) {
    if (r.data.deleted === true) {
      const origId =
        typeof (r.data.preset as { id?: unknown } | undefined)?.id === 'string'
          ? (r.data.preset as { id: string }).id
          : String(r.data.presetId || r.docId);
      if (motionPresetMap.has(origId)) {
        motionPresetMap.delete(origId);
        delete cursor.motionHashes[r.docId];
        motionVaultDirty = true;
      }
      continue;
    }
    let remotePreset: CustomMotionPreset | null = null;
    if (r.data.storageMode === 'drive' && typeof r.data.driveFileId === 'string' && r.data.driveFileId) {
      if (!accessToken) {
        summary.driveNeedsReconnect = true;
        continue;
      }
      try {
        remotePreset = await downloadDriveJsonFile<CustomMotionPreset>(
          accessToken,
          r.data.driveFileId
        );
      } catch {
        summary.driveNeedsReconnect = true;
      }
    } else {
      remotePreset = decodeFirestoreSafeValue<CustomMotionPreset>(r.data.preset);
    }
    if (!remotePreset || typeof remotePreset.id !== 'string') continue;
    if (!motionPresetMap.has(remotePreset.id)) {
      motionPresetMap.set(remotePreset.id, remotePreset);
      cursor.motionHashes[r.docId] = fnvHash(JSON.stringify(remotePreset));
      motionVaultDirty = true;
      summary.pulledMotions += 1;
    }
  }

  // =========================================================
  // 4. SYNC MEDIA BLOBS (Textures, Voiceovers, Custom Audio)
  // =========================================================
  const mediaPath = `users/${uid}/mediaBlobs`;
  let remoteMediaDocs: Array<{ docId: string; data: Record<string, unknown> }> = [];
  try {
    const snap = await getDocs(
      query(collection(db, mediaPath), where('ownerId', '==', uid), limit(500))
    );
    remoteMediaDocs = snap.docs.map((d) => ({
      docId: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, mediaPath);
  }
  const remoteMediaByDocId = new Map(remoteMediaDocs.map((r) => [r.docId, r]));

  const localTextures = await listTextureMetas();
  const textureMap = new Map<string, CustomTextureAssetMeta>(localTextures.map((t) => [t.id, t]));
  const localVoices = await listVoiceMetas();
  const localAudios = (await listAudioMetas()).filter((a) => a.source !== 'library');

  type MediaEntry =
    | { kind: 'texture'; id: string; name: string; mimeType: string; byteSize: number; updatedAt: string; meta: CustomTextureAssetMeta }
    | { kind: 'voice'; id: string; name: string; mimeType: string; byteSize: number; updatedAt: string; meta: VoiceClipMeta }
    | { kind: 'audio'; id: string; name: string; mimeType: string; byteSize: number; updatedAt: string; meta: AudioClipMeta };

  const localMediaEntries: MediaEntry[] = [
    ...localTextures.map((t) => ({
      kind: 'texture' as const,
      id: t.id,
      name: t.name,
      mimeType: 'image/png',
      byteSize: t.byteSize || 0,
      updatedAt: t.createdAt || new Date().toISOString(),
      meta: t,
    })),
    ...localVoices.map((v) => ({
      kind: 'voice' as const,
      id: v.id,
      name: v.name || 'Voice Clip',
      mimeType: v.mimeType || 'audio/webm',
      byteSize: v.byteSize || 0,
      updatedAt: v.createdAt || new Date().toISOString(),
      meta: v,
    })),
    ...localAudios.map((a) => ({
      kind: 'audio' as const,
      id: a.id,
      name: a.name || 'Audio Clip',
      mimeType: a.mimeType || 'audio/wav',
      byteSize: a.byteSize || 0,
      updatedAt: a.createdAt || new Date().toISOString(),
      meta: a,
    })),
  ];

  const seenMediaIds = new Set<string>();
  for (const item of localMediaEntries) {
    const safeDocId = toSafeFirestoreDocId(`${item.kind}_${item.id}`, item.kind);
    seenMediaIds.add(safeDocId);
    const hash = fnvHash(JSON.stringify(item.meta));
    const remote = remoteMediaByDocId.get(safeDocId);
    let driveFileId = typeof remote?.data?.driveFileId === 'string' ? remote.data.driveFileId : '';

    if (remote && cursor.mediaHashes[safeDocId] === hash && driveFileId) continue;

    if (!driveFileId) {
      if (!accessToken || !folderTree) {
        summary.driveNeedsReconnect = true;
        continue;
      }
      let buf: ArrayBuffer | null = null;
      let mime = item.mimeType;
      if (item.kind === 'texture') {
        const rec = await getTextureBlobRecord(item.id);
        buf = rec?.buffer ?? null;
        mime = rec?.mimeType ?? mime;
      } else if (item.kind === 'voice') {
        const rec = await getVoiceBlobRecord(item.id);
        buf = rec?.buffer ?? null;
        mime = rec?.mimeType ?? mime;
      } else {
        const rec = await getAudioBlobRecord(item.id);
        buf = rec?.buffer ?? null;
        mime = rec?.mimeType ?? mime;
      }
      if (!buf) continue;
      const targetFolder = item.kind === 'texture' ? folderTree.textures : folderTree.audio;
      const uploaded = await upsertBlobToDrive({
        accessToken,
        filename: `${safeDocId}.bin`,
        blob: new Blob([buf], { type: mime }),
        mimeType: mime,
        folderId: targetFolder,
      });
      driveFileId = uploaded.id;
    }

    const ref = doc(db, mediaPath, safeDocId);
    const fields = {
      ownerId: uid,
      blobId: safeDocId,
      kind: item.kind,
      name: clampString(item.name, MAX_PROJECT_NAME_LEN, 'Media Asset'),
      mimeType: clampString(item.mimeType, MAX_MIME_LEN, 'application/octet-stream'),
      byteSize: Math.max(0, Math.min(100_000_000, Math.round(item.byteSize))),
      driveFileId: clampString(driveFileId, MAX_DRIVE_ID_LEN),
      clientUpdatedAt: clampString(item.updatedAt, MAX_ISO_LEN, new Date().toISOString()),
      meta: encodeFirestoreSafeValue(item.meta) as Record<string, unknown>,
      deleted: false,
      updatedAt: serverTimestamp(),
    };
    try {
      if (!remote) {
        await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, fields);
      }
      cursor.mediaHashes[safeDocId] = hash;
      summary.pushedMedia += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${mediaPath}/${safeDocId}`);
    }
  }

  let texturesChangedLocally = false;
  for (const r of remoteMediaDocs) {
    if (r.data.deleted === true) continue;
    if (seenMediaIds.has(r.docId)) continue;
    const kind = r.data.kind;
    const driveFileId = typeof r.data.driveFileId === 'string' ? r.data.driveFileId : '';
    const mimeType = typeof r.data.mimeType === 'string' ? r.data.mimeType : 'application/octet-stream';
    if (!driveFileId) continue;
    if (!accessToken) {
      summary.driveNeedsReconnect = true;
      continue;
    }
    try {
      const buffer = await downloadDriveFileAsArrayBuffer(accessToken, driveFileId);
      if (kind === 'texture') {
        const meta = decodeFirestoreSafeValue<CustomTextureAssetMeta>(r.data.meta);
        if (meta?.id) {
          await saveTextureRecord(meta, buffer, mimeType);
          textureMap.set(meta.id, meta);
          texturesChangedLocally = true;
          summary.pulledMedia += 1;
        }
      } else if (kind === 'voice') {
        const meta = decodeFirestoreSafeValue<VoiceClipMeta>(r.data.meta);
        if (meta?.id) {
          await saveVoiceRecord(meta, buffer);
          summary.pulledMedia += 1;
        }
      } else if (kind === 'audio') {
        const meta = decodeFirestoreSafeValue<AudioClipMeta>(r.data.meta);
        if (meta?.id) {
          await saveAudioRecord(meta, buffer);
          summary.pulledMedia += 1;
        }
      }
    } catch {
      summary.driveNeedsReconnect = true;
    }
  }

  if (texturesChangedLocally) {
    params.applyTextures?.(
      Array.from(textureMap.values()).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
    );
  }

  // =========================================================
  // 5. SYNC STUDIO DOCS (Motion Slots/Sequences, Gesture Vault, Walk/Action Overrides, Voice Cards, Face Calibration, Saved Presets)
  // =========================================================
  const studioDocsPath = `users/${uid}/studioDocs`;
  let remoteStudioDocs: Array<{ docId: string; data: Record<string, unknown> }> = [];
  try {
    const snap = await getDocs(
      query(collection(db, studioDocsPath), where('ownerId', '==', uid), limit(100))
    );
    remoteStudioDocs = snap.docs.map((d) => ({
      docId: d.id,
      data: d.data() as Record<string, unknown>,
    }));
  } catch (error) {
    handleSyncFirestoreError(error, OperationType.LIST, studioDocsPath);
  }
  const remoteStudioById = new Map(remoteStudioDocs.map((d) => [d.docId, d]));

  const localGestureVault = await loadStoryGestureVault();
  const localSavedPresets = await listSavedPresets();
  const extrasBucketDocs = collectStudioConfigDocs();

  const studioPayloads: Record<string, { updatedAt: string; payload: Record<string, unknown> }> = {
    motionVaultMeta: {
      updatedAt: localMotionVault.updatedAt || '',
      payload: {
        sequences: localMotionVault.sequences,
        heroMotionSlots: localMotionVault.heroMotionSlots,
        npcMotionSlots: localMotionVault.npcMotionSlots,
        buddyMotionSlots: localMotionVault.buddyMotionSlots,
        baddieMotionSlots: localMotionVault.baddieMotionSlots,
        contextualObjectMotions: localMotionVault.contextualObjectMotions,
      },
    },
    gestureVault: {
      updatedAt: localGestureVault.updatedAt || '',
      payload: localGestureVault as unknown as Record<string, unknown>,
    },
    savedPresets: {
      updatedAt: localSavedPresets[0]?.updatedAt || '',
      payload: { presets: localSavedPresets },
    },
    ...extrasBucketDocs,
  };

  for (const [docKey, localDoc] of Object.entries(studioPayloads)) {
    const safeDocId = toSafeFirestoreDocId(docKey, 'studio');
    const remote = remoteStudioById.get(safeDocId);
    const localHash = fnvHash(JSON.stringify(localDoc.payload));

    let remotePayload: Record<string, unknown> | null = null;
    if (remote) {
      if (remote.data.storageMode === 'drive' && typeof remote.data.driveFileId === 'string' && remote.data.driveFileId) {
        if (accessToken) {
          try {
            remotePayload = await downloadDriveJsonFile<Record<string, unknown>>(
              accessToken,
              remote.data.driveFileId
            );
          } catch {
            summary.driveNeedsReconnect = true;
          }
        } else {
          summary.driveNeedsReconnect = true;
        }
      } else {
        remotePayload = decodeFirestoreSafeValue<Record<string, unknown>>(remote.data.data);
      }
    }

    const remoteHash = remotePayload ? fnvHash(JSON.stringify(remotePayload)) : '';
    const localMs = safeTimestampMs(localDoc.updatedAt);
    const remoteMs = safeTimestampMs(remote?.data?.clientUpdatedAt as string);
    const prevHash = cursor.studioDocHashes[safeDocId];

    // If cloud has data and differs from local, merge additive/newer data cleanly
    if (remote && remotePayload && remoteHash !== localHash && (remoteMs > localMs || localMs === 0 || prevHash === localHash)) {
      if (docKey === 'motionVaultMeta') {
        const metaObj = remotePayload as Partial<StoredMotionVault>;
        const nextVault: StoredMotionVault = {
          presets: Array.from(motionPresetMap.values()),
          sequences: Array.isArray(metaObj.sequences) && metaObj.sequences.length > 0
            ? metaObj.sequences
            : localMotionVault.sequences,
          heroMotionSlots: { ...(metaObj.heroMotionSlots ?? {}), ...localMotionVault.heroMotionSlots },
          npcMotionSlots: { ...(metaObj.npcMotionSlots ?? {}), ...localMotionVault.npcMotionSlots },
          buddyMotionSlots: { ...(metaObj.buddyMotionSlots ?? {}), ...localMotionVault.buddyMotionSlots },
          baddieMotionSlots: { ...(metaObj.baddieMotionSlots ?? {}), ...localMotionVault.baddieMotionSlots },
          contextualObjectMotions:
            Array.isArray(metaObj.contextualObjectMotions) && metaObj.contextualObjectMotions.length > 0
              ? metaObj.contextualObjectMotions
              : localMotionVault.contextualObjectMotions,
          updatedAt: new Date().toISOString(),
        };
        saveMotionVault(nextVault);
        motionVaultDirty = false;
      } else if (docKey === 'gestureVault') {
        const remoteGv = remotePayload as unknown as StoredGestureVault;
        saveStoryGestureVault({
          overrides: { ...(remoteGv.overrides ?? {}), ...localGestureVault.overrides },
          customPresets:
            Array.isArray(remoteGv.customPresets) && remoteGv.customPresets.length >= localGestureVault.customPresets.length
              ? remoteGv.customPresets
              : localGestureVault.customPresets,
          updatedAt: remoteGv.updatedAt || new Date().toISOString(),
        });
      } else if (docKey === 'savedPresets') {
        const remoteList = Array.isArray((remotePayload as { presets?: SavePresetEntry[] }).presets)
          ? ((remotePayload as { presets: SavePresetEntry[] }).presets)
          : [];
        if (remoteList.length > 0) {
          const mergedMap = new Map<string, SavePresetEntry>(
            remoteList.map((p) => [p.id, p])
          );
          for (const p of localSavedPresets) {
            if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
          }
          const mergedList = Array.from(mergedMap.values());
          await replaceAllPresetRecords(mergedList);
          params.applySavedPresets?.(mergedList);
        }
      } else if (docKey === 'studioExtras') {
        applyRemoteStudioExtras(remotePayload);
      }
      cursor.studioDocHashes[safeDocId] = remoteHash;
      continue;
    }

    // Otherwise push local to cloud if new or changed
    if (!remote || (localHash !== prevHash && localHash !== remoteHash)) {
      const encoded = encodeFirestoreSafeValue(localDoc.payload) as Record<string, unknown>;
      const bytes = measureJsonBytes(encoded);
      const useDrive = bytes > FIRESTORE_SAFE_JSON_LIMIT_BYTES;
      let driveFileId = typeof remote?.data?.driveFileId === 'string' ? remote.data.driveFileId : '';
      if (useDrive) {
        if (!accessToken || !folderTree) {
          summary.driveNeedsReconnect = true;
          continue;
        }
        const uploaded = await upsertBlobToDrive({
          accessToken,
          existingFileId: driveFileId || undefined,
          filename: `${safeDocId}.studio.json`,
          blob: new Blob([JSON.stringify(localDoc.payload)], { type: 'application/json' }),
          mimeType: 'application/json',
          folderId: folderTree.studio,
        });
        driveFileId = uploaded.id;
      }

      const ref = doc(db, studioDocsPath, safeDocId);
      const fields = {
        ownerId: uid,
        docId: safeDocId,
        clientUpdatedAt: clampString(
          localDoc.updatedAt || new Date().toISOString(),
          MAX_ISO_LEN,
          new Date().toISOString()
        ),
        storageMode: useDrive ? 'drive' : 'firestore',
        driveFileId: clampString(driveFileId, MAX_DRIVE_ID_LEN),
        data: useDrive ? {} : encoded,
        updatedAt: serverTimestamp(),
      };
      try {
        if (!remote) {
          await setDoc(ref, { ...fields, createdAt: serverTimestamp() });
        } else {
          await updateDoc(ref, fields);
        }
        cursor.studioDocHashes[safeDocId] = localHash;
      } catch (error) {
        handleSyncFirestoreError(error, OperationType.WRITE, `${studioDocsPath}/${safeDocId}`);
      }
    }
  }

  if (motionVaultDirty) {
    saveMotionVault({
      ...localMotionVault,
      presets: Array.from(motionPresetMap.values()),
      updatedAt: new Date().toISOString(),
    });
  }

  cursor.lastSyncedAt = summary.syncedAt;
  saveSyncCursor(cursor);
  return summary;
}

export async function softDeleteProjectInCloud(projectId: string): Promise<void> {
  if (isCloudQuotaPaused()) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const safeDocId = toSafeFirestoreDocId(projectId, 'proj');
  const path = `users/${uid}/projects/${safeDocId}`;
  const ref = doc(db, `users/${uid}/projects`, safeDocId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      clientUpdatedAt: new Date().toISOString(),
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExceededError(error)) {
      pauseCloudSyncForQuota();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hardDeleteProjectInCloud(projectId: string): Promise<void> {
  if (isCloudQuotaPaused()) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const safeDocId = toSafeFirestoreDocId(projectId, 'proj');
  const path = `users/${uid}/projects/${safeDocId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/projects`, safeDocId));
  } catch (error) {
    if (isQuotaExceededError(error)) {
      pauseCloudSyncForQuota();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function softDeleteMotionPresetInCloud(presetId: string): Promise<void> {
  if (!presetId || isCloudQuotaPaused()) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;
  const safeDocId = toSafeFirestoreDocId(presetId, 'motion');
  const path = `users/${uid}/motionPresets/${safeDocId}`;
  const ref = doc(db, `users/${uid}/motionPresets`, safeDocId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      clientUpdatedAt: new Date().toISOString(),
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExceededError(error)) {
      pauseCloudSyncForQuota();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteMotionPresetsInCloud(presetIds: string[]): Promise<void> {
  if (isCloudQuotaPaused()) return;
  const uniqueIds = Array.from(new Set(presetIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  await Promise.all(uniqueIds.map((id) => softDeleteMotionPresetInCloud(id)));
}
