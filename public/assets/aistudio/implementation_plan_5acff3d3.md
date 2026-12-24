# Next-Level AI Lip-Sync: Millisecond Alignment & Natural Coarticulation

Transform StoryMaker's speech animation from rigid heuristic guessing into a broadcast-grade, effortless dialogue system that pairs server-side AI forced alignment with magnetic waveform interaction and natural anticipatory coarticulation.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following critical decisions were confirmed in Phase 1 and guide this implementation:

- **AI Speech-to-Timing Engine**: Server-side multimodal AI (`gemini-3.5-transcribe` / structured transcription) extracts millisecond-accurate word boundaries and phonetic timing directly from recorded microphone audio and TTS waveforms, replacing naive regex letter-counting and rough volume envelope heuristics.
- **Timeline Interaction**: Magnetic waveform snapping with auto-detected word boundaries. Words render directly on top of the audio waveform track with draggable magnetic cut-points that snap to acoustic energy transients and syllable onsets.
- **Speech Motion & Meter**: Continuous natural coarticulation. Rather than jumping between isolated phoneme poses, mouth shapes look ahead by 40–80ms to anticipate upcoming vowels (e.g. puckering lips *before* an "O" or "W", and closing teeth *before* an "S"), creating an organic, fluid human cadence.

---

## 1. Overview & Core Concept

### What It Does
When a creator records dialogue or generates speech via TTS in the Story Stage, the audio is analyzed through a dedicated server-side alignment endpoint. Instead of scattering naive phoneme blocks across arbitrary time slots:
1. **Precise Word & Phoneme Boundaries**: Words and their phonetic components snap exactly to spoken syllables with millisecond timestamps.
2. **Magnetic Syllable Snapping**: On the timeline, users see clear acoustic wave peaks with magnetic word boundary pills. Dragging a boundary snaps smoothly to energy dips (valleys between words), making micro-adjustments effortless.
3. **Anticipatory Coarticulation Filter**: The 3D animation runtime blends phonemes using physical speech kinematics—vowel anticipation, consonant compression, and jaw inertia—so characters speak with authentic meter rather than robotic mechanical stuttering.

### Target Audience & Persona
Animators, storytellers, and game creators using StoryMaker who want professional-looking lip sync without spending hours manually nudging viseme keyframes frame-by-frame.

### Key Value
- **Zero-Friction Voice Import**: Recorded mic audio and TTS automatically produce tight, believable lip motion on the very first take.
- **No More Desync or Drift**: Words and mouth shapes match the audio cadence even during fast cadence shifts, whispers, or dramatic pauses.
- **Effortless Editing**: When a word needs manual re-timing, magnetic handles snap to natural speech breaks instead of requiring blind guesswork.

---

## 2. User Experience & Visual Design

### Key User Flows

```
[Record Mic / TTS Input]
           │
           ▼
[AI Audio Transcription & Forced Alignment (/api/align-speech)]
           │
           ▼
[Timeline Track Populated]
 ├── Syllable Waveform Track with Magnetic Snap Anchors
 ├── Auto-Segmented Dialogue Word Blocks
 └── Phoneme Chips with Dynamic Weight & Coarticulation Handles
           │
           ▼
[Real-Time 3D Playback with Predictive Coarticulation]
```

1. **Recording & TTS Drop**: When the user clicks **Record Voice** or enters text into **TTS**, the audio file is generated and sent to `/api/align-speech`.
2. **Instant Visual Feedback**: A high-density audio waveform renders in the **Audio & Speech** timeline track. Directly beneath the waveform, clean word pills align to speech bursts with clear start and end markers.
3. **Magnetic Boundary Tweaking**: Hovering between two words highlights an acoustic snap line. Dragging the line glides along the audio valley and snaps magnetically to silent dips, preventing accidental overlap.
4. **Contextual Phoneme Inspection**: Clicking any word expands its underlying phoneme chips without cluttering the main timeline ruler. Users can inspect the active viseme, adjust its timing weight, or tweak its mouth shape in the **Modify · Phoneme / Viseme** sidebar.

### Visual Identity & Theme
- **Timeline Aesthetic**: Dark slate studio backdrop (`bg-[#121614]`) with high-contrast amber/gold playhead and waveform peaks in crisp mint green (`#34D399`).
- **Word Blocks**: Streamlined pill-free cards with 1px border accents (`border-emerald-500/30`), subtle acoustic energy shading, and clear typography (`font-mono text-xs`).
- **Snap Indicators**: Subtle glowing cyan guides (`#22D3EE`) that pulse when the playhead or boundary snaps to an acoustic zero-crossing or transient peak.

---

## 3. Key Product Decisions & Trade-Offs

### Decision 1: Server-Side AI Alignment vs. Client-Only Regex Heuristics
- **Chosen Approach**: Use a server-side route `/api/align-speech` powered by `@google/genai` (`gemini-3.5-transcribe` with structured JSON schema) to return word-level timestamps and phonetic tokens.
- **Why**: Traditional web heuristics rely on regex counting of letters and simple RMS volume envelopes, which fail completely on silent letters (e.g. "knight", "though"), varied speaking rates, accents, and pauses. AI transcription provides true acoustic speech recognition with exact millisecond precision.
- **Fallback**: If the server is offline or the user is working locally without an API connection, the system seamlessly falls back to an enhanced client-side Web Audio syllable onset detector.

### Decision 2: Predictive Coarticulation vs. Linear Cross-Fade
- **Chosen Approach**: Implement a 2-pass coarticulation resolver in `voiceDirector.ts`:
  - **Pass 1 (Lookahead)**: Anticipate upcoming dominant vowels (O, U, EE, AH) and begin rolling into their lip shape 50–70ms before acoustic onset.
  - **Pass 2 (Consonant Occlusion)**: Ensure plosives (M, B, P) and labiodentals (F, V) briefly clamp lip contact during their acoustic closure regardless of vowel blending.
- **Why**: Real human lips begin shaping for the next vowel while consonants are still being articulated. Linear interpolation between isolated frames causes the "flapping jaw" look; predictive coarticulation produces fluid, natural speech.

---

## 4. Technical Architecture & Data Strategy

### System Architecture Diagram

```
┌────────────────────────────────────────────────────────────────────────┐
│                          Client (Browser)                              │
│                                                                        │
│   ┌────────────────────┐            ┌──────────────────────────────┐   │
│   │ Audio Recording /  │ ── Audio ──▶ /api/align-speech (Express)  │   │
│   │   TTS Generator    │   WAV/MP3  │                              │   │
│   └────────────────────┘            └──────────────┬───────────────┘   │
│             │                                      │                   │
│             │ Words & Timestamps                   │ Gemini API        │
│             ▼                                      ▼                   │
│   ┌────────────────────┐            ┌──────────────────────────────┐   │
│   │ Timeline State     │            │ @google/genai                │   │
│   │ (StoryStage.tsx)   │            │ model: gemini-3.5-transcribe │   │
│   └─────────┬──────────┘            └──────────────────────────────┘   │
│             │                                                          │
│             ▼                                                          │
│   ┌────────────────────────────────────────┐                           │
│   │ Coarticulation Engine                  │                           │
│   │ (voiceDirector.ts & speechPhysics.ts)  │                           │
│   └─────────┬──────────────────────────────┘                           │
│             │ Posed Viseme Stream                                      │
│             ▼                                                          │
│   ┌────────────────────────────────────────┐                           │
│   │ ProceduralFaceRigController (Three.js) │                           │
│   │ (Snout, Jaw, Lips, Tongue, Teeth)      │                           │
│   └────────────────────────────────────────┘                           │
└────────────────────────────────────────────────────────────────────────┘
```

### Key Modules & Files to Build / Update

1. **Server Endpoint (`server.ts`)**:
   - Add `/api/align-speech` route accepting audio buffer and optional script text.
   - Use `@google/genai` to generate word timestamps:
     `{ words: [{ word: string, startMs: number, endMs: number, phonemes: [{ symbol: string, startMs: number, endMs: number }] }] }`.

2. **Acoustic Snapping & Waveform Helpers (`src/utils/audio/waveformSnapping.ts`)**:
   - Client-side Web Audio buffer analyzer computing transient energy onsets and zero-crossing points for magnetic timeline dragging.

3. **Coarticulation Engine (`src/three/animation/coarticulation.ts` & `voiceDirector.ts`)**:
   - Physics-informed blending that models lip inertia, anticipatory vowel rounding, and firm consonant occlusion.

4. **Timeline Visuals (`src/components/timeline/TimelineTrack.tsx` / `StoryStage.tsx`)**:
   - Magnetic handles on word pills with visual snap guides and real-time waveform overlay.

---

## 5. Phased Execution Steps

1. **Step 1: Alignment API**: Implement `/api/align-speech` with structured Gemini transcription output and robust fallback.
2. **Step 2: Coarticulation Math**: Add lookahead blending and consonant occlusion logic to the facial animation pipeline.
3. **Step 3: Timeline Magnetic Snapping**: Upgrade timeline audio track with magnetic word boundaries and transient snap lines.
4. **Step 4: Verification & Polish**: Test with real speech audio and TTS across different speaking tempos to verify tight sync and smooth meter.
