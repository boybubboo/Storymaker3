import { useEffect, useRef } from 'react';

const STORY_TIMELINE_DOCK_SELECTOR = '[aria-label="Story Timeline Dock"]';

export function isEditableTextTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const inputType = ((el as HTMLInputElement).type || '').toLowerCase();
    return inputType !== 'range' && inputType !== 'checkbox' && inputType !== 'button';
  }
  return false;
}

export function isInsideStoryTimelineDock(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  return Boolean((target as Element).closest(STORY_TIMELINE_DOCK_SELECTOR));
}

export function getDesignerClipboardAction(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'target'>,
  selectedText: string,
  lastPointerInMainTimeline: boolean
): 'copy' | 'paste' | 'pasteMirrored' | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  if (isEditableTextTarget(e.target)) return null;
  if (lastPointerInMainTimeline || isInsideStoryTimelineDock(e.target)) return null;
  const key = e.key.toLowerCase();
  if (key === 'c' && !e.shiftKey) {
    if (selectedText.length > 0) return null;
    return 'copy';
  }
  if (key === 'v') {
    return e.shiftKey ? 'pasteMirrored' : 'paste';
  }
  return null;
}

/**
 * Registers capture-phase Ctrl/Cmd+C, Ctrl/Cmd+V, and optional Ctrl/Cmd+Shift+V shortcuts
 * for a designer mini-timeline. Leaves text inputs/selections untouched and yields to the
 * main Story Timeline Dock when the user last clicked inside it.
 */
export function useDesignerClipboardShortcuts(opts: {
  onCopy: () => void;
  onPaste: () => void;
  onPasteMirrored?: () => void;
  canPaste: boolean;
}) {
  const onCopyRef = useRef(opts.onCopy);
  const onPasteRef = useRef(opts.onPaste);
  const onPasteMirroredRef = useRef(opts.onPasteMirrored);
  const canPasteRef = useRef(opts.canPaste);
  const lastPointerInMainTimelineRef = useRef(false);

  onCopyRef.current = opts.onCopy;
  onPasteRef.current = opts.onPaste;
  onPasteMirroredRef.current = opts.onPasteMirrored;
  canPasteRef.current = opts.canPaste;

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      lastPointerInMainTimelineRef.current = isInsideStoryTimelineDock(e.target);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const selectedText = window.getSelection?.()?.toString() ?? '';
      const action = getDesignerClipboardAction(
        e,
        selectedText,
        lastPointerInMainTimelineRef.current
      );
      if (!action) return;
      if (action === 'pasteMirrored' && !onPasteMirroredRef.current) return;

      e.preventDefault();
      e.stopPropagation();

      if (action === 'copy') {
        onCopyRef.current();
      } else if (action === 'paste' && canPasteRef.current) {
        onPasteRef.current();
      } else if (action === 'pasteMirrored' && canPasteRef.current) {
        onPasteMirroredRef.current?.();
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}
