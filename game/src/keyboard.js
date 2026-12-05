// The on-screen keyboard: the game board. Each key shows its letter and what it is worth now,
// coloured from warm (1) to ice (6); a hot key glows ember and reads HOT. Clicking a key types it.
import { MAX_VALUE } from './rules.js';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/** HTML for one key. `typed` marks the letters in the word being typed. */
function keyHtml(letter, key, typed) {
  const state = key.hot ? 'hot' : `v${key.value}`;
  const inWord = typed.has(letter) ? ' in-word' : '';
  const label = key.hot ? 'HOT' : String(key.value);
  const title = key.hot ? `${letter} is hot: you used it last word` : `${letter} is worth ${key.value}`;
  return `<button type="button" class="key ${state}${inWord}" data-letter="${letter}" title="${title}" aria-label="${title}">`
    + `<span class="key-letter">${letter}</span><span class="key-value">${label}</span></button>`;
}

/** Render the keyboard for `keys` (letter -> { value, hot }) with the letters of `typedWord` outlined. */
export function renderKeyboard(container, keys, typedWord) {
  const typed = new Set(typedWord);
  const rows = ROWS.map((row, index) => {
    let html = row.split('').map((letter) => keyHtml(letter, keys[letter], typed)).join('');
    if (index === 2) {
      html = '<button type="button" class="key wide action" data-action="enter">PLAY<span class="key-value">Enter</span></button>'
        + html
        + '<button type="button" class="key wide action" data-action="back">&#9003;<span class="key-value">Back</span></button>';
    }
    return `<div class="key-row">${html}</div>`;
  });
  const scale = Array.from({ length: MAX_VALUE }, (_, i) => `<span class="swatch v${i + 1}">${i + 1}</span>`).join('');
  const legend = `<div class="legend"><span class="legend-label">warm</span>${scale}<span class="legend-label">ice cold</span>`
    + '<span class="swatch hot">HOT</span><span class="legend-label">locked this turn</span></div>';
  container.innerHTML = rows.join('') + legend;
}

/** Call `onLetter(letter)` or `onAction('enter' | 'back')` when a key is clicked. */
export function bindKeyboard(container, onLetter, onAction) {
  // Keep focus off the keys, so the physical keyboard (Space, Enter) never re-presses a clicked one.
  container.addEventListener('mousedown', (event) => event.preventDefault());
  container.addEventListener('click', (event) => {
    const button = event.target.closest('button.key');
    if (!button) return;
    if (button.dataset.letter) onLetter(button.dataset.letter);
    else if (button.dataset.action) onAction(button.dataset.action);
  });
}
