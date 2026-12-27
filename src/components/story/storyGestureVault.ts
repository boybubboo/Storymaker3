import type {
  StoryGestureDesignerParams,
  StoryGestureId,
  StoryGesturePresetDef,
} from './storyGestureDesigner';

const DB_NAME = 'story-gesture-designer-db';
const DB_VERSION = 1;
const STORE_NAME = 'gestureVault';
const VAULT_RECORD_KEY = 'global';
const VAULT_LS_KEY = 'story_gesture_designer_vault_v2';
const LEGACY_OVERRIDES_LS_KEY = 'story_gesture_designer_overrides_v1';
const MAX_LS_CHARS = 1_500_000;

export interface StoredGestureVault {
  overrides: Partial<Record<StoryGestureId, StoryGestureDesignerParams>>;
  customPresets: StoryGesturePresetDef[];
  updatedAt: string;
}

const EMPTY_VAULT: StoredGestureVault = {
  overrides: {},
  customPresets: [],
  updatedAt: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;
let cachedVault: StoredGestureVault | null = null;

function openGestureVaultDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open gesture vault DB'));
    };
  });
  return dbPromise;
}

function normalizeVault(raw: unknown): StoredGestureVault {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_VAULT };
  const obj = raw as Partial<StoredGestureVault>;
  const overrides: Partial<Record<StoryGestureId, StoryGestureDesignerParams>> =
    obj.overrides && typeof obj.overrides === 'object' ? { ...obj.overrides } : {};
  const customPresets = Array.isArray(obj.customPresets)
    ? obj.customPresets.filter(
        (p): p is StoryGesturePresetDef =>
          Boolean(
            p &&
              typeof p.id === 'string' &&
              typeof p.label === 'string' &&
              typeof p.category === 'string'
          )
      )
    : [];
  return {
    overrides,
    customPresets,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
  };
}

function loadLegacyLocalOverrides(): Partial<
  Record<StoryGestureId, StoryGestureDesignerParams>
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LEGACY_OVERRIDES_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadStoryGestureVaultSync(): StoredGestureVault {
  if (cachedVault) return cachedVault;
  if (typeof window === 'undefined') return { ...EMPTY_VAULT };
  try {
    const raw = window.localStorage.getItem(VAULT_LS_KEY);
    if (raw) {
      const norm = normalizeVault(JSON.parse(raw));
      cachedVault = norm;
      return norm;
    }
  } catch {
    // fallback to legacy overrides
  }
  const legacy = loadLegacyLocalOverrides();
  if (Object.keys(legacy).length > 0) {
    const migrated: StoredGestureVault = {
      overrides: legacy,
      customPresets: [],
      updatedAt: '',
    };
    cachedVault = migrated;
    return migrated;
  }
  return { ...EMPTY_VAULT };
}

export async function loadStoryGestureVault(): Promise<StoredGestureVault> {
  const syncFallback = loadStoryGestureVaultSync();
  try {
    const db = await openGestureVaultDB();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(VAULT_RECORD_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (raw) {
      const idbVault = normalizeVault(typeof raw === 'string' ? JSON.parse(raw) : raw);
      const idbScore =
        Object.keys(idbVault.overrides).length + idbVault.customPresets.length;
      const syncScore =
        Object.keys(syncFallback.overrides).length + syncFallback.customPresets.length;
      if (idbScore >= syncScore || (idbVault.updatedAt && idbVault.updatedAt >= syncFallback.updatedAt)) {
        cachedVault = idbVault;
        return idbVault;
      }
    }
  } catch {
    // IndexedDB unavailable, fall back to sync cache/localStorage
  }
  return syncFallback;
}

export function saveStoryGestureVault(vault: StoredGestureVault): void {
  const normalized = normalizeVault(vault);
  normalized.updatedAt = new Date().toISOString();
  cachedVault = normalized;
  const serialized = JSON.stringify(normalized);

  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      if (serialized.length <= MAX_LS_CHARS) {
        window.localStorage.setItem(VAULT_LS_KEY, serialized);
      } else {
        // Large Mixamo clips live in IndexedDB; clear stale LS copy so IDB stays authoritative
        window.localStorage.removeItem(VAULT_LS_KEY);
      }
    }
  } catch {
    // ignore localStorage quota errors; IndexedDB persists full payload
  }

  void openGestureVaultDB()
    .then(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(serialized, VAULT_RECORD_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    )
    .catch(() => {
      // ignore IndexedDB errors in restricted environments
    });
}
