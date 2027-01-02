// Offers: right after someone hides something on YouTube themselves, Yūgen
// offers the Extra that always does it. Never before, and never on its own.
//
// Once per video; hiding it again after Show brings the same question back.
// decisions.js knows how often it may ask, and that an answer is the end of it.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const decisions = window.yugenDecisions;

  if (!catalog || !decisions) return;

  /** @type {Record<string, {ask: string, done: string, kept: string, about: string}>} */
  const WORDS = {
    hideEndScreen: { ask: 'Always hide end screens?', done: 'End screens are hidden', kept: 'End screens stay', about: 'end screens' },
    disableAutoplay: { ask: 'Turn off autoplay?', done: 'Autoplay is off', kept: 'Autoplay stays on', about: 'autoplay' },
    hideShorts: { ask: 'Hide all Shorts?', done: 'Shorts are hidden', kept: 'Shorts stay', about: 'Shorts' },
    hideMerch: { ask: 'Hide shopping and donations?', done: 'Shopping and donations are hidden', kept: 'Shopping and donations stay', about: 'shopping' },
    hideInfoCards: { ask: 'Hide all info cards?', done: 'Info cards are hidden', kept: 'Info cards stay', about: 'info cards' },
    hideMixes: { ask: 'Hide all Mixes?', done: 'Mixes are hidden', kept: 'Mixes stay', about: 'Mixes' }
  };

  const HIDE_BUTTON = '.ytp-ce-hide-button-container';

  const CANCEL_BUTTON = '.ytp-autonav-endscreen-upnext-cancel-button';

  const SHORTS_ANSWERED = 'ytd-rich-shelf-renderer[is-shorts][is-dismissed]';

  const SHOP = 'ytd-merch-shelf-renderer';

  const SHOP_ANSWERED = `${SHOP}[is-dismissed]`;

  const CARD = '.ytp-cards-teaser';

  const CARD_CLOSE = '.ytp-cards-teaser-close-button';

  const MIX = 'ytd-rich-item-renderer:has(yt-collections-stack):has(a[href*="start_radio=1"])';

  const MENU_ITEM = 'ytd-menu-service-item-renderer, yt-list-item-view-model, tp-yt-paper-item';

  // The page that already had its offer, and for what.
  let askedOn = '';
  let askedFor = '';

  // The Mix whose menu was opened last: the menu itself stands elsewhere on the page.
  /** @type {HTMLElement|null} */
  let mix = null;

  /** @type {{key: string, button: OfferButton, native: HTMLElement|null, remove: () => void}|null} */
  let open = null;

  const page = () => location.pathname + (new URLSearchParams(location.search).get('v') || '');

  /** @param {string} key */
  function mayAsk(key) {
    if (!decisions.open(key)) return false;

    // Hidden, shown and hidden again: the same question, not a new one.
    return askedOn === page() ? askedFor === key : decisions.may(key);
  }

  function close() {
    open?.remove();
    open = null;
  }

  const autoplayToggle = () => document.querySelector(catalog.autoplayToggle);

  /**
   * @param {string} key
   * @param {{hide?: string, show?: string, eye?: Element|null, native?: HTMLElement|null, beside?: Element|null, place: (root: HTMLElement) => () => void, shown?: () => boolean, turned?: (on: boolean) => void}} scene
   */
  function start(key, { hide = '', show = '', eye = null, native = null, beside = null, place, shown = () => false, turned = () => {} }) {
    close();
    // The viewer's own press comes before anything Yūgen wanted to ask.
    window.yugenMomentEnds?.();

    let undo = () => {};

    // Autoplay belongs to the viewer's account. Undo puts back what a yes changed.
    let autoplayWasOn = false;

    const button = window.createOfferButton({
      ...WORDS[key], hide, show, eye, choices: ['Yes', 'No'], still: decisions.still,
      stop: (all) => (all ? decisions.stop() : decisions.settle(key)),
      press(part) {
        if (part === 'show') {
          native?.querySelector('button')?.click();
          button.setFace('youtube');
          // YouTube's own button takes its place back once ours looks like it.
          window.setTimeout(() => { if (open?.button === button && button.face === 'youtube') close(); }, decisions.still() ? 0 : 460);
        } else if (part === 'this') {
          autoplayWasOn = key === 'disableAutoplay' && autoplayToggle()?.getAttribute('aria-checked') === 'true';
          undo = decisions.settle(key, { [key]: true });
          button.setFace('yes');
          // Together, so that what goes and what keeps its place are one change.
          window.offerRegroup(button.root, decisions.still(), () => {
            window.yugenExtra?.(key, true);
            turned(true);
          }, beside);
        } else if (part === 'any') {
          undo = decisions.settle(key);
          button.setFace('kept');
        } else if (part === 'undo') {
          const wasYes = button.face === 'yes';
          undo();

          if (wasYes) {
            window.offerRegroup(button.root, decisions.still(), () => {
              window.yugenExtra?.(key, false);
              turned(false);
            }, beside);
            const toggle = autoplayToggle();

            if (autoplayWasOn && toggle instanceof HTMLElement && toggle.getAttribute('aria-checked') === 'false') toggle.click();
          }

          button.setFace('choose', { native: shown() });
        }
      },
      // A row of ours closes, and what is below it comes up.
      gone() {
        const row = button.root.closest('.yugen-offer-row');

        if (open?.button !== button) button.remove();
        else if (row instanceof HTMLElement) window.offerSlide(row, decisions.still(), close);
        else close();
      }
    });

    // On end screens it stands where YouTube's button was, at the very edge, and under the pointer that pressed it: the × is out.
    button.root.classList.toggle('tucks', !native);

    if (askedOn !== page()) {
      askedOn = page();
      askedFor = key;
      decisions.asked(key);
    }

    const displace = place(button.root);
    window.offerRoom(button.root);
    open = {
      key, button, native,
      remove() {
        displace();
        button.remove();
      }
    };

    // One frame as it was, so the change has somewhere to start.
    requestAnimationFrame(() => button.setFace('choose', { native: shown() }));
  }

  /** @param {HTMLElement} native YouTube's container of the Hide button. */
  function endScreen(native) {
    const player = native.closest('#movie_player');
    const press = native.querySelector('button');

    if (!player || !press) return;
    const hide = press.innerText.trim();
    const box = press.getBoundingClientRect();
    const frame = player.getBoundingClientRect();
    const eye = press.querySelector('svg');

    // After YouTube's own handler, before the next frame.
    window.setTimeout(() => {
      if (press.getAttribute('aria-pressed') !== 'true') return;
      start('hideEndScreen', {
        hide, show: press.innerText.trim(), eye, native,
        shown: () => native.isConnected && press.isConnected && press.getAttribute('aria-pressed') === 'true' && native.classList.contains('ytp-ce-element-show'),
        place(root) {
          root.style.top = `${box.top - frame.top}px`;
          root.style.right = `${frame.right - box.right}px`;
          native.classList.add('yugen-offer-stands-in');
          root.classList.add('with-controls');
          player.append(root);

          // The video ends or is wound back and YouTube takes its button away: Show has nothing left to press.
          const watch = new MutationObserver(() => {
            if (open?.button.root === root && open.button.face === 'choose' && !native.classList.contains('ytp-ce-element-show')) open.button.setFace('choose');
          });

          watch.observe(native, { attributes: true, attributeFilter: ['class'] });

          const release = window.offerUnderBar(root);

          return () => {
            release();
            watch.disconnect();
            native.classList.remove('yugen-offer-stands-in');
          };
        }
      });
    }, 0);
  }

  function autoplay() {
    const player = document.querySelector('#movie_player');

    if (!player) return;
    start('disableAutoplay', {
      place(root) {
        root.style.top = '14px';
        window.offerCorner(root, player);
        root.classList.add('with-controls', 'makes-room');
        player.append(root);

        return window.offerUnderBar(root);
      }
    });
  }

  /** YouTube answers "Show fewer Shorts" in place of the shelf, a moment after the press. @param {number} tries */
  function shorts(tries) {
    const shelf = document.querySelector(SHORTS_ANSWERED);

    if (shelf instanceof HTMLElement && shelf.parentElement && shelf.offsetHeight) {
      const parent = shelf.parentElement;
      const row = document.createElement('div');
      row.className = 'yugen-offer-row';
      const tall = shelf.offsetHeight;
      // On the line of YouTube's own Undo.
      const line = (shelf.querySelector('#dismissed button') || shelf).getBoundingClientRect();
      const middle = line.top + line.height / 2 - shelf.getBoundingClientRect().top;
      start('hideShorts', {
        place(root) {
          root.classList.add('large');
          root.style.top = `${middle - 16}px`;
          row.append(root);
          parent.prepend(row);

          return () => row.remove();
        },
        // The shelf goes with its answer in it. The row keeps the space, so nothing jumps and Undo stays.
        turned(on) { row.style.height = on ? `${tall}px` : ''; }
      });
    } else if (tries > 0) {
      window.setTimeout(() => shorts(tries - 1), 150);
    }
  }

  /** YouTube's Hide in the shop's menu leaves nothing behind. Ours stands where the shop was, from the same frame on: any later, and the page would close up and open again. */
  function shop() {
    const watch = new MutationObserver(() => {
      const shelf = document.querySelector(SHOP_ANSWERED);

      if (!shelf) return;
      watch.disconnect();
      const row = document.createElement('div');
      row.className = 'yugen-offer-row';
      row.style.height = '48px';
      start('hideMerch', {
        place(root) {
          root.classList.add('large');
          root.style.top = '8px';
          row.append(root);
          shelf.before(row);

          return () => row.remove();
        }
      });
    });

    for (const shelf of document.querySelectorAll(SHOP)) watch.observe(shelf, { attributes: true, attributeFilter: ['is-dismissed'] });
    window.setTimeout(() => watch.disconnect(), 3000);
  }

  /** @param {Element} card */
  function infoCard(card) {
    const player = card.closest('#movie_player');

    if (!player) return;
    const box = card.getBoundingClientRect();
    const frame = player.getBoundingClientRect();
    start('hideInfoCards', {
      place(root) {
        root.classList.add('with-controls', 'makes-room');
        root.style.top = `${box.top - frame.top + (box.height - 24) / 2}px`;
        window.offerCorner(root, player);
        player.append(root);

        return window.offerUnderBar(root);
      }
    });
  }

  /** "Not interested" on a Mix: YouTube puts its answer in the Mix's place. @param {HTMLElement} item @param {number} tries */
  function notThisMix(item, tries) {
    const grid = item.closest('ytd-rich-grid-renderer');

    if (grid instanceof HTMLElement && item.isConnected && !item.querySelector('yt-collections-stack')) {
      const spot = document.createElement('div');
      spot.className = 'yugen-offer-spot';

      // By layout, not by what is on screen: the Mix may be on its way somewhere.
      const put = () => {
        if (!item.offsetHeight) return;
        let [top, left] = [12, item.offsetWidth - 12];

        for (let at = /** @type {Element|null} */ (item); at instanceof HTMLElement && at !== grid && grid.contains(at); at = at.offsetParent) {
          top += at.offsetTop;
          left += at.offsetLeft;
        }

        spot.style.top = `${top}px`;
        spot.style.left = `${left}px`;
      };

      // Another window size, other columns.
      const sizes = new ResizeObserver(put);
      start('hideMixes', {
        beside: item,
        turned: put,
        // On the grid, not in the Mix: a yes takes every Mix away, this one's place too.
        place(root) {
          root.classList.add('large');
          spot.append(root);
          grid.append(spot);
          put();
          sizes.observe(grid);

          return () => {
            sizes.disconnect();
            spot.remove();
          };
        }
      });
    } else if (tries > 0 && item.isConnected) {
      window.setTimeout(() => notThisMix(item, tries - 1), 150);
    }
  }

  // Only the viewer's own presses count.
  document.addEventListener('click', (event) => {
    const target = event.target;

    if (!event.isTrusted || !(target instanceof Element)) return;
    const native = target.closest(HIDE_BUTTON);
    const card = target.closest(CARD_CLOSE) && target.closest(CARD);
    const inMix = target.closest(MIX);

    if (native instanceof HTMLElement) {
      if (native.querySelector('button')?.getAttribute('aria-pressed') === 'false' && mayAsk('hideEndScreen')) endScreen(native);
    } else if (target.closest(CANCEL_BUTTON)) {
      if (mayAsk('disableAutoplay')) window.setTimeout(autoplay, 0);
    } else if (card) {
      if (mayAsk('hideInfoCards')) infoCard(card);
    } else if (inMix instanceof HTMLElement) {
      mix = target.closest('button') ? inMix : null;
    } else if (target.closest(MENU_ITEM)) {
      const opened = mix;
      mix = null;

      if (opened && mayAsk('hideMixes')) notThisMix(opened, 20);
      else if (location.pathname === '/' && mayAsk('hideShorts') && !document.querySelector(SHORTS_ANSWERED)) shorts(20);
      else if (location.pathname === '/watch' && mayAsk('hideMerch') && !document.querySelector(SHOP_ANSWERED)) shop();
    } else {
      mix = null;
    }
  }, true);

  document.addEventListener('yt-navigate-start', close);
  decisions.listen(() => {
    if (open && !decisions.agrees(open.key, open.button.face)) close();
  });
})();
