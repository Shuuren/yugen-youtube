// Hide or Keep, on the parts of a video page where YouTube gives no choice:
// the description, shopping and comments. It shows under the pointer, at the
// part itself, until the part has its answer (decisions.js). YouTube's own
// Hide is for once, so offers.js asks about always. This one is for good.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const decisions = window.yugenDecisions;

  if (!catalog || !decisions) return;

  // head: where the pointer brings the button out. beside: YouTube's own
  // button there, which ours stands next to.
  const PARTS = [
    { key: 'hideDescription', part: 'ytd-watch-metadata #description', head: '', beside: '', name: 'Description', done: 'Description is hidden', kept: 'Description stays' },
    { key: 'hideMerch', part: 'ytd-merch-shelf-renderer', head: '', beside: 'ytd-menu-renderer', name: 'Shopping', done: 'Shopping is hidden', kept: 'Shopping stays' },
    { key: 'hideComments', part: 'ytd-watch-flexy ytd-comments#comments', head: 'ytd-comments-header-renderer', beside: '', name: 'Comments', done: 'Comments are hidden', kept: 'Comments stay' }
  ];

  // What is left of a hidden part while Undo is there.
  const ROW = 48;

  /** @typedef {{row: HTMLElement, button: OfferButton, part: HTMLElement, spot: {top: number, right: number}, undo: () => void}} Shown */

  /** @type {Map<string, Shown>} */
  const shown = new Map();

  /** @param {string} key */
  function remove(key) {
    shown.get(key)?.row.remove();
    shown.delete(key);
  }

  function clear() {
    for (const key of Array.from(shown.keys())) remove(key);
  }

  /** Everything on the page that stands below, down to the end of the column. @param {Element} row */
  function below(row) {
    /** @type {HTMLElement[]} */
    const found = [];

    for (let level = /** @type {Element|null} */ (row); level && level.id !== 'primary-inner' && level.localName !== 'ytd-watch-flexy'; level = level.parentElement) {
      for (let next = level.nextElementSibling; next; next = next.nextElementSibling) if (next instanceof HTMLElement && next.offsetHeight) found.push(next);
    }

    return found;
  }

  /**
   * The page closes up, or opens, at once. What stands below is then moved
   * from where it was, with transforms only.
   * @param {Shown} entry @param {() => void} change
   */
  function slide({ row, part }, change) {
    const moving = decisions.still() ? [] : below(row).filter((element) => element !== part && !element.contains(part));
    const before = moving.map((element) => element.getBoundingClientRect().top);
    const scrolled = scrollY;
    row.style.marginBottom = '';
    change();

    // A shorter page scrolls back, and the button would leave the pointer. The row keeps that much room.
    const lost = scrolled - Math.min(scrolled, document.documentElement.scrollHeight - innerHeight);

    if (lost > 0) row.style.marginBottom = `${Math.ceil(lost)}px`;

    if (scrollY !== scrolled) scrollTo(0, scrolled);
    const moves = moving.map((element, index) => before[index] - element.getBoundingClientRect().top);

    moving.forEach((element, index) => {
      // Never further than a screen: a long list of comments would fly in.
      const by = Math.max(-innerHeight, Math.min(innerHeight, moves[index]));

      if (Math.abs(by) > 1) element.animate({ transform: [`translateY(${by}px)`, 'none'] }, { duration: 460, easing: 'cubic-bezier(.3, 0, .1, 1)' });
    });
  }

  /** @param {Shown} entry @param {boolean} hidden */
  function fold(entry, hidden) {
    const { row, button, part, spot } = entry;

    slide(entry, () => {
      // The Extra's own rule hides the part a moment later. This is the same, at once.
      part.classList.toggle('yugen-part-hidden', hidden);
      row.style.height = hidden ? `${ROW}px` : '';
      row.classList.toggle('gone', hidden);
      button.root.style.top = `${hidden ? (ROW - 32) / 2 : spot.top}px`;
      button.root.style.right = `${hidden ? 0 : spot.right}px`;
    });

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
      }
    });

    button.root.classList.add('large');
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

    button.root.style.top = `${spot.top}px`;
    button.root.style.right = `${spot.right}px`;

    /** @type {Shown} */
    const entry = { row, button, part, spot, undo() {} };
    shown.set(item.key, entry);
  }

  /** The button comes out over the part, or its heading, and over itself. @param {EventTarget|null} target */
  function point(target) {
    if (!(target instanceof Element) || location.pathname !== '/watch') return;
    const own = target.closest('.yugen-hide-row');

    for (const item of PARTS) {
      const part = target.closest(item.part);
      const over = part instanceof HTMLElement && (!item.head || Boolean(target.closest(item.head)));

      if (over && decisions.open(item.key)) show(item, part);
      const entry = shown.get(item.key);
      entry?.row.classList.toggle('near', over || own === entry.row);
    }
  }

  document.addEventListener('pointerover', (event) => point(event.target), { passive: true });
  document.addEventListener('focusin', (event) => point(event.target));
  document.addEventListener('yt-navigate-start', () => {
    for (const { part } of shown.values()) part.classList.remove('yugen-part-hidden');
    clear();
  });

  // Changed in the popup or another tab, not by a press here: the button gives way.
  decisions.listen(() => {
    for (const [key, entry] of shown) {
      const { face } = entry.button;
      const agrees = face === 'yes' ? decisions.value(key) === true : face === 'kept' ? !decisions.open(key) && decisions.value(key) !== true : decisions.open(key);

      if (!agrees) {
        entry.part.classList.remove('yugen-part-hidden');
        remove(key);
      }
    }
  });
})();
