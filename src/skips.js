// Undo for skips: every way to jump in a video, and the way back.
//
// A seek of YouTube's own says nothing about who asked for it: SponsorBlock,
// a loop and an ad seek too. So a seek only counts right after the viewer
// pressed a key, the timeline or a timestamp, from where they pressed it.
// skip-rules.js keeps the places, skip-marks.js draws them.
(() => {
// How long after a key or a press YouTube may take to seek. A timestamp in a comment takes longest (watch-returns.js).
const KEY = 500;

const PRESS = 700;

const LINK = 1800;

// The time of the place just left shows this long, as Back to timestamp does.
const SHOWN = 6500;

// Pulled up off the timeline no chapter, timestamp or mark holds: YouTube's own fine seeking is there.
const PULLED = 24;

// Timestamps from the comments hold only where there is room around them, or the whole timeline would.
const ROOM = 60;

const NAMED = 'ytd-watch-metadata a[href*="t="], ytd-structured-description-content-renderer a[href*="t="], ytd-macro-markers-list-item-renderer a[href*="t="]';

const SAID = 'ytd-comments a[href*="t="], ytd-engagement-panel-section-list-renderer ytd-comment-view-model a[href*="t="]';

const MAC = /mac/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || '');

/** @type {Window['createSkips']} */
window.createSkips = function createSkips(watch) {
  const rules = window.yugenSkipRules;
  let places = rules.NONE;

  /** What was cleared last. It can be brought back until the next skip. @type {SkipPlaces|null} */
  let cleared = null;

  /** @type {{from: number, until: number, link: boolean}|null} */
  let asked = null;

  /** The timeline is held: since this time, and from this height. @type {{from: number, y: number}|null} */
  let held = null;

  /** Where a press on the timeline was held. @type {number|null} */
  let exact = null;

  /** A seek of our own. @type {number|null} */
  let own = null;
  let last = -1;
  let shownUntil = 0;
  let timer = 0;
  let drawn = '';

  /** @type {{at: number, video: string, times: number[]}} */
  let known = { at: -Infinity, video: '', times: [] };

  /** The timeline as it was measured last. A pointer over it asks at every move. @type {{look: string, times: number[], spot: (time: number) => number, named: SkipSpot[]}|null} */
  let line = null;

  function media() {
    const player = document.querySelector('ytd-watch-flexy:not([hidden]) #movie_player');

    // A live stream's timeline moves on under its places.
    if (!(player instanceof HTMLElement) || player.matches('.ytp-player-minimized') || player.querySelector('.ytp-live')) return null;
    const video = player.querySelector('video.html5-main-video');

    return video instanceof HTMLVideoElement && Number.isFinite(video.duration) && video.duration > 0 ? { player, video } : null;
  }

  /** @param {Element} player */
  const inAd = (player) => player.classList.contains('ad-showing');

  /** @param {HTMLVideoElement} video @param {number} time */
  function seek(video, time) {
    own = time;
    last = time;
    video.currentTime = time;
  }

  /** Steps to a place that has a mark, or null. @param {number} time @returns {[typeof rules.undo, number]|null} */
  function wayTo(time) {
    const back = places.back.indexOf(time);

    if (back >= 0) return [rules.undo, places.back.length - back];
    const forward = places.forward.indexOf(time);

    return forward >= 0 ? [rules.redo, places.forward.length - forward] : null;
  }

  /** @param {typeof rules.undo} way @param {number} steps @param {boolean} say */
  function go(way, steps, say) {
    const now = media();

    if (!now || inAd(now.player)) return;
    const [next, to] = way(places, now.video.currentTime, steps);
    places = next;
    asked = null;
    seek(now.video, to);
    watch.reached(to);
    show();

    if (say) marks().say(now.player, way === rules.undo ? 'back' : 'forward', to);
  }

  /** @param {number} [place] */
  function clear(place) {
    if (!places.back.length && !places.forward.length) return;
    cleared = places;
    places = rules.clear(places, place);
    shownUntil = 0;
    draw();
  }

  function restore() {
    if (!cleared) return;
    // A copy: cleared once more, it is offered once more.
    places = { ...cleared };
    cleared = null;
    show();
  }

  /** Made with the first skip: most pages never have one. @type {ReturnType<Window['createSkipMarks']>|null} */
  let view = null;

  const marks = () => (view ||= window.createSkipMarks({
    still: watch.still, mac: MAC, clear, restore,
    go(time) {
      const way = wayTo(time);

      if (way) go(way[0], way[1], false);
    }
  }));

  /** YouTube shows its controls for its own keys. Ours are as good a reason: the marks stand in them. */
  function wake() {
    media()?.player.dispatchEvent(new MouseEvent('mousemove'));
  }

  function show() {
    shownUntil = performance.now() + SHOWN;
    window.clearTimeout(timer);
    timer = window.setTimeout(draw, SHOWN + 20);
    draw();
  }

  /** Draws when there is something else to see than last time. */
  function draw() {
    const now = watch.active() ? media() : null;

    if (!now) {
      if (drawn) view?.remove();
      drawn = '';

      return;
    }

    const { duration, currentTime } = now.video;
    const far = (/** @type {number} */ time) => Math.abs(time - currentTime) > 2;
    const back = rules.marked(places, duration).filter(far);
    const forward = places.forward.filter(far);
    const shown = performance.now() < shownUntil;
    const gone = cleared ? [...rules.marked(cleared, duration), ...cleared.forward].filter((time) => far(time) && !back.includes(time) && !forward.includes(time)) : [];
    const clears = rules.marked(places, duration).length + places.forward.length > 0;

    // Nothing to see, and nothing was.
    if (!drawn && !clears) return;

    // Chapters come after the video, and move what stands on the timeline.
    const chapters = now.player.querySelectorAll('.ytp-chapter-hover-container').length;
    const look = JSON.stringify([back, forward, shown, gone.length, clears, Boolean(cleared), duration, chapters]);

    if (look === drawn && (!view || view.standsIn(now.player))) return;
    drawn = look;
    marks().draw({ player: now.player, duration, back, forward, shown, gone, clears, cleared });
  }

  /** @param {number} from @param {number} to @param {number} duration @param {boolean} quiet */
  function skipped(from, to, duration, quiet) {
    if (Math.abs(to - from) < 0.5) return;
    cleared = null;
    places = rules.skip(places, from, to, duration);
    last = to;

    // A timestamp has its own button (watch-returns.js), which says the same.
    if (quiet || !places.back.length || Math.abs(to - (places.back.at(-1) || 0)) < rules.nudgeOf(duration)) {
      shownUntil = 0;
      draw();
    } else {
      show();
    }
  }

  /** @param {Event} event */
  function onSeeking(event) {
    const now = media();

    if (!now || event.target !== now.video || inAd(now.player)) return;
    const to = now.video.currentTime;

    if (own !== null) {
      const mine = Math.abs(to - own) < 1;
      own = null;

      if (mine) return;
    }

    // Still dragging: where it is let go is what counts.
    if (held) return;

    if (!asked || performance.now() > asked.until) {
      // Someone else's seek. It carries a search along, and is no place of its own.
      if (places.looking && places.watched < 1) places = { ...places, landed: to };
      last = to;
      asked = null;

      return;
    }

    const { from, link } = asked;
    asked = null;
    land(now.video, from, to, link);
  }

  /** @param {HTMLVideoElement} video @param {number} from @param {number} to @param {boolean} link */
  function land(video, from, to, link) {
    const place = exact;
    exact = null;

    if (place !== null && Math.abs(to - place) > 0.05) seek(video, place);
    skipped(from, place ?? to, video.duration, link && watch.timeReturns());
  }

  /** @param {Event} event */
  function onTime(event) {
    const now = media();

    if (!now || event.target !== now.video) return;

    if (inAd(now.player)) {
      last = -1;

      return;
    }

    const time = now.video.currentTime;
    const by = time - last;
    const rate = now.video.playbackRate || 1;

    if (last >= 0 && by > 0 && by < 1.5 * rate && !now.video.paused && !now.video.seeking && !held) {
      places = rules.reach(rules.watch(places, by / rate, now.video.duration), last, time);
    }

    last = time;
    draw();
  }

  /** @param {KeyboardEvent} event */
  function onKey(event) {
    if (!event.isTrusted || event.isComposing || watch.editable(event)) return;
    const now = media();

    if (!now || inAd(now.player)) return;
    const key = event.key.toLowerCase();

    if ((MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey && ours(key, event.shiftKey, event.repeat)) {
      event.preventDefault();
      event.stopImmediatePropagation();

      return;
    }

    // ⌘ or Shift alone asks for nothing, nor does one of our own keys with nothing left to do.
    if (!['meta', 'control', 'shift', 'alt', 'backspace', 'z'].includes(key)) asked = { from: now.video.currentTime, until: performance.now() + KEY, link: false };
  }

  /** ⌘Z, ⌘⇧Z and ⌘⌫ while there is something for them, and never ⌘Y: that is Chrome's history on a Mac. @param {string} key @param {boolean} shift @param {boolean} repeat */
  function ours(key, shift, repeat) {
    if (!watch.active()) return false;
    const again = (key === 'z' && shift) || (!MAC && key === 'y' && !shift);

    if (again ? !places.forward.length : key === 'z' && !shift ? !cleared && !places.back.length : key !== 'backspace' || shift || (!places.back.length && !places.forward.length)) return false;

    if (repeat) return true;
    wake();

    if (again) go(rules.redo, 1, true);
    else if (key === 'backspace') clear();
    else if (cleared) restore();
    else go(rules.undo, 1, true);

    return true;
  }

  /** The times named on this page: chapters and timestamps are links with the time in them. @param {HTMLVideoElement} video @param {number} width */
  function named(video, width) {
    const id = new URLSearchParams(location.search).get('v') || '';

    if (known.video === id && performance.now() - known.at < 3000) return known.times;

    /** @param {string} selector */
    const read = (selector) => Array.from(document.querySelectorAll(selector), (link) => {
      const query = new URLSearchParams((link.getAttribute('href') || '').split('?')[1] || '');

      return query.get('v') === id ? parseInt(query.get('t') || '', 10) : NaN;
    }).filter((time) => time > 0 && time < video.duration);

    const times = [...new Set(read(NAMED))];
    const room = ROOM / width * video.duration;

    for (const time of new Set(read(SAID))) if (times.every((other) => Math.abs(other - time) >= room)) times.push(time);
    known = { at: performance.now(), video: id, times };

    return times;
  }

  /**
   * Presses and moves on the timeline. Close to a place, YouTube gets the same press from exactly there: its own
   * playhead, preview and time then show where the video will go.
   * @param {MouseEvent} event
   */
  function onTimeline(event) {
    if (!event.isTrusted || (event.type === 'mousemove' && !held && !(event.target instanceof Element && event.target.closest('.ytp-progress-bar')))) return;
    const now = media();
    const bar = now?.player.querySelector('.ytp-progress-bar');

    if (!now || !bar || inAd(now.player)) {
      // An ad came while it was held: nothing was let go of.
      if (event.type === 'mouseup') drop();

      return;
    }

    const on = event.target instanceof Element && bar.contains(event.target) && !view?.has(event.target);

    if (event.type === 'mousedown') {
      if (!on || event.button) return;
      held = { from: now.video.currentTime, y: event.clientY };
      exact = null;
      marks().hold(true);
    } else if (!held && !on) {
      return;
    }

    const box = watch.active() ? bar.getBoundingClientRect() : null;
    const place = box && near(event, now.video, bar, box);

    if (event.type === 'mouseup' && held) letGo(held.from, now.video, place);

    if (!box || place === null || !(event.target instanceof Node)) return;
    event.stopImmediatePropagation();

    // The next pixel, not the one before: rounded down, a chapter's first pixel is still the chapter before it.
    event.target.dispatchEvent(new MouseEvent(event.type, {
      bubbles: true, cancelable: true, composed: true, view: window, detail: event.detail, button: event.button, buttons: event.buttons,
      clientX: Math.ceil(box.left + measured(now.video, bar, box).spot(place)), clientY: event.clientY, shiftKey: event.shiftKey
    }));
  }

  function drop() {
    held = null;
    view?.hold(false);
  }

  /** The timeline was let go: what it seeks now is one skip, from where it was pressed. @param {number} from @param {HTMLVideoElement} video @param {number|null} place */
  function letGo(from, video, place) {
    drop();
    exact = place;
    asked = { from, until: performance.now() + PRESS, link: false };
    // YouTube had already gone there while it was dragged.
    window.setTimeout(() => {
      const now = media();

      if (asked?.from !== from || now?.video !== video || inAd(now.player)) return;
      asked = null;
      land(video, from, video.currentTime, false);
    }, 250);
  }

  /** A finger that drags sends no mouse events. YouTube holds at chapters for it. @param {TouchEvent} event */
  function onTouch(event) {
    if (!event.isTrusted) return;
    const now = media();

    if (event.type === 'touchstart') {
      const on = event.target instanceof Element && event.target.closest('.ytp-progress-bar') && !view?.has(event.target);

      if (now && on && !inAd(now.player)) held = { from: now.video.currentTime, y: event.touches[0]?.clientY || 0 };
    } else if (held && now && !inAd(now.player)) {
      letGo(held.from, now.video, null);
    } else {
      held = null;
    }
  }

  /** @param {HTMLVideoElement} video @param {Element} bar @param {DOMRect} box */
  function measured(video, bar, box) {
    const times = named(video, box.width);
    const look = [box.width, video.duration, bar.querySelectorAll('.ytp-chapter-hover-container').length].join();

    if (line?.look === look && line.times === times) return line;
    const spot = marks().spots(bar, video.duration);
    line = { look, times, spot, named: times.map((time) => ({ time, x: spot(time) })).sort((a, b) => a.x - b.x) };

    return line;
  }

  /** @param {MouseEvent} event @param {HTMLVideoElement} video @param {Element} bar @param {DOMRect} box */
  function near(event, video, bar, box) {
    // From where it was pressed: as it is pulled up, the timeline itself moves.
    if (!box.width || Math.abs(event.clientY - (held ? held.y : box.top + box.height / 2)) > PULLED) return null;
    const { spot, named: theirs } = measured(video, bar, box);
    const mine = [...rules.marked(places, video.duration), ...places.forward].map((time) => ({ time, x: spot(time) }));

    return rules.near(mine, theirs, event.clientX - box.left);
  }

  /** @param {MouseEvent} event */
  function onClick(event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[href*="t="], ytd-transcript-segment-renderer, macro-markers-panel-item-view-model');
    // In the player: a frame of YouTube's precise seeking, Jump ahead, Replay, a skip of SponsorBlock's taken back.
    const now = link || event.target.closest('#movie_player') ? media() : null;

    if (!now || inAd(now.player) || view?.has(event.target) || event.target.closest('.ytp-progress-bar')) return;
    asked = { from: now.video.currentTime, until: performance.now() + (link ? LINK : PRESS), link: Boolean(link) };
  }

  function reset() {
    places = rules.NONE;
    cleared = asked = held = exact = own = null;
    last = -1;
    shownUntil = 0;
    window.clearTimeout(timer);
    known = { at: -Infinity, video: '', times: [] };
    line = null;

    view?.remove();
    drawn = '';
  }

  return {
    bind() {
      // Before YouTube's own listeners, which seek at once.
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('click', onClick, true);

      for (const type of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(type, /** @type {EventListener} */ (onTouch), { capture: true, passive: true });

      for (const type of ['mousedown', 'mousemove', 'mouseup']) window.addEventListener(type, /** @type {EventListener} */ (onTimeline), true);
      document.addEventListener('seeking', onSeeking, true);
      document.addEventListener('timeupdate', onTime, true);
      document.addEventListener('loadedmetadata', draw, true);
    },
    reset,
    update: draw,
    // Back to timestamp goes to a place of ours too: one history for both.
    back(time) {
      const place = places.back.filter((other) => Math.abs(other - time) < 1).at(-1);
      const way = place === undefined || !watch.active() ? null : wayTo(place);

      if (!way) return false;
      go(way[0], way[1], false);

      return true;
    }
  };
};
})();
