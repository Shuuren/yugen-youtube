// The button that offers an Extra. On end screens it is YouTube's own Hide
// button, grown: same place, same right edge, and Show still presses
// YouTube's. It changes when it is pressed, and only then. offers.js decides
// when it appears and what a press does.

/** @typedef {'youtube'|'none'|'ask'|'yes'|'which'|'stopped'} OfferFace */

const OFFER_EYE = 'M12 5C6.5 5 2.5 9.6 1 12c1.5 2.4 5.5 7 11 7s9.5-4.6 11-7c-1.5-2.4-5.5-7-11-7Zm0 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z';

/** @param {string} viewBox @param {string} path @param {boolean} [line] */
function offerIcon(viewBox, path, line = false) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  outline.setAttribute('d', path);

  if (line) outline.setAttribute('class', 'line');
  svg.append(outline);

  return svg;
}

/**
 * @param {{
 *   hide: string,
 *   show: string,
 *   eye: Element|null,
 *   ask: string,
 *   done: string,
 *   about: string,
 *   still: () => boolean,
 *   press: (part: 'words'|'show'|'undo'|'no'|'this'|'any') => void
 * }} words
 */
window.createOfferButton = function createOfferButton(words) {
  const root = document.createElement('div');
  root.className = 'yugen-offer';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Yūgen');

  /** @type {OfferFace} */
  let face = words.hide ? 'youtube' : 'none';
  let changed = -Infinity;

  /** @param {string} name @param {() => void} press */
  function button(name, press) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = name;
    element.addEventListener('click', (event) => {
      // A second press while the button changes under the pointer is a double
      // press, not an answer. Judged by when it happened: a busy page is late.
      if (event.timeStamp - changed < 450) return;
      press();
    });

    return element;
  }

  /** @param {string} name @param {...Element} children */
  function slot(name, ...children) {
    const element = document.createElement('span');
    element.className = `slot ${name}`;
    element.inert = true;
    element.append(...children);

    return element;
  }

  /** @param {string} text */
  function cell(text) {
    const element = document.createElement('span');
    element.className = 'cell';
    element.setAttribute('aria-hidden', 'true');
    window.setOfferText(element, text, true);

    return element;
  }

  const eye = words.eye ? /** @type {Element} */ (words.eye.cloneNode(true)) : offerIcon('0 0 24 24', OFFER_EYE);
  // YouTube's own is told to fill its box; here the stylesheet sizes it.
  eye.removeAttribute('style');
  const logo = document.createElement('i');
  const mark = document.createElement('span');
  mark.className = 'mark';
  mark.append(eye, logo);

  const label = cell(words.hide || words.ask);
  const sideText = cell(words.show || 'Undo');
  const thisText = cell(words.about[0].toUpperCase() + words.about.slice(1));
  const anyText = cell('Anything');
  const main = button('main', () => words.press('words'));
  const sideButton = button('side-press', () => words.press(face === 'ask' ? 'show' : 'undo'));
  const thisButton = button('choice', () => words.press('this'));
  const anyButton = button('choice', () => words.press('any'));
  const close = button('close', () => words.press('no'));
  const again = document.createElement('span');
  again.textContent = '\u00a0again';
  main.append(mark, label);
  sideButton.append(sideText);
  thisButton.append(thisText);
  anyButton.append(anyText);
  close.append(offerIcon('0 0 12 12', 'm3 3 6 6M9 3 3 9', true));
  close.setAttribute('aria-label', 'Don’t ask again');

  const slots = {
    side: slot('side', sideButton),
    this: slot('pick', thisButton),
    any: slot('pick last', anyButton),
    again: slot('again', again),
    close: slot('end', close)
  };

  root.append(slots.side, main, slots.this, slots.any, slots.again, slots.close);

  // The player also listens for clicks and keys: Space would pause the video.
  for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }

  for (const type of ['keydown', 'keyup']) {
    root.addEventListener(type, (event) => {
      if (event instanceof KeyboardEvent && (event.key === ' ' || event.key === 'Enter')) event.stopPropagation();
    });
  }

  /** @param {HTMLElement} element @param {boolean} open @param {boolean} still */
  function setSlot(element, open, still) {
    if (element.classList.contains('open') === open) return;
    const from = element.getBoundingClientRect().width;

    for (const animation of element.getAnimations()) animation.cancel();
    element.classList.toggle('open', open);
    element.inert = !open;

    if (still) return;
    const to = open ? element.getBoundingClientRect().width : 0;
    const margin = getComputedStyle(element).marginRight;
    element.animate({
      width: [`${from}px`, `${to}px`],
      marginRight: open ? ['0px', margin] : [`${element.dataset.margin || '0px'}`, '0px'],
      '--yugen-edge': open ? ['1em', '0px'] : ['0px', '1em']
    }, window.offerSpring);
    element.animate({ opacity: open ? [0, 1] : [1, 0], filter: open ? ['blur(1.2px)', 'blur(0)'] : ['blur(0)', 'blur(1.2px)'] }, { duration: 240, easing: 'ease', fill: 'backwards' });

    if (open) element.dataset.margin = margin;
  }

  /** A closed slot takes its words at once, so it opens on them. @param {HTMLElement} holder @param {HTMLElement} text @param {string} value @param {boolean} still */
  function say(holder, text, value, still) {
    window.setOfferText(text, value, still || !holder.classList.contains('open'));
  }

  /**
   * @param {OfferFace} next
   * @param {{native?: boolean, any?: boolean}} [state] native: YouTube's Show still works. any: every offer was stopped.
   */
  function setFace(next, { native = false, any = false } = {}) {
    // Read once, so the browser has drawn how it was: without it the eye would not fade into the icon.
    root.getBoundingClientRect();
    const still = words.still();
    const held = root.contains(document.activeElement);
    const stopped = next === 'stopped';
    face = next;
    changed = performance.now();
    root.dataset.face = next;
    mark.classList.toggle('ours', next !== 'youtube');

    const sentence = {
      youtube: words.hide, none: words.ask, ask: words.ask, yes: words.done, which: 'Don’t ask about', stopped: 'Won’t ask about'
    }[next];

    const side = next === 'ask' && native ? words.show : next === 'yes' || stopped ? 'Undo' : '';

    if (side) say(slots.side, sideText, side, still);
    window.setOfferText(label, sentence, still);
    main.disabled = next !== 'ask';
    main.setAttribute('aria-label', stopped ? `Won’t ask about ${any ? 'anything' : words.about} again` : sentence);

    /** @type {[HTMLElement, HTMLButtonElement, HTMLElement, string, boolean][]} */
    const choices = [[slots.this, thisButton, thisText, words.about, !any], [slots.any, anyButton, anyText, 'anything', any]];

    for (const [holder, press, text, name, chosen] of choices) {
      const open = next === 'which' || (stopped && chosen);

      // A choice that closes keeps its shape and its capital on the way out.
      if (open) {
        press.disabled = stopped;
        say(holder, text, stopped ? name : name[0].toUpperCase() + name.slice(1), still);
      }

      setSlot(holder, open, still);
    }

    if (side) sideButton.setAttribute('aria-label', side);
    setSlot(slots.side, Boolean(side), still);
    setSlot(slots.again, stopped, still);
    setSlot(slots.close, next === 'ask', still);

    // The part that had the keyboard may be gone: hand it to Undo, or to the question.
    if (held && !(document.activeElement instanceof HTMLButtonElement && !document.activeElement.disabled && !document.activeElement.closest('[inert]'))) {
      (next === 'ask' ? main : next === 'which' ? thisButton : sideButton).focus({ preventScroll: true });
    }
  }

  setFace(face);

  return { root, setFace, get face() { return face; } };
};
