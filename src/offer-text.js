// How the offer's button (offer-button.js) changes shape.
//
// The page lays out the end at once. Everything on screen then travels there
// from where it was, with transforms and opacity only, so the graphics card
// can draw it while YouTube is busy. What both sentences have in common stays.
// The rest is never cut by an edge: each letter comes in once there is room
// for it, and goes before something covers it.

(() => {
// A spring, stiffness 150 and damping 20, as time and as CSS.
const OFFER_TIME = 700;

/** @param {number} ms How far along the spring is, 0 to about 1. */
function springAt(ms) {
  const time = ms / 1000;

  return 1 - Math.exp(-10 * time) * (Math.cos(7.071 * time) + 1.4142 * Math.sin(7.071 * time));
}

const OFFER_SPRING = {
  duration: OFFER_TIME,
  easing: `linear(${Array.from({ length: 51 }, (_, step) => (step === 50 ? 1 : springAt(step * OFFER_TIME / 50)).toFixed(4)).join(', ')})`
};

// Fewer letters in common is chance, not a word that stays.
const OFFER_COMMON = 3;

/**
 * The longest run both have: where it starts in each, and its length.
 * @param {string} a @param {string} b @returns {[number, number, number]}
 */
function commonRun(a, b) {
  /** @type {[number, number, number]} */
  let best = [0, 0, 0];

  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      let length = 0;

      while (i + length < a.length && j + length < b.length && a[i + length] === b[j + length]) length += 1;

      if (length > best[2]) best = [i, j, length];
    }
  }

  return best[2] < OFFER_COMMON ? [0, 0, 0] : best;
}

/** When the spring has `left` or less of its way to go. @param {number} left */
function whenLeft(left) {
  if (left >= 1) return 0;

  for (let ms = 0; ms < OFFER_TIME; ms += 5) if (1 - springAt(ms) <= left) return ms;

  return OFFER_TIME;
}

/**
 * When a thing has room: clear of what stands on its left and on its right,
 * all three on their way.
 * @param {OfferSpan} item @param {OfferSpan} before @param {OfferSpan} after
 */
function roomAt(item, before, after) {
  const left = before.shift > item.shift ? whenLeft(Math.max(0, item.left - before.right) / (before.shift - item.shift)) : 0;
  const right = item.shift > after.shift ? whenLeft(Math.max(0, after.left - item.right) / (item.shift - after.shift)) : 0;

  return Math.max(left, right);
}

/** Words as letters, in up to three pieces that travel on their own. @param {string[]} pieces */
function letters(pieces) {
  return pieces.map((text) => {
    const piece = document.createElement('span');
    piece.className = 'piece';

    for (const letter of text) {
      const element = document.createElement('span');
      element.textContent = letter;
      piece.append(element);
    }

    return piece;
  });
}

/** @param {HTMLElement} words @param {string} text */
function setWords(words, text) {
  words.replaceChildren(...letters([text]));
}

/** @param {Element} words @returns {HTMLElement[]} */
const lettersOf = (words) => Array.from(words.querySelectorAll('.piece > span'));

window.offerMotion = { OFFER_SPRING, commonRun, letters, lettersOf, roomAt, setWords };
})();
