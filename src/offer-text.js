// The words in an offer (offer-button.js) as they change. What both sentences
// have in common stays, the whole line travels as one piece with it, and the
// button uncovers the rest. Only what differs fades.

// A spring, stiffness 150 and damping 20, as CSS. Everything in the button
// that changes size uses it, so the button moves as one.
const OFFER_SPRING = {
  duration: 702,
  easing: 'linear(0, 0.0095, 0.0351, 0.0731, 0.12, 0.1733, 0.2306, 0.2899, 0.3499, 0.4093, 0.467, 0.5225, 0.5751, 0.6245, 0.6705, 0.7129, 0.7517, 0.7869, 0.8187, 0.8472, 0.8725, 0.8949, 0.9145, 0.9316, 0.9464, 0.959, 0.9698, 0.9789, 0.9865, 0.9927, 0.9978, 1.0018, 1.005, 1.0074, 1.0092, 1.0104, 1.0112, 1.0116, 1.0118, 1.0116, 1.0113, 1.0109, 1.0103, 1.0097, 1.009, 1.0083, 1.0076, 1.0069, 1.0062, 1.0056, 1.005, 1.0044, 1.0039, 1.0034, 1.0029, 1.0025, 1.0021, 1.0018, 1.0015, 1.0012, 1)'
};

window.offerSpring = OFFER_SPRING;

// Fewer letters in common is chance, not a word that stays.
const OFFER_COMMON = 3;

// The soft edges while a line moves. Registered, so they can be animated.
for (const name of ['--yugen-soft-left', '--yugen-soft-right', '--yugen-edge']) {
  try {
    CSS.registerProperty({ name, syntax: '<length>', inherits: false, initialValue: '0px' });
  } catch {
    // Already registered by an earlier copy of this script. Without it the edges are plain.
  }
}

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

/** @param {string} text @param {boolean} [leaving] */
function offerPiece(text, leaving = false) {
  const element = document.createElement('span');
  element.textContent = text;

  if (leaving) element.className = 'leaving';

  return element;
}

/** @param {HTMLElement} cell @returns {HTMLElement[]} */
function offerLine(cell) {
  return Array.from(cell.querySelectorAll(':scope > span:not(.leaving)'));
}

/**
 * Where a letter is on screen, from the cell's left edge, even halfway
 * through a move, and how visible it is.
 * @param {HTMLElement} cell @param {number} at
 */
function letterAt(cell, at) {
  let index = at;

  for (const piece of offerLine(cell)) {
    const length = piece.textContent?.length || 0;

    if (index < length && piece.firstChild) {
      const range = document.createRange();
      range.setStart(piece.firstChild, index);
      range.setEnd(piece.firstChild, index + 1);

      return { x: range.getBoundingClientRect().left - cell.getBoundingClientRect().left, seen: Number(getComputedStyle(piece).opacity) };
    }

    index -= length;
  }

  return { x: 0, seen: 1 };
}

/** @param {HTMLElement} cell @param {string} text @param {boolean} still No motion: set the words at once. */
window.setOfferText = function setOfferText(cell, text, still) {
  const from = offerLine(cell).map((piece) => piece.textContent).join('');

  if (from === text) return;

  if (still || !from) {
    for (const animation of cell.getAnimations()) animation.cancel();
    cell.replaceChildren(offerPiece(text));

    return;
  }

  const [a, b, length] = commonRun(from, text);
  const width = cell.getBoundingClientRect().width;
  const kept = letterAt(cell, a);
  const seen = [a ? letterAt(cell, 0).seen : 1, a + length < from.length ? letterAt(cell, a + length).seen : 1];
  const parts = [text.slice(0, b), text.slice(b, b + length), text.slice(b + length)].map((part) => offerPiece(part));
  const leaving = [offerPiece(from.slice(0, a), true), offerPiece(from.slice(a + length), true)];

  for (const animation of cell.getAnimations()) animation.cancel();

  for (const piece of offerLine(cell)) piece.remove();
  cell.append(...parts, ...leaving);

  // What leaves stays attached to the words it stood beside.
  const wide = cell.getBoundingClientRect().width;
  const x = parts[1].getBoundingClientRect().left - cell.getBoundingClientRect().left;
  const shift = length ? kept.x - x : 0;
  leaving[0].style.left = `${x - leaving[0].offsetWidth}px`;
  leaving[1].style.left = `${length ? x + parts[1].offsetWidth : 0}px`;
  const ends = leaving[1].offsetLeft + leaving[1].offsetWidth;
  cell.animate({ width: [`${width}px`, `${wide}px`] }, OFFER_SPRING);

  // An edge is soft only on the way, and only where letters are behind it.
  const soft = { offset: [0, 0.12, 1] };

  if (shift < -1 || (a && leaving[0].offsetLeft < -1)) cell.animate({ '--yugen-soft-left': ['0px', '.6em', '0px'], ...soft }, 460);

  if (shift + wide > width + 1 || ends > wide + 1) cell.animate({ '--yugen-soft-right': ['0px', '.6em', '0px'], ...soft }, 460);

  if (Math.abs(shift) > 0.1) {
    for (const piece of [...parts, ...leaving]) piece.animate({ transform: [`translateX(${shift}px)`, 'none'] }, OFFER_SPRING);
  }

  // With nothing in common the two sentences share one place: the old one makes way first.
  const arrive = length ? { duration: 240, delay: 30 } : { duration: 200, delay: 60 };

  for (const piece of [parts[0], parts[2]]) {
    piece.animate({ opacity: [0, 1], filter: ['blur(.12em)', 'blur(0)'] }, { ...arrive, easing: 'ease-out', fill: 'backwards' });
  }

  if (length && kept.seen < 1) parts[1].animate({ opacity: [kept.seen, 1] }, 160);

  leaving.forEach((piece, index) => {
    const gone = piece.animate({ opacity: [seen[index], 0], filter: ['blur(0)', 'blur(.12em)'] }, { duration: length ? 160 : 110, fill: 'forwards' });
    const remove = () => piece.remove();
    gone.finished.then(remove, remove);
  });
};
