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
})();
