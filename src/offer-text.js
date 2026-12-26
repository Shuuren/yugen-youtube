// How the offer's button (offer-button.js) changes shape.
//
// The page lays out the end at once. Everything on screen then travels there
// from where it was, with transforms and opacity only, so the graphics card
// can draw it while YouTube is busy. What both sentences have in common stays.
// The rest is never cut by an edge: each letter comes in once there is room
// for it, and goes before something covers it.

(() => {
// One spring for the whole button, the turning × in offers.css too: stiffness 400, damping 36, as time and as CSS.
// Nine tenths of the way after 175 ms, so that everything is said and still within 300.
const OFFER_TIME = 440;

/** @param {number} ms How far along the spring is, 0 to about 1. */
function springAt(ms) {
  const time = ms / 1000;

  return 1 - Math.exp(-18 * time) * (Math.cos(8.718 * time) + 2.0647 * Math.sin(8.718 * time));
}

const OFFER_SPRING = {
  duration: OFFER_TIME,
  easing: `linear(${Array.from({ length: 51 }, (_, step) => (step === 50 ? 1 : springAt(step * OFFER_TIME / 50)).toFixed(4)).join(', ')})`
};

// A key of the keyboard in a sentence, between two word joiners: they take no room and are not read out.
const OFFER_KEY = /(\u2060[^\u2060]+\u2060)/;

/** A sentence with its keys drawn as keys. @param {Element} holder @param {string} text */
function write(holder, text) {
  holder.replaceChildren(...text.split(OFFER_KEY).filter(Boolean).map((part) => {
    if (!OFFER_KEY.test(part)) return document.createTextNode(part);
    const key = document.createElement('kbd');
    key.textContent = part;

    return key;
  }));
}

/** The same sentence for a screen reader. @param {string} text */
const plain = (text) => text.replaceAll('\u2060', '');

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

/**
   * A piece of a line, in the parts it comes in by: letter by letter where
   * the button uncovers it, word by word otherwise. Fewer parts, smoother.
   * @param {string} text @param {boolean} fine
   */
  function piece(text, fine) {
    const element = document.createElement('span');
    element.className = 'piece';

    const parts = fine ? text.split(OFFER_KEY).flatMap((part) => (OFFER_KEY.test(part) ? [part] : Array.from(part))) : text.match(/\s*\S+\s*$|\s*\S+/g) || [];

    for (const part of parts) {
      const span = document.createElement('span');
      write(span, part);
      element.append(span);
    }

    return element;
  }

  window.offerMotion = { OFFER_SPRING, commonRun, piece, plain, roomAt, write };
})();
