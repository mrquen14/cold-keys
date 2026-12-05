// Cold Keys: the rules, as pure state with no DOM, so the page and the tests share one truth.
//
// The keyboard is the board. Every key has a value from 1 to MAX_VALUE. When you play a word:
//   - you score the current value of every letter in it (a repeated letter counts each time);
//   - each letter you used turns HOT: its value resets to 1 and you cannot type it in your next word;
//   - every key you did not use cools by one step and is worth one more (up to MAX_VALUE).
// A round is ROUND_WORDS turns. Skipping a turn scores nothing but cools every key.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const ROUND_WORDS = 10;
export const MIN_LENGTH = 3;
export const MAX_LENGTH = 12;
export const MAX_VALUE = 6;

/** Score bands for the end of a round, lowest first: the first band whose limit the score is under. */
export const RANKS = [
  { under: 100, title: 'Lukewarm' },
  { under: 150, title: 'Chilly' },
  { under: 200, title: 'Frosty' },
  { under: 250, title: 'Glacial' },
  { under: Infinity, title: 'Absolute Zero' },
];

/** A small seeded random source (mulberry32): the same seed always deals the same opening keyboard. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh round: every key starts at a seeded value from 1 to 3 and nothing is hot. */
export function newRound(seed) {
  const random = createRandom(seed);
  const keys = {};
  for (const letter of ALPHABET) keys[letter] = { value: 1 + Math.floor(random() * 3), hot: false };
  return { seed, turn: 0, score: 0, keys, played: [], over: false };
}

/** Letters A to Z only, upper case. */
export function normalise(text) {
  return String(text).toUpperCase().replace(/[^A-Z]/g, '');
}

/** The hot letters of `word` (each once, in the order they appear). */
export function hotLettersIn(state, word) {
  const seen = [];
  for (const letter of word) if (state.keys[letter]?.hot && !seen.includes(letter)) seen.push(letter);
  return seen;
}

/** Each letter of `word` with what it would score now (a hot letter scores 0: it cannot be played). */
export function previewLetters(state, word) {
  return [...word].map((letter) => {
    const key = state.keys[letter];
    return { letter, value: key.hot ? 0 : key.value, hot: key.hot };
  });
}

/**
 * Whether `word` may be played now, and why not. `isWord` answers whether a string is in the word list.
 * Returns { ok, reason, word, hot, points, letters }, reason one of: ok, over, short, long, hot, repeat, unknown.
 */
export function checkWord(state, rawWord, isWord) {
  const word = normalise(rawWord);
  const letters = previewLetters(state, word);
  const points = letters.reduce((sum, item) => sum + item.value, 0);
  const hot = hotLettersIn(state, word);
  const base = { word, hot, points, letters };
  if (state.over) return { ...base, ok: false, reason: 'over' };
  if (word.length < MIN_LENGTH) return { ...base, ok: false, reason: 'short' };
  if (word.length > MAX_LENGTH) return { ...base, ok: false, reason: 'long' };
  if (hot.length > 0) return { ...base, ok: false, reason: 'hot' };
  if (state.played.some((entry) => entry.word === word)) return { ...base, ok: false, reason: 'repeat' };
  if (!isWord(word)) return { ...base, ok: false, reason: 'unknown' };
  return { ...base, ok: true, reason: 'ok' };
}

/** One plain sentence for a checkWord result, the feedback a player reads. */
export function explain(result) {
  switch (result.reason) {
    case 'ok':
      return `${result.word} scores ${result.points}.`;
    case 'over':
      return 'The round is over. Press Enter for a new one.';
    case 'short':
      return `Words need at least ${MIN_LENGTH} letters.`;
    case 'long':
      return `Words can be at most ${MAX_LENGTH} letters.`;
    case 'hot': {
      const list = result.hot.join(', ');
      return result.hot.length === 1
        ? `${list} is still hot from your last word. Try a word without it.`
        : `${list} are still hot from your last word. Try a word without them.`;
    }
    case 'repeat':
      return `You already played ${result.word} this round.`;
    case 'unknown':
      return `${result.word} is not in the word list.`;
    default:
      return '';
  }
}

/** Cool every key the turn did not use, heat the ones it did, and close the round after the last turn. */
function advanceKeys(state, usedLetters) {
  for (const letter of ALPHABET) {
    const key = state.keys[letter];
    if (usedLetters.has(letter)) {
      key.value = 1;
      key.hot = true;
    } else {
      key.value = Math.min(MAX_VALUE, key.value + 1);
      key.hot = false;
    }
  }
  state.turn += 1;
  if (state.turn >= ROUND_WORDS) state.over = true;
}

/**
 * Play `rawWord`. On success the round changes and the result carries the entry it logged; on failure
 * nothing changes (a rejected word costs nothing but the moment it took).
 */
export function playWord(state, rawWord, isWord) {
  const result = checkWord(state, rawWord, isWord);
  if (!result.ok) return result;
  const peak = result.letters.reduce((best, item) => (item.value > best.value ? item : best), result.letters[0]);
  const entry = { kind: 'word', word: result.word, points: result.points, letters: result.letters, peak };
  state.score += result.points;
  state.played.push(entry);
  advanceKeys(state, new Set(result.word));
  return { ...result, entry };
}

/** Pass this turn: no points, but every key cools (and nothing stays hot). */
export function skipTurn(state) {
  if (state.over) return null;
  const entry = { kind: 'skip', word: '', points: 0, letters: [], peak: null };
  state.played.push(entry);
  advanceKeys(state, new Set());
  return entry;
}

/** The round's rank title for a score. */
export function rankFor(score) {
  return RANKS.find((band) => score < band.under).title;
}

/** The highest-scoring word of the round, or null when every turn was skipped. */
export function bestEntry(state) {
  let best = null;
  for (const entry of state.played) if (entry.kind === 'word' && (best === null || entry.points > best.points)) best = entry;
  return best;
}
