// Hide or Keep, on the parts of a video page where YouTube gives no choice:
// the description, shopping, comments and recommendations. It shows under the pointer, at the
// part itself, until the part has its answer (decisions.js). YouTube's own
// Hide is for once, so offers.js asks about always. This one is for good.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const decisions = window.yugenDecisions;

  if (!catalog || !decisions) return;

  // head: where the pointer brings the button out. beside: YouTube's own
  // button there, which ours stands next to. above: in the space over the
  // part, where it covers nothing, and nothing has to close up after it.
  const PARTS = [
    { key: 'hideDescription', part: 'ytd-watch-metadata #description', head: '', beside: '', name: 'Description', done: 'Description is hidden', kept: 'Description stays' },
    { key: 'hideMerch', part: 'ytd-merch-shelf-renderer', head: '', beside: 'ytd-menu-renderer', name: 'Shopping', done: 'Shopping is hidden', kept: 'Shopping stays' },
    { key: 'hideComments', part: 'ytd-watch-flexy ytd-comments#comments', head: 'ytd-comments-header-renderer', beside: '', name: 'Comments', done: 'Comments are hidden', kept: 'Comments stay' },
    { key: 'hideRelated', part: 'ytd-watch-flexy #related', head: '', beside: '', above: true, name: 'Recommendations', done: 'Recommendations are hidden', kept: 'Recommendations stay' }
  ];

  // The pointer passes over the page all the time. This long is looking at it.
  const LOOKED = 1000;

  // How long the button waits for a pointer that left.
  const SLIPS = 450;

  // What is left of a hidden part while Undo is there.
  const ROW = 48;

  /** @typedef {{row: HTMLElement, button: OfferButton, part: HTMLElement, above: boolean, spot: {top: number, right: number}, undo: () => void}} Shown */

  /** @type {Map<string, Shown>} */
  const shown = new Map();

  /** @type {Map<string, number>} */
  const looking = new Map();

  /** @type {WeakMap<HTMLElement, number>} */
  const leaving = new WeakMap();

  // Counted on this video already.
  /** @type {Set<string>} */
  const looked = new Set();

  /** @param {string} key */
  function remove(key) {
    shown.get(key)?.button.remove();
    shown.get(key)?.row.remove();
    shown.delete(key);
  }

  function clear() {
    for (const key of Array.from(shown.keys())) remove(key);
  }

  /** @param {Shown} entry @param {boolean} hidden */
  function fold(entry, hidden) {
    const { row, button, part, spot, above } = entry;

    row.style.marginBottom = '';
    window.offerSlide(row, decisions.still(), () => {
      // The Extra's own rule hides the part a moment later. This is the same, at once.
      part.classList.toggle('yugen-part-hidden', hidden);
      row.classList.toggle('gone', hidden);

      if (above) return;
      row.style.height = hidden ? `${ROW}px` : '';
      button.root.style.top = `${hidden ? (ROW - 32) / 2 : spot.top}px`;
      button.root.style.right = `${hidden ? 0 : spot.right}px`;
    }, part);

    if (!hidden && !decisions.still()) part.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out' });
  }

  /** Where a row of its own can stand: above the part, outside anything laid out side by side. @param {Element} part */
  function standsAt(part) {
    let at = part;

    while (at.parentElement && /flex|grid/.test(getComputedStyle(at.parentElement).display) && !/column/.test(getComputedStyle(at.parentElement).flexDirection)) at = at.parentElement;

    return at;
  }

  /** @param {typeof PARTS[number]} item @param {HTMLElement} part */
  function show(item, part) {
    const known = shown.get(item.key);

    if (known?.row.isConnected && known.part === part) return;
    remove(item.key);

    const row = document.createElement('div');
    row.className = 'yugen-hide-row';
    row.dataset.part = item.name.toLowerCase();

    const button = window.createOfferButton({
      own: item.name, choices: ['Hide', 'Keep'], hide: '', show: '', eye: null, ask: '', done: item.done, kept: item.kept, about: item.name.toLowerCase(), still: decisions.still,
      stop: (all) => (all ? decisions.stop() : decisions.settle(item.key)),
      press(press) {
        const hidden = entry.button.face === 'yes';

        if (press === 'undo') {
          entry.undo();

          if (hidden) fold(entry, false);
          entry.button.setFace('choose');
        } else {
          entry.undo = decisions.settle(item.key, press === 'this' ? { [item.key]: true } : {});

          if (press === 'this') fold(entry, true);
          entry.button.setFace(press === 'this' ? 'yes' : 'kept');
        }
      },
      gone() {
        if (shown.get(item.key) === entry) window.offerSlide(row, decisions.still(), () => remove(item.key), part);
      }
    });

    button.root.classList.toggle('large', !item.above);
    button.root.classList.add('tucks');
    row.append(button.root);
    standsAt(part).before(row);

    // Read after it stands, so the place is right whatever YouTube has around it.
    const box = part.getBoundingClientRect();
    const line = (item.head && part.querySelector(`${item.head} #title`)) || (item.beside && part.querySelector(item.beside)) || null;
    const edge = row.getBoundingClientRect();
    const middle = line ? line.getBoundingClientRect() : null;

    const spot = {
      top: Math.round((middle ? middle.top + middle.height / 2 - 16 : box.top + 8) - edge.top),
      right: Math.round(edge.right - (item.beside && middle ? middle.left - 4 : box.right - (item.head ? 0 : 8)))
    };

    if (item.above) {
      spot.top = -24;
      spot.right = 0;
    }

    button.root.style.top = `${spot.top}px`;
    button.root.style.right = `${spot.right}px`;

    /** @type {Shown} */
    const entry = { row, button, part, spot, above: item.above === true, undo() {} };
    shown.set(item.key, entry);
  }

  /** It stays a moment, so a pointer that slips off on its way still finds it. @param {HTMLElement|undefined} row @param {boolean} near */
  function stay(row, near) {
    if (!row || (!near && !row.classList.contains('near'))) return;
    window.clearTimeout(leaving.get(row));

    if (near) row.classList.add('near');
    else leaving.set(row, window.setTimeout(() => row.classList.remove('near'), SLIPS));
  }

  /** Seen on three videos without an answer, it no longer comes out. @param {string} key @param {boolean} near */
  function look(key, near) {
    if (!near) {
      window.clearTimeout(looking.get(key));
      looking.delete(key);
    } else if (!looking.has(key) && !looked.has(key)) {
      looking.set(key, window.setTimeout(() => {
        looking.delete(key);

        if (shown.get(key)?.button.face !== 'choose') return;
        looked.add(key);
        decisions.asked(key, { daily: false });
      }, LOOKED));
    }
  }

  /** The button comes out over the part, or its heading, and over itself. @param {EventTarget|null} target */
  function point(target) {
    if (!(target instanceof Element) || location.pathname !== '/watch') return;
    const own = target.closest('.yugen-hide-row');

    for (const item of PARTS) {
      const part = target.closest(item.part);
      const over = part instanceof HTMLElement && (!item.head || Boolean(target.closest(item.head)));

      if (over && (shown.has(item.key) || decisions.may(item.key, { daily: false }))) show(item, part);
      const entry = shown.get(item.key);
      const near = Boolean(entry) && (over || own === entry.row);
      stay(entry?.row, near);
      look(item.key, near);
    }
  }

  document.addEventListener('pointerover', (event) => point(event.target), { passive: true });
  document.addEventListener('focusin', (event) => point(event.target));
  document.addEventListener('yt-navigate-start', () => {
    for (const { part } of shown.values()) part.classList.remove('yugen-part-hidden');
    clear();
    looked.clear();
  });

  // Changed in the popup or another tab, not by a press here: the button gives way.
  decisions.listen(() => {
    for (const [key, entry] of shown) {
      const { face } = entry.button;

      if (face === 'stopped') continue;
      const agrees = face === 'yes' ? decisions.value(key) === true : face === 'kept' ? !decisions.open(key) && decisions.value(key) !== true : decisions.open(key);

      if (!agrees) {
        entry.part.classList.remove('yugen-part-hidden');
        remove(key);
      }
    }
  });
})();
