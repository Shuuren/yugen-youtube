// A Hide button on the parts of a video page that YouTube gives none: the
// description, shopping and comments. It shows under the pointer, at the part
// itself. YouTube's own Hide is for once, so offers.js asks about always. This
// one is ours and switches the Extra on: one press, no question, and Undo
// stays in its place until the page is left.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const sync = globalThis.chrome?.storage?.sync;

  if (!catalog || !sync) return;

  // head: where the pointer brings the button out. beside: YouTube's own
  // button there, which ours stands next to.
  const PARTS = [
    { key: 'hideDescription', part: 'ytd-watch-metadata #description', head: '', beside: '', name: 'Description', done: 'Description is hidden' },
    { key: 'hideMerch', part: 'ytd-merch-shelf-renderer', head: '', beside: 'ytd-menu-renderer', name: 'Shopping', done: 'Shopping is hidden' },
    { key: 'hideComments', part: 'ytd-watch-flexy ytd-comments#comments', head: 'ytd-comments-header-renderer', beside: '', name: 'Comments', done: 'Comments are hidden' }
  ];

  // What is left of a hidden part while Undo is there.
  const ROW = 48;

  /** @type {Record<string, boolean>} */
  let settings = { extrasOffers: true, animations: true, ...Object.fromEntries(PARTS.map(({ key }) => [key, false])) };
  let ready = false;

  /** @typedef {{row: HTMLElement, button: OfferButton, part: HTMLElement, spot: {top: number, right: number}}} Shown */

  /** @type {Map<string, Shown>} */
  const shown = new Map();

  const still = () => settings.animations === false || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** @param {string} key */
  function remove(key) {
    shown.get(key)?.row.remove();
    shown.delete(key);
  }

  function clear() {
    for (const key of Array.from(shown.keys())) remove(key);
  }

  /** @param {Record<string, boolean>} change */
  function save(change) {
    Object.assign(settings, change);
    void sync.set(change).catch((error) => console.error('[Yūgen] Could not save the Extra.', error));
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
    const moving = still() ? [] : below(row).filter((element) => element !== part && !element.contains(part));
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

  /** @param {typeof PARTS[number]} item @param {Shown} entry @param {boolean} hidden */
  function turn(item, entry, hidden) {
    const { row, button, part, spot } = entry;

    slide(entry, () => {
      // The Extra's own rule hides the part a moment later. This is the same, at once.
      part.classList.toggle('yugen-part-hidden', hidden);
      row.style.height = hidden ? `${ROW}px` : '';
      row.classList.toggle('kept', hidden);
      button.root.style.top = `${hidden ? (ROW - 32) / 2 : spot.top}px`;
      button.root.style.right = `${hidden ? 0 : spot.right}px`;
    });

    if (!hidden && !still()) part.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out' });
    button.setFace(hidden ? 'yes' : 'youtube');
    save({ [item.key]: hidden });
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
      own: `Hide ${item.name.toLowerCase()}`, hide: 'Hide', show: '', eye: null, ask: '', done: item.done, about: item.name, still,
      press: (press) => { if (entry.button.face === 'youtube' ? press === 'words' : press === 'undo') turn(item, entry, press === 'words'); }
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
    const entry = { row, button, part, spot };
    shown.set(item.key, entry);
  }

  /** The button comes out over the part, or its heading, and over itself. @param {EventTarget|null} target */
  function point(target) {
    if (!ready || !settings.extrasOffers || !(target instanceof Element) || location.pathname !== '/watch') return;
    const own = target.closest('.yugen-hide-row');

    for (const item of PARTS) {
      const part = target.closest(item.part);
      const over = part instanceof HTMLElement && (!item.head || Boolean(target.closest(item.head)));

      if (over && !settings[item.key]) show(item, part);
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

  sync.get(settings).then((saved) => {
    for (const key of Object.keys(settings)) settings[key] = saved[key] === true;
    ready = true;
  }, (error) => console.error('[Yūgen] Could not load Hide buttons; none are shown.', error));

  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'sync') return;

    for (const key of Object.keys(settings)) if (changes[key]) settings[key] = changes[key].newValue !== undefined ? changes[key].newValue === true : key === 'extrasOffers' || key === 'animations';

    // Switched in the popup, not here: the button gives way to the switch.
    for (const { key } of PARTS) {
      const entry = shown.get(key);

      if (entry && changes[key] && (entry.button.face === 'yes') !== settings[key]) {
        entry.part.classList.remove('yugen-part-hidden');
        remove(key);
      }
    }

    if (changes.extrasOffers && !settings.extrasOffers) for (const [key, entry] of shown) if (entry.button.face === 'youtube') remove(key);
  });
})();
