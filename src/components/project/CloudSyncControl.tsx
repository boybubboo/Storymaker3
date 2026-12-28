import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { useCloudSync } from './CloudSyncProvider';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../../utils/firebaseClient';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import { formatRelativeTime } from '../ui/MakerUI';

const FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

const SLIM_TAB_BASE =
  'border-2 transition-all active:translate-y-[1px] leading-none whitespace-nowrap shrink-0';

const GoogleGIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    aria-hidden="true"
    style={{ display: 'block', flexShrink: 0 }}
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const CloudSyncControl: React.FC<{ variant: 'editor' | 'browser' }> = ({ variant }) => {
  const cloud = useCloudSync();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 52, right: 16 });
  const [signingIn, setSigningIn] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const computePos = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = 304;
      const rawRight = Math.max(8, window.innerWidth - rect.right);
      const clampedRight = Math.min(rawRight, Math.max(8, window.innerWidth - width - 8));
      setMenuPos({
        top: Math.round(rect.bottom + 8),
        right: Math.round(clampedRight),
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    computePos();
    window.addEventListener('resize', computePos);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', computePos);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  if (!cloud) return null;

  const isEditor = variant === 'editor';
  const heightCls = isEditor ? 'h-7 px-2.5 rounded-lg text-[11px]' : 'px-3 py-2 rounded-xl text-xs';
  const baseCls = isEditor ? SLIM_TAB_BASE : EMBOSSED_TAB_BASE;

  if (!cloud.user) {
    return (
      <div ref={containerRef} className="shrink-0">
        <button
          type="button"
          disabled={signingIn || !cloud.authReady}
          onClick={() => {
            setSigningIn(true);
            void cloud.signInWithGoogle().finally(() => setSigningIn(false));
          }}
          title="Sign in with Google to sync projects, rigs, Body Map pins, motions & Drive backups across AI Studio, Desktop, and your own host site ($0 free tier)"
          className={`inline-flex items-center gap-1.5 font-semibold tracking-tight bg-white hover:bg-[#F8FAFC] text-[#1F1F1F] border border-[#BAC4BB] dark:border-[#37423B] shadow-[0_1.5px_2px_rgba(0,0,0,0.22)] transition-all active:translate-y-[0.5px] disabled:opacity-60 whitespace-nowrap shrink-0 ${
            isEditor ? 'h-7 px-2.5 rounded-lg text-[11px]' : 'px-3 py-2 rounded-xl text-xs'
          }`}
        >
          {signingIn ? <Loader2 size={13} className="animate-spin" /> : <GoogleGIcon size={14} />}
          <span>Sign in with Google</span>
        </button>
      </div>
    );
  }

  const needsDriveAction = cloud.driveNeedsReconnect || !cloud.driveConnected;
  const tabTone =
    cloud.status === 'conflict' || cloud.status === 'error'
      ? EMBOSSED_TAB_YELLOW
      : cloud.status === 'synced'
      ? EMBOSSED_TAB_GREEN
      : EMBOSSED_TAB_DARK;

  return (
    <div ref={containerRef} className="shrink-0">
      <button
        type="button"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => setMenuOpen((prev) => !prev)}
        title="Cloud Sync (Firebase + Google Drive)"
        className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${heightCls} ${baseCls} ${
          menuOpen ? EMBOSSED_TAB_YELLOW : tabTone
        }`}
      >
        {cloud.status === 'syncing' ? (
          <Loader2 size={13} className="animate-spin shrink-0" />
        ) : cloud.status === 'conflict' || cloud.status === 'error' ? (
          <AlertTriangle size={13} className="shrink-0" />
        ) : cloud.status === 'synced' ? (
          <Check size={13} strokeWidth={3} className="shrink-0" />
        ) : (
          <Cloud size={13} className="shrink-0" />
        )}
        <span>{cloud.status === 'syncing' ? 'Syncing' : 'Cloud'}</span>
        {needsDriveAction && cloud.status !== 'syncing' && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[#DEC37E] ring-1 ring-black/25"
          />
        )}
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Cloud Sync"
            style={{ top: menuPos.top, right: menuPos.right }}
            className="fixed z-50 w-[304px] rounded-2xl bg-[#F3F5F2] dark:bg-[#111412] shadow-[0_8px_24px_rgba(0,0,0,0.45)] border-2 border-[#BAC4BB] dark:border-[#2C352F] p-3 space-y-2.5 text-slate-900 dark:text-[#F0F2EF]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                <Cloud size={13} />
                <span>Cloud Sync</span>
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-[#9AA89F]">
                {cloud.lastSyncedAt ? formatRelativeTime(cloud.lastSyncedAt) : 'Connected'}
              </span>
            </div>

            <div className="rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] px-2.5 py-2 space-y-1">
              <div className="text-xs font-extrabold truncate">
                {cloud.user.displayName || cloud.user.email}
              </div>
              {cloud.user.email && (
                <div className="text-[11px] text-slate-600 dark:text-[#9AA89F] truncate">
                  {cloud.user.email}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] font-bold pt-0.5">
                <HardDrive size={12} className={cloud.driveConnected ? 'text-[#5A8770] dark:text-[#7FA992]' : 'text-[#856A28] dark:text-[#DEC37E]'} />
                <span>
                  {cloud.driveConnected
                    ? 'Google Drive connected (models & media synced)'
                    : 'Drive session paused after reload'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] px-2.5 py-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold leading-tight">Sync Mode</div>
                <div className="text-[10px] text-slate-600 dark:text-[#9AA89F] leading-tight">
                  {cloud.autoSyncEnabled
                    ? 'Auto every 3 min when idle'
                    : 'Manual only (protects free quota)'}
                </div>
              </div>
              <button
                type="button"
                aria-pressed={cloud.autoSyncEnabled}
                onClick={() => cloud.setAutoSyncEnabled(!cloud.autoSyncEnabled)}
                className={`px-2 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wide shrink-0 transition-colors ${
                  cloud.autoSyncEnabled
                    ? 'bg-[#5A8770] border-[#3F6351] text-[#F4F7F4]'
                    : 'bg-[#F3F5F2] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#37423B] text-slate-700 dark:text-[#CDD4CE]'
                }`}
              >
                {cloud.autoSyncEnabled ? 'Auto (3m)' : 'Manual'}
              </button>
            </div>

            {cloud.hasPendingLocalChanges && !cloud.quotaExceeded && (
              <div className="text-[10px] font-bold text-[#856A28] dark:text-[#DEC37E] px-0.5">
                Local changes saved in this browser — ready to sync.
              </div>
            )}

            {cloud.quotaExceeded ? (
              <div className="rounded-xl bg-[#DEC37E]/12 border border-[#DEC37E]/45 px-2.5 py-2 text-[11px] text-[#7D6325] dark:text-[#DEC37E] space-y-1.5">
                <div className="font-bold">Daily Cloud Quota Reached</div>
                <p className="text-[10px] leading-snug">
                  Your work is safely saved in this browser. Free daily quota resets at{' '}
                  <strong>midnight Pacific</strong>, or you can upgrade on the{' '}
                  <a
                    href={FIRESTORE_UPGRADE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-bold"
                  >
                    Firebase Console
                  </a>
                  .
                </p>
              </div>
            ) : (
              cloud.errorMessage && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 px-2.5 py-2 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                  {cloud.errorMessage}
                </div>
              )
            )}

            <div className="flex flex-col gap-1.5">
              {needsDriveAction && (
                <button
                  type="button"
                  disabled={cloud.status === 'syncing'}
                  onClick={() => {
                    void cloud.reconnectDrive();
                  }}
                  className="h-8 px-2.5 rounded-xl bg-[#DEC37E] hover:bg-[#E5CC8D] text-[#1B1D19] text-[11px] font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <GoogleGIcon size={13} />
                  <span>Reconnect Google Drive</span>
                </button>
              )}

              <button
                type="button"
                disabled={cloud.status === 'syncing'}
                onClick={() => {
                  void cloud.syncNow({ force: true });
                }}
                className="h-8 px-2.5 rounded-xl bg-[#5A8770] hover:bg-[#4F7963] text-[#F4F7F4] text-[11px] font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={12} className={cloud.status === 'syncing' ? 'animate-spin' : ''} />
                <span>
                  {cloud.status === 'syncing'
                    ? 'Syncing…'
                    : cloud.quotaExceeded
                    ? 'Retry Cloud Sync'
                    : 'Sync Everything Now'}
                </span>
              </button>
            </div>

            <p className="text-[10px] text-slate-600 dark:text-[#9AA89F] leading-snug px-0.5">
              Projects, Body Map pins, face rigs, Walk/Action overrides, and Motion Vault sync when
              you choose. Large <code>.glb</code> models &amp; media back up in Google Drive (
              <strong>StoryMaker Cloud Sync</strong>).
            </p>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void cloud.signOut();
              }}
              className="w-full h-8 px-2.5 rounded-xl border border-[#BAC4BB] dark:border-[#2C352F] bg-[#E7ECE5] dark:bg-[#161A17] hover:border-rose-500 text-slate-700 dark:text-[#9AA89F] hover:text-rose-500 text-[11px] font-bold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut size={12} />
              <span>Sign Out</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
