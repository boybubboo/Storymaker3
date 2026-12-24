import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignedWordsToDialogueWords,
  applyAnticipatoryCoarticulation,
  normalizePhonemeSymbol,
} from './coarticulation';
import {
  PHONEME_LIBRARY,
  type DialogueWord,
} from './voiceDirector';

test('normalizePhonemeSymbol maps canonical IDs, ARPAbet, and IPA tokens cleanly', () => {
  assert.equal(normalizePhonemeSymbol('mbp'), 'mbp');
  assert.equal(normalizePhonemeSymbol('OW1'), 'o');
  assert.equal(normalizePhonemeSymbol('UW0'), 'u');
  assert.equal(normalizePhonemeSymbol('IY1'), 'ee');
  assert.equal(normalizePhonemeSymbol('F'), 'fv');
  assert.equal(normalizePhonemeSymbol('B'), 'mbp');
  assert.equal(normalizePhonemeSymbol('ʃ'), 'sh');
  assert.equal(normalizePhonemeSymbol('θ'), 'lth');
  assert.equal(normalizePhonemeSymbol('ɹ'), 'r');
  assert.equal(normalizePhonemeSymbol('sil'), 'rest');
});

test('alignedWordsToDialogueWords enforces monotonic timing and falls back to guessPhonemes', () => {
  const words = alignedWordsToDialogueWords(
    [
      {
        word: 'boom',
        startMs: 120,
        endMs: 480,
        phonemes: [
          { symbol: 'B', startMs: 120, endMs: 190 },
          { symbol: 'UW1', startMs: 190, endMs: 400 },
          { symbol: 'M', startMs: 400, endMs: 480 },
        ],
      },
      {
        word: 'away',
        // Slightly overlapping start should clamp cleanly forward
        startMs: 450,
        endMs: 820,
        phonemes: [],
      },
    ],
    1.0
  );

  assert.equal(words.length, 2);
  assert.equal(words[0].text, 'boom');
  assert.deepEqual(
    words[0].chips.map((c) => c.phoneme),
    ['mbp', 'u', 'mbp']
  );
  assert.ok(words[0].chips[1].weight! > words[0].chips[0].weight!, 'long vowel should carry higher weight');
  assert.ok(words[1].start >= words[0].end, 'adjacent words must be monotonically ordered');
  assert.ok(words[1].chips.length > 0, 'empty phoneme array should fall back to guessPhonemes');
});

test('Pass 1 vowel lookahead begins rounding lips before acoustic onset of O/U/W', () => {
  const words: DialogueWord[] = [
    {
      id: 'w1',
      text: 'ah-oo',
      start: 0.0,
      end: 0.6,
      chips: [
        { id: 'c1', phoneme: 'ai', weight: 1 }, // 0.0 .. 0.3
        { id: 'c2', phoneme: 'u', weight: 1 },  // 0.3 .. 0.6
      ],
    },
  ];

  // Sample 50ms before the 'u' onset (at 0.25s) and 20ms before onset (at 0.28s)
  const crisp = applyAnticipatoryCoarticulation(words, 0.25, PHONEME_LIBRARY, 0);
  const early50 = applyAnticipatoryCoarticulation(words, 0.25, PHONEME_LIBRARY, 0.7);
  const early20 = applyAnticipatoryCoarticulation(words, 0.28, PHONEME_LIBRARY, 0.7);

  assert.equal(early50.lookaheadApplied, true);
  assert.ok(
    early50.shape.roundOo > crisp.shape.roundOo + 0.08,
    `expected roundOo lookahead 50ms early (${early50.shape.roundOo}) > crisp (${crisp.shape.roundOo})`
  );
  assert.ok(
    early20.shape.roundOo > early50.shape.roundOo && early20.shape.roundOo > 0.3,
    `expected roundOo to ramp smoothly as onset nears (20ms=${early20.shape.roundOo}, 50ms=${early50.shape.roundOo})`
  );
});

test('Pass 2 consonant occlusion keeps M/B/P lips sealed and F/V tucked between open vowels', () => {
  const mbpWords: DialogueWord[] = [
    {
      id: 'w1',
      text: 'ama',
      start: 0.0,
      end: 0.36,
      chips: [
        { id: 'c1', phoneme: 'ai', weight: 1.5 }, // 0.00 .. 0.15
        { id: 'c2', phoneme: 'mbp', weight: 0.6 }, // 0.15 .. 0.21
        { id: 'c3', phoneme: 'ai', weight: 1.5 }, // 0.21 .. 0.36
      ],
    },
  ];

  const atClosure = applyAnticipatoryCoarticulation(mbpWords, 0.18, PHONEME_LIBRARY, 0.85);
  assert.equal(atClosure.occlusionApplied, true);
  assert.ok(atClosure.shape.close >= 0.85, `expected tight M/B/P closure >= 0.85, got ${atClosure.shape.close}`);
  assert.ok(atClosure.shape.openAh <= 0.12, `expected M/B/P jaw clamped closed <= 0.12, got ${atClosure.shape.openAh}`);

  const fvWords: DialogueWord[] = [
    {
      id: 'w2',
      text: 'afa',
      start: 0.0,
      end: 0.36,
      chips: [
        { id: 'c1', phoneme: 'ai', weight: 1.4 },
        { id: 'c2', phoneme: 'fv', weight: 0.8 },
        { id: 'c3', phoneme: 'ai', weight: 1.4 },
      ],
    },
  ];
  const atFv = applyAnticipatoryCoarticulation(fvWords, 0.18, PHONEME_LIBRARY, 0.85);
  assert.equal(atFv.occlusionApplied, true);
  assert.ok((atFv.shape.lowerLipRoll ?? 0) >= 0.45, `expected F/V lowerLipRoll >= 0.45, got ${atFv.shape.lowerLipRoll}`);
  assert.ok(atFv.shape.teeth >= 0.5, `expected F/V teeth contact >= 0.5, got ${atFv.shape.teeth}`);
});
