// Everything the player reads, drawn from the round's state: the score bar, the word being typed
// (each tile with what it would score), the feedback line, the log of words played, and the two
// overlays (how to play, round over). The keyboard itself is keyboard.js.
import { MAX_VALUE, ROUND_WORDS, bestEntry, previewLetters, rankFor } from './rules.js';
import { renderKeyboard } from './keyboard.js';

const $ = (id) => document.getElementById(id);

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

/** Small letter cells, each tinted by the value it scored. */
function miniTiles(letters) {
  return letters.map((item) => `<span class="mini v${Math.max(1, item.value)}">${item.letter}<sub>${item.value}</sub></span>`).join('');
}

function renderTopbar(state) {
  const turn = Math.min(state.turn + 1, ROUND_WORDS);
  $('turn').textContent = state.over ? `${ROUND_WORDS} / ${ROUND_WORDS}` : `${turn} / ${ROUND_WORDS}`;
  $('score').textContent = String(state.score);
}

/** The hot-letter reminder above the typing line. */
function renderLastWord(state) {
  const last = state.played[state.played.length - 1];
  const el = $('lastword');
  if (!last) {
    el.innerHTML = 'First word: every key is open. <b>Colder keys pay more.</b>';
  } else if (last.kind === 'skip') {
    el.innerHTML = 'You skipped: nothing is hot, and every key cooled by one.';
  } else {
    const hot = [...new Set(last.word)].map((l) => `<span class="mini hot">${l}</span>`).join('');
    el.innerHTML = `<span>Hot from <b>${last.word}</b>:</span> ${hot} <span class="muted">locked for this word</span>`;
  }
}

/** The word being typed as tiles, each with its value now, and the total it would score. */
function renderEntry(state, typed) {
  const el = $('entry');
  if (typed.length === 0) {
    el.innerHTML = '<span class="placeholder">Type a word<span class="caret"></span></span>';
    $('preview').textContent = '';
    return;
  }
  const letters = previewLetters(state, typed);
  el.innerHTML = letters
    .map((item) => `<span class="tile ${item.hot ? 'hot' : `v${item.value}`}"><span class="tile-letter">${item.letter}</span>`
      + `<span class="tile-value">${item.hot ? 'HOT' : `+${item.value}`}</span></span>`)
    .join('') + '<span class="caret"></span>';
  const total = letters.reduce((sum, item) => sum + item.value, 0);
  const anyHot = letters.some((item) => item.hot);
  $('preview').innerHTML = anyHot
    ? '<span class="bad-text">Uses a hot letter</span>'
    : `worth <b>${total}</b> if it's a word`;
}

function renderFeedback(feedback) {
  const el = $('feedback');
  el.className = `feedback ${feedback ? feedback.tone : ''}`;
  el.innerHTML = feedback ? feedback.html : '&nbsp;';
}

/** The words played so far, newest last, with the round's empty turns still to come. */
function renderLog(state) {
  const rows = state.played.map((entry, index) => {
    const n = `<span class="log-n">${index + 1}</span>`;
    if (entry.kind === 'skip') return `<li class="skip">${n}<span class="log-word muted">skipped, all keys cooled</span><span class="log-pts">0</span></li>`;
    return `<li>${n}<span class="log-word">${miniTiles(entry.letters)}</span><span class="log-pts">+${entry.points}</span></li>`;
  });
  for (let index = state.played.length; index < ROUND_WORDS; index += 1) {
    rows.push(`<li class="empty"><span class="log-n">${index + 1}</span><span class="log-word"></span><span class="log-pts"></span></li>`);
  }
  $('log').innerHTML = rows.join('');
}

/** The how-to-play overlay, shown before a round starts. */
export function howtoHtml(best) {
  return `
  <div class="panel howto-panel">
    <h1 class="logo">COLD<span>KEYS</span></h1>
    <p class="tagline">A word game where your keyboard remembers. Hot keys burn. Cold keys pay.</p>
    <div class="rule-grid">
      <div class="rule"><div class="demo"><span class="key v2"><span class="key-letter">S</span><span class="key-value">2</span></span><span class="key v4"><span class="key-letter">K</span><span class="key-value">4</span></span><span class="key v6"><span class="key-letter">Y</span><span class="key-value">6</span></span></div>
        <h3>1. Spell a word</h3><p>Any English word of 3+ letters. It scores the value shown on each key you type.</p></div>
      <div class="rule"><div class="demo"><span class="key hot"><span class="key-letter">S</span><span class="key-value">HOT</span></span><span class="key hot"><span class="key-letter">K</span><span class="key-value">HOT</span></span><span class="key hot"><span class="key-letter">Y</span><span class="key-value">HOT</span></span></div>
        <h3>2. Used keys go hot</h3><p>Every letter of that word is locked for your next word, then restarts at 1.</p></div>
      <div class="rule"><div class="demo"><span class="key v3"><span class="key-letter">Q</span><span class="key-value">3</span></span><span class="arrow">&rarr;</span><span class="key v4"><span class="key-letter">Q</span><span class="key-value">4</span></span><span class="arrow">&rarr;</span><span class="key v6"><span class="key-letter">Q</span><span class="key-value">${MAX_VALUE}</span></span></div>
        <h3>3. Idle keys get colder</h3><p>Each key you leave alone is worth +1 per turn, up to ${MAX_VALUE}. Save Q, Z, X for a big play.</p></div>
    </div>
    <p class="controls"><b>${ROUND_WORDS} words a round.</b> Type or click keys &middot; <kbd>Enter</kbd> plays &middot; <kbd>Backspace</kbd> deletes &middot; <kbd>Tab</kbd> skips a turn (0 points, every key cools).</p>
    <button type="button" class="start" data-action="start">Start round <kbd>Enter</kbd></button>
    ${best > 0 ? `<p class="muted best">Your best: ${best}</p>` : ''}
  </div>`;
}

/** The round-over overlay: score, rank, the best word and every word played. */
export function endHtml(state, best) {
  const top = bestEntry(state);
  const words = state.played.filter((e) => e.kind === 'word').length;
  const record = state.score >= best && state.score > 0;
  const rows = state.played
    .map((entry, index) => entry.kind === 'skip'
      ? `<li><span class="log-n">${index + 1}</span><span class="muted">skipped</span><span class="log-pts">0</span></li>`
      : `<li><span class="log-n">${index + 1}</span><span class="log-word">${miniTiles(entry.letters)}</span><span class="log-pts">+${entry.points}</span></li>`)
    .join('');
  return `
  <div class="panel end-panel">
    <p class="kicker">Round over</p>
    <div class="final-score">${state.score}<small>points</small></div>
    <p class="rank">${escapeHtml(rankFor(state.score))}${record ? ' &middot; new best!' : ` &middot; best ${best}`}</p>
    <div class="end-columns">
      <div>
        <h3>Coldest play</h3>
        ${top ? `<div class="big-word">${miniTiles(top.letters)}</div><p>${top.word} scored <b>${top.points}</b>${top.peak ? `, its ${top.peak.letter} alone ${top.peak.value}` : ''}.</p>` : '<p>No words this round.</p>'}
        <p class="muted">${words} words, ${state.played.length - words} skips. Average ${words ? Math.round(state.score / words) : 0} a word.</p>
      </div>
      <ol class="end-log">${rows}</ol>
    </div>
    <button type="button" class="start" data-action="start">New keyboard <kbd>Enter</kbd></button>
  </div>`;
}

/** Draw the whole page for `view` = { state, screen, typed, feedback, best }. */
export function render(view) {
  const { state, screen, typed, feedback, best } = view;
  renderTopbar(state);
  renderLastWord(state);
  renderEntry(state, typed);
  renderFeedback(feedback);
  renderKeyboard($('keyboard'), state.keys, typed);
  renderLog(state);
  const overlay = $('overlay');
  if (screen === 'howto') overlay.innerHTML = howtoHtml(best);
  else if (screen === 'over') overlay.innerHTML = endHtml(state, best);
  else overlay.innerHTML = '';
  overlay.hidden = screen === 'play';
}

/** Feedback for an accepted word: the points, and a word on its coldest key. */
export function acceptedFeedback(result) {
  const peak = result.entry.peak;
  const cold = peak && peak.value >= 5 ? ` Ice-cold ${peak.letter} paid ${peak.value}!` : '';
  return { tone: 'good', html: `<b>+${result.points}</b> for ${result.word}.${cold} Its letters are hot now.` };
}

/** Feedback for a rejected word. */
export function rejectedFeedback(message) {
  return { tone: 'bad', html: escapeHtml(message) };
}
