// The button that offers an Extra. On end screens it is YouTube's own Hide
// button, grown: same place, same right edge, and Show still presses
// YouTube's. It changes when it is pressed, and only then. offers.js decides
// when it appears and what a press does. The motion is in offer-text.js.

(() => {
const { OFFER_SPRING, commonRun, letters, lettersOf, roomAt, setWords } = window.offerMotion;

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

/** @type {Window['createOfferButton']} */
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

  /** @param {string} name @param {string} text */
  function wordsIn(name, text) {
    const element = document.createElement('span');
    element.className = `words ${name}`;
    element.setAttribute('aria-hidden', 'true');
    setWords(element, text);

    return element;
  }

  const eye = words.eye ? /** @type {Element} */ (words.eye.cloneNode(true)) : offerIcon('0 0 24 24', OFFER_EYE);
  // YouTube's own is told to fill its box; here the stylesheet sizes it.
  eye.removeAttribute('style');

  const mark = document.createElement('span');
  mark.className = 'mark';
  mark.append(eye, document.createElement('i'));

  const text = {
    side: wordsIn('quiet', words.show || 'Undo'),
    label: wordsIn('', words.hide || words.ask),
    this: wordsIn('', words.about),
    any: wordsIn('', 'anything'),
    again: wordsIn('', '\u00a0again')
  };

  const parts = {
    side: button('side', () => words.press(face === 'ask' ? 'show' : face === 'which' ? 'back' : 'undo')),
    main: button('main', () => words.press('words')),
    this: button('choice', () => words.press('this')),
    any: button('choice', () => words.press('any')),
    close: button('close', () => words.press('no'))
  };

  parts.side.append(text.side);
  parts.main.append(mark, text.label);
  parts.this.append(text.this);
  parts.any.append(text.any);
  parts.close.append(offerIcon('0 0 12 12', 'm3 3 6 6M9 3 3 9', true));
  parts.close.setAttribute('aria-label', 'Don’t ask again');

  // The white shape, apart from what stands on it, so it can grow without a new layout.
  const shell = document.createElement('span');
  const sheet = document.createElement('span');
  const ghosts = document.createElement('span');
  shell.className = 'shell';
  sheet.className = 'sheet';
  ghosts.className = 'ghosts';
  ghosts.setAttribute('aria-hidden', 'true');
  shell.append(sheet);
  root.append(shell, parts.side, parts.main, parts.this, parts.any, text.again, parts.close, ghosts);

  // The player also listens for clicks and keys: Space would pause the video.
  for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }

  for (const type of ['keydown', 'keyup']) {
    root.addEventListener(type, (event) => {
      if (!(event instanceof KeyboardEvent)) return;

      if (event.key === ' ' || event.key === 'Enter' || (event.key === 'Escape' && face === 'which')) event.stopPropagation();

      if (event.key === 'Escape' && face === 'which' && type === 'keydown') words.press('back');
    });
  }

  /** From the button's right edge, which never moves. Includes moves still under way. @param {Element} element @param {number} edge */
  function at(element, edge) {
    const box = element.getBoundingClientRect();

    return { left: box.left - edge, right: box.right - edge };
  }

  /** What is on screen now: its place, its letters and how visible they are. */
  function look() {
    const edge = root.getBoundingClientRect().right;

    return {
      width: edge - sheet.getBoundingClientRect().left,
      mark: at(mark, edge),
      close: parts.close.hidden ? null : { ...at(parts.close, edge), copy: parts.close },
      texts: Object.fromEntries(Object.entries(text).map(([key, holder]) => {
        const shown = !holder.closest('[hidden]');

        return [key, !shown ? null : {
          holder,
          backed: holder.closest('.choice:not(:disabled)') ? at(/** @type {Element} */ (holder.parentElement), edge) : null,
          frame: at(/** @type {Element} */ (holder.parentElement), edge),
          letters: lettersOf(holder).map((letter) => ({ text: letter.textContent || '', seen: Number(getComputedStyle(letter).opacity), ...at(letter, edge) }))
        }];
      }))
    };
  }

  /** @param {Element} element @param {number} from @param {number} [to] */
  function travel(element, from, to = 0) {
    if (Math.abs(from - to) > 0.1) element.animate({ transform: [`translateX(${from}px)`, `translateX(${to}px)`] }, { ...OFFER_SPRING, fill: 'forwards' });
  }

  /** @param {Element} element @param {number} delay */
  function arrive(element, delay) {
    element.animate({ opacity: [0, 1], filter: ['blur(3px)', 'blur(0)'] }, { duration: 200, delay, easing: 'ease-out', fill: 'backwards' });
  }

  /**
   * A copy of what goes, where it was. It keeps to its neighbour and fades.
   * @param {Element} element @param {{left: number, right: number}} place @param {number} shift @param {number} seen
   */
  function leave(element, place, shift, seen = 1) {
    /** @type {HTMLElement} */ (element).style.right = `${-place.right}px`;
    ghosts.append(element);
    travel(element, 0, shift);
    const gone = element.animate({ opacity: [seen, 0], filter: ['blur(0)', 'blur(3px)'] }, { duration: 110, easing: 'ease-in', fill: 'forwards' });
    const remove = () => element.remove();
    gone.finished.then(remove, remove);
  }

  /** @param {ReturnType<typeof look>} was */
  function morph(was) {
    const edge = root.getBoundingClientRect().right;
    const width = root.getBoundingClientRect().width;
    const pad = 6;

    // The shape: one wide sheet that slides, clipped at the right edge it never leaves.
    const wide = Math.max(width, was.width) + 12;
    shell.style.width = `${wide}px`;
    travel(sheet, wide - was.width, wide - width);

    // What stays, in order, with how far it has to come.
    /** @type {(OfferSpan & {key: string})[]} */
    const kept = [];
    const markNow = at(mark, edge);
    // Its picture, without the space after it: a letter may use that on its way in.
    kept.push({ key: 'mark', left: markNow.left, right: markNow.right - 5, shift: was.mark.left - markNow.left });
    travel(mark, was.mark.left - markNow.left);

    /** @type {{key: string, holder: HTMLElement, run: [number, number, number]}[]} */
    const changes = [];

    for (const [key, holder] of Object.entries(text)) {
      if (holder.closest('[hidden]')) continue;
      const now = lettersOf(holder);
      const before = was.texts[key];
      const [a, b, length] = before ? commonRun(before.letters.map((letter) => letter.text).join(''), now.map((letter) => letter.textContent).join('')) : [0, 0, 0];
      const sentence = now.map((letter) => letter.textContent).join('');
      holder.replaceChildren(...letters([sentence.slice(0, b), sentence.slice(b, b + length), sentence.slice(b + length)]));

      if (length && before) {
        const place = at(holder.children[1], edge);
        kept.push({ key, ...place, shift: before.letters[a].left - place.left });
      }

      changes.push({ key, holder, run: [a, b, length] });
    }

    kept.sort((one, other) => one.left - other.left);

    const start = { left: -Infinity, right: pad - width, shift: width - was.width };
    const end = { left: -pad, right: Infinity, shift: 0 };

    /** The nearest that stays, and what stands on either side. @param {string} key @param {{left: number, right: number}} place */
    function around(key, place) {
      const own = kept.find((item) => item.key === key);
      const before = kept.filter((item) => item !== own && item.right <= place.left + 1).at(-1);
      const after = kept.find((item) => item !== own && item.left >= place.right - 1);
      const nearest = !before ? after : !after || place.left - before.right <= after.left - place.right ? before : after;

      return { shift: (own || nearest || end).shift, before: before || start, after: after || end };
    }

    for (const { key, holder, run: [, , length] } of changes) {
      const own = kept.find((item) => item.key === key);
      const before = was.texts[key];
      // Show, Undo and the choices are buttons with a shape of their own: they travel whole.
      const frame = holder.parentElement === root || holder.parentElement === parts.main ? null : holder.parentElement;
      const box = at(frame || holder, edge);
      const near = around(key, box);
      const shift = own ? own.shift : frame && before ? before.frame.right - box.right : near.shift;

      if (frame) travel(frame, shift);
      else for (const piece of Array.from(holder.children)) travel(piece, shift);

      for (const piece of [holder.children[0], holder.children[2]]) {
        for (const letter of Array.from(piece.children)) {
          // Measured with its move, which has only just begun: where it ends up is without it.
          const now = at(letter, edge);
          const place = { left: now.left - shift, right: now.right - shift, shift };
          const sides = around(key, place);
          arrive(letter, Math.max(length ? 20 : 70, roomAt(place, sides.before, sides.after) - 80));
        }
      }

      // The shape behind a choice, and the line beside Show, come in with their words.
      if (frame && !before) {
        const room = Math.max(70, roomAt({ ...box, shift }, near.before, near.after) - 50);
        frame.animate({ '--yugen-behind': [0, 1] }, { duration: 200, delay: room, fill: 'backwards' });
      }
    }

    if (!parts.close.hidden) {
      const place = at(parts.close, edge);
      const near = around('close', place);

      if (was.close) travel(parts.close, was.close.left - place.left);
      else {
        travel(parts.close, near.shift);
        arrive(parts.close, Math.max(70, roomAt({ ...place, left: place.left + 6, right: place.right - 6, shift: near.shift }, near.before, { ...near.after, left: 0 }) - 50));
      }
    }

    // What goes keeps to the nearest thing that stays, by where they stood.
    const stood = kept.map((item) => ({ ...item, left: item.left + item.shift, right: item.right + item.shift }));

    /** @param {string} key @param {{left: number, right: number}} place */
    function pull(key, place) {
      const own = stood.find((item) => item.key === key);

      if (own) return -own.shift;
      const nearest = stood.slice().sort((one, other) => Math.abs(one.left - place.left) - Math.abs(other.left - place.left))[0];

      return -nearest.shift;
    }

    for (const [key, before] of Object.entries(was.texts)) {
      if (!before) continue;
      const change = changes.find((item) => item.key === key);
      const [a, , length] = change ? change.run : [0, 0, 0];

      for (const group of [before.letters.slice(0, a), before.letters.slice(a + length)]) {
        if (!group.length) continue;
        const [piece] = letters([group.map((letter) => letter.text).join('')]);
        const place = { left: group[0].left, right: group[group.length - 1].right };
        piece.classList.toggle('quiet', key === 'side');
        leave(piece, place, pull(key, place), Math.max(...group.map((letter) => letter.seen)));
      }

      if (key === 'side' && !change) {
        const line = document.createElement('span');
        line.className = 'divider';
        leave(line, before.frame, pull('mark', before.frame));
      }

      const plain = !change || change.holder.closest('.choice:disabled');

      if (before.backed && plain) {
        const behind = document.createElement('span');
        behind.className = 'behind';
        behind.style.width = `${before.backed.right - before.backed.left}px`;
        leave(behind, before.backed, pull(key, before.backed));
      }
    }

    if (was.close && parts.close.hidden) {
      const copy = /** @type {HTMLElement} */ (was.close.copy.cloneNode(true));
      copy.hidden = false;
      leave(copy, was.close, pull('close', was.close));
    }
  }

  /** @type {OfferButton['setFace']} */
  function setFace(next, { native = false, any = false } = {}) {
    const moves = !words.still() && root.isConnected;
    const appears = face === 'none' && next !== 'none';
    const was = moves && !appears ? look() : null;
    const held = root.contains(document.activeElement);
    const stopped = next === 'stopped';
    face = next;
    changed = performance.now();

    for (const animation of root.getAnimations({ subtree: true })) if (!(animation instanceof CSSTransition)) animation.cancel();
    ghosts.replaceChildren();
    shell.style.width = '';

    root.dataset.face = next;
    mark.classList.toggle('ours', next !== 'youtube');

    const sentence = {
      youtube: words.hide, none: words.ask, ask: words.ask, yes: words.done, which: 'Don’t ask about', stopped: 'Won’t ask about'
    }[next];

    const side = next === 'ask' ? native && words.show : next === 'which' ? 'Back' : next === 'yes' || stopped ? 'Undo' : '';
    const capital = words.about[0].toUpperCase() + words.about.slice(1);

    setWords(text.label, sentence);

    if (side) setWords(text.side, side);
    setWords(text.this, stopped ? words.about : capital);
    setWords(text.any, stopped ? 'anything' : 'Anything');

    parts.side.hidden = !side;
    parts.this.hidden = !(next === 'which' || (stopped && !any));
    parts.any.hidden = !(next === 'which' || (stopped && any));
    text.again.hidden = !stopped;
    parts.close.hidden = next !== 'ask';
    parts.this.disabled = stopped;
    parts.any.disabled = stopped;
    parts.main.disabled = next !== 'ask';
    parts.main.setAttribute('aria-label', stopped ? `Won’t ask about ${any ? 'anything' : words.about} again` : sentence);
    parts.this.setAttribute('aria-label', capital);
    parts.any.setAttribute('aria-label', 'Anything');
    parts.side.setAttribute('aria-label', side || '');

    if (was) morph(was);
    else if (appears && moves) root.animate({ opacity: [0, 1], transform: ['scale(.96)', 'none'], filter: ['blur(3px)', 'blur(0)'] }, { duration: 240, easing: 'ease-out' });

    // The part that had the keyboard may be gone: hand it to what comes next.
    if (held && !(document.activeElement instanceof HTMLButtonElement && !document.activeElement.disabled && !document.activeElement.hidden)) {
      (next === 'ask' ? parts.main : next === 'which' ? parts.this : parts.side).focus({ preventScroll: true });
    }
  }

  setFace(face);

  return { root, setFace, get face() { return face; } };
};
})();
