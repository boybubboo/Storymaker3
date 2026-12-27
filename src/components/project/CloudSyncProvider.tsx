import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertTriangle, Cloud, RefreshCw, X } from 'lucide-react';
import type { MakerStore } from '../../store/useMakerStore';
import { auth, ensureConnectionTestOnce } from '../../utils/firebaseClient';
import {
  getDriveAccessToken,
  googleDriveLogout,
  googleDriveSignIn,
} from '../../utils/googleDriveAuth';
import {
  clearCloudQuotaPause,
  clearSyncCursor,
  isCloudQuotaPaused,
  isQuotaExceededError,
  pauseCloudSyncForQuota,
  resetCloudSyncSessionCaches,
  runFullCloudSync,
  softDeleteProjectInCloud,
  type CloudConflictChoice,
  type CloudSyncConflict,
  type CloudSyncSummary,
} from '../../utils/storage/cloudSyncService';
import {
  EMBOSSED_PANEL_CLASS,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';

const AUTO_SYNC_PREF_KEY = 'maker.cloudAutoSyncEnabled.v1';
const AUTO_SYNC_DEBOUNCE_MS = 180_000;

export type CloudSyncState = 'signed-out' | 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

export interface CloudSyncContextValue {
  authReady: boolean;
  user: User | null;
  driveConnected: boolean;
  driveNeedsReconnect: boolean;
  status: CloudSyncState;
  lastSyncedAt: string | null;
  lastSummary: CloudSyncSummary | null;
  errorMessage: string | null;
  quotaExceeded: boolean;
  autoSyncEnabled: boolean;
  hasPendingLocalChanges: boolean;
  setAutoSyncEnabled: (enabled: boolean) => void;
  pendingConflicts: CloudSyncConflict[];
  signInWithGoogle: () => Promise<void>;
  reconnectDrive: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: (opts?: {
    interactiveDriveConnect?: boolean;
    resolutions?: Record<string, CloudConflictChoice>;
    force?: boolean;
  }) => Promise<void>;
  resolveConflicts: (choices: Record<string, CloudConflictChoice>) => Promise<void>;
  confirmAndDeleteProjectEverywhere: (projectId: string, projectName: string) => void;
}

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

export function useCloudSync(): CloudSyncContextValue | null {
  return useContext(CloudSyncContext);
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class CloudSyncErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-dvh w-full flex items-center justify-center bg-[#B7D0B2] dark:bg-[#0A160E] p-4 text-slate-900 dark:text-[#F4EFE4]">
          <div className={`w-full max-w-md rounded-2xl p-5 space-y-4 ${EMBOSSED_PANEL_CLASS}`}>
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-[#F3C454]">
              <AlertTriangle size={20} />
              <h2 className="text-base font-black">Cloud Sync Permission or Connection Notice</h2>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#C8DCD0] leading-relaxed">
              Your local projects remain safe in this browser. Cloud Sync encountered an unexpected error while talking to Firebase.
            </p>
            <div className="p-2.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] text-[11px] font-mono break-words max-h-28 overflow-y-auto">
              {this.state.error.message}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            >
              Continue Using Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const CloudSyncProvider: React.FC<{
  store: MakerStore;
  children: React.ReactNode;
}> = ({ store, children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [driveConnected, setDriveConnected] = useState<boolean>(() => Boolean(getDriveAccessToken()));
  const [driveNeedsReconnect, setDriveNeedsReconnect] = useState(false);
  const [status, setStatus] = useState<CloudSyncState>('signed-out');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<CloudSyncSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(() => isCloudQuotaPaused());
  const [autoSyncEnabled, setAutoSyncEnabledState] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(AUTO_SYNC_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [hasPendingLocalChanges, setHasPendingLocalChanges] = useState(false);
  const [pendingConflicts, setPendingConflicts] = useState<CloudSyncConflict[]>([]);
  const [conflictChoices, setConflictChoices] = useState<Record<string, CloudConflictChoice>>({});
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const syncInFlightRef = useRef(false);
  const syncQueuedRef = useRef(false);
  const suppressAutoSyncRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const initialSyncedUidRef = useRef<string | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  const setAutoSyncEnabled = useCallback((enabled: boolean) => {
    setAutoSyncEnabledState(enabled);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(AUTO_SYNC_PREF_KEY, enabled ? 'true' : 'false');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const markSuppressedApply = useCallback(() => {
    suppressAutoSyncRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressAutoSyncRef.current = false;
      suppressTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    ensureConnectionTestOnce();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setDriveConnected(Boolean(getDriveAccessToken()));
      if (!nextUser) {
        setStatus('signed-out');
        setDriveNeedsReconnect(false);
        initialSyncedUidRef.current = null;
      } else {
        setStatus((prev) => (prev === 'signed-out' ? 'idle' : prev));
      }
    });
    return () => {
      unsub();
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const syncNow = useCallback(
    async (opts?: {
      interactiveDriveConnect?: boolean;
      resolutions?: Record<string, CloudConflictChoice>;
      force?: boolean;
    }) => {
      const activeUser = auth.currentUser;
      if (!activeUser) return;
      if (!opts?.force && (isCloudQuotaPaused() || quotaExceeded)) {
        setQuotaExceeded(true);
        setStatus('error');
        setErrorMessage(
          'Daily Firestore quota reached. Your edits stay saved locally; cloud sync is paused until midnight Pacific or after upgrading.'
        );
        return;
      }
      if (syncInFlightRef.current) {
        syncQueuedRef.current = true;
        return;
      }
      syncInFlightRef.current = true;
      setStatus('syncing');
      setErrorMessage(null);
      if (opts?.force) {
        clearCloudQuotaPause();
        setQuotaExceeded(false);
      }
      try {
        const cur = storeRef.current;
        const wrapApply = <T,>(fn: ((next: T) => void) | undefined) =>
          fn
            ? (next: T) => {
                markSuppressedApply();
                fn(next);
              }
            : undefined;
        const summary = await runFullCloudSync({
          localProjects: cur.projects,
          conflictResolutions: opts?.resolutions,
          interactiveDriveConnect: opts?.interactiveDriveConnect,
          force: opts?.force,
          applyProjects: wrapApply(cur.applySyncedProjects),
          applyAssets: wrapApply(cur.applySyncedAssets),
          applyTextures: wrapApply(cur.applySyncedTextures),
          applySavedPresets: wrapApply(cur.applySyncedSavedPresets),
        });
        setDriveConnected(Boolean(getDriveAccessToken()));
        setDriveNeedsReconnect(summary.driveNeedsReconnect);
        setLastSummary(summary);
        setLastSyncedAt(summary.syncedAt);
        setHasPendingLocalChanges(false);
        setQuotaExceeded(false);
        if (summary.conflicts.length > 0) {
          setPendingConflicts(summary.conflicts);
          const initChoices: Record<string, CloudConflictChoice> = {};
          for (const c of summary.conflicts) {
            initChoices[c.id] = 'useCloud';
          }
          setConflictChoices(initChoices);
          setStatus('conflict');
        } else {
          setPendingConflicts([]);
          setStatus('synced');
        }
      } catch (err) {
        if (isQuotaExceededError(err)) {
          pauseCloudSyncForQuota();
          setQuotaExceeded(true);
          setErrorMessage(
            'Daily Firestore quota reached. Your edits stay saved locally; cloud sync is paused until midnight Pacific or after upgrading.'
          );
        } else {
          const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
          setErrorMessage(msg);
        }
        setDriveConnected(Boolean(getDriveAccessToken()));
        setStatus('error');
      } finally {
        syncInFlightRef.current = false;
        if (syncQueuedRef.current && !isCloudQuotaPaused()) {
          syncQueuedRef.current = false;
          window.setTimeout(() => {
            void syncNow();
          }, 5000);
        } else {
          syncQueuedRef.current = false;
        }
      }
    },
    [markSuppressedApply, quotaExceeded]
  );

  // Only run automatic initial sync on mount when Auto-Sync is explicitly enabled (avoids burning quota on refresh)
  useEffect(() => {
    if (!authReady || !user || !store.idbHydrated || !autoSyncEnabled || quotaExceeded) return;
    if (initialSyncedUidRef.current === user.uid) return;
    initialSyncedUidRef.current = user.uid;
    void syncNow();
  }, [authReady, user, store.idbHydrated, autoSyncEnabled, quotaExceeded, syncNow]);

  // Track local edits and run a conservative 3-minute debounced sync ONLY when Auto-Sync is enabled
  const autoSyncTimerRef = useRef<number | null>(null);
  const firstWatchMountRef = useRef(true);
  useEffect(() => {
    if (!authReady || !user || !store.idbHydrated) return;
    if (firstWatchMountRef.current) {
      firstWatchMountRef.current = false;
      return;
    }
    if (suppressAutoSyncRef.current) return;
    setHasPendingLocalChanges(true);

    if (!autoSyncEnabled || quotaExceeded || store.isPlaying) return;
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      void syncNow();
    }, AUTO_SYNC_DEBOUNCE_MS);
    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [
    authReady,
    user,
    store.idbHydrated,
    store.isPlaying,
    store.projects,
    store.customAssets,
    store.customTextures,
    store.savedPresets,
    autoSyncEnabled,
    quotaExceeded,
    syncNow,
  ]);

  const signInWithGoogle = useCallback(async () => {
    setErrorMessage(null);
    try {
      await googleDriveSignIn();
      setDriveConnected(Boolean(getDriveAccessToken()));
      setDriveNeedsReconnect(false);
      await syncNow({ interactiveDriveConnect: false, force: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.';
      setErrorMessage(msg);
      setStatus(auth.currentUser ? 'error' : 'signed-out');
    }
  }, [syncNow]);

  const reconnectDrive = useCallback(async () => {
    await signInWithGoogle();
  }, [signInWithGoogle]);

  const signOut = useCallback(async () => {
    await googleDriveLogout();
    clearSyncCursor();
    clearCloudQuotaPause();
    resetCloudSyncSessionCaches();
    initialSyncedUidRef.current = null;
    setDriveConnected(false);
    setDriveNeedsReconnect(false);
    setPendingConflicts([]);
    setLastSummary(null);
    setErrorMessage(null);
    setQuotaExceeded(false);
    setHasPendingLocalChanges(false);
    setStatus('signed-out');
  }, []);

  const resolveConflicts = useCallback(
    async (choices: Record<string, CloudConflictChoice>) => {
      setPendingConflicts([]);
      await syncNow({ resolutions: choices });
    },
    [syncNow]
  );

  const confirmAndDeleteProjectEverywhere = useCallback(
    (projectId: string, projectName: string) => {
      if (!auth.currentUser) {
        storeRef.current.deleteProject(projectId);
        return;
      }
      setDeleteConfirmTarget({ id: projectId, name: projectName });
    },
    []
  );

  return (
    <CloudSyncContext.Provider
      value={{
        authReady,
        user,
        driveConnected,
        driveNeedsReconnect,
        status,
        lastSyncedAt,
        lastSummary,
        errorMessage,
        quotaExceeded,
        autoSyncEnabled,
        hasPendingLocalChanges,
        setAutoSyncEnabled,
        pendingConflicts,
        signInWithGoogle,
        reconnectDrive,
        signOut,
        syncNow,
        resolveConflicts,
        confirmAndDeleteProjectEverywhere,
      }}
    >
      {children}

      {/* Explicit Confirmation Modal for Cloud Conflicts */}
      {pendingConflicts.length > 0 && (
        <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl ${EMBOSSED_PANEL_CLASS}`}>
            <header className="px-5 py-3.5 bg-[#D3E3D0] dark:bg-[#111F16] border-b-2 border-[#365B43] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#F3C454] border-2 border-[#2F503B] text-[#171C18] flex items-center justify-center">
                  <Cloud size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-black">Resolve Cloud Sync Changes</h2>
                  <p className="text-[11px] text-slate-600 dark:text-[#9CB0A3]">
                    Choose which version to keep before updating your files.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingConflicts([])}
                aria-label="Close conflict dialog"
                className={`p-1.5 rounded-xl ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                <X size={15} />
              </button>
            </header>

            <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto maker-scroll">
              {pendingConflicts.map((c) => {
                const choice = conflictChoices[c.id] ?? 'useCloud';
                return (
                  <div
                    key={c.id}
                    className="rounded-xl p-3 bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2"
                  >
                    <div className="text-xs font-black">{c.name}</div>
                    <div className="text-[11px] text-slate-600 dark:text-[#AFC3B4] flex flex-wrap gap-3">
                      <span>This browser: {new Date(c.localUpdatedAt).toLocaleString()}</span>
                      <span>Cloud: {new Date(c.cloudUpdatedAt).toLocaleString()}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { id: 'useCloud', label: 'Use Cloud' },
                          { id: 'keepLocal', label: 'Keep Local' },
                          { id: 'keepBoth', label: 'Keep Both' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setConflictChoices((prev) => ({ ...prev, [c.id]: opt.id }))
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-black uppercase tracking-wide ${EMBOSSED_TAB_BASE} ${
                            choice === opt.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="px-4 py-3 bg-[#D3E3D0] dark:bg-[#111F16] border-t-2 border-[#365B43] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConflicts([])}
                className={`px-3.5 py-2 rounded-xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void resolveConflicts(conflictChoices)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <RefreshCw size={13} />
                <span>Apply Choice</span>
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Deleting a Cloud-Synced Project */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl overflow-hidden shadow-2xl ${EMBOSSED_PANEL_CLASS}`}>
            <header className="px-5 py-3.5 bg-[#D3E3D0] dark:bg-[#111F16] border-b-2 border-[#365B43] flex items-center justify-between gap-3">
              <h2 className="text-sm font-black">Delete Project</h2>
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                aria-label="Cancel delete"
                className={`p-1.5 rounded-xl ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                <X size={15} />
              </button>
            </header>
            <div className="p-4 space-y-3 text-xs text-slate-700 dark:text-[#CBE0D2]">
              <p>
                Delete <strong>{deleteConfirmTarget.name}</strong> from this browser and mark it
                removed in Cloud Sync?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmTarget(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = deleteConfirmTarget;
                    setDeleteConfirmTarget(null);
                    storeRef.current.deleteProject(target.id);
                    void softDeleteProjectInCloud(target.id);
                  }}
                  className="px-3.5 py-2 rounded-xl border-2 border-[#8B1E24] bg-[#E24B52] hover:bg-[#C93B42] text-white text-xs font-black uppercase tracking-wider"
                >
                  Delete Everywhere
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </CloudSyncContext.Provider>
  );
};
