import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDesignerClipboardAction,
  isEditableTextTarget,
} from './designerClipboardUtils';
import { mirrorGestureSculptDelta } from '../storyGestureDesigner';

function makeEl(
  tagName: string,
  opts?: { type?: string; isContentEditable?: boolean; inTimelineDock?: boolean }
) {
  return {
    tagName,
    type: opts?.type ?? '',
    isContentEditable: opts?.isContentEditable ?? false,
    closest(selector: string) {
      if (selector === '[aria-label="Story Timeline Dock"]' && opts?.inTimelineDock) {
        return {};
      }
      return null;
    },
  } as unknown as EventTarget;
}

test('isEditableTextTarget skips text fields but allows sliders, checkboxes, and buttons', () => {
  assert.equal(isEditableTextTarget(makeEl('INPUT', { type: 'text' })), true);
  assert.equal(isEditableTextTarget(makeEl('INPUT', { type: 'number' })), true);
  assert.equal(isEditableTextTarget(makeEl('TEXTAREA')), true);
  assert.equal(isEditableTextTarget(makeEl('SELECT')), true);
  assert.equal(isEditableTextTarget(makeEl('DIV', { isContentEditable: true })), true);

  assert.equal(isEditableTextTarget(makeEl('INPUT', { type: 'range' })), false);
  assert.equal(isEditableTextTarget(makeEl('INPUT', { type: 'checkbox' })), false);
  assert.equal(isEditableTextTarget(makeEl('INPUT', { type: 'button' })), false);
  assert.equal(isEditableTextTarget(makeEl('BUTTON')), false);
  assert.equal(isEditableTextTarget(null), false);
});

test('getDesignerClipboardAction routes Ctrl/Cmd+C, V, and Shift+V cleanly across surfaces', () => {
  const slider = makeEl('INPUT', { type: 'range' });
  const textInput = makeEl('INPUT', { type: 'text' });
  const dockEl = makeEl('DIV', { inTimelineDock: true });

  // Normal Ctrl/Cmd+C, V, and Shift+V on a designer control or slider
  assert.equal(
    getDesignerClipboardAction(
      { key: 'c', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, target: slider },
      '',
      false
    ),
    'copy'
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'V', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false, target: slider },
      '',
      false
    ),
    'paste'
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'v', metaKey: true, ctrlKey: false, altKey: false, shiftKey: true, target: slider },
      '',
      false
    ),
    'pasteMirrored'
  );

  // Ignores text inputs, selected text on copy, Shift+C, and main timeline dock
  assert.equal(
    getDesignerClipboardAction(
      { key: 'c', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false, target: textInput },
      '',
      false
    ),
    null
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'c', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, target: slider },
      'hello',
      false
    ),
    null
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'c', metaKey: true, ctrlKey: false, altKey: false, shiftKey: true, target: slider },
      '',
      false
    ),
    null
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'c', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, target: dockEl },
      '',
      false
    ),
    null
  );
  assert.equal(
    getDesignerClipboardAction(
      { key: 'v', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, target: slider },
      '',
      true
    ),
    null
  );
});

test('mirrorGestureSculptDelta swaps L/R limbs and flips yaw/roll symmetrically', () => {
  const original = {
    rightUpperArmRx: -35,
    rightUpperArmRy: 18,
    rightUpperArmRz: -22,
    rightLowerArmRx: -40,
    rightHandRx: 12,
    rightHandRy: -15,
    rightHandRz: 25,
    headRx: 10,
    headRy: 20,
    headRz: -8,
    torsoLean: 6,
    torsoTwist: -14,
  };
  const mirrored = mirrorGestureSculptDelta(original);
  assert.deepEqual(mirrored, {
    leftUpperArmRx: -35,
    leftUpperArmRy: -18,
    leftUpperArmRz: 22,
    leftLowerArmRx: -40,
    leftHandRx: 12,
    leftHandRy: 15,
    leftHandRz: -25,
    headRx: 10,
    headRy: -20,
    headRz: 8,
    torsoLean: 6,
    torsoTwist: 14,
  });
  // Double mirror returns exact original
  assert.deepEqual(mirrorGestureSculptDelta(mirrored), original);
});
