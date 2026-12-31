// Rows of ours in the page (offers.js, hide-buttons.js): when one opens or
// closes, what stands below moves there instead of jumping.
(() => {
  /** Everything on the page that stands below, down to the end of the column. @param {Element} row */
  function below(row) {
    /** @type {HTMLElement[]} */
    const found = [];

    for (let level = /** @type {Element|null} */ (row); level && !['primary-inner', 'page-manager'].includes(level.id) && !['ytd-watch-flexy', 'ytd-browse'].includes(level.localName); level = level.parentElement) {
      for (let next = level.nextElementSibling; next; next = next.nextElementSibling) if (next instanceof HTMLElement && next.offsetHeight) found.push(next);
    }

    return found;
  }

  /** @type {Window['offerSlide']} */
  window.offerSlide = function offerSlide(row, still, change, part = null) {
    const moving = still ? [] : below(row).filter((element) => element !== part && !(part && element.contains(part)));
    const before = moving.map((element) => element.getBoundingClientRect().top);
    const scrolled = scrollY;
    change();

    // A shorter page scrolls back, and the button would leave the pointer. The row keeps that much room.
    const lost = scrolled - Math.min(scrolled, document.documentElement.scrollHeight - innerHeight);

    if (lost > 0 && row.isConnected) row.style.marginBottom = `${Math.ceil(lost)}px`;

    if (scrollY !== scrolled) scrollTo(0, scrolled);
    const moves = moving.map((element, index) => before[index] - element.getBoundingClientRect().top);

    moving.forEach((element, index) => {
      // Never further than a screen: a long list of comments would fly in.
      const by = Math.max(-innerHeight, Math.min(innerHeight, moves[index]));

      if (Math.abs(by) > 1) element.animate({ transform: [`translateY(${by}px)`, 'none'] }, { duration: 460, easing: 'cubic-bezier(.3, 0, .1, 1)' });
    });
  };

  // Home's grid, and the bar at its side: hiding every Mix or all Shorts closes gaps in both.
  const PLACES = 'ytd-rich-item-renderer, ytd-rich-section-renderer, ytd-mini-guide-entry-renderer, ytd-guide-entry-renderer';

  /** @param {DOMRect} box */
  const onScreen = (box) => box.bottom > 0 && box.top < innerHeight;

  /** What of these is on screen or less than a screen away, and where. */
  function places() {
    /** @type {Map<Element, DOMRect>} */
    const found = new Map();

    for (const node of document.querySelectorAll(PLACES)) {
      const box = node.getBoundingClientRect();

      if (box.height && box.bottom > -innerHeight && box.top < 2 * innerHeight) found.set(node, box);
    }

    return found;
  }

  /** What stays and stands closest to the button: the viewer is looking there. @param {Map<Element, DOMRect>} before @param {number} top */
  function closest(before, top) {
    return Array.from(before).filter(([node, box]) => onScreen(box) && node.localName.startsWith('ytd-rich') && node.getBoundingClientRect().height)
      .sort(([, one], [, other]) => Math.abs(one.top - top) - Math.abs(other.top - top))[0];
  }

  /** @type {Window['offerRegroup']} */
  window.offerRegroup = function offerRegroup(root, still, change, beside = null) {
    const before = places();
    const { top: at, right: end } = root.getBoundingClientRect();
    const was = beside?.getBoundingClientRect();
    // The browser holds on to a place of its own choice, a frame later.
    const page = document.documentElement;
    page.style.overflowAnchor = 'none';
    change();

    // Many can go from above: without this the viewer would be somewhere else in the feed.
    /** @type {[Element, DOMRect]|undefined} */
    const anchor = beside && was?.height && beside.getBoundingClientRect().height ? [beside, was] : closest(before, at);

    if (anchor) scrollBy({ top: anchor[0].getBoundingClientRect().top - anchor[1].top, behavior: 'instant' });
    const spot = root.closest('.yugen-offer-spot');

    // Its place was measured in the longer page.
    if (spot instanceof HTMLElement) spot.style.top = `${parseFloat(spot.style.top) + at - root.getBoundingClientRect().top}px`;
    requestAnimationFrame(() => requestAnimationFrame(() => { page.style.overflowAnchor = ''; }));

    if (still) return;
    const side = end - root.getBoundingClientRect().right;
    const timing = { duration: 460, easing: 'cubic-bezier(.3, 0, .1, 1)' };

    // Its Mix can move along the row: they go together.
    if (spot && Math.abs(side) > 1) spot.animate({ transform: [`translateX(${side}px)`, 'none'] }, timing);

    for (const [node, box] of places()) {
      const from = before.get(node);

      if (!onScreen(box) && !(from && onScreen(from))) continue;

      // It was not there, or far away: it has no way to come, so it fades in where it is.
      if (!from) node.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out' });
      else if (Math.abs(from.left - box.left) + Math.abs(from.top - box.top) > 1) node.animate({ transform: [`translate(${from.left - box.left}px, ${from.top - box.top}px)`, 'none'] }, timing);
    }
  };
})();
