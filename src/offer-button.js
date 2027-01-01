// The button that offers an Extra. On end screens it is YouTube's own Hide
// button, grown: same place, same right edge, and Show still presses
// YouTube's. It changes when it is pressed, and only then. offers.js decides
// when it appears and what a press does. The motion is in offer-text.js.

(() => {
const { OFFER_SPRING, commonRun, piece, plain, roomAt, write } = window.offerMotion;

const OFFER_EYE = 'M1.6 8S4 3.6 8 3.6 14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8ZM8 6.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM2.6 13.4 13.4 2.6';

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

/** @type {HTMLElement|null} */
let status = null;

/** For screen readers. The region is there before its words are. @param {string} sentence */
function announce(sentence) {
  if (!status?.isConnected) {
    status = document.createElement('div');
    status.className = 'yugen-status';
    status.setAttribute('role', 'status');
    document.body.append(status);
  }

  const region = status;
  region.textContent = '';
  window.setTimeout(() => { region.textContent = sentence; }, 120);
}

/** @type {Window['createOfferButton']} */
window.createOfferButton = function createOfferButton(words) {
  const root = document.createElement('div');
  root.className = 'yugen-offer';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Yūgen');

  /** @type {OfferFace} */
  // A decision of ours comes out under the pointer, ready to press.
  let face = words.own && words.choices ? 'choose' : words.hide ? 'youtube' : 'none';
  let changed = -Infinity;
  let stay = () => {};

  // The × (words.stop): what it stopped, and how to take that back.
  let all = false;
  let restart = () => {};

  let shows = false;

  /** @param {string} name @param {() => void} [press] */
  function button(name, press) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = name;
    element.disabled = !press;

    if (press) {
      element.addEventListener('click', (event) => {
        // A second press while the button changes under the pointer is a double
        // press, not an answer. Judged by when it happened: a busy page is late.
        if (event.timeStamp - changed < 300) return;
        press();
      });
    }

    return element;
  }

  /** @param {string} name @param {string} text */
  function wordsIn(name, text) {
    const element = document.createElement('span');
    element.className = `words ${name}`;
    element.setAttribute('aria-hidden', 'true');
    write(element, text);

    return element;
  }

  const eye = words.eye ? /** @type {Element} */ (words.eye.cloneNode(true)) : offerIcon('0 0 16 16', OFFER_EYE, true);
  // YouTube's own is told to fill its box; here the stylesheet sizes it.
  eye.removeAttribute('style');

  // YouTube's eye on YouTube's own button, our icon on everything that is ours.
  const mark = button('mark');
  mark.tabIndex = -1;
  mark.setAttribute('aria-hidden', 'true');
  eye.classList.add('eye');
  mark.append(eye, document.createElement('i'));

  const text = {
    side: wordsIn('quiet', words.show || 'Undo'),
    label: wordsIn('', words.hide || words.ask),
    this: wordsIn('', ''),
    any: wordsIn('', '')
  };

  // After the × the two answers are what to stop: this, or anything.
  /** @param {'this'|'any'} part */
  function choose(part) {
    if (face !== 'which') {
      words.press(part);

      return;
    }

    if (words.clears) {
      words.clears(part === 'any');

      return;
    }

    all = part === 'any';
    restart = words.stop?.(all) || (() => {});
    setFace('stopped');
  }

  const parts = {
    side: button('side', () => {
      if (face === 'stopped') {
        restart();
        setFace('choose', { native: shows });
      } else {
        words.press(face === 'choose' ? 'show' : 'undo');
      }
    }),
    main: button('main'),
    this: button('choice', () => choose('this')),
    any: button('choice', () => choose('any')),
    close: button('close', () => {
      // One of them alone needs no question.
      if (words.clears && face === 'choose' && words.alone?.()) words.clears(false);
      else setFace(face === 'which' ? 'choose' : 'which', { native: shows });
    })
  };

  // Drawn behind the words: the line beside Show, and the shape of a choice.
  for (const part of [parts.side, parts.this, parts.any]) {
    const behind = document.createElement('span');
    behind.className = 'behind';
    part.append(behind);
  }

  parts.side.append(text.side);
  parts.main.append(text.label);
  parts.this.append(text.this);
  parts.any.append(text.any);

  // Three lines, so that the × can turn into an arrow (offers.css).
  const cross = offerIcon('0 0 12 12', 'M1.8 6L10.2 6');

  for (const path of ['M6 6L6 1.8', 'M6 6L6 10.2']) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', path);
    cross.append(line);
  }

  parts.close.append(cross);

  // The white shape, apart from what stands on it, so it can grow without a new layout.
  const shell = document.createElement('span');
  const sheet = document.createElement('span');
  const ghosts = document.createElement('span');
  shell.className = 'shell';
  sheet.className = 'sheet';
  ghosts.className = 'ghosts';
  ghosts.setAttribute('aria-hidden', 'true');
  shell.append(sheet);
  root.append(shell, parts.side, mark, parts.main, parts.this, parts.any, parts.close, ghosts);

  // The player also listens for clicks and keys: Space would pause the video.
  for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }

  // A mouse press leaves the keyboard where it was, or Space would press Undo instead of pausing.
  root.addEventListener('mousedown', (event) => event.preventDefault());

  for (const type of ['keydown', 'keyup']) {
    root.addEventListener(type, (event) => {
      if (!(event instanceof KeyboardEvent)) return;

      if (event.key === ' ' || event.key === 'Enter' || (event.key === 'Escape' && face === 'which')) event.stopPropagation();

      if (event.key === 'Escape' && face === 'which' && type === 'keydown') setFace('choose', { native: shows });
    });
  }

  /** From the button's right edge, which never moves. Includes moves still under way. @param {Element} element @param {number} edge */
  function at(element, edge) {
    const box = element.getBoundingClientRect();

    return { left: box.left - edge, right: box.right - edge };
  }

  /** Where the × stands, whether or not it is tucked away just now. */
  function crossAt() {
    const left = parts.close.offsetLeft - root.offsetWidth;

    return { left, right: left + parts.close.offsetWidth };
  }

  /** The shape behind an answer, from its old width to its new one. Its right edge travels with the answer. @param {HTMLElement} frame @param {number} was @param {number} now */
  function growFrom(frame, was, now) {
    const behind = frame.querySelector('.behind');

    if (!(behind instanceof HTMLElement) || Math.abs(was - now) < 0.5) return;
    // Clipped, not scaled: the corners stay round. A shape that shrinks starts as wide as it was.
    const more = Math.max(0, was - now);
    const round = getComputedStyle(behind).borderTopLeftRadius;
    behind.style.left = more ? `${-more}px` : '';
    behind.animate({ clipPath: [`inset(0 0 0 ${Math.max(0, now - was)}px round ${round})`, `inset(0 0 0 ${more}px round ${round})`] }, { ...OFFER_SPRING, fill: 'forwards' });
  }

  /** @param {Element} element @param {number} from @param {number} [to] */
  function travel(element, from, to = 0) {
    if (Math.abs(from - to) > 0.1) element.animate({ transform: [`translateX(${from}px)`, `translateX(${to}px)`] }, { ...OFFER_SPRING, fill: 'forwards' });
  }

  /** @param {Element} element @param {number} delay @param {boolean} soft */
  function arrive(element, delay, soft) {
    element.animate(soft ? { opacity: [0, 1], filter: ['blur(2px)', 'blur(0)'] } : { opacity: [0, 1] }, { duration: 130, delay, easing: 'ease-out', fill: 'backwards' });
  }

  /**
   * A copy of what goes, where it was. It keeps to its neighbour and fades.
   * @param {HTMLElement} element @param {{left: number, right: number}} place @param {number} shift
   */
  function leave(element, place, shift) {
    element.style.right = `${-place.right}px`;
    ghosts.append(element);
    travel(element, 0, shift);
    const gone = element.animate({ opacity: [1, 0] }, { duration: 80, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'forwards' });
    const remove = () => element.remove();
    gone.finished.then(remove, remove);
  }

  /** Every letter's place, in one read. @param {Element} holder @param {number} edge */
  function placesOf(holder, edge) {
    const range = document.createRange();
    const walk = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);

    /** @type {{left: number, right: number}[]} */
    const places = [];

    while (walk.nextNode()) {
      const node = walk.currentNode;

      for (let index = 0; index < (node.nodeValue || '').length; index += 1) {
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getBoundingClientRect();
        places.push({ left: box.left - edge, right: box.right - edge });
      }
    }

    return places;
  }

  /** What is on screen now, moves under way included. */
  function look() {
    const edge = root.getBoundingClientRect().right;

    return {
      width: edge - sheet.getBoundingClientRect().left,
      edge,
      mark: at(mark, edge),
      close: parts.close.hidden ? null : { ...crossAt(), back: parts.close.classList.contains('yugen-way-back') },
      texts: Object.fromEntries(Object.entries(text).map(([key, holder]) => {
        if (holder.closest('[hidden]')) return [key, null];

        return [key, {
          sentence: holder.textContent || '',
          places: placesOf(holder, edge),
          frame: at(/** @type {Element} */ (holder.parentElement), edge),
          backed: Boolean(holder.closest('.choice:not(:disabled)'))
        }];
      }))
    };
  }

  /**
   * From how it was to how it is. Everything is read first and moved after:
   * reading between moves would make YouTube's whole page work it out again.
   * @param {ReturnType<typeof look>} was
   */
  function morph(was) {
    const pad = 6;

    // Written: every line in the parts it moves by.
    const lines = Object.entries(text).flatMap(([key, holder]) => {
      if (holder.closest('[hidden]')) return [];
      const sentence = holder.textContent || '';
      const before = was.texts[key];
      const [a, b, length] = before ? commonRun(before.sentence, sentence) : [0, 0, 0];
      const pieces = [sentence.slice(0, b), sentence.slice(b, b + length), sentence.slice(b + length)].map((part, index) => piece(part, index !== 1 && length > 0 && part.length < 9));
      holder.replaceChildren(...pieces);

      // Show, Undo and the choices have a shape of their own and travel whole.
      const frame = holder.parentElement && holder.parentElement !== parts.main ? holder.parentElement : null;

      return [{ key, before, a, length, pieces, frame }];
    });

    // Read: where everything ends up.
    const box = root.getBoundingClientRect();
    const edge = box.right;
    const markNow = at(mark, edge);
    const closeNow = parts.close.hidden ? null : crossAt();

    const settled = lines.map((line) => ({
      ...line,
      grows: Boolean(line.frame?.matches('.choice:enabled') && line.before?.backed),
      place: at(line.frame || line.pieces[0].parentElement || root, edge),
      middle: at(line.pieces[1], edge),
      units: [line.pieces[0], line.pieces[2]].flatMap((part) => Array.from(part.children, (element) => ({ element, ...at(element, edge) })))
    }));

    // What stays, in order, with how far it has to come. The icon without the space after it: a letter may use that on its way in.
    /** @type {(OfferSpan & {key: string, leading?: number})[]} */
    const kept = [{ key: 'mark', left: markNow.left, right: markNow.right - (root.classList.contains('large') ? 8 : 6), shift: was.mark.left - markNow.left }];

    for (const line of settled) {
      if (line.length && line.before) kept.push({ key: line.key, ...line.middle, shift: line.before.places[line.a].left - line.middle.left });
    }

    // An answer that becomes another one keeps its place in the row, and its shape grows or shrinks into the new one.
    for (const line of settled) {
      if (line.grows && line.before) kept.push({ key: line.key, ...line.place, shift: line.before.frame.right - line.place.right, leading: line.before.frame.left - line.place.left });
    }

    // The × stays too: an answer that comes in beside it waits until it is clear of it.
    if (closeNow && was.close) kept.push({ key: 'close', ...closeNow, shift: was.close.left - closeNow.left });

    kept.sort((one, other) => one.left - other.left);

    const start = { left: -Infinity, right: pad - box.width, shift: box.width - was.width };
    const end = { left: -pad, right: Infinity, shift: 0 };

    /** The nearest that stays, and what stands on either side. @param {string} key @param {{left: number, right: number}} place */
    function around(key, place) {
      const others = kept.filter((item) => item.key !== key);
      const before = others.filter((item) => item.right <= place.left + 1).at(-1);
      const after = others.find((item) => item.left >= place.right - 1);
      const nearest = !before ? after : !after || place.left - before.right <= after.left - place.right ? before : after;

      return { shift: (kept.find((item) => item.key === key) || nearest || end).shift, before: before || start, after: after ? { ...after, shift: after.leading ?? after.shift } : end };
    }

    // Moved. The shape is one wide sheet that slides, clipped at the right edge it never leaves.
    const wide = Math.max(box.width, was.width) + 12;
    shell.style.width = `${wide}px`;
    travel(sheet, wide - was.width, wide - box.width);
    travel(mark, was.mark.left - markNow.left);

    // Out of the way for the ×, and back in line without it.
    if (Math.abs(was.edge - edge) > 0.5) travel(root, was.edge - edge);

    for (const { key, before, length, pieces, frame, grows, place, units } of settled) {
      const near = around(key, place);
      const shift = !length && frame && before ? before.frame.right - place.right : near.shift;

      if (grows && frame && before) growFrom(frame, before.frame.right - before.frame.left, place.right - place.left);

      if (frame) travel(frame, shift);
      else for (const part of pieces) if (part.childElementCount) travel(part, shift);

      // Blurred only where whole words change: many small blurs at once are what drops frames.
      const soft = units.length < 5;

      for (const { element, left, right } of units) {
        const spot = { left, right, shift };
        // Inside a shape that is still growing, its own edges are what a word waits for.
        const sides = grows ? { before: { left: -Infinity, right: place.left + 4, shift: before.frame.left - place.left }, after: { left: place.right - 4, right: Infinity, shift } } : around(key, spot);
        // Where old letters go from the same line, new ones wait until they are gone.
        const wait = !length ? 40 : before && before.sentence.length > length ? 55 : 10;
        arrive(element, Math.max(wait, roomAt(spot, sides.before, sides.after) - (soft ? 40 : 25)), soft);
      }

      // The shape behind a choice, and the line beside Show, come in with their words.
      if (frame && !before) {
        const behind = frame.querySelector('.behind');

        if (behind) arrive(behind, Math.max(40, roomAt({ ...place, shift }, near.before, near.after) - 50), false);
      }
    }

    if (closeNow) {
      const near = around('close', closeNow);
      travel(parts.close, was.close ? was.close.left - closeNow.left : near.shift);

      if (!was.close) arrive(parts.close, Math.max(40, roomAt({ left: closeNow.left + 6, right: closeNow.right - 6, shift: near.shift }, near.before, { ...near.after, left: 0 }) - 50), false);
    }

    // What goes keeps to the nearest thing that stays, by where they stood.
    const stood = kept.map((item) => ({ key: item.key, left: item.left + item.shift, pull: -item.shift }));

    /** @param {string} key @param {{left: number}} place */
    const pull = (key, place) => (stood.find((item) => item.key === key) || stood.slice().sort((one, other) => Math.abs(one.left - place.left) - Math.abs(other.left - place.left))[0]).pull;

    for (const [key, before] of Object.entries(was.texts)) {
      if (!before) continue;
      const line = settled.find((item) => item.key === key);
      const from = line?.length ? line.a : 0;
      const to = from + (line?.length || 0);

      for (const [first, last] of [[0, from], [to, before.sentence.length]]) {
        if (first === last) continue;
        const copy = document.createElement('span');
        write(copy, before.sentence.slice(first, last));
        copy.classList.toggle('quiet', key === 'side');
        // Show leaves with the end of the button it stands at, or it would stick out of it.
        leave(copy, { left: before.places[first].left, right: before.places[last - 1].right }, key === 'side' && !line ? -start.shift : pull(key, before.places[first]));
      }

      if ((key === 'side' && !line) || (before.backed && (!line || line.frame?.matches(':disabled')))) {
        const behind = document.createElement('span');
        behind.className = key === 'side' ? 'divider' : 'behind';
        behind.style.width = key === 'side' ? '' : `${before.frame.right - before.frame.left}px`;
        leave(behind, before.frame, pull(key === 'side' ? 'mark' : key, before.frame));
      }
    }

    if (was.close && !closeNow) {
      const copy = /** @type {HTMLElement} */ (parts.close.cloneNode(true));
      copy.hidden = false;
      copy.classList.toggle('yugen-way-back', was.close.back);
      leave(copy, was.close, pull('close', was.close));
    }
  }

  /** @type {OfferButton['setFace']} */
  function setFace(next, { native = false } = {}) {
    stay();
    stay = () => {};

    // Read once, so the browser has drawn how it was: without it the eye would not fade into the icon.
    root.getBoundingClientRect();
    const moves = !words.still() && root.isConnected;
    const appears = face === 'none' && next !== 'none';
    const was = moves && !appears ? look() : null;
    const held = root.contains(document.activeElement);
    const stopped = next === 'stopped';
    const chooses = next === 'choose' || next === 'which';

    if (next === 'choose') shows = native;
    face = next;
    changed = performance.now();

    for (const animation of root.getAnimations({ subtree: true })) if (!(animation instanceof CSSTransition)) animation.cancel();
    ghosts.replaceChildren();
    shell.style.width = '';

    for (const part of [parts.this, parts.any]) /** @type {HTMLElement} */ (part.querySelector('.behind')).style.left = '';

    root.dataset.face = next;
    mark.dataset.shows = next === 'youtube' && !words.own ? 'eye' : 'icon';

    const sentence = { youtube: words.hide, none: words.ask, choose: words.ask, yes: words.done, kept: words.kept || '', which: words.which?.[0] || 'Don’t ask about', stopped: 'Won’t ask about' }[next];
    const side = next === 'choose' ? native && words.show : ['yes', 'kept', 'stopped'].includes(next) ? 'Undo' : '';
    const [one, other] = next === 'which' && words.which ? words.which.slice(1) : next === 'which' ? [words.about[0].toUpperCase() + words.about.slice(1), 'Anything'] : stopped ? [words.about, 'anything'] : words.choices || ['', ''];

    write(text.label, sentence);

    if (side) text.side.textContent = side;
    text.this.textContent = one;
    text.any.textContent = other;

    // A decision: both answers stand side by side, and either one is the end of it.
    parts.side.hidden = !side;
    parts.this.hidden = !chooses && !(stopped && !all);
    // An invitation has one button.
    parts.any.hidden = !(chooses && other) && !(stopped && all);
    parts.this.disabled = stopped;
    parts.any.disabled = stopped;
    parts.close.hidden = !(words.stop || words.clears) || !chooses;
    parts.close.setAttribute('aria-label', next === 'which' ? 'Back' : words.clears ? 'Clear' : 'Don’t ask again');
    parts.close.classList.toggle('yugen-way-back', next === 'which');
    root.classList.toggle('wordless', !sentence);
    const said = stopped ? `${sentence} ${all ? 'anything' : words.about}` : plain(sentence);
    root.setAttribute('aria-label', `Yūgen: ${said || words.about}`);

    if (said && next !== 'youtube' && !words.clears) announce(said);
    parts.main.setAttribute('aria-label', said);
    parts.this.setAttribute('aria-label', next === 'which' || words.clears || (words.ask && other) ? one : `${one} ${words.about}`);
    parts.any.setAttribute('aria-label', next === 'which' || words.ask ? other : `${other} ${words.about}`);
    parts.side.setAttribute('aria-label', side || '');

    // Answered: it leaves by itself, for good. Its clock is placed before anything moves, so that both share a layout.
    if (words.gone && ['yes', 'kept', 'stopped'].includes(next)) stay = window.offerLeaves(root, words.gone, words.stays);

    words.turned?.();

    if (was) morph(was);
    else if (appears && moves) root.animate({ opacity: [0, 1], transform: ['scale(.96)', 'none'], filter: ['blur(3px)', 'blur(0)'] }, { duration: 240, easing: 'ease-out' });

    // The part that had the keyboard may be gone: hand it to what comes next.
    if (held && !(document.activeElement instanceof HTMLButtonElement && !document.activeElement.disabled && !document.activeElement.hidden)) {
      (chooses ? parts.this : parts.side).focus({ preventScroll: true });
    }
  }

  setFace(face);
  // Nothing has changed under the pointer yet: a quick first press is meant.
  changed = -Infinity;

  return {
    root, setFace,
    get face() { return face; },
    say(more) { Object.assign(words, more); },
    remove() {
      stay();
      stay = () => {};

      root.remove();
    }
  };
};
})();
