import { readMakerZipAsBundleText } from './makerArchive';
import {
  parseBundledCharacterPayload,
  type LoadedBundledDefaultCharacter,
} from './bundledDefaultCharacter';
import { isLocalCharacterFilename, isLocalSceneFilename } from './startupDefaults';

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
  kind?: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsWritableStream>;
}

interface FsDirectoryHandle {
  kind?: 'directory';
  name: string;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FsFileHandle>;
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  values?: () => AsyncIterable<FsFileHandle | { kind?: string; name: string }>;
}

type FsWindow = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandle>;
};

export interface LocalFolderFileEntry {
  name: string;
  bytes: number;
  updatedAt: string | null;
}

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
  characterFiles: LocalFolderFileEntry[];
  sceneFiles: LocalFolderFileEntry[];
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

async function scanFolderFiles(
  handle: FsDirectoryHandle
): Promise<{ characterFiles: LocalFolderFileEntry[]; sceneFiles: LocalFolderFileEntry[] }> {
  const characterFiles: LocalFolderFileEntry[] = [];
  const sceneFiles: LocalFolderFileEntry[] = [];
  if (typeof handle.values !== 'function') {
    return { characterFiles, sceneFiles };
  }
  try {
    for await (const entry of handle.values()) {
      if (entry.kind && entry.kind !== 'file') continue;
      const name = entry.name;
      if (!name || name.startsWith('.')) continue;
      const isChar = isLocalCharacterFilename(name);
      const isScene = isLocalSceneFilename(name);
      if (!isChar && !isScene) continue;
      let bytes = 0;
      let updatedAt: string | null = null;
      try {
        const fh = entry as FsFileHandle;
        if (typeof fh.getFile === 'function') {
          const file = await fh.getFile();
          bytes = file.size;
          updatedAt = file.lastModified ? new Date(file.lastModified).toISOString() : null;
        }
      } catch {
        // Leave size/date empty if unreadable
      }
      if (isChar) {
        characterFiles.push({ name, bytes, updatedAt });
      } else if (isScene) {
        sceneFiles.push({ name, bytes, updatedAt });
      }
    }
  } catch {
    // Best effort scan
  }
  characterFiles.sort((a, b) => a.name.localeCompare(b.name));
  sceneFiles.sort((a, b) => a.name.localeCompare(b.name));
  return { characterFiles, sceneFiles };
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
      characterFiles: [],
      sceneFiles: [],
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
      characterFiles: [],
      sceneFiles: [],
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
      characterFiles: [],
      sceneFiles: [],
    };
  }
  const { characterFiles, sceneFiles } = await scanFolderFiles(handle);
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
      characterFiles,
      sceneFiles,
    };
  } catch {
    const fallbackScene = sceneFiles[0] ?? null;
    return {
      supported: true,
      folderName: handle.name,
      hasPermission: true,
      fileExists: Boolean(fallbackScene && fallbackScene.bytes > 0),
      fileBytes: fallbackScene?.bytes ?? 0,
      fileUpdatedAt: fallbackScene?.updatedAt ?? null,
      characterFiles,
      sceneFiles,
    };
  }
}

export async function pickLocalDefaultFolder(): Promise<{
  ok: boolean;
  cancelled?: boolean;
  folderName?: string;
  error?: string;
}> {
  const win = window as FsWindow;
  if (!supportsLocalDefaultFolder() || typeof win.showDirectoryPicker !== 'function') {
    return {
      ok: false,
      error: 'Direct local folder access requires standalone Chrome, Edge, or Brave.',
    };
  }
  let dirHandle: FsDirectoryHandle;
  try {
    dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, cancelled: true };
    }
    try {
      dirHandle = await win.showDirectoryPicker({ mode: 'read' });
    } catch (innerErr) {
      if (innerErr instanceof DOMException && innerErr.name === 'AbortError') {
        return { ok: false, cancelled: true };
      }
      return { ok: false, error: 'Could not open folder picker.' };
    }
  }
  try {
    await putSavedFolderHandle(dirHandle);
    return { ok: true, folderName: dirHandle.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not remember that folder.',
    };
  }
}

export async function requestLocalFolderPermission(): Promise<{
  ok: boolean;
  folderName?: string;
  error?: string;
}> {
  if (!supportsLocalDefaultFolder()) {
    return { ok: false, error: 'Local folder access requires standalone Chrome, Edge, or Brave.' };
  }
  const handle = await getSavedFolderHandle();
  if (!handle) {
    return { ok: false, error: 'No local folder linked yet.' };
  }
  const granted = await ensureFolderPermission(handle, 'read', true);
  if (!granted) {
    return { ok: false, folderName: handle.name, error: 'Folder read permission was denied.' };
  }
  return { ok: true, folderName: handle.name };
}

export async function assignLocalDefaultFolderAndSave(
  blob: Blob,
  filename: string = DEFAULT_SCENE_ARCHIVE_FILENAME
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
    const fileHandle = await dirHandle.getFileHandle(filename, {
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
  allowPrompt = true,
  filename: string = DEFAULT_SCENE_ARCHIVE_FILENAME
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
    const fileHandle = await dirHandle.getFileHandle(filename, {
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

export async function readCharacterFromLinkedFolder(
  filename: string,
  allowPrompt = false
): Promise<{
  status: 'none' | 'loaded' | 'no-permission';
  data?: LoadedBundledDefaultCharacter;
  folderName?: string;
}> {
  if (!filename || !supportsLocalDefaultFolder()) return { status: 'none' };
  const dirHandle = await getSavedFolderHandle();
  if (!dirHandle) return { status: 'none' };
  const granted = await ensureFolderPermission(dirHandle, 'read', allowPrompt);
  if (!granted) {
    return { status: 'no-permission', folderName: dirHandle.name };
  }
  try {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: false });
    const file = await fileHandle.getFile();
    if (file.size < 16) return { status: 'none' };
    const buf = await file.arrayBuffer();
    const parsed = await parseBundledCharacterPayload(filename, buf);
    if (!parsed) return { status: 'none' };
    return {
      status: 'loaded',
      data: {
        ...parsed,
        signature: `local:${dirHandle.name}:${filename}:${file.size}:${file.lastModified}`,
      },
      folderName: dirHandle.name,
    };
  } catch {
    return { status: 'none' };
  }
}

export async function readDefaultSceneFromLinkedFolder(
  allowPrompt = false,
  preferredFilename?: string | null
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
  const targetName = (preferredFilename && preferredFilename.trim()) || DEFAULT_SCENE_ARCHIVE_FILENAME;
  try {
    const fileHandle = await dirHandle.getFileHandle(targetName, {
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
      filename: targetName,
      signature: `local:${dirHandle.name}:${targetName}:${file.size}:${file.lastModified}`,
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
