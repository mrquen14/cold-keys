// A simple greedy player: of every listed word it may play now, the one worth the most points
// (ties go to the shorter word, so it keeps more keys cold). The screenshot scenes use it to play a
// real round forward, and the tests use it to play whole rounds against the rules.
import { checkWord, playWord, skipTurn } from './rules.js';

/** The best playable word for `state` among `dictionary.words`, or null when none is. */
export function bestMove(state, dictionary, { maxLength = 8 } = {}) {
  let best = null;
  for (const word of dictionary.words) {
    if (word.length > maxLength) continue;
    const result = checkWord(state, word, dictionary.isWord);
    if (!result.ok) continue;
    if (best === null || result.points > best.points || (result.points === best.points && word.length < best.word.length)) best = result;
  }
  return best;
}

/** Play `turns` turns greedily (skipping when nothing fits); returns the words played. */
export function autoplay(state, dictionary, turns, options) {
  const words = [];
  for (let index = 0; index < turns && !state.over; index += 1) {
    const move = bestMove(state, dictionary, options);
    if (move === null) {
      skipTurn(state);
      words.push('');
    } else {
      playWord(state, move.word, dictionary.isWord);
      words.push(move.word);
    }
  }
  return words;
}
