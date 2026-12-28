import type { ToolHelpEntry } from '../ui/ToolHoverHelpCard';

export type StoryHelpId =
  // Top Toolbar
  | 'undo'
  | 'redo'
  | 'selectTool'
  | 'moveTool'
  | 'rotateTool'
  | 'scaleTool'
  | 'viewFront'
  | 'viewBack'
  | 'viewTop'
  | 'viewLeft'
  | 'viewRight'
  | 'viewHead'
  | 'viewLock'
  | 'focusSelected'
  | 'addCamera'
  | 'cameraSwitcher'
  | 'worldBridge'
  | 'hideWorld'
  | 'characterBridge'
  | 'toggleGrid'
  | 'toggleCameraIcons'
  | 'toggleLightIcons'
  | 'zoomIn'
  | 'zoomOut'
  | 'panMode'
  | 'aiDirector'
  | 'renderPanel'
  | 'playShow'
  | 'showTips'
  // Left Dock Tabs
  | 'tabScene'
  | 'tabAssets'
  | 'tabAnimate'
  | 'tabLayers'
  | 'tabLook'
  | 'tabBoard'
  // Timeline Controls
  | 'tlTimelineTab'
  | 'tlCurvesTab'
  | 'tlPlay'
  | 'tlStop'
  | 'tlLoop'
  | 'tlPrevKey'
  | 'tlStepBack'
  | 'tlStepFwd'
  | 'tlNextKey'
  | 'tlUndo'
  | 'tlRedo'
  | 'tlAutoKey'
  | 'tlAddKey'
  | 'tlRecordMove'
  | 'tlCountdown'
  | 'tlSmooth'
  | 'tlTrackAll'
  | 'tlTrackFilter'
  | 'tlHideEmpty'
  | 'tlStretchSpeed'
  | 'tlStretchLoop'
  | 'tlStretchSize'
  | 'tlCut'
  | 'tlCopy'
  | 'tlPaste'
  | 'tlHoldPose'
  | 'tlLoopClip'
  | 'tlSplitClip'
  | 'tlDuplicateClip'
  | 'tlDeleteClip'
  | 'tlAddBeat'
  | 'tlFps'
  | 'tlDuration'
  | 'tlZoom'
  | 'tlFit'
  | 'tlCameraSelect'
  | 'tlCameraKey'
  | 'tlLookCue'
  // Pin & Path (Phase 1 Effortless Blocking)
  | 'pinEnable'
  | 'pinGreenMark'
  | 'pinSeatHeight'
  | 'pinGreenSpin'
  | 'pinSnapFeet'
  | 'pinGreenGizmo'
  | 'pinRedMark'
  | 'pinRedGizmo'
  | 'pinSnapPropTop'
  | 'pinFaceCamera'
  | 'pinFaceStart'
  | 'pinWalkAndSit'
  | 'pinLocomotionStyle'
  | 'pinBackupBeforeSit'
  | 'pinAutoDecelerate'
  | 'pinAutoSeatedPose'
  | 'pinStartAndPace'
  | 'pinBendPath'
  | 'pinObstacleAction'
  | 'pinObstacleClearance'
  | 'pinAutoDetectObstacles'
  | 'pinProcessBake'
  | 'pinJumpFinalContact'
  // Voice Studio & Character Mouth Fit (Phase 2)
  | 'voiceModeTabs'
  | 'voiceAutoReact'
  | 'voiceRecorder'
  | 'voiceUpload'
  | 'voiceTts'
  | 'voiceSyncPolish'
  | 'voiceRealignAudio'
  | 'voiceClipOffset'
  | 'mouthFitCard'
  | 'mouthFitStrength'
  | 'mouthFitJaw'
  | 'mouthFitWidth'
  | 'mouthFitRound'
  | 'mouthFitOffset'
  | 'mouthFitSmoothness'
  | 'visemeSaveDefault'
  | 'visemeControlsUsed'
  | 'visemePinControllers'
  // Facial Acting & Head Puppet (Phase 3)
  | 'faceQuickBeats'
  | 'faceBeatStrength'
  | 'faceKeepLipSync'
  | 'faceSaveOverBeat'
  | 'faceResetBeat'
  | 'faceStepKeys'
  | 'faceSaveDefault'
  | 'faceKeyButton'
  | 'facePreviewPartLips'
  | 'faceLiveCam'
  | 'headPuppetSection'
  | 'headPuppetPreview'
  | 'headPuppetRecord'
  | 'headPuppetLocks'
  | 'headPuppetSmoothTake'
  // Hand & Arm Gestures (Phase 4)
  | 'gestureOverlaysSection'
  | 'gesturePresetButtons'
  | 'gestureMaskMode'
  | 'gestureDuration'
  | 'gestureStrength'
  | 'gestureFade'
  | 'gestureMirror'
  | 'gestureActiveList'
  | 'gestureApplyPoseToClip'
  // Particle FX Fire & Glow Controls
  | 'fxFireTemperature'
  | 'fxFlameHeight'
  | 'fxGlowLightLink'
  // Pose Assist, Full-Body IK, Limb Pinning & Physics
  | 'poseAssistCard'
  | 'poseJointLimits'
  | 'poseLimbPins'
  | 'poseIntent'
  | 'poseAutoBalance'
  | 'poseFeetPlanted'
  | 'posePhysicsMode'
  | 'poseCaptureRagdoll'
  | 'posePolishPopover'
  | 'poseAutoClavicle'
  | 'poseNaturalize'
  | 'poseGazeMagnet'
  | 'posePoleTwist'
  | 'poseGuideCom'
  | 'poseGuideGhosts'
  | 'poseGuideArc'
  | 'poseMannequinPin'
  // Character Body Collision & Solid Prop Surface Contact
  | 'bodyCollisionCard'
  | 'bodySelfCollision'
  | 'bodyPropCollision'
  | 'bodyShowColliders'
  | 'bodyCollisionSliders'
  | 'propSolidCollision'
  | 'propColliderShape'
  | 'propSitSurface';

export const STORY_TOOL_HELP: Record<StoryHelpId, ToolHelpEntry> = {
  // Top Toolbar
  undo: {
    title: 'Undo',
    tag: 'History',
    shortcut: 'Ctrl+Z',
    summary: 'Reverses your last scene, pose, camera, lighting, or timeline change.',
    tip: 'Made a few edits? Tap Undo repeatedly to step cleanly back to an earlier take.',
    accent: 'sky',
  },
  redo: {
    title: 'Redo',
    tag: 'History',
    shortcut: 'Ctrl+Y',
    summary: 'Re-applies an edit you just undid so you can compare before and after.',
    tip: 'You can also press Ctrl+Shift+Z on your keyboard.',
    accent: 'sky',
  },
  selectTool: {
    title: 'Select Tool',
    tag: 'Stage Tool',
    summary:
      'Click any character, prop, light, or camera directly inside the 3D scene to inspect and edit it in the Modify panel.',
    tip: 'While Select is active, you can click cleanly without accidentally nudging objects out of place.',
    accent: 'gold',
  },
  moveTool: {
    title: 'Move Tool',
    tag: 'Stage Tool',
    summary:
      'Shows drag arrows on the selected item so you can slide characters, props, lights, or cameras smoothly around your set.',
    tip: 'Turn on Auto-Key in the timeline first if you want each move recorded as animation.',
    accent: 'gold',
  },
  rotateTool: {
    title: 'Rotate Tool',
    tag: 'Stage Tool',
    summary:
      'Shows rotation rings to turn characters, props, or lights to face exactly where the action happens.',
    tip: 'Great for aiming spotlights or turning a speaker toward the camera.',
    accent: 'gold',
  },
  scaleTool: {
    title: 'Scale Tool',
    tag: 'Stage Tool',
    summary:
      'Resizes the selected prop or character evenly (or along an axis) to fit your composition and framing.',
    tip: 'Use subtle scale tweaks on background props to add dramatic depth.',
    accent: 'gold',
  },
  viewFront: {
    title: 'Front View',
    tag: 'Camera Snap',
    shortcut: 'F',
    summary:
      'Snaps the viewport straight onto the front of your subject—ideal for checking posture, staging, and symmetrical poses.',
    tip: 'Pair with Lock View to prevent accidental spinning while clicking body parts.',
    accent: 'sky',
  },
  viewBack: {
    title: 'Back View',
    tag: 'Camera Snap',
    shortcut: 'B',
    summary:
      'Swings straight behind your subject so you can check back silhouettes, props, capes, or trailing hair chains.',
    tip: 'Helpful when positioning rim lights or checking how characters exit the frame.',
    accent: 'sky',
  },
  viewTop: {
    title: 'Top View',
    tag: 'Camera Snap',
    shortcut: 'T',
    summary:
      'Looks straight down over the stage like a floor plan so you can arrange spacing, blocking, and walk paths cleanly.',
    tip: 'Top View makes placing Red/Green Pin Path markers effortless.',
    accent: 'sky',
  },
  viewLeft: {
    title: 'Left Side View',
    tag: 'Camera Snap',
    shortcut: 'L',
    summary: 'Frames the left profile of your subject to verify stance balance, foot placement, and eye-line height.',
    tip: 'Use side views to confirm characters are planted firmly on seats or ground.',
    accent: 'sky',
  },
  viewRight: {
    title: 'Right Side View',
    tag: 'Camera Snap',
    shortcut: 'R',
    summary: 'Frames the right profile of your subject for clear side-angle posing and camera blocking.',
    tip: 'Compare Left and Right quickly to check dramatic silhouettes.',
    accent: 'sky',
  },
  viewHead: {
    title: 'Head Close-Up View',
    tag: 'Camera Snap',
    shortcut: 'H',
    summary:
      'Zooms neatly onto the active character’s face so you can sculpt expressions, calibrate lip-sync, and check blinks.',
    tip: 'Jumping to the Face tab automatically frames this close-up for you.',
    accent: 'sky',
  },
  viewLock: {
    title: 'Lock Viewport Camera',
    tag: 'Navigation',
    summary:
      'Freezes orbit, zoom, and pan so you can click limbs, drag gizmos, or tweak expressions without bumping the camera.',
    tip: 'Click again anytime to unlock smooth free orbiting.',
    accent: 'amber',
  },
  focusSelected: {
    title: 'Focus Selected',
    tag: 'Navigation',
    summary:
      'Re-centers the camera smoothly on whatever character, prop, or light you have selected (or stage center if nothing is selected).',
    tip: 'Handy whenever you lose track of a prop after zooming out.',
    accent: 'sky',
  },
  addCamera: {
    title: 'Add Story Camera',
    tag: 'Cinematography',
    summary:
      'Drops a brand-new camera at your current viewpoint so you can lock in a cinematic angle and cut between cameras on the timeline.',
    tip: 'Frame your shot in Studio Orbit first, then click Add Camera to save that exact shot.',
    accent: 'emerald',
  },
  cameraSwitcher: {
    title: 'Camera Switcher',
    tag: 'Cinematography',
    summary:
      'Switches the viewport between free Studio Orbit (for building) and any saved Story Camera (to preview the exact final lens).',
    tip: 'Always check Play Show through your favorite Story Camera before exporting.',
    accent: 'emerald',
  },
  worldBridge: {
    title: 'Shape Your Land (World Set)',
    tag: 'World Bridge',
    summary:
      'Opens your terrain world builder with your current Story cast and camera framing carried over so you can sculpt mountains, trees, and backdrops right around the scene.',
    tip: 'When you return to Story Mode, your updated landscape stays synced automatically.',
    accent: 'emerald',
  },
  hideWorld: {
    title: 'Hide World Stage',
    tag: 'Viewport Display',
    summary:
      'Temporarily hides the imported landscape so you can work on a clean studio backdrop while keeping your world safely saved.',
    tip: 'Click the green globe icon anytime to bring your world set right back.',
    accent: 'sky',
  },
  characterBridge: {
    title: 'Edit in Character Maker',
    tag: 'Character Link',
    summary:
      'Sends the selected Story character straight into Character Maker so you can sculpt body, face, hair, coat, or paint — then sync it right back.',
    tip: 'Your character stays linked, keeping Story position, keyframes, and animation clips intact whenever you save or sync back.',
    accent: 'gold',
  },
  toggleGrid: {
    title: 'Toggle Floor Grid',
    tag: 'Viewport Display',
    summary: 'Shows or hides the reference floor grid to help align props, distances, and walk directions.',
    tip: 'Hide it for a cleaner look when framing beauty shots or lighting tests.',
    accent: 'sky',
  },
  toggleCameraIcons: {
    title: 'Toggle Camera Icons',
    tag: 'Viewport Display',
    summary: 'Shows the 3D camera marker for your selected camera only (off by default) without affecting any camera views.',
    tip: 'Select a camera in the Scene tab when toggled on to reposition its 3D gizmo directly.',
    accent: 'sky',
  },
  toggleLightIcons: {
    title: 'Toggle Light Icons',
    tag: 'Viewport Display',
    summary: 'Hides floating light-bulb gizmos while keeping every light fully active and casting real illumination.',
    tip: 'Toggle off when judging shadows, mood, and final film look.',
    accent: 'sky',
  },
  zoomIn: {
    title: 'Zoom In',
    tag: 'Navigation',
    summary: 'Moves the camera closer to the center of your framing for finer staging and pose adjustments.',
    tip: 'You can also scroll your mouse wheel or trackpad anytime.',
    accent: 'sky',
  },
  zoomOut: {
    title: 'Zoom Out',
    tag: 'Navigation',
    summary: 'Pulls the camera farther back to see the full stage, cast spacing, and background elements.',
    tip: 'Combine with Top View (T) to survey wide outdoor sets.',
    accent: 'sky',
  },
  panMode: {
    title: 'Pan Camera',
    tag: 'Navigation',
    shortcut: 'Ctrl+Drag',
    summary: 'Lets left-click dragging slide the camera sideways or up/down instead of orbiting around the subject.',
    tip: 'Turn Pan off when you want left-click to rotate around the stage again.',
    accent: 'sky',
  },
  aiDirector: {
    title: 'Story Director AI',
    tag: 'Smart Assistant',
    summary:
      'Turns a short script, scene prompt, or stage direction into blocked character movement, expressions, dialogue timing, and camera cuts.',
    tip: 'Review and fine-tune every generated clip right on the timeline afterward.',
    accent: 'gold',
  },
  renderPanel: {
    title: 'Cinema Render Settings',
    tag: 'Final Look',
    summary:
      'Opens lighting polish, Ambient Occlusion, contact shadows, color grading, LUTs, still previews, and video/frame-sequence export.',
    tip: 'Keep heavy post effects off while animating for speed, then turn them on for final stills and renders.',
    accent: 'gold',
  },
  playShow: {
    title: 'Play Show (Fullscreen)',
    tag: 'Preview',
    shortcut: 'Esc exits',
    summary:
      'Hides every editor panel and plays your scene fullscreen so you can watch the timing, cameras, and performance like a finished film.',
    tip: 'Press Esc at any time to hop straight back into editing.',
    accent: 'emerald',
  },
  showTips: {
    title: 'Show / Hide Hover Tips',
    tag: 'Help Preference',
    summary:
      'Turns these large beginner-friendly hover cards on or off. Turn them off once you know the tools for a completely distraction-free viewport.',
    tip: 'Your preference is remembered automatically the next time you open Story Mode.',
    accent: 'gold',
  },

  // Left Dock Tabs
  tabScene: {
    title: 'Scene Outliner',
    tag: 'Left Panel',
    summary:
      'Lists everything on your stage—characters, props, lights, light shafts, cameras, saved sets, and story beats—with eye/lock toggles.',
    tip: 'Click any item name here to select it and open its full controls in the right Modify panel.',
    accent: 'sky',
  },
  tabAssets: {
    title: 'Assets Library',
    tag: 'Left Panel',
    summary:
      'Browse and drop characters, props, animations, backdrops, and sound clips into your scene. You can also import .glb, .character.zip, or audio files here.',
    tip: 'Drag or double-click an asset to place it on stage, or click it to preview first.',
    accent: 'emerald',
  },
  tabAnimate: {
    title: 'Animate Studio',
    tag: 'Left Panel',
    summary:
      'Your hub for body posing, facial expressions, voice & lip-sync studio, walk-path pinning, and spring-bone hair/tail physics.',
    tip: 'Start with a pose or motion clip, then layer facial acting and voice right on top.',
    accent: 'gold',
  },
  tabLayers: {
    title: 'Animation Layers',
    tag: 'Left Panel',
    summary:
      'Stack non-destructive animation edits like transparent sheets—add hand gestures, head nods, or breathing on a separate layer without erasing your base clip.',
    tip: 'Mute or dial down a layer’s weight anytime, or Merge Down when you love the blend.',
    accent: 'gold',
  },
  tabLook: {
    title: 'Look & Lighting',
    tag: 'Left Panel',
    summary:
      'Pick one-click mood presets, tweak sun angle and sky backdrop, adjust field of view (lens width), and frame shots fast.',
    tip: 'Try switching presets to discover dramatic golden-hour, overcast, or stage moods in one click.',
    accent: 'amber',
  },
  tabBoard: {
    title: 'Storyboard Mode',
    tag: 'Left Panel',
    summary:
      'Plan your scene shot by shot with script notes, character actions, and camera framing—then compile the whole sequence onto the timeline with And Action!',
    tip: 'Preview any single shot first to confirm blocking before baking it onto the timeline.',
    accent: 'emerald',
  },

  // Timeline & Transport
  tlTimelineTab: {
    title: 'Timeline View',
    tag: 'Bottom Dock',
    summary:
      'Shows all your clips, keyframes, audio waveforms, phoneme lip-sync chips, camera cuts, and story beats lined up over time.',
    tip: 'Drag clip edges to retime, or click and drag empty space to marquee-select multiple items.',
    accent: 'sky',
  },
  tlCurvesTab: {
    title: 'Curve Editor',
    tag: 'Bottom Dock',
    summary:
      'Displays smooth motion curves for your selected keyframes so you can inspect easing, remove robotic snaps, and polish timing.',
    tip: 'Drag the horizontal grip at the top of the dock upward to give curves extra breathing room.',
    accent: 'sky',
  },
  tlPlay: {
    title: 'Play / Pause Timeline',
    tag: 'Playback',
    summary: 'Plays your animation, audio, lip-sync, and camera cuts live from the current playhead position.',
    tip: 'Drag the playhead bar directly to scrub backward and forward by eye (and ear!).',
    accent: 'emerald',
  },
  tlStop: {
    title: 'Stop & Rewind',
    tag: 'Playback',
    summary: 'Stops playback (or live recording) and snaps the playhead straight back to frame 0.',
    tip: 'Great for quickly restarting a scene take from the very beginning.',
    accent: 'sky',
  },
  tlLoop: {
    title: 'Loop Playback',
    tag: 'Playback',
    summary: 'Repeats the scene continuously once the playhead reaches the end—ideal for polishing walk cycles, loops, and acting beats.',
    tip: 'Turn Loop off when rehearsing a single story beat from start to finish.',
    accent: 'emerald',
  },
  tlPrevKey: {
    title: 'Jump to Previous Keyframe',
    tag: 'Navigation',
    summary: 'Snaps the playhead cleanly back to the previous keyframe on your selected character or prop.',
    tip: 'Stepping between keys lets you spot pops or spacing errors immediately.',
    accent: 'sky',
  },
  tlStepBack: {
    title: 'Step Back 1 Frame',
    tag: 'Navigation',
    summary: 'Nudges the playhead backward by exactly one frame for precision timing checks.',
    tip: 'Shortcut: Press Left Arrow (←) to step back 1 frame, or Shift+← for 10 frames.',
    accent: 'sky',
  },
  tlStepFwd: {
    title: 'Step Forward 1 Frame',
    tag: 'Navigation',
    summary: 'Nudges the playhead forward by exactly one frame so you can inspect motion frame by frame.',
    tip: 'Shortcut: Press Right Arrow (→) to step forward 1 frame, or Shift+→ for 10 frames.',
    accent: 'sky',
  },
  tlNextKey: {
    title: 'Jump to Next Keyframe',
    tag: 'Navigation',
    summary: 'Snaps the playhead straight forward to the next keyframe on your active track.',
    tip: 'Pair with + Key to refine holds between key poses.',
    accent: 'sky',
  },
  tlUndo: {
    title: 'Undo',
    tag: 'History',
    shortcut: 'Ctrl+Z',
    summary: 'Reverses your last timeline or scene edit.',
    tip: 'Works across keyframe drags, clip cuts, deletes, and recording takes.',
    accent: 'sky',
  },
  tlRedo: {
    title: 'Redo',
    tag: 'History',
    shortcut: 'Ctrl+Y',
    summary: 'Re-applies the last undone change.',
    tip: 'Press Ctrl+Shift+Z as an alternate shortcut.',
    accent: 'sky',
  },
  tlAutoKey: {
    title: 'Auto-Key Recording',
    tag: 'Animation',
    summary:
      'Whenever Auto-Key is glowing yellow, moving a character, turning a joint, or changing an expression automatically drops a keyframe at the playhead.',
    tip: 'Turn Auto-Key off when adjusting a character’s resting position across the whole shot.',
    accent: 'gold',
  },
  tlAddKey: {
    title: 'Add Keyframe (+ Key)',
    tag: 'Animation',
    summary: 'Pins a snapshot keyframe of the selected character or prop’s current position, pose, and rotation right at the playhead.',
    tip: 'Use + Key at the start and end of a pause to hold a pose rock-steady.',
    accent: 'gold',
  },
  tlRecordMove: {
    title: 'Record Move (Live Puppet)',
    tag: 'Performance Capture',
    summary:
      'Plays the timeline while recording your live mouse drags into real motion keyframes—like puppeting a toy right on stage.',
    tip: 'Click Smooth afterward to soften any natural hand jitter.',
    accent: 'amber',
  },
  tlCountdown: {
    title: '3-2-1 Countdown',
    tag: 'Performance Capture',
    summary: 'Gives you a short three-second countdown before Record Move begins so you have time to grab your character.',
    tip: 'Turn it off when doing rapid back-to-back retakes.',
    accent: 'amber',
  },
  tlSmooth: {
    title: 'Smooth Recorded Path',
    tag: 'Cleanup',
    summary: 'Gently averages jittery recorded keyframes into fluid, natural motion curves without erasing your overall path.',
    tip: 'Requires at least 3 keyframes on the selected track to activate.',
    accent: 'gold',
  },
  tlTrackAll: {
    title: 'Show All Tracks',
    tag: 'Track Filter',
    summary: 'Reveals every row in the timeline again so nothing stays hidden.',
    tip: 'Use Hide Empty when your scene only uses a couple of track types.',
    accent: 'emerald',
  },
  tlTrackFilter: {
    title: 'Filter Timeline Track',
    tag: 'Track Filter',
    shortcut: 'Alt+Click solos',
    summary: 'Shows or hides that category of timeline rows (Cameras, Audio/Speech, Characters, or Props) to keep busy scenes readable.',
    tip: 'Hold Alt while clicking a track tab to solo just that one category.',
    accent: 'sky',
  },
  tlHideEmpty: {
    title: 'Hide Empty Tracks',
    tag: 'Track Filter',
    summary: 'Tucks away any timeline row that currently has zero clips or keyframes so your timeline stays compact and focused.',
    tip: 'Click All anytime to bring hidden rows back.',
    accent: 'sky',
  },
  tlStretchSpeed: {
    title: 'Edge Drag: Speed Mode',
    tag: 'Clip Retiming',
    summary:
      'Dragging a motion clip’s edge speeds up or slows down the animation to fit the new span—perfect for turning a walk into a brisk march or slow-mo drift.',
    tip: 'Switch to Loop or Size anytime before dragging an edge.',
    accent: 'gold',
  },
  tlStretchLoop: {
    title: 'Edge Drag: Loop Mode',
    tag: 'Clip Retiming',
    summary: 'Dragging a motion clip’s edge repeats the clip seamlessly as many times as needed at normal speed.',
    tip: 'Ideal for idle breathing, waves, or long walking shots.',
    accent: 'emerald',
  },
  tlStretchSize: {
    title: 'Edge Drag: Size / Trim Mode',
    tag: 'Clip Retiming',
    summary: 'Crops or reveals more of a motion clip at normal playback speed without speeding it up or looping.',
    tip: 'Great when you only want the first half of a longer gesture or dance.',
    accent: 'sky',
  },
  tlCut: {
    title: 'Cut Selected',
    tag: 'Clipboard',
    shortcut: 'Ctrl+X',
    summary: 'Removes the selected clips or keyframes and puts them on the clipboard so you can paste them elsewhere on the timeline.',
    tip: 'Move the playhead to the new moment, then press Ctrl+V to drop them in.',
    accent: 'sky',
  },
  tlCopy: {
    title: 'Copy Selected',
    tag: 'Clipboard',
    shortcut: 'Ctrl+C',
    summary: 'Copies selected clips, keyframes, audio, or speech chips without removing the originals.',
    tip: 'Drag-select a whole cluster first to copy a repeating beat in one move.',
    accent: 'sky',
  },
  tlPaste: {
    title: 'Paste at Playhead',
    tag: 'Clipboard',
    shortcut: 'Ctrl+V',
    summary: 'Pastes your copied timeline items starting right at the playhead position.',
    tip: 'Scrub cleanly to the exact frame you want before pasting.',
    accent: 'emerald',
  },
  tlHoldPose: {
    title: 'Hold Pose',
    tag: 'Clip Action',
    summary: 'Freezes the pose across the selected keyframe or clip span so there is zero unintended drift or wobble.',
    tip: 'Classic animation trick for crisp comedic beats and dramatic pauses.',
    accent: 'gold',
  },
  tlLoopClip: {
    title: 'Loop Selected Clip',
    tag: 'Clip Action',
    summary: 'Toggles seamless repeating playback on the selected motion or audio clip.',
    tip: 'Perfect for background ambience beds or repeating idle actions.',
    accent: 'emerald',
  },
  tlSplitClip: {
    title: 'Split Clip at Playhead',
    tag: 'Clip Action',
    shortcut: 'S',
    summary: 'Slices the selected motion clip (or whichever clip sits under the playhead) cleanly in two right at the playhead frame so you can trim or delete unwanted sections.',
    tip: 'Scrub to the cut point, press S to split, then press Delete to trim away the unwanted end.',
    accent: 'gold',
  },
  tlDuplicateClip: {
    title: 'Duplicate Selected',
    tag: 'Clip Action',
    summary: 'Creates a quick copy of the selected clip or keyframe right on the timeline.',
    tip: 'Fastest way to repeat sound effects or quick gestures.',
    accent: 'sky',
  },
  tlDeleteClip: {
    title: 'Delete Selected',
    tag: 'Clip Action',
    shortcut: 'Delete',
    summary: 'Deletes all currently selected clips, keyframes, audio elements, or speech chips from the timeline.',
    tip: 'You can marquee-drag a box over multiple audio clips and press Delete to clear them all at once.',
    accent: 'amber',
  },
  tlAddBeat: {
    title: 'Add Story Beat Marker',
    tag: 'Directing',
    summary: 'Places a labeled bookmark flag right at the playhead to mark key story moments like “Door Opens” or “Punchline.”',
    tip: 'Click any beat flag later to jump straight to that moment in the scene.',
    accent: 'emerald',
  },
  tlFps: {
    title: 'Frames Per Second (FPS)',
    tag: 'Timing',
    summary: 'Sets the scene’s playback rhythm: 24 FPS for classic cinema feel, 30 FPS for crisp video, or 60 FPS for ultra-smooth motion.',
    tip: 'Choose your FPS early before fine-tuning lip-sync timing.',
    accent: 'sky',
  },
  tlDuration: {
    title: 'Scene Duration (Seconds)',
    tag: 'Timing',
    summary: 'Sets the total length of the timeline in seconds (up to 60s). Extend it anytime if your dialogue or action needs more breathing room.',
    tip: 'Click Fit right beside the zoom slider after lengthening your scene.',
    accent: 'sky',
  },
  tlZoom: {
    title: 'Timeline Zoom (1x–32x)',
    tag: 'View',
    summary: 'Magnifies the timeline up to 32x centered on your playhead so tiny lip-sync phoneme chips become large, easy-to-select targets.',
    tip: 'Use +, -, the scroll wheel over tracks, or click Fit to jump back to 100%.',
    accent: 'sky',
  },
  tlFit: {
    title: 'Fit Timeline to View',
    tag: 'View',
    summary: 'Resets timeline zoom back to 100% and scrolls to the beginning so you can see the entire scene end to end.',
    tip: 'Useful after zooming deep into a tricky lip-sync line.',
    accent: 'sky',
  },
  tlCameraSelect: {
    title: 'Active Camera Selector',
    tag: 'Live Camera',
    summary:
      'Pick any preset camera to immediately go Live through its lens in the 3D viewport—synced directly with the Live button in the Scene tab.',
    tip: 'Frame your starting view, press the blue Camera icon to drop Key 1, move the playhead, zoom/orbit, then press it again for a smooth moving shot.',
    accent: 'sky',
  },
  tlCameraKey: {
    title: 'Key Camera View at Playhead',
    tag: 'Camera Keyframe',
    summary:
      'Saves the active camera’s exact live position, aim, and zoom (FOV) right at the playhead. Two keys on the same camera automatically connect into a smooth Moving shot!',
    tip: 'When this button glows amber, you have zoomed or moved the camera since your last key—click it to stamp the new shot.',
    accent: 'emerald',
  },
  tlLookCue: {
    title: 'Add Look / Mood Cue',
    tag: 'Lighting Cue',
    summary:
      'Drops a lighting mood marker at the playhead so your scene can shift look presets (like Daylight to Golden Hour) right on cue during playback.',
    tip: 'Click any yellow Sun marker on the timeline to change which Look preset it triggers.',
    accent: 'gold',
  },

  // Pin & Path (Phase 1 Effortless Blocking)
  pinEnable: {
    title: 'Enable Green & Red Pins',
    tag: 'Action Chain',
    summary:
      'Turns on visual 3D blocking pins so you can send a character along a curved path, hop or vault over obstacles, slow down, and sit flush on a seat in one click.',
    tip: 'Pins and yellow path guides are hidden automatically during Play Show and final video renders.',
    accent: 'gold',
  },
  pinGreenMark: {
    title: 'Green Character Mark (Source)',
    tag: 'Action Chain · Step 1',
    summary:
      'Chooses which part of the character locks onto the Red Destination Mark: Butt/Seat for sitting on logs or chairs, Pelvis for perched poses, or Feet for walking to a standing spot.',
    tip: 'The F / B / L / R letters on the cross show which way your character faces when arriving.',
    accent: 'emerald',
  },
  pinSeatHeight: {
    title: 'Seat / Contact Height Tune',
    tag: 'Action Chain · Precision',
    summary:
      'Nudges the final contact height slightly up or down (in meters) so thighs or boots rest cleanly on soft cushions, uneven rocks, or curved logs without floating or sinking.',
    tip: 'Click "Jump to Final Pin Contact" after adjusting to inspect the exact contact right away.',
    accent: 'emerald',
  },
  pinGreenSpin: {
    title: 'Green Cross Spin',
    tag: 'Action Chain · Orientation',
    summary:
      'Rotates which side of the character counts as Front when matching the Red Mark—handy for seated props or characters whose imported rig faces sideways.',
    tip: 'Keep it at 0° for standard characters; try 90° or 180° only if they arrive facing the wrong way.',
    accent: 'emerald',
  },
  pinSnapFeet: {
    title: 'Snap Under Feet',
    tag: 'Action Chain · Quick Action',
    summary:
      'Instantly centers the Green Mark under your character’s feet and switches the ending action to Walk & Stand.',
    tip: 'Use this whenever you want the character to walk or hop across the scene and stay standing at the destination.',
    accent: 'emerald',
  },
  pinGreenGizmo: {
    title: 'Tweak Green Pin (3D Gizmo)',
    tag: 'Action Chain · 3D Edit',
    summary:
      'Attaches the 3D Move/Rotate arrows directly to the Green Mark so you can slide it to the exact spot on your character’s hips, back legs, or boots.',
    tip: 'Click the button again when you are done to return the gizmo to the character.',
    accent: 'gold',
  },
  pinRedMark: {
    title: 'Red Destination Mark',
    tag: 'Action Chain · Step 2',
    summary:
      'Sets where the character will finish. Click this button, then click any spot on the ground, rock, chair, or fallen log in the 3D viewport.',
    tip: 'Switch to Top View (T) for fast, exact placement across wide outdoor sets.',
    accent: 'amber',
  },
  pinRedGizmo: {
    title: 'Tweak Red Pin (3D Gizmo)',
    tag: 'Action Chain · 3D Edit',
    summary:
      'Attaches the 3D Move/Rotate gizmo straight to the Red Cross so you can fine-tune the exact seat spot and final facing angle in the scene.',
    tip: 'Match the Red "F" arrow to the direction you want the character looking once seated.',
    accent: 'amber',
  },
  pinSnapPropTop: {
    title: 'Snap Red Pin to Prop Top',
    tag: 'Action Chain · Shortcut',
    summary:
      'Drops the Red Mark automatically onto the top center of any prop in your scene (like a log, bench, or boulder) so you never have to guess seat height.',
    tip: 'Slide the Red Pin slightly forward or sideways with the gizmo if two characters are sharing the same log.',
    accent: 'amber',
  },
  pinFaceCamera: {
    title: 'Face Camera',
    tag: 'Action Chain · Aim',
    summary:
      'Turns the Red Cross so its Front ("F") arrow points directly toward your active camera—perfect for dialogue beats or reaction shots.',
    tip: 'Frame your shot first, then hit Face Camera before baking the walk and sit.',
    accent: 'gold',
  },
  pinFaceStart: {
    title: 'Face Start',
    tag: 'Action Chain · Aim',
    summary:
      'Turns the Red Cross back toward where the character begins walking so they sit facing the direction they came from.',
    tip: 'Great when a character walks back toward a friend or fireplace and sits down.',
    accent: 'sky',
  },
  pinWalkAndSit: {
    title: 'Walk & Sit / Walk & Stand',
    tag: 'Action Chain · End Action',
    summary:
      'Choose Walk & Sit to automatically approach, pivot, settle onto a prop, and apply a seated pose—or Walk & Stand to stop upright on the ground.',
    tip: 'Switching to Walk & Stand automatically snaps the anchor to Feet and drops the Red Mark to terrain height.',
    accent: 'gold',
  },
  pinLocomotionStyle: {
    title: 'Locomotion Style',
    tag: 'Action Chain · Gait',
    summary:
      'Sets the mood and pace of the travel path—from casual Walk and Happy/Sneaky styles to full Run, Jog, or Sprint.',
    tip: 'When you pick a Run style with Walk & Sit, Phase 1 automatically inserts a smooth slowdown walk before the seat turn.',
    accent: 'gold',
  },
  pinBackupBeforeSit: {
    title: 'Turn & Back Up Onto Seat',
    tag: 'Action Chain · Natural Sit',
    summary:
      'Stops the character slightly in front of the seat, pivots to face away, and backs up flush onto the edge so they never clip straight through the log or chair.',
    tip: 'Adjust Approach Clearance if the seat is extra deep (higher) or narrow like a stool (lower).',
    accent: 'amber',
  },
  pinAutoDecelerate: {
    title: 'Smooth Slowdown Before Seat',
    tag: 'Action Chain · Phase 1',
    summary:
      'Automatically transitions a Run into a short, natural Walk slowdown right before the character reaches the seat—eliminating jarring instant stops.',
    tip: 'Keep this turned on for realistic pacing; turn it off only if you want a frantic, abrupt slide-to-sit gag.',
    accent: 'emerald',
  },
  pinAutoSeatedPose: {
    title: 'Auto Seated Pose',
    tag: 'Action Chain · Phase 1',
    summary:
      'Applies your chosen seated hand & posture preset (Hands on Lap, Hands on Knees, Folded Hands, Recline, or Upright) strictly to the generated Sit clip.',
    tip: 'Any tweaks you saved over those presets in the Motion panel are used automatically—and your arms still blend cleanly back to neutral afterward.',
    accent: 'emerald',
  },
  pinStartAndPace: {
    title: 'Start At & Pace',
    tag: 'Action Chain · Timing',
    summary:
      'Start At chooses what second on the timeline the character begins moving. Pace multiplies speed without causing foot-skating.',
    tip: 'If the path needs more room to avoid foot-sliding, the preview box tells you and extends the scene automatically on bake.',
    accent: 'sky',
  },
  pinBendPath: {
    title: 'Bend Path (Waypoints)',
    tag: 'Action Chain · Steering',
    summary:
      'Click the ground to add curve points that steer the yellow path gently around trees, campfires, or other characters.',
    tip: 'You can also drag any yellow curve joint directly in the 3D viewport to reshape the route live.',
    accent: 'gold',
  },
  pinObstacleAction: {
    title: 'Obstacle Action',
    tag: 'Action Chain · Phase 1',
    summary:
      'Decides how the character handles selected logs, rocks, or props in the path: Hop Over (energetic jump arc), Vault (low athletic pass), Step Over (quick high leg lift), or Go Around (sideways ground detour).',
    tip: 'Pick Hop Over or Vault for fallen logs in a run—the yellow path immediately updates to preview the exact arc.',
    accent: 'gold',
  },
  pinObstacleClearance: {
    title: 'Obstacle Clearance',
    tag: 'Action Chain · Phase 1',
    summary:
      'Adds extra vertical breathing room above the obstacle’s top surface so boots and knees never slice through the mesh.',
    tip: 'Start around +0.16m for low logs; raise to +0.25m–0.35m for wider or jagged rocks.',
    accent: 'gold',
  },
  pinAutoDetectObstacles: {
    title: 'Auto-Detect Obstacles',
    tag: 'Action Chain · Shortcut',
    summary:
      'Scans every prop along your yellow path and selects any rocks or logs that intersect it automatically (excluding your destination seat).',
    tip: 'After clicking Auto-Detect, switch between Hop Over, Vault, Step Over, or Go Around to compare paths instantly.',
    accent: 'gold',
  },
  pinProcessBake: {
    title: 'Process & Bake Motion',
    tag: 'Action Chain · Build Clip',
    summary:
      'Generates the complete multi-segment animation—Run/Walk, Hop/Vault arc, Slowdown walk, Turn & Sit, and your Seated Pose—onto the character’s timeline with foot-matched speed.',
    tip: 'Changed a pin or obstacle height? Just adjust it and hit Process & Bake Motion again to replace the path cleanly.',
    accent: 'emerald',
  },
  pinJumpFinalContact: {
    title: 'Jump to Final Pin Contact',
    tag: 'Action Chain · Inspect',
    summary:
      'Moves the playhead straight to the final seated or standing moment so you can orbit close and verify feet, knees, and seat contact.',
    tip: 'Pair with Seat / Contact Height Tune if you spot even a tiny gap or dip on uneven ground.',
    accent: 'sky',
  },

  // Voice Studio & Character Mouth Fit (Phase 2)
  voiceModeTabs: {
    title: 'Voice Source (Record / Upload / TTS)',
    tag: 'Voice Studio · Step 1',
    summary:
      'Pick how you want to give this character a voice: record live from your mic, upload an MP3/WAV/M4A file, or generate expressive character dialogue with Gemini TTS.',
    tip: 'Every take saves privately to this character so you can compare takes before inserting onto the timeline.',
    accent: 'gold',
  },
  voiceAutoReact: {
    title: 'Auto-React Face on Insert',
    tag: 'Voice Studio · Expressive',
    summary:
      'Automatically reads vocal cues (<laugh>, <gasp>, <sigh>, !, ?) and loud audio peaks to add subtle eyebrow raises, squints, and head accents on the Emotions track.',
    tip: 'It never overrides your mouth lip-sync shapes—it layers natural brow and eye acting right on top.',
    accent: 'amber',
  },
  voiceRecorder: {
    title: 'Voice Recorder',
    tag: 'Voice Studio · Record',
    summary:
      'Record scratch or final dialogue right inside Story Mode with a live level meter, optional countdown, pause/resume, and automatic speech-to-text transcription.',
    tip: 'Try Test Mic first and aim for green/yellow bars without hitting red at the far right.',
    accent: 'amber',
  },
  voiceUpload: {
    title: 'Upload Voice Audio',
    tag: 'Voice Studio · Import',
    summary:
      'Import recorded MP3, WAV, M4A, OGG, or WebM voice tracks. Story Mode analyzes the real waveform so you can transcribe and snap words to every syllable.',
    tip: 'After uploading, click Transcribe in the Audio list, then Insert Voice + Phoneme Lip-Sync.',
    accent: 'sky',
  },
  voiceTts: {
    title: 'Google Gemini TTS',
    tag: 'Voice Studio · AI Voice',
    summary:
      'Type any line—even 2-voice dialogue with tags like <gasp>, <chuckle>, or <sigh>—to generate crisp acted speech with instant word alignment.',
    tip: 'Switch the character’s expression first or set a style note so the voice matches the mood of the scene.',
    accent: 'gold',
  },
  voiceSyncPolish: {
    title: 'On-Timeline Sync & Polish',
    tag: 'Voice Studio · Phase 2',
    summary:
      'Fine-tune speech clips already on the timeline without re-inserting them: nudge lip-sync earlier or later per take, mute audio while keeping visemes, or re-align words to the waveform.',
    tip: 'Use -40ms to -60ms lead-in so the jaw anticipates the sound—just like real human speech.',
    accent: 'emerald',
  },
  voiceRealignAudio: {
    title: 'Re-Align Words to Audio',
    tag: 'Voice Studio · Sync Fix',
    summary:
      'Re-scans the clip’s actual decoded audio waveform to re-snap every word and syllable timing cleanly to the voiced spans.',
    tip: 'Helpful after changing dialogue text or if a quiet syllable started a touch late.',
    accent: 'gold',
  },
  voiceClipOffset: {
    title: 'Per-Clip Lip-Sync Offset (ms)',
    tag: 'Voice Studio · Sync Fix',
    summary:
      'Shifts just this one take’s mouth animation earlier (negative ms) or later (positive ms) relative to its audio track.',
    tip: 'Start around -40ms (lips begin forming right before sound leaves the mouth).',
    accent: 'emerald',
  },
  mouthFitCard: {
    title: 'Character Mouth Fit & Timing',
    tag: 'Lip-Sync · Phase 2',
    summary:
      'Shapes every viseme to match this character’s unique muzzle, jaw, or stylized mouth in seconds—without hand-editing individual words or affecting other characters.',
    tip: 'Dial in Jaw Open, Wide (EE), and Round (OO/W) once while scrubbing a vowel, and every line automatically inherits the fit.',
    accent: 'gold',
  },
  mouthFitStrength: {
    title: 'Character Lip-Sync Strength',
    tag: 'Mouth Fit',
    summary:
      'Overall talk intensity multiplier for this character only. Lower it for subtle realistic acting or raise it for bold cartoon exaggeration.',
    tip: 'Changing this never alters other characters in the scene.',
    accent: 'gold',
  },
  mouthFitJaw: {
    title: 'Jaw Open Scale',
    tag: 'Mouth Fit',
    summary:
      'Controls how far the jaw drops on open vowels (AH, OH, E). Lower for tight-lipped or large-muzzle rigs; raise for wider expressiveness.',
    tip: 'Prevents chin clipping or jaw hyper-extension on stylized characters.',
    accent: 'gold',
  },
  mouthFitWidth: {
    title: 'Wide (EE) Scale',
    tag: 'Mouth Fit',
    summary:
      'Scales sideways lip stretch on EE, S, and smiling sounds so wide mouths stay natural instead of pinching or stretching past the cheeks.',
    tip: 'Pair with Round (OO/W) Scale to match narrow or broad face proportions.',
    accent: 'gold',
  },
  mouthFitRound: {
    title: 'Round (OO / W) Scale',
    tag: 'Mouth Fit',
    summary:
      'Scales lip rounding and puckering for OO, OH, W, and Q sounds.',
    tip: 'Great for giving horse muzzles, beaks, or cartoon characters readable O shapes.',
    accent: 'gold',
  },
  mouthFitOffset: {
    title: 'Timing Lead / Lag (ms)',
    tag: 'Mouth Fit · Sync',
    summary:
      'Default lip-sync anticipation offset for this character. Negative values (-40ms to -60ms) open the mouth just before sound hits, which feels far more lifelike than 0ms.',
    tip: 'Try -40ms as your sweet spot, or nudge toward 0ms/+40ms if a clip feels early.',
    accent: 'emerald',
  },
  mouthFitSmoothness: {
    title: 'Flow Smoothness (Co-articulation)',
    tag: 'Mouth Fit · Flow',
    summary:
      'Gently blends neighboring phonemes together so fast speech transitions fluidly instead of popping sharply from shape to shape.',
    tip: 'Keep around 30%–45% for crisp yet natural speech; lower to 0% for snappy puppet/stop-motion lips.',
    accent: 'emerald',
  },
  visemeSaveDefault: {
    title: 'Save as Character Default',
    tag: 'Viseme Tuning',
    summary:
      'Stores your sculpted mouth shape as this character’s permanent default whenever they pronounce this sound.',
    tip: 'Use Reset to clear back to the base shape anytime.',
    accent: 'gold',
  },
  visemeControlsUsed: {
    title: 'Controls Used',
    tag: 'Viseme Tuning',
    summary:
      'Lists only the mouth, lip, teeth, and tongue channels currently active on this phoneme so tweaks stay fast and focused.',
    tip: 'Expand All Viseme Controls below whenever you want to add another channel like Tongue Tip or Lip Roll.',
    accent: 'gold',
  },
  visemePinControllers: {
    title: 'Lip Pin Controllers',
    tag: 'Viseme Tuning',
    summary:
      'Pull individual 3D lip pins directly on the character’s face for asymmetric smirks, curls, or unique muzzle shapes.',
    tip: 'Save as Default afterward so every occurrence of that sound uses your sculpted shape.',
    accent: 'gold',
  },

  // Facial Acting & Head Puppet (Phase 3)
  faceQuickBeats: {
    title: 'Quick Acting Beats',
    tag: 'Facial Acting · Phase 3',
    summary:
      'Drop expressive facial moments—Warm Smile, Raise Brow, Skeptical, Surprised, Soft Blink, or Relax Neutral—straight onto the timeline at the playhead in one click.',
    tip: 'Keep "Protect Lip-Sync" on when layering expressions over dialogue so the mouth shapes stay sharp.',
    accent: 'gold',
  },
  faceBeatStrength: {
    title: 'Beat Strength',
    tag: 'Facial Acting',
    summary:
      'Scales how subtle (0.3x) or bold (1.5x) the next Quick Acting Beat keyframe will be without altering the neutral resting face.',
    tip: 'Try 0.6x–0.8x for natural close-up dialogue acting, or 1.2x+ for comedic reactions.',
    accent: 'gold',
  },
  faceKeepLipSync: {
    title: 'Protect Lip-Sync (Upper Face)',
    tag: 'Facial Acting · Smart Layer',
    summary:
      'Sets attachMouth off on expression keys so eyebrow raises, squints, and head accents layer cleanly on top of spoken dialogue without fighting the lips.',
    tip: 'Turn it off only during silent shots where you want the expression preset to fully drive a grin or frown.',
    accent: 'emerald',
  },
  faceSaveOverBeat: {
    title: 'Save Over Acting Beat',
    tag: 'Character Custom Preset',
    summary:
      'Saves your current face sliders and head pose over the selected Quick Acting Beat for this character—so every future tap matches their unique face.',
    tip: 'Tweak brows, eyes, smile, or head tilt until it looks just right, then click Save Over. Strength resets to 1.0x so the button recalls your exact look.',
    accent: 'gold',
  },
  faceResetBeat: {
    title: 'Reset Beat to Default',
    tag: 'Character Custom Preset',
    summary:
      'Clears your saved custom tweaks for this acting beat on this character and restores the factory starting pose.',
    tip: 'Handy if you want to start fresh from the default beat.',
    accent: 'sky',
  },
  facePreviewPartLips: {
    title: 'Part Lips to Preview Teeth',
    tag: 'Teeth Preview · Non-Destructive',
    summary:
      'Temporarily parts the character’s lips and drops the jaw slightly in the 3D viewport so upper and lower teeth sliders are easy to see.',
    tip: 'Your saved facial expression, Quick Acting Beats, and timeline keyframes stay untouched—turning this off snaps the lips right back.',
    accent: 'gold',
  },
  faceStepKeys: {
    title: 'Step Between Face Keys',
    tag: 'Facial Acting · Navigation',
    summary:
      'Jumps the playhead straight to the previous or next facial expression keyframe so you can check and tweak acting beats quickly.',
    tip: 'Use with Update Key to refine any beat without sliding the playhead manually.',
    accent: 'sky',
  },
  faceSaveDefault: {
    title: 'Save Expression Default',
    tag: 'Facial Acting',
    summary:
      'Saves your current slider mix as the new reusable default for this expression preset.',
    tip: 'Great when you want every future "Happy" or "Confused" beat to match your character’s face proportions.',
    accent: 'emerald',
  },
  faceKeyButton: {
    title: 'Key / Update Face Pose',
    tag: 'Facial Acting · Timeline',
    summary:
      'Stamps all active facial sliders at the current playhead onto the Emotions track so the face transitions smoothly between beats.',
    tip: 'Drop a Relax Neutral key right before a big reaction so the expression rises sharply on cue.',
    accent: 'gold',
  },
  faceLiveCam: {
    title: 'Live Face Cam',
    tag: 'Performance Capture',
    summary:
      'Uses your webcam locally to drive eyebrows, eyelids, gaze, cheeks, mouth, and head angle in real time.',
    tip: 'No webcam needed if you prefer Quick Acting Beats or Head Puppet mouse control.',
    accent: 'emerald',
  },
  headPuppetSection: {
    title: 'Head Puppet Control (Pass 4)',
    tag: 'Head Puppet · Separate Layer',
    summary:
      'Lets you steer the character’s head live with your mouse as the scene plays—recording natural nods, glances, and tilts onto its own non-destructive layer.',
    tip: 'Because it sits on its own layer, you can re-record or smooth it without ever erasing your body walk or lip-sync.',
    accent: 'gold',
  },
  headPuppetPreview: {
    title: 'Preview Head Puppet',
    tag: 'Head Puppet',
    summary:
      'Move your cursor around the viewport to rehearse natural head tilts and turns before recording.',
    tip: 'Tune Smoothness and Range until the motion feels like your character’s personality.',
    accent: 'sky',
  },
  headPuppetRecord: {
    title: 'Record Head Puppet',
    tag: 'Head Puppet · Live Pass',
    summary:
      'Arms recording on the Head Puppet layer. Position your cursor in front of the face, click the 3D viewport to begin playback + capture, and click again to stop.',
    tip: 'Watch your friend or camera while speaking the line so eye-lines feel alive—then hit Smooth Take afterward!',
    accent: 'amber',
  },
  headPuppetLocks: {
    title: 'Lock Tilt / Lock Turn',
    tag: 'Head Puppet · Axis Control',
    summary:
      'Freezes either side-to-side head tilt or left/right head turn so you can record ultra-clean nods or pans one axis at a time.',
    tip: 'Lock Tilt while doing simple conversational turns toward a friend on a nearby rock.',
    accent: 'sky',
  },
  headPuppetSmoothTake: {
    title: 'Smooth Recorded Take',
    tag: 'Head Puppet · Polish',
    summary:
      'Applies a gentle smoothing pass across your recorded Head Puppet layer to remove mouse jitter while keeping your natural timing and endpoints intact.',
    tip: 'Tap once for a light polish, or twice for ultra-silky cinematic head drift.',
    accent: 'emerald',
  },
  // Hand & Arm Gestures (Phase 4)
  gestureOverlaysSection: {
    title: 'Quick Gesture Overlays (Pass 5)',
    tag: 'Hand & Arm Gestures · Layered',
    summary:
      'Drops non-destructive arm and hand gestures straight onto the playhead without touching your character’s legs, walk path, or seated height.',
    tip: 'Block your walk/sit first, then layer Talk, Point, Shrug, or Sip Cup on top—every gesture automatically fades back to neutral when it ends.',
    accent: 'gold',
  },
  gesturePresetButtons: {
    title: 'One-Click Gesture Buttons',
    tag: 'Gestures · Timeline Clip',
    summary:
      'Stamps a ready-made arm and hand gesture starting at the current playhead. Custom poses blend cleanly in and out over whatever motion sits underneath.',
    tip: 'Scrub to a key word in your dialogue, then tap Explain, Shrug, or Point to hit the beat instantly.',
    accent: 'emerald',
  },
  gestureMaskMode: {
    title: 'Body Mask (Arms vs Upper Body)',
    tag: 'Gestures · Isolation',
    summary:
      'Arms Only keeps your spine and seated posture untouched; Upper Body also adds gentle shoulder and chest movement for bigger acting.',
    tip: 'Use Arms Only when seated on a log or holding a prop so your torso stays anchored.',
    accent: 'sky',
  },
  gestureDuration: {
    title: 'Gesture Length',
    tag: 'Gestures · Timing',
    summary:
      'Sets how many seconds the new gesture lasts before blending smoothly back to the base motion.',
    tip: 'Keep reactions like Shrug or Point around 1.4–2.0s; keep Talk or Sip Cup longer to cover whole lines.',
    accent: 'sky',
  },
  gestureStrength: {
    title: 'Gesture Strength',
    tag: 'Gestures · Scale',
    summary:
      'Scales how big or subtle the added arm and shoulder rotations are—from restrained realism (0.5x) to bold acting (1.3x).',
    tip: 'Lower strength slightly for calm seated conversations so elbows stay relaxed.',
    accent: 'amber',
  },
  gestureFade: {
    title: 'Smooth Blend In / Out',
    tag: 'Gestures · Transition',
    summary:
      'Controls how smoothly the arms lift into the gesture and settle back to neutral afterward so nothing ever pops.',
    tip: '0.25–0.35s feels natural for most gestures; raise to 0.5s for slower, relaxed settles.',
    accent: 'emerald',
  },
  gestureMirror: {
    title: 'Mirror Left / Right',
    tag: 'Gestures · Handedness',
    summary:
      'Flips single-hand gestures like Point Out, Friendly Wave, or Sip Cup between the right and left arms.',
    tip: 'Great when two friends sit side-by-side and you want each character gesturing with their camera-facing hand.',
    accent: 'sky',
  },
  gestureActiveList: {
    title: 'Active Gesture Overlays',
    tag: 'Gestures · Manage',
    summary:
      'Lists every arm and upper-body gesture currently stacked on this character. Click a row to jump the playhead there, flip Mirror, toggle Arms/Upper, or remove it.',
    tip: 'You can also slide or trim these clips directly on the timeline.',
    accent: 'gold',
  },
  gestureApplyPoseToClip: {
    title: 'Apply Pose to Current Clip',
    tag: 'Pose Lock · Auto Blend-Back',
    summary:
      'Bakes your manual arm and hand tweaks strictly onto the active timeline clip so the arms return smoothly back to neutral once that clip finishes.',
    tip: 'Use this for custom seated poses (like hands resting on the log) without worrying about sticky arms later in the scene.',
    accent: 'gold',
  },
  // Particle FX Fire & Glow Controls
  fxFireTemperature: {
    title: 'Fire Color Temperature',
    tag: 'Fire Look · Instant Palette',
    summary:
      'Re-themes flames, rising embers, and any linked glow light together across natural campfires or stylized fantasy flames while keeping woodsmoke untouched.',
    tip: 'Click Azure Gas or Arcane Violet for magical forest campfires, or Campfire Gold for classic warm evening scenes.',
    accent: 'gold',
  },
  fxFlameHeight: {
    title: 'Flame Height / Lift',
    tag: 'Fire Silhouette · Live Scale',
    summary:
      'Stretches or lowers the leaping flame tongues and upward buoyancy without making the campfire base wider.',
    tip: 'Dial below 0.8x for cozy dying coals, or raise past 1.5x for roaring bonfire tongues.',
    accent: 'amber',
  },
  fxGlowLightLink: {
    title: 'Glow Light Link',
    tag: 'Scene Lighting · Flicker Sync',
    summary:
      'Casts real flickering light from this FX onto nearby characters, logs, and ground—and fades out smoothly whenever the FX is muted or outside its Timeline Cue window.',
    tip: 'Adjust Reach (meters) to wrap a warm halo around seated friends without blowing out distant trees.',
    accent: 'gold',
  },
  // Pose Assist, Full-Body IK, Limb Pinning & Physics
  poseAssistCard: {
    title: 'Pose Assist (Full-Body IK & Physics)',
    tag: 'Posing · Cascadeur / HumanIK',
    summary:
      'Brings natural biomechanics to posing: pin hands or feet in world space, respect human joint limits, bias drags with Pose Intent, and add live Settle or Ragdoll physics.',
    tip: 'Open Polish for Auto-Clavicle lift, Gaze Magnet, Naturalize, Knee/Elbow Aim, and 3D viewport guides.',
    accent: 'emerald',
  },
  poseJointLimits: {
    title: 'Bipedal Joint Limits (Natural / Free)',
    tag: 'Anatomy · Safety Guard',
    summary:
      'Natural enforces realistic human joint ranges (one-way knee and elbow hinges, natural shoulder and ankle bounds) so poses never hyper-extend. Switch to Free anytime for stylized or extreme poses.',
    tip: 'Leave on Natural while blocking everyday scenes so dragging limbs always folds like a real body.',
    accent: 'emerald',
  },
  poseLimbPins: {
    title: 'World-Space Limb Pins',
    tag: 'Full-Body IK · Anchors',
    shortcut: 'P · Dbl-Click Limb',
    summary:
      'Locks Left/Right Foot or Hand to its exact spot in 3D world space. Lower the hips or torso while feet are pinned and the knees fold naturally into a squat or sit while feet stay glued.',
    tip: 'Double-click any hand, foot, limb, or glowing 3D pin diamond right in the viewport to pin or release on the spot—or press P with a limb selected (Shift+P unpins all).',
    accent: 'gold',
  },
  poseIntent: {
    title: 'Pose Intent Bias',
    tag: 'Biomechanics · Smart Drag',
    summary:
      'Guides how the rest of the body responds as you drag: Walk swings the opposite arm and twists the pelvis when you pull a foot forward; Seated folds arms toward the lap as you lower the hips; Action shifts into an athletic crouch; Social adds relaxed contrapposto.',
    tip: 'Try pinning one foot, switching to Walk, and pulling the other foot forward to block a stride in one drag.',
    accent: 'gold',
  },
  poseAutoBalance: {
    title: 'Auto-Balance (Center of Mass)',
    tag: 'Cascadeur · Weight & Gravity',
    summary:
      'Continuously tracks the character’s weighted Center of Mass (pelvis, chest, head) over their feet and adds subtle counter-balance spine tilt so leans feel grounded.',
    tip: 'Turn on CoM Dot inside Polish to see the live balance marker projected onto the floor beneath the character.',
    accent: 'emerald',
  },
  poseFeetPlanted: {
    title: 'Feet Planted (Floor Grounding)',
    tag: 'IK · Ground Contact',
    summary:
      'Keeps soles flush with the floor or terrain and automatically bends the knees when you lower the hips—even if you haven’t pinned individual feet yet.',
    tip: 'Turn off only when posing mid-air jumps, flying, or dangling legs off a high ledge.',
    accent: 'emerald',
  },
  posePhysicsMode: {
    title: 'Physics Assist (Off / Settle / Ragdoll)',
    tag: 'Dynamics · Follow-Through',
    summary:
      'Settle adds damped spring follow-through on torso, head, and arms during motion. Ragdoll drops the character into a live gravity collapse with floor bounce.',
    tip: 'In Ragdoll mode, click Capture Ragdoll Pose at any instant to freeze the collapse into editable joints and keyframes.',
    accent: 'amber',
  },
  poseCaptureRagdoll: {
    title: 'Capture Ragdoll Pose',
    tag: 'Physics · Bake to Joints',
    summary:
      'Snapshots the live Ragdoll collapse directly into your character’s editable joint pose (and keyframes if Auto-Key is on), then hands control back to manual posing.',
    tip: 'Great for dramatic falls, stumbles, or slumped rest poses without manually posing every limb.',
    accent: 'gold',
  },
  posePolishPopover: {
    title: 'Pose Polish & 3D Guides',
    tag: 'Secondary Controls · Hover / Click',
    summary:
      'Houses fine anatomical polish and viewport helpers: Auto-Clavicle lift, Naturalize relax slider, Gaze Magnet, Knee/Elbow Aim (Pole Twist), Floor CoM Dot, Onion-Skin Ghosts, and 3D Motion Arc.',
    tip: 'Hover to peek or click Polish to pin the panel open while dialing sliders.',
    accent: 'emerald',
  },
  poseAutoClavicle: {
    title: 'Auto-Clavicle Shoulder Lift',
    tag: 'Anatomy · Overhead Reach',
    summary:
      'Automatically lifts the collarbone and adds a gentle upper-chest lean whenever a hand rises above shoulder height, eliminating stiff robotic arms.',
    tip: 'Keep enabled for waving, pointing upward, climbing, or overhead reaches.',
    accent: 'emerald',
  },
  poseNaturalize: {
    title: 'Naturalize / Relax',
    tag: 'Organic Polish · Asymmetry',
    summary:
      'Blends subtle human asymmetry, soft shoulder drop, and relaxed elbow bend onto your pose so characters look alive rather than mirror-stiff.',
    tip: 'A gentle 20–40% instantly softens stiff T-poses or static dialogue stances without fighting your edits.',
    accent: 'gold',
  },
  poseGazeMagnet: {
    title: 'Gaze / Look-At Magnet',
    tag: 'Staging · Eye Contact',
    summary:
      'Smoothly turns the neck (35%) and head (65%) within a natural human viewing cone to keep locked onto the Active Camera or any other character or prop in the scene.',
    tip: 'Point two characters at each other during conversations so they keep natural eye contact even as they move.',
    accent: 'sky',
  },
  posePoleTwist: {
    title: 'Knee & Elbow Aim (Pole Twist)',
    tag: 'IK Swivel · Limb Direction',
    summary:
      'Swivels which direction knees or elbows point (-90° to +90°) while keeping pinned hands and feet locked in place.',
    tip: 'Use slight outward knee aim (+15° to +25°) for natural squats and relaxed seated poses.',
    accent: 'gold',
  },
  poseGuideCom: {
    title: '3D Floor Balance Dot (CoM)',
    tag: '3D Guide · Center of Mass',
    summary:
      'Projects the character’s live Center of Mass onto the floor with a tether to their support base—emerald when balanced, warm amber when leaning past equilibrium.',
    tip: 'Automatically hides during Preview Mode and final cinema renders.',
    accent: 'emerald',
  },
  poseGuideGhosts: {
    title: '3D Ghost Onion-Skin',
    tag: '3D Guide · Keyframe Spacing',
    summary:
      'Displays faint 3D silhouettes of the previous keyframe (sky blue) and next keyframe (warm gold) around the playhead so you can judge spacing and posture transitions.',
    tip: 'Add at least two keyframes on the timeline, then scrub between them to refine arcs and poses.',
    accent: 'sky',
  },
  poseGuideArc: {
    title: '3D Motion Arc Trail',
    tag: '3D Guide · Trajectory',
    summary:
      'Draws a clean gold path curve through the character’s hip trajectory across timeline keyframes so you can spot stiff lines or sudden pops.',
    tip: 'Automatically hidden during Preview Mode and final renders.',
    accent: 'gold',
  },
  poseMannequinPin: {
    title: 'Direct Limb Pin Anchor',
    tag: 'Full-Body IK · 1-Click Lock',
    shortcut: 'P · Dbl-Click',
    summary:
      'Pins or unpins this hand or foot at its exact current spot in the 3D scene. Green diamonds mark pinned feet; gold diamonds mark pinned hands.',
    tip: 'You can also double-click any limb directly on the character in the 3D viewport (or press P) to pin and unpin without leaving the canvas.',
    accent: 'gold',
  },
  // Character Body Collision & Solid Prop Surface Contact
  bodyCollisionCard: {
    title: 'Character Body Collision',
    tag: 'Pre-Flight Setup · Live Shells',
    summary:
      'Wraps smooth anatomical capsules around this character’s belly, chest, seat/hips, head, and thighs so hands glide naturally over the body instead of sinking inside—and so the character’s bottom, hands, and feet recognize solid props like logs and benches.',
    tip: 'Click Show 3D Body Shells once right after importing a character to fit Slim, Average, or Full proportions, then hide the shells and animate worry-free.',
    accent: 'emerald',
  },
  bodySelfCollision: {
    title: 'Self-Body Collision (Hands vs. Belly & Legs)',
    tag: 'Anatomical Capsules · 60 FPS',
    summary:
      'Automatically deflects hands, wrists, and forearms out onto the surface of the belly, chest, head, and thighs (and prevents legs from clipping through each other) using live 2-bone IK.',
    tip: 'Turn off temporarily only if you intentionally want tightly crossed arms or a hand tucked deep inside a pocket.',
    accent: 'emerald',
  },
  bodyPropCollision: {
    title: 'Solid Prop Contact (Sit & Rest on Objects)',
    tag: 'Character ↔ Prop Interaction',
    summary:
      'Lets this character’s bottom/seat, hands, and feet recognize any scene prop with Solid Collision enabled—so lowering the hips onto a log or bench rests them solidly on top instead of clipping through.',
    tip: 'Select a log, rock, or bench and enable Solid Collision in its Modify panel, then lower your character’s hips onto it!',
    accent: 'gold',
  },
  bodyShowColliders: {
    title: 'Show 3D Body Shells',
    tag: 'Visual Fit Guide · Auto-Hides',
    summary:
      'Displays translucent emerald capsules for torso, chest, head, and thighs—and a warm gold capsule for the Seat/Bottom contact pad—so you can dial sliders to match any body shape visually.',
    tip: 'Shells automatically vanish during Preview Mode and final Cinema Renders.',
    accent: 'emerald',
  },
  bodyCollisionSliders: {
    title: 'Body Shell Fit Sliders',
    tag: 'Custom Proportions · Live Update',
    summary:
      'Fine-tune surface clearance, belly fullness, belly forward depth, seat/bottom contact height, chest, thighs, and head thickness in real time.',
    tip: 'Use Seat Contact Height to settle your character’s bottom cleanly onto a log or chair without floating or sinking.',
    accent: 'gold',
  },
  propSolidCollision: {
    title: 'Prop Solid Surface Collision',
    tag: 'Object Setup · Sit & Support',
    summary:
      'Makes this prop recognizable as a solid surface for any character with Body Collision enabled—allowing characters to sit solidly on logs or benches, rest hands on tables, and step onto rocks.',
    tip: 'Moving, rotating, or scaling this prop with the top toolbar gizmos updates its collision shell automatically!',
    accent: 'sky',
  },
  propColliderShape: {
    title: 'Collision Shell Shape',
    tag: 'Primitive Fit · Box / Log / Sphere',
    summary:
      'Pick Box for tables, benches, and crates; Log / Cyl for fallen logs, stumps, and barrels (with X/Y/Z axis orientation); or Sphere for boulders and rounded rocks.',
    tip: 'Turn on Show Shell while picking a shape so you can see the exact translucent contact surface wrapped around your prop.',
    accent: 'sky',
  },
  propSitSurface: {
    title: 'Allow Sitting On Top (Sit Surface)',
    tag: 'Seat Contact · Hips Support',
    summary:
      'When enabled, a character’s gold Seat/Hips shell stops flush on the top surface of this prop instead of sinking inside—while their feet stay grounded on the floor below.',
    tip: 'Keep on for logs, benches, stools, and rocks; turn off for thin walls or overhead props you don’t want characters perching on.',
    accent: 'gold',
  },
};
