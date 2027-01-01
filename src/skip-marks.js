// What can be seen of skips.js: a mark on YouTube's timeline for each place,
// its time over it, and the button in YouTube's control bar that clears them.
(() => {
// The width of YouTube's own buttons in the bar.
const WIDE = 48;

const THEIRS = ':scope > :is(.ytp-right-controls-left, .ytp-autonav-toggle, .ytp-subtitles-button, .ytp-settings-button)';

// A pointer that slips off on its way to a time still finds it there, as in hide-buttons.js.
const SLIPS = 300;

// The × and its gap at a time's end, kept away until the pointer is on it (--away in offers.css).
const AWAY = 20;

// Half of a time, and a little air. Where YouTube's like buttons stand over the timeline none shows by itself.
const HALF = 36;

// How long Undo stays. The ring around it says so.
const UNDO = 5000;

// In after 70 ms and out in 130, as YouTube's tooltips.
const TIP_IN = 70;

const PRESSES = ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend'];

/** @param {number} time */
function clockOf(time) {
  const all = Math.floor(time);
  const hours = Math.floor(all / 3600);
  const minutes = String(Math.floor(all / 60) % 60);

  return (hours ? `${hours}:${minutes.padStart(2, '0')}` : minutes) + ':' + String(all % 60).padStart(2, '0');
}

/**
 * Where a time stands on YouTube's timeline, in px. With chapters it is not one line but one for each, with gaps that
 * are no time at all: by the last of many they add up.
 * @param {Element} bar @param {number} duration @returns {(time: number) => number}
 */
function spotsOn(bar, duration) {
  const frame = bar.getBoundingClientRect();
  const parts = Array.from(bar.querySelectorAll('.ytp-chapter-hover-container'), (chapter) => chapter.getBoundingClientRect()).filter((box) => box.width);
  let all = 0;

  for (const box of parts) all += box.width;

  return (time) => {
    let left = time / duration * all;

    for (const box of parts) {
      if (left <= box.width) return box.left - frame.left + left;
      left -= box.width;
    }

    return time / duration * frame.width;
  };
}

/** @param {string} name @param {string[]} paths @param {string} [box] */
function drawing(name, paths, box = '0 0 24 24') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', name);

  for (const path of paths) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', path);
    svg.append(line);
  }

  return svg;
}

/** @param {string} tag @param {string} name @param {...Node} inside */
function part(tag, name, ...inside) {
  const element = document.createElement(tag);
  element.className = name;
  element.append(...inside);

  return element;
}

const BACK = ['M9 4 3 10l6 6M3 10h9a9 9 0 0 1 9 9'];

/** @type {Window['createSkipMarks']} */
window.createSkipMarks = function createSkipMarks(hands) {
  const key = hands.mac ? { undo: '⌘Z', clear: '⌘⌫' } : { undo: 'Ctrl+Z', clear: 'Ctrl+⌫' };
  const layer = part('div', 'yugen-skips');
  const slot = part('span', 'yugen-skips-slot');

  /** @type {HTMLElement|null} */
  let player = null;
  let duration = 1;

  /** @type {(time: number) => number} */
  let spot = () => 0;

  /** @type {Map<number, SkipMark>} */
  const places = new Map();

  /** @type {number|null} */
  let near = null;
  let leaves = 0;

  // A press on a mark is not a press on the timeline under it. The player still has to hear the pointer, or it
  // would take its controls away from under it.
  for (const type of PRESSES) {
    layer.addEventListener(type, (event) => {
      event.stopPropagation();

      if (type === 'mousedown') event.preventDefault();

      if (type === 'mousemove' && event instanceof MouseEvent) player?.dispatchEvent(new MouseEvent(type, { clientX: event.clientX, clientY: event.clientY }));
    });
  }

  for (const holder of [layer, slot]) {
    for (const type of ['keydown', 'keyup']) {
      holder.addEventListener(type, (event) => {
        if (event instanceof KeyboardEvent && (event.key === ' ' || event.key === 'Enter')) event.stopPropagation();
      });
    }
  }

  // --- The tooltip, in YouTube's look. One for the button and the marks, on hover only.
  const tip = part('div', 'yugen-skips-tip', document.createElement('span'), document.createElement('kbd'));
  tip.setAttribute('aria-hidden', 'true');
  let tipTimer = 0;

  /** @param {Element|null} at @param {string} [text] @param {string} [keys] @param {number} [gap] @param {number} [unseen] What of `at` is not seen, at its end. */
  function tell(at, text = '', keys = '', gap = 22, unseen = 0) {
    window.clearTimeout(tipTimer);

    if (!at || !player) {
      tip.classList.remove('in');

      return;
    }

    const show = () => {
      if (!player || !at.isConnected) return;
      player.append(tip);
      tip.children[0].textContent = text;
      tip.children[1].textContent = keys;
      const box = at.getBoundingClientRect();
      const frame = player.getBoundingClientRect();
      const left = box.left - frame.left + (box.width - unseen) / 2 - tip.offsetWidth / 2;
      tip.style.left = `${Math.min(frame.width - 12 - tip.offsetWidth, Math.max(12, left))}px`;
      tip.style.top = `${box.top - frame.top - gap - tip.offsetHeight}px`;
      tip.classList.add('in');
    };

    // From one to the next at once; a fresh one waits.
    if (tip.classList.contains('in')) show();
    else tipTimer = window.setTimeout(show, TIP_IN);
  }

  // --- The marks.
  /** @param {SkipMark} mark */
  function place(mark) {
    const root = mark.button.root;

    if (!layer.isConnected || !root.isConnected) return;
    const wide = root.offsetWidth;

    // What is seen stands over the mark. It grows to the left, so that the × stays under the pointer.
    if (mark.button.face === 'choose') mark.rest = (wide - AWAY) / 2 + AWAY;
    const at = spot(mark.time);
    const end = Math.max(wide, Math.min(layer.clientWidth + AWAY, at + mark.rest));
    mark.chip.style.right = `${at - end}px`;
  }

  /** @param {number|null} time */
  function setNear(time) {
    if (near === time) return;
    const was = near === null ? null : places.get(near);
    near = time;
    const mark = time === null ? null : places.get(time);

    if (was) {
      was.element.classList.remove('near');

      if (was.button.face === 'which') was.button.setFace('choose');
    }

    mark?.element.classList.add('near');
    player?.classList.toggle('yugen-skips-near', Boolean(mark));

    if (mark) place(mark);
    tellMark(mark || null);
  }

  /** Only the next one to go back to is what the key goes to. @param {SkipMark|null} mark */
  function tellMark(mark) {
    if (mark?.next && mark.button.face === 'choose') tell(mark.button.root, 'Undo skip', key.undo, 6, AWAY);
    else tell(null);
  }

  /** @param {number} time @returns {SkipMark} */
  function create(time) {
    const words = clockOf(time);
    const go = document.createElement('button');
    const chip = part('div', 'yugen-skips-chip');
    const element = part('div', 'yugen-skips-place', go, chip);

    const button = window.createOfferButton({
      own: words, choices: [words, ''], which: ['Clear', words, 'All'], hide: '', show: '', eye: null, ask: '', done: '', about: words, still: hands.still,
      press() { hands.go(time); },
      clears(all) { hands.clear(all ? undefined : time); },
      alone: () => places.size < 2,
      turned() {
        const turning = places.get(time);

        if (!turning) return;
        place(turning);

        if (near === time) tellMark(turning);
      }
    });

    /** @type {SkipMark} */
    const mark = { time, element, chip, go, button, rest: 0, next: false };
    button.root.classList.add('tucks', 'yugen-skips-time');
    chip.append(button.root);
    go.type = 'button';
    go.append(document.createElement('i'));
    go.addEventListener('click', () => hands.go(time));

    element.addEventListener('pointerenter', () => {
      window.clearTimeout(leaves);
      setNear(time);
    });

    element.addEventListener('pointerleave', () => {
      window.clearTimeout(leaves);
      leaves = window.setTimeout(() => setNear(null), SLIPS);
    });

    element.addEventListener('focusin', () => place(mark));

    return mark;
  }

  /** What was cleared is seen going, also when the marks were not showing. @param {number} time */
  function leave(time) {
    const ghost = part('div', 'yugen-skips-place went', part('span', 'yugen-skips-mark', document.createElement('i')));
    ghost.style.left = `${spot(time)}px`;
    layer.append(ghost);
    layer.classList.add('clearing');
    window.setTimeout(() => {
      ghost.remove();

      if (!layer.querySelector('.went')) layer.classList.remove('clearing');
    }, 420);
  }

  // --- The button in the bar.
  const clear = document.createElement('button');

  const icon = part('span', 'icon',
    part('span', 'clears', drawing('part', ['M20 11.2A8.5 8.5 0 1 0 11.7 20', 'M11.5 7v4.7l2.6 1.6']), drawing('part', ['m16 16 5 5M21 16l-5 5'])),
    part('span', 'undoes', drawing('', ['M8.5 4.5 3.5 9.5l5 5M3.5 9.5h10a6.5 6.5 0 0 1 0 10H9'])));

  clear.type = 'button';
  clear.className = 'ytp-button';
  clear.append(icon);
  slot.append(clear);
  let here = false;
  let undoes = false;
  let hovered = false;

  /** @type {SkipPlaces|null} */
  let offered = null;

  /** @type {Animation[]} */
  let running = [];

  function say() {
    const text = undoes ? 'Undo' : 'Clear timestamps';
    const keys = undoes ? key.undo : key.clear;
    clear.setAttribute('aria-label', `${text} (${keys})`);

    if (hovered && here) tell(clear, text, keys);
  }

  /** @param {number} px */
  const closedBy = (px) => `inset(0 0 0 ${px}px round 28px)`;

  /**
   * It comes and goes as a suggestion changes shape (offer-button.js). The bar is laid out at once, and nothing of
   * YouTube's in it moves. The round end travels there on the same spring. What stands in the new room is never cut
   * by that end: it comes in once there is room, and is gone before the end comes back.
   * @param {boolean} next
   */
  function appear(next) {
    if (here === next) return;
    here = next;
    clear.disabled = !here;
    const group = slot.parentElement;
    const was = slot.classList.contains('drawn');
    // Half way, if it turns round before it got there.
    const clip = group && /([\d.]+)px round/.exec(getComputedStyle(group).clipPath);
    const from = clip ? Number(clip[1]) : was ? 0 : WIDE;

    for (const animation of running) animation.cancel();
    running = [];

    if (here) slot.classList.add('drawn');

    if (!here && hovered) {
      hovered = false;
      tell(null);
    }

    if (!group || hands.still() || !player || player.classList.contains('ytp-autohide')) {
      slot.classList.toggle('drawn', here);

      return;
    }

    const spring = window.offerMotion.OFFER_SPRING;

    /** Buttons of other extensions stand before it, and make room at the same pace. @type {Element[]} */
    const others = [];

    for (let other = slot.previousElementSibling; other; other = other.previousElementSibling) others.push(other);

    if (here) {
      const soon = from < WIDE ? 60 : 0;
      running = [group.animate({ clipPath: [closedBy(from), closedBy(0)] }, spring), icon.animate({ transform: [`translateX(${from / 4}px)`, 'none'] }, spring),
        ...others.map((other) => other.animate({ transform: [`translateX(${from}px)`, 'none'] }, spring))];
      // The clock once the end is clear of it, and then its ×.
      icon.querySelectorAll('.part').forEach((piece, index) => running.push(piece.animate({ opacity: [0, 1], filter: ['blur(2px)', 'blur(0)'], transform: ['scale(.8)', 'none'] },
        { duration: 150, delay: Math.max(0, 78 + 50 * index - soon), easing: 'ease-out', fill: 'backwards' })));

      return;
    }

    const shut = group.animate({ clipPath: [closedBy(from), closedBy(WIDE)] }, { ...spring, delay: 20, fill: 'both' });
    running = [shut, ...others.map((other) => other.animate({ transform: [`translateX(${from}px)`, `translateX(${WIDE}px)`] }, { ...spring, delay: 20, fill: 'both' })), icon.animate({ transform: ['none', `translateX(${WIDE / 4}px)`] }, { ...spring, delay: 20, fill: 'forwards' }),
      icon.animate({ opacity: [1, 0], filter: ['blur(0)', 'blur(2px)'] }, { duration: 90, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'forwards' })];
    shut.onfinish = () => {
      slot.classList.remove('drawn');

      for (const animation of running) animation.cancel();
      running = [];
    };
  }

  /** @param {boolean} next */
  function setUndo(next) {
    if (undoes === next) return;
    undoes = next;
    slot.classList.toggle('undo', undoes);
    // Pressed, the pointer is still on it: its time waits until the pointer leaves.
    slot.classList.toggle('held', hovered);
    icon.querySelector('.left')?.remove();

    if (undoes) {
      // The time it has left.
      const left = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      left.setAttribute('viewBox', '0 0 32 32');
      left.setAttribute('aria-hidden', 'true');
      left.setAttribute('class', 'left');

      for (const name of ['', 'run']) {
        const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');

        for (const [attribute, value] of [['cx', '16'], ['cy', '16'], ['r', '14.5'], ['pathLength', '1'], ['class', name]]) ring.setAttribute(attribute, value);
        left.append(ring);
      }

      left.style.setProperty('--stays', `${UNDO}ms`);
      left.addEventListener('animationend', (event) => {
        if (event.animationName !== 'yugen-skips-left') return;
        offered = null;
        settle();
      });
      icon.append(left);
    }

    say();
  }

  say();
  let clearable = false;

  function settle() {
    // On its way out it stays what it was.
    if (offered || clearable) setUndo(Boolean(offered));
    appear(Boolean(offered) || clearable);
  }

  clear.addEventListener('pointerenter', () => {
    hovered = true;
    // The marks it clears show while the pointer is on it. An Undo under it keeps its time.
    layer.classList.toggle('pointed', !undoes);
    slot.classList.add('held');
    say();
  });
  clear.addEventListener('pointerleave', () => {
    hovered = false;
    layer.classList.remove('pointed');
    slot.classList.remove('held');
    tell(null);
  });
  // The player keeps the keyboard, or Space would press this instead of pausing.
  slot.addEventListener('mousedown', (event) => event.preventDefault());
  clear.addEventListener('click', (event) => {
    event.stopPropagation();

    if (!here) return;

    if (undoes) hands.restore();
    else hands.clear();
  });

  // Another width of the window, or a panel beside the video.
  const sizes = new ResizeObserver(() => {
    const bar = layer.parentElement;

    if (!bar) return;
    spot = spotsOn(bar, duration);

    for (const mark of places.values()) {
      mark.element.style.left = `${spot(mark.time)}px`;
      place(mark);
    }
  });

  sizes.observe(layer);

  /**
   * On the right, on the left in a language written from the right, and over half of a narrow window.
   * @param {HTMLElement} at
   */
  function beside(at) {
    const taken = at.querySelector('.ytp-fullscreen-quick-actions')?.getBoundingClientRect();
    const left = layer.getBoundingClientRect().left;

    return (/** @type {number} */ time) => !taken?.width || left + spot(time) + HALF < taken.left || left + spot(time) - HALF > taken.right;
  }

  return {
    spots: spotsOn,
    draw(state) {
      const bar = state.player.querySelector('.ytp-progress-bar');
      const row = state.player.querySelector('.ytp-right-controls');

      if (!bar) return;
      player = state.player;
      duration = state.duration;

      if (layer.parentElement !== bar) bar.append(layer);
      spot = spotsOn(bar, duration);

      // Right before YouTube's own, after those of other extensions: SponsorBlock brings out one more as the pointer
      // comes near, which would push this one away from under it.
      if (row && slot.parentElement !== row) row.insertBefore(slot, row.querySelector(THEIRS) || row.firstChild);

      const wanted = [...state.back, ...state.forward];
      const free = state.shown ? beside(state.player) : () => false;

      for (const [time, mark] of places) {
        if (wanted.includes(time)) continue;

        if (near === time) setNear(null);
        mark.button.remove();
        mark.element.remove();
        places.delete(time);
      }

      for (const time of wanted) {
        const mark = places.get(time) || create(time);
        const on = state.forward.includes(time);
        places.set(time, mark);
        mark.next = time === state.back.at(-1);
        mark.element.style.left = `${spot(time)}px`;
        mark.element.classList.toggle('on', on);
        mark.go.setAttribute('aria-label', `${on ? 'Forward' : 'Back'} to ${clockOf(time)}`);

        if (!mark.element.isConnected) layer.append(mark.element);
        const says = mark.next && state.shown && near === null && free(time);

        if (says && !mark.element.classList.contains('says')) place(mark);
        mark.element.classList.toggle('says', says);
      }

      if (state.cleared !== offered && state.cleared && !seen.has(state.cleared)) {
        seen.add(state.cleared);
        offered = state.cleared;
        layer.classList.remove('pointed');
        state.gone.forEach(leave);
      } else if (!state.cleared) {
        offered = null;
      }

      layer.classList.toggle('awake', state.shown);
      clearable = state.clears;
      settle();
    },
    say(at, way, time) {
      at.querySelector('.yugen-skips-said')?.remove();
      const said = part('div', `yugen-skips-said ${way}`, drawing('', BACK), document.createElement('span'));
      said.children[1].textContent = clockOf(time);
      said.setAttribute('role', 'status');
      said.addEventListener('animationend', () => said.remove());
      // Nothing to wait for without the animation.
      window.setTimeout(() => said.remove(), 1200);
      at.append(said);
    },
    has: (node) => layer.contains(node) || slot.contains(node),
    standsIn: (at) => at.contains(layer) && (at.contains(slot) || !at.querySelector('.ytp-right-controls')),
    hold(on) { layer.classList.toggle('dragging', on); },
    remove() {
      setNear(null);
      tell(null);

      for (const mark of places.values()) mark.button.remove();
      places.clear();

      for (const animation of running) animation.cancel();
      running = [];
      offered = null;
      clearable = here = hovered = false;
      setUndo(false);
      layer.replaceChildren();
      layer.className = 'yugen-skips';
      slot.classList.remove('drawn', 'held');

      for (const element of [layer, slot, tip]) element.remove();
      player = null;
    }
  };
};

/** What was cleared and has had its Undo. @type {WeakSet<SkipPlaces>} */
const seen = new WeakSet();
})();
