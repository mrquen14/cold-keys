// The screenshot scenes behind ?shot=play|howto|hot|end (with &seed=N). Each plays the real rules
// forward from a fresh round with the greedy autoplayer, so every frame is a true moment of a game,
// and the same seed always stages the same frame.
import { checkWord, explain, newRound, playWord } from './rules.js';
import { autoplay, bestMove } from './autoplayer.js';
import { acceptedFeedback, rejectedFeedback } from './view.js';

/** A listed word of `length` letters that would be fine now except for hot letters (1 or 2 of them). */
function wordBlockedByHeat(state, dictionary, length) {
  for (const word of dictionary.words) {
    if (word.length !== length) continue;
    const result = checkWord(state, word, dictionary.isWord);
    if (result.reason === 'hot' && result.hot.length <= 2) return word;
  }
  return null;
}

/** Play `turns` turns and keep the feedback the last word got. */
function playTurns(state, dictionary, turns) {
  const words = autoplay(state, dictionary, turns - 1);
  const move = bestMove(state, dictionary);
  if (!move) return { words, feedback: null };
  const result = playWord(state, move.word, dictionary.isWord);
  return { words: [...words, move.word], feedback: acceptedFeedback(result) };
}

/** Stage the named scene; returns the view to draw: { state, screen, typed, feedback }. */
export function stageShot(name, seed, dictionary) {
  const state = newRound(seed);
  if (name === 'howto') return { state, screen: 'howto', typed: '', feedback: null };
  if (name === 'end') {
    autoplay(state, dictionary, 10);
    return { state, screen: 'over', typed: '', feedback: null };
  }
  if (name === 'hot') {
    const { feedback } = playTurns(state, dictionary, 2);
    const blocked = wordBlockedByHeat(state, dictionary, 5) ?? 'STONE';
    const result = checkWord(state, blocked, dictionary.isWord);
    return { state, screen: 'play', typed: blocked, feedback: result.ok ? feedback : rejectedFeedback(explain(result)) };
  }
  // play: four words in, the fifth typed and ready, the fourth's feedback still showing.
  const { feedback } = playTurns(state, dictionary, 4);
  const next = bestMove(state, dictionary, { maxLength: 6 });
  return { state, screen: 'play', typed: next ? next.word : '', feedback };
}
