import { useEffect, useState } from 'react';

/**
 * Strict upper bound for phone-only layouts.
 * iPad Mini/Air/Pro start at 768px portrait, so all iPad and desktop
 * viewports (>= 768px) always receive the original layout untouched.
 */
export const PHONE_VIEWPORT_MAX_WIDTH = 767;
export const PHONE_VIEWPORT_MEDIA_QUERY = `(max-width: ${PHONE_VIEWPORT_MAX_WIDTH}px)`;

export function resolveIsPhoneViewport(widthPx: number): boolean {
  return Number.isFinite(widthPx) && widthPx > 0 && widthPx <= PHONE_VIEWPORT_MAX_WIDTH;
}

function readInitialIsPhone(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(PHONE_VIEWPORT_MEDIA_QUERY).matches;
  }
  return resolveIsPhoneViewport(window.innerWidth);
}

export function useIsPhoneViewport(): boolean {
  const [isPhone, setIsPhone] = useState<boolean>(readInitialIsPhone);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(PHONE_VIEWPORT_MEDIA_QUERY);
    const sync = () => setIsPhone(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return isPhone;
}
