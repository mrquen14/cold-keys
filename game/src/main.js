// Boot and input: the round's state, the word being typed, and the three screens (how to play,
// play, round over). Every change re-renders the page from state; nothing animates on a timer.
//
// ?seed=N deals a fixed opening keyboard. ?shot=play|howto|hot|end (with &seed=N) stages that
// scene for a screenshot instead of a live game and sets window.__shotReady once it is drawn.
import { MAX_LENGTH, explain, newRound, playWord, skipTurn } from './rules.js';
import { createDictionary } from './dictionary.js';
import { bindKeyboard } from './keyboard.js';
import { acceptedFeedback, rejectedFeedback, render } from './view.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'cold-keys.best';
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const shot = params.get('shot');
const dictionary = createDictionary();
const status = document.getElementById('status');

function randomSeed() {
  return Math.floor(Math.random() * 4294967296);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage may be off (a private window): the best score then lasts this visit only.
  }
}

const view = {
  state: newRound(Number.isInteger(seedParam) ? seedParam : randomSeed()),
  screen: 'howto',
  typed: '',
  feedback: null,
  best: readBest(),
};

function draw() {
  render(view);
}

function announce(text) {
  status.textContent = text;
}

function startRound() {
  view.state = newRound(view.screen === 'over' || !Number.isInteger(seedParam) ? randomSeed() : seedParam);
  view.screen = 'play';
  view.typed = '';
  view.feedback = null;
  announce('Round started. Type a word.');
  draw();
}

function endRoundIfOver() {
  if (!view.state.over) return;
  view.screen = 'over';
  if (view.state.score > view.best) {
    view.best = view.state.score;
    saveBest(view.best);
  }
  announce(`Round over. ${view.state.score} points.`);
}

function typeLetter(letter) {
  if (view.screen !== 'play' || view.typed.length >= MAX_LENGTH) return;
  view.typed += letter;
  draw();
}

function backspace() {
  if (view.screen !== 'play') return;
  view.typed = view.typed.slice(0, -1);
  draw();
}

function submit() {
  if (view.screen !== 'play') return;
  const result = playWord(view.state, view.typed, dictionary.isWord);
  if (result.ok) {
    view.feedback = acceptedFeedback(result);
    view.typed = '';
    announce(`${result.word}, ${result.points} points.`);
    endRoundIfOver();
  } else {
    view.feedback = rejectedFeedback(explain(result));
    announce(explain(result));
  }
  draw();
}

function skip() {
  if (view.screen !== 'play') return;
  skipTurn(view.state);
  view.typed = '';
  view.feedback = { tone: 'neutral', html: 'Turn skipped. Every key cooled by one and nothing is hot.' };
  announce('Turn skipped.');
  endRoundIfOver();
  draw();
}

function onKeyDown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key;
  if (view.screen !== 'play') {
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      startRound();
    }
    return;
  }
  if (/^[a-zA-Z]$/.test(key)) typeLetter(key.toUpperCase());
  else if (key === 'Backspace') backspace();
  else if (key === 'Enter') submit();
  else if (key === 'Tab') skip();
  else if (key === 'Escape') {
    view.typed = '';
    draw();
  } else return;
  event.preventDefault();
}

function runGame() {
  document.addEventListener('keydown', onKeyDown);
  bindKeyboard(document.getElementById('keyboard'), typeLetter, (action) => (action === 'enter' ? submit() : backspace()));
  document.querySelector('.actions').addEventListener('mousedown', (event) => event.preventDefault());
  document.getElementById('skip').addEventListener('click', skip);
  document.getElementById('submit').addEventListener('click', submit);
  document.getElementById('overlay').addEventListener('click', (event) => {
    if (event.target.closest('[data-action="start"]')) startRound();
  });
  announce('Cold Keys. Press Enter to start.');
  draw();
}

function runShot(name) {
  const staged = stageShot(name, Number.isInteger(seedParam) ? seedParam : 1, dictionary);
  Object.assign(view, staged, { best: name === 'end' ? Math.max(staged.state.score, 0) : 0 });
  draw();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.__shotReady = true;
  }));
}

if (shot) runShot(shot);
else runGame();
