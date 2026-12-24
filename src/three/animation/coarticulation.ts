import {
  guessPhonemes,
  lerpMouthShape,
  makeId,
  NEUTRAL_MOUTH,
  PHONEME_LIBRARY,
  phonemeWeight,
  resolveMouthAt,
  type DialogueWord,
  type MouthShape,
  type Phoneme,
  type PhonemeChip,
} from './voiceDirector';

/**
 * Canonical StoryMaker viseme IDs in PHONEME_LIBRARY:
 * rest, mbp, ai, e, ee, o, oh, pur, u, wq, fv, lth, sh, r, cdg
 */
const CANONICAL_PHONEME_IDS = new Set([
  'rest',
  'mbp',
  'ai',
  'e',
  'ee',
  'o',
  'oh',
  'pur',
  'u',
  'wq',
  'fv',
  'lth',
  'sh',
  'r',
  'cdg',
]);

const ARPABET_AND_SYMBOL_MAP: Record<string, string> = {
  // Silence / rest
  sil: 'rest',
  sp: 'rest',
  spn: 'rest',
  pau: 'rest',
  rest: 'rest',
  _: 'rest',

  // Bilabial plosives / nasals (occluded lips)
  m: 'mbp',
  b: 'mbp',
  p: 'mbp',
  mbp: 'mbp',
  bm: 'mbp',
  mp: 'mbp',

  // Labiodentals (lower lip under upper teeth)
  f: 'fv',
  v: 'fv',
  fv: 'fv',

  // Open / wide vowels
  aa: 'ai',
  ae: 'ai',
  ah: 'ai',
  ay: 'ai',
  ai: 'ai',
  a: 'ai',
  aw: 'oh',

  // Mid front vowels
  eh: 'e',
  ey: 'e',
  e: 'e',

  // High front vowels
  iy: 'ee',
  ih: 'ee',
  ee: 'ee',
  i: 'ee',
  y: 'ee',

  // Rounded back vowels
  ow: 'o',
  oy: 'o',
  ao: 'o',
  o: 'o',
  oh: 'oh',
  oo: 'u',
  uw: 'u',
  uh: 'u',
  u: 'u',
  pur: 'pur',

  // Rounded glides
  w: 'wq',
  q: 'wq',
  wq: 'wq',
  wh: 'pur',

  // Dentals & liquids
  l: 'lth',
  th: 'lth',
  dh: 'lth',
  lth: 'lth',
  n: 'lth',

  // Rhotics
  r: 'r',
  er: 'r',
  axr: 'r',

  // Sibilants / postalveolars
  sh: 'sh',
  zh: 'sh',
  ch: 'sh',
  jh: 'sh',
  j: 'sh',

  // Alveolar / velar consonants & sibilants
  c: 'cdg',
  d: 'cdg',
  g: 'cdg',
  k: 'cdg',
  s: 'cdg',
  t: 'cdg',
  z: 'cdg',
  ng: 'cdg',
  hh: 'cdg',
  h: 'cdg',
  x: 'cdg',
  cdg: 'cdg',
};

const IPA_SYMBOL_MAP: Record<string, string> = {
  'ɑ': 'ai',
  'æ': 'ai',
  'ʌ': 'ai',
  'a': 'ai',
  'ɐ': 'ai',
  'ə': 'e',
  'ɛ': 'e',
  'ɜ': 'r',
  'ɝ': 'r',
  'ɚ': 'r',
  'ɪ': 'ee',
  'i': 'ee',
  'j': 'ee',
  'ɔ': 'oh',
  'ɒ': 'oh',
  'o': 'o',
  'ʊ': 'u',
  'u': 'u',
  'w': 'wq',
  'ʍ': 'pur',
  'ʃ': 'sh',
  'ʒ': 'sh',
  'tʃ': 'sh',
  'dʒ': 'sh',
  'θ': 'lth',
  'ð': 'lth',
  'l': 'lth',
  'ɹ': 'r',
  'ɾ': 'cdg',
  'ŋ': 'cdg',
  'ɱ': 'fv',
  'f': 'fv',
  'v': 'fv',
  'm': 'mbp',
  'b': 'mbp',
  'p': 'mbp',
};

/** Dominant vowel visemes that trigger lip-shaping lookahead before acoustic onset. */
export const ROUNDED_LOOKAHEAD_PHONEMES = new Set(['o', 'oh', 'u', 'wq', 'pur', 'sh']);
export const SPREAD_LOOKAHEAD_PHONEMES = new Set(['ee', 'e', 'ai']);
/** Consonant visemes requiring physical occlusion protection against vowel blending washout. */
export const PLOSIVE_OCCLUSION_PHONEMES = new Set(['mbp']);
export const LABIODENTAL_OCCLUSION_PHONEMES = new Set(['fv']);
export const SIBILANT_RESTRAINED_PHONEMES = new Set(['cdg', 'sh']);

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Maps an arbitrary AI/ARPAbet/IPA/StoryMaker phoneme symbol into one of StoryMaker's
 * 15 canonical PHONEME_LIBRARY ids.
 */
export function normalizePhonemeSymbol(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return 'rest';

  // Exact canonical id match
  const lower = trimmed.toLowerCase();
  if (CANONICAL_PHONEME_IDS.has(lower)) return lower;

  // Strip IPA length/stress markers and ARPAbet stress digits (e.g. "OW1" -> "ow", "iː" -> "i")
  const ipaClean = trimmed.replace(/[ˈˌː.]/g, '');
  if (IPA_SYMBOL_MAP[ipaClean]) return IPA_SYMBOL_MAP[ipaClean];

  const asciiKey = lower.replace(/[0-9ˈˌː./\\[\]\-_\s]/g, '');
  if (!asciiKey) return 'rest';
  if (ARPABET_AND_SYMBOL_MAP[asciiKey]) return ARPABET_AND_SYMBOL_MAP[asciiKey];

  // Handle common digraph prefixes (e.g. "th_voiced")
  const prefix2 = asciiKey.slice(0, 2);
  if (ARPABET_AND_SYMBOL_MAP[prefix2]) return ARPABET_AND_SYMBOL_MAP[prefix2];
  const prefix1 = asciiKey.slice(0, 1);
  if (ARPABET_AND_SYMBOL_MAP[prefix1]) return ARPABET_AND_SYMBOL_MAP[prefix1];

  return 'cdg';
}

export interface AlignedPhonemeInput {
  symbol: string;
  startMs: number;
  endMs: number;
}

export interface AlignedWordInput {
  word: string;
  startMs: number;
  endMs: number;
  phonemes?: AlignedPhonemeInput[];
}

/**
 * Converts millisecond-accurate alignment results from `/api/align-speech` into
 * StoryMaker `DialogueWord[]` with normalized canonical phoneme IDs and duration-derived weights.
 */
export function alignedWordsToDialogueWords(
  alignedWords: AlignedWordInput[],
  maxDurationSec?: number
): DialogueWord[] {
  if (!Array.isArray(alignedWords) || alignedWords.length === 0) return [];

  const maxSec =
    typeof maxDurationSec === 'number' && Number.isFinite(maxDurationSec) && maxDurationSec > 0.1
      ? maxDurationSec
      : Infinity;

  const out: DialogueWord[] = [];
  let cursorSec = 0;

  for (const item of alignedWords) {
    const text = (item?.word ?? '').trim();
    if (!text) continue;

    let startSec = Number.isFinite(item.startMs) ? Math.max(0, item.startMs / 1000) : cursorSec;
    let endSec = Number.isFinite(item.endMs) ? Math.max(startSec + 0.04, item.endMs / 1000) : startSec + 0.22;

    if (startSec < cursorSec - 0.015) {
      startSec = cursorSec;
    }
    if (endSec <= startSec + 0.03) {
      endSec = startSec + 0.06;
    }
    if (maxSec < Infinity) {
      if (startSec >= maxSec - 0.03) {
        startSec = Math.max(0, maxSec - 0.06);
      }
      endSec = Math.min(maxSec, Math.max(startSec + 0.03, endSec));
    }

    const rawPhones = Array.isArray(item.phonemes) ? item.phonemes : [];
    const chips: PhonemeChip[] = [];

    if (rawPhones.length > 0) {
      const merged: Array<{ phoneme: string; durMs: number }> = [];
      for (const p of rawPhones) {
        const canonical = normalizePhonemeSymbol(p?.symbol ?? '');
        const pStart = Number.isFinite(p?.startMs) ? p.startMs : 0;
        const pEnd = Number.isFinite(p?.endMs) ? p.endMs : pStart + 40;
        const durMs = clamp(pEnd - pStart, 18, 1200);
        // Collapse immediate identical adjacent phoneme duplicates (preserving weight)
        const prev = merged[merged.length - 1];
        if (prev && prev.phoneme === canonical && canonical !== 'mbp') {
          prev.durMs += durMs;
        } else {
          merged.push({ phoneme: canonical, durMs });
        }
      }

      const avgDur =
        merged.reduce((acc, m) => acc + m.durMs, 0) / Math.max(1, merged.length) || 60;
      for (const m of merged) {
        // Normalize chip weights relative to average phoneme duration (clamped to keep UI clean)
        const weight = clamp(Number((m.durMs / avgDur).toFixed(2)), 0.35, 3.2);
        chips.push({ id: makeId('c'), phoneme: m.phoneme, weight });
      }
    }

    if (chips.length === 0) {
      for (const ph of guessPhonemes(text)) {
        chips.push({ id: makeId('c'), phoneme: ph, weight: phonemeWeight(ph) });
      }
    }

    out.push({
      id: makeId('w'),
      text,
      start: Number(startSec.toFixed(4)),
      end: Number(endSec.toFixed(4)),
      chips,
    });
    cursorSec = endSec;
  }

  return out;
}

interface FlattenedChipSpan {
  phoneme: string;
  start: number;
  end: number;
  dur: number;
  wordStart: number;
  wordEnd: number;
  shape: MouthShape;
}

function getPhonemeShape(phonemeId: string, library: Phoneme[]): MouthShape {
  return library.find((p) => p.id === phonemeId)?.shape ?? library[0]?.shape ?? NEUTRAL_MOUTH;
}

function flattenWordChipSpans(words: DialogueWord[], library: Phoneme[]): FlattenedChipSpan[] {
  const spans: FlattenedChipSpan[] = [];
  for (const w of words) {
    const chips = w.chips.length > 0 ? w.chips : [{ id: 'auto-rest', phoneme: 'rest', weight: 1 }];
    const totalWeight = chips.reduce((sum, c) => sum + (c.weight ?? 1), 0) || 1;
    const wordDur = Math.max(1e-3, w.end - w.start);
    let accum = 0;
    for (const c of chips) {
      const start = w.start + (accum / totalWeight) * wordDur;
      accum += c.weight ?? 1;
      const end = w.start + (accum / totalWeight) * wordDur;
      const shape = c.custom ?? getPhonemeShape(c.phoneme, library);
      spans.push({
        phoneme: c.phoneme,
        start,
        end,
        dur: Math.max(1e-4, end - start),
        wordStart: w.start,
        wordEnd: w.end,
        shape,
      });
    }
  }
  return spans;
}

function findActiveSpanAt(spans: FlattenedChipSpan[], t: number): number {
  for (let i = 0; i < spans.length; i++) {
    if (t >= spans[i].start && t < spans[i].end) return i;
  }
  return -1;
}

function findUpcomingDominantVowelSpan(
  spans: FlattenedChipSpan[],
  t: number,
  lookaheadSec: number
): { span: FlattenedChipSpan; proximity: number; isRounded: boolean } | null {
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (sp.start <= t) continue;
    const dt = sp.start - t;
    if (dt > lookaheadSec) break;
    const isRounded = ROUNDED_LOOKAHEAD_PHONEMES.has(sp.phoneme);
    const isSpread = SPREAD_LOOKAHEAD_PHONEMES.has(sp.phoneme);
    if (!isRounded && !isSpread) continue;
    // Smooth anticipatory ramp as acoustic onset approaches (0 at horizon, 1 at onset)
    const raw = clamp(1 - dt / Math.max(1e-4, lookaheadSec), 0, 1);
    const proximity = Math.pow(raw, 1.35);
    return { span: sp, proximity, isRounded };
  }
  return null;
}

export interface CoarticulationResult {
  shape: MouthShape;
  speaking: boolean;
  wordStart: number;
  activePhoneme: string;
  occlusionApplied: boolean;
  lookaheadApplied: boolean;
}

/**
 * 2-Pass Anticipatory Coarticulation Engine:
 *
 * - **Pass 1 (Predictive Lookahead + Inertia)**: Anticipates upcoming dominant vowels
 *   (`o`, `oh`, `u`, `wq`, `pur`, `ee`, `e`, `ai`) 40–78ms before acoustic onset, and applies
 *   gentle carry-over inertia from the preceding phoneme so rapid dialogue flows naturally.
 * - **Pass 2 (Consonant Occlusion Protection)**: Ensures plosives (`mbp`: M, B, P) and
 *   labiodentals (`fv`: F, V) retain crisp lip closure / upper-teeth contact even when flanked
 *   by loud open or rounded vowels.
 *
 * Preserves sculpted `pinOffsets`, `morphOverrides`, `useDirectMorphs`, and `jawBoneAmount`.
 */
export function applyAnticipatoryCoarticulation(
  words: DialogueWord[],
  sampleLocalSec: number,
  library: Phoneme[] = PHONEME_LIBRARY,
  smoothness = 0.35
): CoarticulationResult {
  const base = resolveMouthAt(words, sampleLocalSec, library);
  const kSmooth = clamp(smoothness, 0, 1);

  if (!base.speaking || kSmooth <= 0.02 || words.length === 0) {
    return {
      shape: base.shape,
      speaking: base.speaking,
      wordStart: base.wordStart,
      activePhoneme: 'rest',
      occlusionApplied: false,
      lookaheadApplied: false,
    };
  }

  const spans = flattenWordChipSpans(words, library);
  const activeIdx = findActiveSpanAt(spans, sampleLocalSec);
  const activeSpan = activeIdx >= 0 ? spans[activeIdx] : null;
  const activePhoneme = activeSpan?.phoneme ?? 'rest';

  let out: MouthShape = { ...base.shape };
  let lookaheadApplied = false;
  let occlusionApplied = false;

  // --- PASS 1A: Physical inertia / subtle carry-over from previous phoneme ---
  const prevDt = 0.022 + kSmooth * 0.032;
  const prevWeight = clamp(kSmooth * 0.22, 0, 0.22);
  const prevRes = resolveMouthAt(words, sampleLocalSec - prevDt, library);
  if (prevRes.speaking && prevWeight > 0.005) {
    out = lerpMouthShape(out, prevRes.shape, prevWeight);
  }

  // --- PASS 1B: Predictive Vowel Lookahead (44–82ms before acoustic onset) ---
  const lookaheadSec = clamp(0.044 + kSmooth * 0.038, 0.044, 0.082);
  const upcoming = findUpcomingDominantVowelSpan(spans, sampleLocalSec, lookaheadSec);

  if (upcoming && upcoming.proximity > 0.02) {
    const { span: vowelSpan, proximity, isRounded } = upcoming;
    const isCurrentOccluded =
      PLOSIVE_OCCLUSION_PHONEMES.has(activePhoneme) ||
      LABIODENTAL_OCCLUSION_PHONEMES.has(activePhoneme);

    // Stronger lip-shaping anticipation for rounded vowels (O/U/W) than spread vowels
    const maxBlend = isRounded ? 0.56 : 0.36;
    const antWeight = clamp(proximity * (0.24 + kSmooth * 0.52), 0, maxBlend);

    if (antWeight > 0.01) {
      lookaheadApplied = true;
      // Blend toward the upcoming vowel shape first for full morph & pin continuity
      if (!isCurrentOccluded) {
        const nextShape = vowelSpan.shape;
        if (isRounded) {
          // Anticipate lip rounding/funneling channels ahead of jaw opening
          out.roundOo = Math.max(out.roundOo, out.roundOo * (1 - antWeight) + nextShape.roundOo * antWeight);
          out.mouthFunnelO = Math.max(
            out.mouthFunnelO ?? 0,
            (out.mouthFunnelO ?? 0) * (1 - antWeight) + (nextShape.mouthFunnelO ?? 0) * antWeight
          );
          out.upperLipPurse = Math.max(
            out.upperLipPurse ?? 0,
            (out.upperLipPurse ?? 0) * (1 - antWeight) + (nextShape.upperLipPurse ?? 0) * antWeight
          );
          out.lowerLipPurse = Math.max(
            out.lowerLipPurse ?? 0,
            (out.lowerLipPurse ?? 0) * (1 - antWeight) + (nextShape.lowerLipPurse ?? 0) * antWeight
          );
          out.pursed = Math.max(
            out.pursed ?? 0,
            (out.pursed ?? 0) * (1 - antWeight) + (nextShape.pursed ?? 0) * antWeight
          );
          out.upperMouthCurve =
            (out.upperMouthCurve ?? 0) * (1 - antWeight * 0.7) +
            (nextShape.upperMouthCurve ?? 0) * (antWeight * 0.7);
          out.upperTeethCurve =
            (out.upperTeethCurve ?? 0) * (1 - antWeight * 0.7) +
            (nextShape.upperTeethCurve ?? 0) * (antWeight * 0.7);
          // Ease jaw open slightly so vowels like AH -> OO round smoothly before onset
          out.openAh = out.openAh * (1 - antWeight * 0.45) + nextShape.openAh * (antWeight * 0.45);
          out.wideEe = out.wideEe * (1 - antWeight * 0.55) + nextShape.wideEe * (antWeight * 0.55);
        } else {
          out = lerpMouthShape(out, nextShape, antWeight * 0.65);
        }
      } else {
        // Even during an M/B/P or F/V consonant, pre-position non-occluding rounding slightly
        if (isRounded) {
          const subtle = antWeight * 0.35;
          out.roundOo = Math.max(out.roundOo, vowelSpan.shape.roundOo * subtle);
          out.mouthFunnelO = Math.max(
            out.mouthFunnelO ?? 0,
            (vowelSpan.shape.mouthFunnelO ?? 0) * subtle
          );
        }
      }
    }
  }

  // --- PASS 2: Consonant Occlusion Protection ---
  if (activeSpan) {
    const localU = clamp((sampleLocalSec - activeSpan.start) / Math.max(1e-4, activeSpan.dur), 0, 1);
    // Smooth bell envelope peaking in the acoustic closure core of the consonant
    const edgeFade = Math.min(0.22, 0.015 / Math.max(0.03, activeSpan.dur));
    const coreEnv =
      localU < edgeFade
        ? localU / Math.max(1e-4, edgeFade)
        : localU > 1 - edgeFade
        ? (1 - localU) / Math.max(1e-4, edgeFade)
        : 1;
    const clampStrength = clamp(coreEnv * coreEnv * (3 - 2 * coreEnv), 0, 1);

    if (PLOSIVE_OCCLUSION_PHONEMES.has(activePhoneme) && clampStrength > 0.05) {
      occlusionApplied = true;
      const mbpTarget = activeSpan.shape;
      const sealMin = 0.88 * clampStrength;
      out.close = Math.max(out.close, Math.max(mbpTarget.close * clampStrength, sealMin));
      // Prevent neighboring wide vowels from leaving lips hanging open during M/B/P closure
      const maxAllowedOpen = 0.06 + (1 - clampStrength) * 0.42;
      if (out.openAh > maxAllowedOpen) out.openAh = maxAllowedOpen;
      out.lipFlatten = Math.max(out.lipFlatten ?? 0, (mbpTarget.lipFlatten ?? 0.55) * clampStrength);
      out.upperLipRoll = Math.max(out.upperLipRoll ?? 0, (mbpTarget.upperLipRoll ?? 0.42) * clampStrength);
      out.lowerLipRoll = Math.max(out.lowerLipRoll ?? 0, (mbpTarget.lowerLipRoll ?? 0.42) * clampStrength);
      if (typeof out.jawBoneAmount === 'number') {
        out.jawBoneAmount = Math.min(out.jawBoneAmount, maxAllowedOpen * 0.6);
      }
      // Keep mouth corners from flaring wide during bilabial seal
      out.wideEe = out.wideEe * (1 - clampStrength * 0.72);
    } else if (LABIODENTAL_OCCLUSION_PHONEMES.has(activePhoneme) && clampStrength > 0.05) {
      occlusionApplied = true;
      const fvTarget = activeSpan.shape;
      out.lowerLipRoll = Math.max(
        out.lowerLipRoll ?? 0,
        (fvTarget.lowerLipRoll ?? 0.62) * Math.max(0.75, clampStrength)
      );
      out.upperLipRaise = Math.max(
        out.upperLipRaise ?? 0,
        (fvTarget.upperLipRaise ?? 0.18) * clampStrength
      );
      out.teeth = Math.max(out.teeth, (fvTarget.teeth || 0.7) * Math.max(0.75, clampStrength));
      out.close = Math.max(out.close, (fvTarget.close || 0.25) * clampStrength);
      const maxAllowedJaw = 0.16 + (1 - clampStrength) * 0.35;
      if (out.openAh > maxAllowedJaw) out.openAh = maxAllowedJaw;
      out.jawForward = Math.min(out.jawForward ?? 0, (fvTarget.jawForward ?? -0.28) * clampStrength);
    } else if (SIBILANT_RESTRAINED_PHONEMES.has(activePhoneme) && clampStrength > 0.1) {
      const maxAllowedSibilant = 0.38 + (1 - clampStrength) * 0.38;
      if (out.openAh > maxAllowedSibilant) {
        out.openAh = out.openAh * 0.45 + maxAllowedSibilant * 0.55;
      }
    }
  }

  return {
    shape: out,
    speaking: true,
    wordStart: base.wordStart,
    activePhoneme,
    occlusionApplied,
    lookaheadApplied,
  };
}
