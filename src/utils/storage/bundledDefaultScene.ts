import { readMakerZipAsBundleText } from './makerArchive';

export const BUNDLED_DEFAULT_SCENE_SIG_KEY = 'maker.bundledDefaultSceneSig.v1';
export const DEFAULT_SCENE_ARCHIVE_FILENAME = 'default-scene.storymaker.zip';

const FOLDER_HANDLES_DB_NAME = 'maker-default-scene-folder-db';
const FOLDER_HANDLES_DB_VERSION = 1;
const FOLDER_HANDLES_STORE = 'folders';
const DEFAULT_FOLDER_HANDLE_KEY = 'default_scene_folder';

interface FsWritableStream {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface FsFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsWritableStream>;
}

interface FsDirectoryHandle {
  name: string;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FsFileHandle>;
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

type FsWindow = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandle>;
};

export interface BundledDefaultSceneStatus {
  writable: boolean;
  filename: string | null;
  exists: boolean;
  bytes: number;
  repoPath: string | null;
  updatedAt: string | null;
  sceneName: string | null;
}

export interface LocalDefaultFolderInfo {
  supported: boolean;
  folderName: string | null;
  hasPermission: boolean;
  fileExists: boolean;
  fileBytes: number;
  fileUpdatedAt: string | null;
}

function isZipMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function supportsLocalDefaultFolder(): boolean {
  if (typeof window === 'undefined') return false;
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  return !inIframe && typeof (window as FsWindow).showDirectoryPicker === 'function';
}

function openFolderHandlesDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(FOLDER_HANDLES_DB_NAME, FOLDER_HANDLES_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FOLDER_HANDLES_STORE)) {
        db.createObjectStore(FOLDER_HANDLES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open default folder store'));
  });
}

async function getSavedFolderHandle(): Promise<FsDirectoryHandle | null> {
  try {
    const db = await openFolderHandlesDB();
    return await new Promise<FsDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(FOLDER_HANDLES_STORE, 'readonly');
      const req = tx.objectStore(FOLDER_HANDLES_STORE).get(DEFAULT_FOLDER_HANDLE_KEY);
      req.onsuccess = () => {
        const res = req.result as FsDirectoryHandle | undefined;
        resolve(res && typeof res.getFileHandle === 'function' ? res : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function putSavedFolderHandle(handle: FsDirectoryHandle): Promise<void> {
  const db = await openFolderHandlesDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FOLDER_HANDLES_STORE, 'readwrite');
    tx.objectStore(FOLDER_HANDLES_STORE).put(handle, DEFAULT_FOLDER_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function unlinkLocalDefaultFolder(): Promise<void> {
  try {
    const db = await openFolderHandlesDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FOLDER_HANDLES_STORE, 'readwrite');
      tx.objectStore(FOLDER_HANDLES_STORE).delete(DEFAULT_FOLDER_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best effort
  }
}

async function ensureFolderPermission(
  handle: FsDirectoryHandle,
  mode: 'read' | 'readwrite',
  allowPrompt: boolean
): Promise<boolean> {
  if (typeof handle.queryPermission !== 'function') return true;
  try {
    const status = await handle.queryPermission({ mode });
    if (status === 'granted') return true;
    if (!allowPrompt || typeof handle.requestPermission !== 'function') return false;
    const requested = await handle.requestPermission({ mode });
    return requested === 'granted';
  } catch {
    return false;
  }
}

export async function getLocalDefaultFolderInfo(): Promise<LocalDefaultFolderInfo> {
  const supported = supportsLocalDefaultFolder();
  if (!supported) {
    return {
      supported: false,
      folderName: null,
      hasPermission: false,
      fileExists: false,
      fileBytes: 0,
      fileUpdatedAt: null,
    };
  }
  const handle = await getSavedFolderHandle();
  if (!handle) {
    return {
      supported: true,
      folderName: null,
      hasPermission: false,
      fileExists: false,
      fileBytes: 0,
      fileUpdatedAt: null,
    };
  }
  const granted = await ensureFolderPermission(handle, 'read', false);
  if (!granted) {
    return {
      supported: true,
      folderName: handle.name,
      hasPermission: false,
      fileExists: false,
      fileBytes: 0,
      fileUpdatedAt: null,
    };
  }
  try {
    const fileHandle = await handle.getFileHandle(DEFAULT_SCENE_ARCHIVE_FILENAME, { create: false });
    const file = await fileHandle.getFile();
    return {
      supported: true,
      folderName: handle.name,
      hasPermission: true,
      fileExists: file.size > 0,
      fileBytes: file.size,
      fileUpdatedAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
    };
  } catch {
    return {
      supported: true,
      folderName: handle.name,
      hasPermission: true,
      fileExists: false,
      fileBytes: 0,
      fileUpdatedAt: null,
    };
  }
}

export async function assignLocalDefaultFolderAndSave(
  blob: Blob
): Promise<{ ok: boolean; cancelled?: boolean; folderName?: string; error?: string }> {
  const win = window as FsWindow;
  if (!supportsLocalDefaultFolder() || typeof win.showDirectoryPicker !== 'function') {
    return {
      ok: false,
      error: 'Direct local folder access requires standalone Chrome or Edge.',
    };
  }
  let dirHandle: FsDirectoryHandle;
  try {
    dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: 'Could not open folder picker.' };
  }
  try {
    const fileHandle = await dirHandle.getFileHandle(DEFAULT_SCENE_ARCHIVE_FILENAME, {
      create: true,
    });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    await putSavedFolderHandle(dirHandle);
    return { ok: true, folderName: dirHandle.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not write default scene to that folder.',
    };
  }
}

export async function saveDefaultSceneToLinkedFolder(
  blob: Blob,
  allowPrompt = true
): Promise<{ ok: boolean; folderName?: string; needsFolder?: boolean; error?: string }> {
  if (!supportsLocalDefaultFolder()) {
    return { ok: false, needsFolder: true };
  }
  const dirHandle = await getSavedFolderHandle();
  if (!dirHandle) {
    return { ok: false, needsFolder: true };
  }
  const granted = await ensureFolderPermission(dirHandle, 'readwrite', allowPrompt);
  if (!granted) {
    return { ok: false, error: 'Permission to write to the default folder was denied.' };
  }
  try {
    const fileHandle = await dirHandle.getFileHandle(DEFAULT_SCENE_ARCHIVE_FILENAME, {
      create: true,
    });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { ok: true, folderName: dirHandle.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not update default scene in that folder.',
    };
  }
}

export async function readDefaultSceneFromLinkedFolder(
  allowPrompt = false
): Promise<{
  status: 'none' | 'loaded' | 'no-permission';
  bundleText?: string;
  filename?: string;
  signature?: string;
  folderName?: string;
}> {
  if (!supportsLocalDefaultFolder()) return { status: 'none' };
  const dirHandle = await getSavedFolderHandle();
  if (!dirHandle) return { status: 'none' };
  const granted = await ensureFolderPermission(dirHandle, 'read', allowPrompt);
  if (!granted) {
    return { status: 'no-permission', folderName: dirHandle.name };
  }
  try {
    const fileHandle = await dirHandle.getFileHandle(DEFAULT_SCENE_ARCHIVE_FILENAME, {
      create: false,
    });
    const file = await fileHandle.getFile();
    if (file.size < 64) return { status: 'none' };
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!isZipMagic(head)) return { status: 'none' };
    const bundleText = await readMakerZipAsBundleText(file);
    return {
      status: 'loaded',
      bundleText,
      filename: DEFAULT_SCENE_ARCHIVE_FILENAME,
      signature: `local:${dirHandle.name}:${file.size}:${file.lastModified}`,
      folderName: dirHandle.name,
    };
  } catch {
    return { status: 'none' };
  }
}

export async function fetchDefaultSceneStatus(): Promise<BundledDefaultSceneStatus> {
  try {
    const res = await fetch('/api/defaults/scene/status', { cache: 'no-cache' });
    if (!res.ok) {
      return {
        writable: false,
        filename: null,
        exists: false,
        bytes: 0,
        repoPath: null,
        updatedAt: null,
        sceneName: null,
      };
    }
    const data = (await res.json()) as Partial<BundledDefaultSceneStatus>;
    return {
      writable: Boolean(data.writable),
      filename: typeof data.filename === 'string' ? data.filename : null,
      exists: Boolean(data.exists),
      bytes: typeof data.bytes === 'number' ? data.bytes : 0,
      repoPath: typeof data.repoPath === 'string' ? data.repoPath : null,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      sceneName: typeof data.sceneName === 'string' ? data.sceneName : null,
    };
  } catch {
    return {
      writable: false,
      filename: null,
      exists: false,
      bytes: 0,
      repoPath: null,
      updatedAt: null,
      sceneName: null,
    };
  }
}

export async function fetchBundledDefaultScene(
  existingSig?: string | null
): Promise<
  | { status: 'none' }
  | { status: 'unchanged'; signature: string }
  | { status: 'loaded'; bundleText: string; filename: string; signature: string; sceneName?: string }
> {
  if (typeof fetch !== 'function') return { status: 'none' };

  let filename: string | null = null;
  let updatedAt: string | null = null;
  let sceneName: string | undefined;

  try {
    const manifestRes = await fetch('/defaults/manifest.json', { cache: 'no-cache' });
    if (manifestRes.ok) {
      const text = await manifestRes.text();
      if (text.trim().startsWith('{')) {
        const parsed = JSON.parse(text) as {
          defaultSceneFile?: unknown;
          defaultSceneUpdatedAt?: unknown;
          defaultSceneName?: unknown;
        };
        if (typeof parsed.defaultSceneFile === 'string' && parsed.defaultSceneFile.trim()) {
          filename = parsed.defaultSceneFile.trim().replace(/^\/+/, '');
        }
        if (typeof parsed.defaultSceneUpdatedAt === 'string') {
          updatedAt = parsed.defaultSceneUpdatedAt;
        }
        if (typeof parsed.defaultSceneName === 'string') {
          sceneName = parsed.defaultSceneName;
        }
      }
    }
  } catch {
    return { status: 'none' };
  }

  if (!filename || filename.includes('..') || !filename.toLowerCase().endsWith('.zip')) {
    return { status: 'none' };
  }

  try {
    const res = await fetch(`/defaults/${encodeURIComponent(filename)}`, { cache: 'no-cache' });
    if (!res.ok) return { status: 'none' };
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.byteLength < 64 || !isZipMagic(bytes)) {
      return { status: 'none' };
    }
    const signature = `bundled:${filename}:${bytes.byteLength}:${updatedAt ?? ''}`;
    if (existingSig && existingSig === signature) {
      return { status: 'unchanged', signature };
    }
    const file = new File([buf], filename, { type: 'application/zip' });
    const bundleText = await readMakerZipAsBundleText(file);
    return { status: 'loaded', bundleText, filename, signature, sceneName };
  } catch {
    return { status: 'none' };
  }
}

export async function saveDefaultSceneToServer(
  blob: Blob,
  sceneName: string
): Promise<{
  ok: boolean;
  filename?: string;
  bytes?: number;
  repoPath?: string;
  updatedAt?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/defaults/scene', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/zip',
        'x-requested-with': 'MakerStudio',
        'x-scene-filename': sceneName,
      },
      body: blob,
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      filename?: string;
      bytes?: number;
      repoPath?: string;
      updatedAt?: string;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error || 'Could not save default scene to app folder.' };
    }
    return {
      ok: true,
      filename: payload.filename,
      bytes: payload.bytes,
      repoPath: payload.repoPath,
      updatedAt: payload.updatedAt,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error saving default scene.',
    };
  }
}

export async function clearDefaultSceneOnServer(): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/defaults/scene', {
      method: 'DELETE',
      headers: {
        'x-requested-with': 'MakerStudio',
      },
    });
    const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error || 'Could not clear built-in default scene.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error clearing default scene.',
    };
  }
}
