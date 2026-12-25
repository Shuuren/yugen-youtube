// Offers: right after someone hides something on YouTube themselves, Yūgen
// offers the Extra that always does it. Never before, and never on its own.
//
// Up to three times for each Extra and once per video; hiding it again after
// Show brings the same question back. Leaving it alone is no answer. Yes and
// no both are, and neither is asked again (decisions.js).
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const decisions = window.yugenDecisions;
  const local = globalThis.chrome?.storage?.local;

  if (!catalog || !decisions || !local) return;

  const LIMIT = 3;

  // How often each was asked, on this computer only. Not a setting: never exported.
  const MEMORY = 'extrasOffersMemory';

  /** @type {Record<string, {ask: string, done: string, kept: string, about: string}>} */
  const WORDS = {
    hideEndScreen: { ask: 'Always hide?', done: 'Always hidden', kept: 'End screens stay', about: 'end screens' },
    disableAutoplay: { ask: 'Turn off autoplay?', done: 'Autoplay is off', kept: 'Autoplay stays on', about: 'autoplay' },
    hideShorts: { ask: 'Hide all Shorts?', done: 'Shorts are hidden', kept: 'Shorts stay', about: 'Shorts' },
    hideMerch: { ask: 'Always hide?', done: 'Shopping is hidden', kept: 'Shopping stays', about: 'shopping' },
    hideInfoCards: { ask: 'Hide all cards?', done: 'Cards are hidden', kept: 'Info cards stay', about: 'info cards' },
    hideMixes: { ask: 'Hide all Mixes?', done: 'Mixes are hidden', kept: 'Mixes stay', about: 'Mixes' }
  };

  const HIDE_BUTTON = '.ytp-ce-hide-button-container';

  const CANCEL_BUTTON = '.ytp-autonav-endscreen-upnext-cancel-button';

  const SHORTS_ANSWERED = 'ytd-rich-shelf-renderer[is-shorts][is-dismissed]';

  const SHOP_ANSWERED = 'ytd-merch-shelf-renderer[is-dismissed]';

  const CARD = '.ytp-cards-teaser';

  const CARD_CLOSE = '.ytp-cards-teaser-close-button';

  const MIX = 'ytd-rich-item-renderer:has(yt-collections-stack):has(a[href*="start_radio=1"])';

  const MENU_ITEM = 'ytd-menu-service-item-renderer, yt-list-item-view-model, tp-yt-paper-item';

  /** @type {Record<string, number>} */
  let asked = {};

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
    return askedOn === page() ? askedFor === key : (asked[key] || 0) < LIMIT;
  }

  function remember() {
    void local.set({ [MEMORY]: { asked } }).catch(() => {});
  }

  function close() {
    open?.remove();
    open = null;
  }

  const autoplayToggle = () => document.querySelector(catalog.autoplayToggle);

  /**
   * @param {string} key
   * @param {{hide?: string, show?: string, eye?: Element|null, native?: HTMLElement|null, place: (root: HTMLElement) => () => void, shown?: () => boolean, turned?: (on: boolean) => void}} scene
   */
  function start(key, { hide = '', show = '', eye = null, native = null, place, shown = () => false, turned = () => {} }) {
    close();
    // The viewer's own press comes before anything Yūgen wanted to ask.
    document.querySelector('.yugen-moment')?.remove();

    let undo = () => {};

    // Autoplay belongs to the viewer's account. Undo puts back what a yes changed.
    let autoplayWasOn = false;

    const button = window.createOfferButton({
      ...WORDS[key], hide, show, eye, choices: ['Yes', 'No'], still: decisions.still,
      press(part) {
        if (part === 'show') {
          native?.querySelector('button')?.click();
          button.setFace('youtube');
          // YouTube's own button takes its place back once ours looks like it.
          window.setTimeout(() => { if (open?.button === button && button.face === 'youtube') close(); }, decisions.still() ? 0 : 720);
        } else if (part === 'this') {
          autoplayWasOn = key === 'disableAutoplay' && autoplayToggle()?.getAttribute('aria-checked') === 'true';
          undo = decisions.settle(key, { [key]: true });
          button.setFace('yes');
          turned(true);
        } else if (part === 'any') {
          undo = decisions.settle(key);
          button.setFace('kept');
        } else if (part === 'undo') {
          const wasYes = button.face === 'yes';
          undo();

          if (wasYes) {
            turned(false);
            const toggle = autoplayToggle();

            if (autoplayWasOn && toggle instanceof HTMLElement && toggle.getAttribute('aria-checked') === 'false') toggle.click();
          }

          button.setFace('choose', { native: shown() });
        }
      }
    });

    if (askedOn !== page()) {
      askedOn = page();
      askedFor = key;
      asked[key] = (asked[key] || 0) + 1;
      remember();
    }

    const displace = place(button.root);
    open = {
      key, button, native,
      remove() {
        displace();
        button.root.remove();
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

          return () => {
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
        root.style.top = '12px';
        root.style.right = '12px';
        root.classList.add('with-controls', 'makes-room');
        player.append(root);

        return () => {};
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

  /** YouTube's Hide in the shop's menu leaves nothing behind. Ours stands where the shop was. @param {number} tries */
  function shop(tries) {
    const shelf = document.querySelector(SHOP_ANSWERED);

    if (shelf) {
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
    } else if (tries > 0) {
      window.setTimeout(() => shop(tries - 1), 150);
    }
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
        root.style.right = `${frame.right - box.right}px`;
        player.append(root);

        return () => {};
      }
    });
  }

  /** "Not interested" on a Mix: YouTube puts its answer in the Mix's place. @param {HTMLElement} item @param {number} tries */
  function notThisMix(item, tries) {
    const grid = item.closest('ytd-rich-grid-renderer');

    if (grid instanceof HTMLElement && item.isConnected && !item.querySelector('yt-collections-stack')) {
      const box = item.getBoundingClientRect();
      const frame = grid.getBoundingClientRect();
      const spot = document.createElement('div');
      spot.className = 'yugen-offer-spot';
      spot.style.top = `${box.top - frame.top + 12}px`;
      spot.style.left = `${box.right - frame.left - 12}px`;
      start('hideMixes', {
        // On the grid, not in the Mix: a yes takes every Mix away, this one's place too.
        place(root) {
          root.classList.add('large');
          spot.append(root);
          grid.append(spot);

          return () => spot.remove();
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
      else if (location.pathname === '/watch' && mayAsk('hideMerch') && !document.querySelector(SHOP_ANSWERED)) shop(20);
    } else {
      mix = null;
    }
  }, true);

  document.addEventListener('yt-navigate-start', close);

  /** @param {{asked?: Record<string, number>}} [stored] */
  function recall(stored = {}) {
    asked = { ...stored.asked };
  }

  local.get(MEMORY).then((kept) => recall(kept[MEMORY]), () => {});

  // Asked again from the popup, or answered in another tab.
  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[MEMORY]) recall(changes[MEMORY].newValue);
  });
})();
