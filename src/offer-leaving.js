// Once it has its answer, a button of ours leaves by itself and shows that it
// will: the grey behind Undo runs out. Reaching for it slows the time, and
// with the pointer on it time stands still (offer-button.js starts this).

(() => {
// How long it stays, and how long the button takes to change first (offer-text.js).
const STAY = 5000;

const CHANGE = 440;

// Left again, it stays at least this long. The grey never fills up for it, it only runs out more slowly.
const LEAST = 3000;

// How fast time passes while the pointer is on its way, and the least grey there is to see once it is there.
const REACHING = 0.2;

const SOME = 0.12;

// The pointer's speed is taken over this long, as ForesightJS does (MIT, github.com/spaansba/ForesightJS).
const WINDOW = 80;

const SLOWEST = 0.12;

// Where a pointer is going is a guess: about 10% of the way off (Univ. of Waterloo, CS-2009-31), 48 px with
// a quarter left (Pasqual and Wobbrock, CHI 2014). So it only slows the time: being wrong costs nothing.
const NEAR = 12;

const MISS = 0.15;

const KEEP = 300;

let pressed = { x: -1, y: -1, at: -Infinity };

document.addEventListener('pointerdown', (event) => {
  pressed = { x: event.clientX, y: event.clientY, at: event.pointerType === 'touch' ? -Infinity : performance.now() };
}, { capture: true, passive: true });

/** Does a line from here, in this direction, meet the box? @param {number[]} from @param {number[]} speed @param {DOMRect} box @param {number} room */
function meets([x, y], [vx, vy], box, room) {
  let first = 0;
  let last = Infinity;

  for (const [at, speed, low, high] of [[x, vx, box.left - room, box.right + room], [y, vy, box.top - room, box.bottom + room]]) {
    if (speed) {
      const one = (low - at) / speed;
      const two = (high - at) / speed;
      first = Math.max(first, Math.min(one, two));
      last = Math.min(last, Math.max(one, two));
    } else if (at < low || at > high) {
      return false;
    }
  }

  return first <= last;
}

/** Tells when the pointer starts heading for it, and when it no longer does. @param {Element} thing @param {(toward: boolean) => void} changed @param {AbortSignal} signal */
function aim(thing, changed, signal) {
  /** @type {number[][]} */
  let past = [];
  let toward = false;
  let timer = 0;

  /** @param {boolean} next */
  const set = (next) => {
    if (toward === next) return;
    toward = next;
    changed(next);
  };

  document.addEventListener('pointermove', (event) => {
    const now = event.timeStamp;
    const { clientX: x, clientY: y } = event;
    past = [...past.filter(([time]) => now - time <= WINDOW), [now, x, y]];
    const [time, px, py] = past[0];

    if (now === time) return;
    const speed = [(x - px) / (now - time), (y - py) / (now - time)];

    if (Math.hypot(speed[0], speed[1]) < SLOWEST) return;
    const box = thing.getBoundingClientRect();
    const away = Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

    if (!meets([x, y], speed, box, NEAR + away * MISS)) {
      set(false);

      return;
    }

    // Slowing down to aim is still aiming: it holds for a moment after the last move.
    set(true);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => set(false), KEEP);
  }, { signal, passive: true });
  signal.addEventListener('abort', () => window.clearTimeout(timer));
}

// On its way to a button on the video the pointer leaves the top bar, which waits for it (content.js).
/** @type {Window['offerUnderBar']} */
window.offerUnderBar = (root) => {
  const off = new AbortController();
  aim(root, (toward) => {
    root.classList.toggle('yugen-aimed', toward);

    // It stopped on the way: no more moves tell the bar.
    if (!toward) window.yugenBarLeft?.();
  }, off.signal);

  // YouTube's "i" button, where ours would stand, comes and goes by its inline style.
  const card = root.classList.contains('makes-room') ? root.parentElement?.querySelector('.ytp-cards-button') : null;

  if (card instanceof HTMLElement) {
    const beside = () => root.classList.toggle('beside-card', card.isConnected && card.style.display !== 'none');
    const watch = new MutationObserver(beside);
    watch.observe(card, { attributes: true, attributeFilter: ['style'] });
    off.signal.addEventListener('abort', () => watch.disconnect());
    beside();
  }

  return () => {
    off.abort();
    root.classList.remove('yugen-aimed');
    // The button goes right after this. The bar waited for it, and the pointer may never move again.
    queueMicrotask(() => window.yugenBarLeft?.());
  };
};

// In its corner, clear of the queue button of Yūgen mode. The "i" button comes and goes: offerUnderBar makes room for it.
// In a language written from the right, YouTube has all of these on the left, and the title where they would be.
/** @type {Window['offerCorner']} */
window.offerCorner = (root, player) => {
  const { left, right } = player.getBoundingClientRect();
  const mirrored = getComputedStyle(player).direction === 'rtl';
  const queue = player.querySelector('.ytp-playlist-menu-button')?.getBoundingClientRect();
  const taken = !queue?.width ? 0 : Math.round(mirrored ? queue.right - left : right - queue.left);
  const free = `${taken > 0 && taken < 160 ? taken + 8 : 8}px`;
  root.style.left = mirrored ? free : 'auto';
  root.style.right = mirrored ? 'auto' : free;
};

// The × comes out past the edge of what the button stands at, and there may be less room than it takes: the page would grow
// wider than the window, with a scrollbar under it. offers.css keeps it within --room. By layout, not by what is on screen:
// the button may be on its way somewhere.
/** @type {Window['offerRoom']} */
window.offerRoom = (root) => {
  const page = document.documentElement;

  const fit = () => {
    if (!root.isConnected) {
      sizes.disconnect();

      return;
    }

    let edge = root.offsetWidth + (parseFloat(getComputedStyle(root).marginRight) || 0);

    for (let at = /** @type {Element|null} */ (root); at instanceof HTMLElement; at = at.offsetParent) edge += at.offsetLeft;
    root.style.setProperty('--room', `${Math.max(0, page.clientWidth - edge)}px`);
  };

  // Another window size, or YouTube's other number of columns.
  const sizes = new ResizeObserver(fit);
  sizes.observe(page);

  if (root.parentElement) sizes.observe(root.parentElement);
  fit();
};

/** @type {Window['offerLeaves']} */
window.offerLeaves = function offerLeaves(root, gone, stays = () => false) {
  const side = root.querySelector('.side');

  if (!(side instanceof HTMLElement)) return () => {};

  const clock = document.createElement('span');
  const grey = document.createElement('i');
  const off = new AbortController();
  const { signal } = off;
  const born = performance.now();
  const start = CHANGE + 200;
  const end = start + STAY;
  // With its own round end: the button is still changing shape, and must not be clipped.
  clock.className = 'clock';
  const box = root.getBoundingClientRect();
  clock.style.width = `${side.offsetLeft + side.offsetWidth}px`;
  clock.append(grey);
  root.append(clock);
  clock.animate({ opacity: [0, 1] }, { duration: 200, delay: CHANGE, fill: 'backwards' });
  const time = grey.animate({ transform: ['scaleX(1)', 'scaleX(0)'] }, { duration: STAY, delay: start, fill: 'both' });
  let held = false;
  let reaching = false;
  let pace = 1;
  let frame = 0;
  let waiting = 0;

  /** @type {Animation|null} */
  let fade = null;

  const now = () => Number(time.currentTime);

  function stop() {
    if (signal.aborted) return;
    off.abort();
    cancelAnimationFrame(frame);
    window.clearTimeout(waiting);
    time.cancel();
    clock.remove();
  }

  // Almost out: a little comes back, softly, so there is something to see.
  function ease() {
    const from = now();
    const to = end - STAY * SOME;
    const began = performance.now();

    if (from <= to) return;

    /** @param {number} at */
    const step = (at) => {
      const part = Math.min(1, Math.max(0, (at - began) / 320));
      time.currentTime = from + (to - from) * (1 - (1 - part) ** 3);

      if (part < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
  }

  function hold() {
    if (held) return;
    held = true;
    fade?.cancel();
    fade = null;
    time.pause();
    ease();
  }

  function run() {
    cancelAnimationFrame(frame);

    if (performance.now() - born > start && now() < start) time.currentTime = start;
    pace = Math.min(1, Math.max(1, end - Math.max(start, now())) / LEAST);
    time.playbackRate = pace * (reaching ? REACHING : 1);
    time.play();
  }

  // Not while the pointer or the keyboard is still on it.
  function release() {
    if (!held || signal.aborted || document.hidden || root.matches(':hover') || root.querySelector(':focus-visible')) return;
    held = false;
    run();
  }

  /** @param {PointerEvent} event */
  const touched = (event) => { if (event.pointerType !== 'touch') hold(); };

  root.addEventListener('pointerenter', touched, { signal });
  root.addEventListener('pointermove', touched, { signal });
  root.addEventListener('pointerleave', () => queueMicrotask(release), { signal });
  root.addEventListener('focusin', (event) => { if (event.target instanceof Element && event.target.matches(':focus-visible')) hold(); }, { signal });
  root.addEventListener('focusout', () => window.setTimeout(release, 0), { signal });
  // The button changed size under the pointer, or it left in one jump.
  document.addEventListener('pointermove', release, { signal, passive: true });
  // Nobody can see it in a tab at the back.
  document.addEventListener('visibilitychange', () => { if (document.hidden) hold(); else release(); }, { signal });

  aim(root, (toward) => {
    reaching = toward;

    if (held) return;

    if (toward && fade) {
      // On its way while the button was already going: it comes back.
      fade.cancel();
      fade = null;
      time.pause();
      time.currentTime = end - STAY * SOME;
      run();
    } else if (!fade) {
      time.updatePlaybackRate(pace * (toward ? REACHING : 1));
    }
  }, signal);

  time.onfinish = () => {
    if (held || signal.aborted) return;

    // An ad covers it: its time comes after.
    if (root.closest('.ad-showing')) {
      waiting = window.setTimeout(() => {
        time.currentTime = end - LEAST;
        run();
      }, 500);

      return;
    }

    // Something else comes in its place: the same button turns into it.
    if (stays()) {
      stop();
      gone();

      return;
    }

    fade = root.animate({ opacity: [1, 0], transform: ['none', 'scale(.97)'] }, { duration: 220, easing: 'ease-in', fill: 'forwards' });
    fade.onfinish = () => {
      if (signal.aborted) return;
      stop();
      gone();
    };
  };

  // Answered with the keyboard, which is on Undo now: it waits there.
  if (root.querySelector(':focus-visible')) hold();

  // The pointer that just answered is still on it: nothing runs until it goes.
  const { x, y, at } = pressed;

  if (born - at < 1000 && x > box.left - NEAR && x < box.right + NEAR && y > box.top - NEAR && y < box.bottom + NEAR) hold();

  return stop;
};
})();
