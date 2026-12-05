// The word check: a compact list of common English base words (words.js), plus the everyday
// endings a player reaches for (plurals, -ed, -ing, -er, -est, -ly), each accepted only when its
// stem is itself in the list. No network: the whole list ships with the page.
import { WORD_LIST } from './words.js';

/** Build the lookup from a whitespace-separated list. */
export function createDictionary(text = WORD_LIST) {
  const words = new Set(
    text
      .split(/\s+/)
      .map((word) => word.trim().toUpperCase())
      .filter((word) => /^[A-Z]{2,}$/.test(word)),
  );

  /** Stems `word` might come from by one common ending, most likely first. */
  function stemsOf(word) {
    const stems = [];
    const drop = (n) => word.slice(0, word.length - n);
    const doubled = (stem) => stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2];
    if (word.endsWith('IES')) stems.push(drop(3) + 'Y');
    if (word.endsWith('ES')) stems.push(drop(2));
    if (word.endsWith('S') && !word.endsWith('SS')) stems.push(drop(1));
    for (const ending of ['ED', 'ER', 'EST']) {
      if (!word.endsWith(ending)) continue;
      const stem = drop(ending.length);
      stems.push(stem, stem + 'E');
      if (doubled(stem)) stems.push(stem.slice(0, -1));
      if (stem.endsWith('I')) stems.push(stem.slice(0, -1) + 'Y');
    }
    if (word.endsWith('ING')) {
      const stem = drop(3);
      stems.push(stem, stem + 'E');
      if (doubled(stem)) stems.push(stem.slice(0, -1));
    }
    if (word.endsWith('ILY')) stems.push(drop(3) + 'Y');
    if (word.endsWith('LY')) stems.push(drop(2));
    return stems.filter((stem) => stem.length >= 3);
  }

  /** Whether `word` (upper case A to Z) is a word the game accepts. */
  function isWord(word) {
    if (words.has(word)) return true;
    return stemsOf(word).some((stem) => words.has(stem));
  }

  return { isWord, words, size: words.size };
}
