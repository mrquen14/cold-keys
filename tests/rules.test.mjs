// Play-tests the rules with node:test: run `node --test tests/`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_VALUE, ROUND_WORDS, checkWord, newRound, playWord, rankFor, skipTurn } from '../game/src/rules.js';
import { createDictionary } from '../game/src/dictionary.js';
import { autoplay } from '../game/src/autoplayer.js';

const dictionary = createDictionary();
const isWord = dictionary.isWord;

test('the word list is a usable size and accepts common endings', () => {
  assert.ok(dictionary.size > 2000, `only ${dictionary.size} words`);
  for (const word of ['STONE', 'STONES', 'JUMPED', 'JUMPING', 'BABIES', 'HOPPING', 'BRAVEST', 'QUICKLY', 'CITIES']) assert.ok(isWord(word), word);
  for (const word of ['XQZT', 'ASDF', 'STONEX']) assert.ok(!isWord(word), word);
});

test('a word scores its key values, then its letters go hot and the rest cool', () => {
  const state = newRound(42);
  const before = Object.fromEntries(Object.entries(state.keys).map(([l, k]) => [l, k.value]));
  const result = playWord(state, 'cat', isWord);
  assert.ok(result.ok);
  assert.equal(result.points, before.C + before.A + before.T);
  assert.equal(state.score, result.points);
  for (const letter of 'CAT') assert.deepEqual(state.keys[letter], { value: 1, hot: true });
  assert.equal(state.keys.Q.value, Math.min(MAX_VALUE, before.Q + 1));
  assert.equal(state.keys.Q.hot, false);
});

test('hot letters block the next word only, with a clear reason', () => {
  const state = newRound(7);
  playWord(state, 'stone', isWord);
  const blocked = checkWord(state, 'nest', isWord);
  assert.equal(blocked.reason, 'hot');
  assert.deepEqual(blocked.hot, ['N', 'E', 'S', 'T']);
  assert.ok(playWord(state, 'jump', isWord).ok);
  assert.ok(playWord(state, 'nest', isWord).ok, 'STONE letters are cool again two words later');
});

test('rejections cost nothing and say why', () => {
  const state = newRound(3);
  assert.equal(playWord(state, 'ox', isWord).reason, 'short');
  assert.equal(playWord(state, 'blorf', isWord).reason, 'unknown');
  playWord(state, 'cat', isWord);
  skipTurn(state);
  assert.equal(playWord(state, 'cat', isWord).reason, 'repeat');
  assert.equal(state.turn, 2);
});

test('repeated letters score each time', () => {
  const state = newRound(5);
  const e = state.keys.E.value;
  const l = state.keys.L.value;
  const v = state.keys.V.value;
  assert.equal(playWord(state, 'level', isWord).points, 2 * l + 2 * e + v);
});

test('keys cap at the coldest value', () => {
  const state = newRound(9);
  for (let i = 0; i < 8; i += 1) skipTurn(state);
  assert.equal(state.keys.Q.value, MAX_VALUE);
});

test('a greedy player can finish whole rounds for many seeds', () => {
  const scores = [];
  for (let seed = 1; seed <= 12; seed += 1) {
    const state = newRound(seed);
    const words = autoplay(state, dictionary, ROUND_WORDS);
    assert.equal(state.played.length, ROUND_WORDS);
    assert.ok(state.over);
    assert.ok(words.filter(Boolean).length >= 8, `seed ${seed} played ${words}`);
    scores.push(state.score);
  }
  console.log('greedy round scores:', scores.join(' '), 'rank of mean:', rankFor(scores.reduce((a, b) => a + b) / scores.length));
});
