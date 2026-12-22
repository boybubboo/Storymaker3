import { useSyncExternalStore } from 'react';

export interface SplitCompareSnapshot {
  active: boolean;
  position: number; // 0.04..0.96 normalized X from left edge
}

let snapshot: SplitCompareSnapshot = {
  active: false,
  position: 0.5,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getSplitCompareSnapshot(): SplitCompareSnapshot {
  return snapshot;
}

export function subscribeSplitCompare(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSplitCompareActive(active: boolean): void {
  if (snapshot.active === active) return;
  snapshot = { ...snapshot, active };
  emit();
}

export function toggleSplitCompare(): boolean {
  const next = !snapshot.active;
  snapshot = {
    active: next,
    position: next ? (snapshot.position < 0.08 || snapshot.position > 0.92 ? 0.5 : snapshot.position) : snapshot.position,
  };
  emit();
  return next;
}

export function setSplitComparePosition(position: number): void {
  const clamped = Math.min(0.96, Math.max(0.04, position));
  if (Math.abs(snapshot.position - clamped) < 0.0005) return;
  snapshot = { ...snapshot, position: clamped };
  emit();
}

export function resetSplitComparePosition(): void {
  setSplitComparePosition(0.5);
}

export function useSplitCompare(): SplitCompareSnapshot {
  return useSyncExternalStore(
    subscribeSplitCompare,
    getSplitCompareSnapshot,
    getSplitCompareSnapshot
  );
}
