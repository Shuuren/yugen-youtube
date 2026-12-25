// Offers: right after someone hides something on YouTube themselves, Yūgen
// offers the Extra that always does it. Never before, and never on its own.
//
// It asks up to three times for each Extra and once per video. Taking it back
// with Show and hiding again brings the same offer back. Leaving it alone is
// not a no. The × is: for this Extra, or for every offer. The switch
// for all of them is in the Extras folder.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const sync = globalThis.chrome?.storage?.sync;
  const local = globalThis.chrome?.storage?.local;

  if (!catalog || !sync || !local) return;

  const LIMIT = 3;

  // Counts and noes, on this computer only. Not a setting: never exported.
  const MEMORY = 'extrasOffersMemory';

  /** @type {Record<string, {ask: string, done: string, about: string}>} */
  const WORDS = {
    hideEndScreen: { ask: 'Always hide?', done: 'Always hidden', about: 'end screens' },
    disableAutoplay: { ask: 'Turn off autoplay?', done: 'Autoplay is off', about: 'autoplay' },
    hideShorts: { ask: 'Hide all Shorts?', done: 'Shorts are hidden', about: 'Shorts' }
  };

  const HIDE_BUTTON = '.ytp-ce-hide-button-container';

  const CANCEL_BUTTON = '.ytp-autonav-endscreen-upnext-cancel-button';

  const SHORTS_ANSWERED = 'ytd-rich-shelf-renderer[is-shorts][is-dismissed]';

  const MENU_ITEM = 'ytd-menu-service-item-renderer, yt-list-item-view-model, tp-yt-paper-item';

  /** @type {Record<string, boolean>} */
  let settings = { extrasOffers: true, animations: true, ...Object.fromEntries(Object.keys(WORDS).map((key) => [key, false])) };

  /** @type {{asked: Record<string, number>, never: string[]}} */
  let memory = { asked: {}, never: [] };
  let ready = false;

  // The page that already had its offer, and for what.
  let askedOn = '';
  let askedFor = '';

  /** @type {{key: string, button: OfferButton, native: HTMLElement|null, remove: () => void}|null} */
  let open = null;

  const page = () => location.pathname + (new URLSearchParams(location.search).get('v') || '');

  const still = () => settings.animations === false || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** @param {string} key */
  function mayAsk(key) {
    if (!ready || !settings.extrasOffers || settings[key] || memory.never.includes(key)) return false;

    // Hidden, shown and hidden again: the same offer, not a new one.
    return askedOn === page() ? askedFor === key : (memory.asked[key] || 0) < LIMIT;
  }

  /** @param {Record<string, boolean>} change */
  function save(change) {
    Object.assign(settings, change);
    void sync.set(change).catch((error) => console.error('[Yūgen] Could not save the Extra.', error));
  }

  function remember() {
    void local.set({ [MEMORY]: memory }).catch(() => {});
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

    const words = WORDS[key];
    let any = false;
    // Autoplay belongs to the viewer's account. Undo puts back what a yes changed.
    let autoplayWasOn = false;

    const button = window.createOfferButton({
      ...words, hide, show, eye, still,
      press(part) {
        if (part === 'show') {
          native?.querySelector('button')?.click();
          button.setFace('youtube');
          // YouTube's own button takes its place back once ours looks like it.
          window.setTimeout(() => { if (open?.button === button && button.face === 'youtube') close(); }, still() ? 0 : 720);
        } else if (part === 'words') {
          autoplayWasOn = key === 'disableAutoplay' && autoplayToggle()?.getAttribute('aria-checked') === 'true';
          save({ [key]: true });
          button.setFace('yes');
          turned(true);
        } else if (part === 'no') {
          button.setFace('which');
        } else if (part === 'back') {
          button.setFace('ask', { native: shown() });
        } else if (part === 'undo') {
          undo();
        } else {
          any = part === 'any';

          if (any) save({ extrasOffers: false });
          else {
            memory.never.push(key);
            remember();
          }

          button.setFace('stopped', { any });
        }
      }
    });

    function undo() {
      if (button.face === 'yes') {
        save({ [key]: false });
        turned(false);
        const toggle = autoplayToggle();

        if (autoplayWasOn && toggle instanceof HTMLElement && toggle.getAttribute('aria-checked') === 'false') toggle.click();
      } else if (any) {
        any = false;
        save({ extrasOffers: true });
      } else {
        memory.never = memory.never.filter((item) => item !== key);
        remember();
      }

      button.setFace('ask', { native: shown() });
    }

    if (askedOn !== page()) {
      askedOn = page();
      askedFor = key;
      memory.asked[key] = (memory.asked[key] || 0) + 1;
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
    requestAnimationFrame(() => button.setFace('ask', { native: shown() }));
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
          player.append(root);

          // The video ends or is wound back and YouTube takes its button away: Show has nothing left to press.
          const watch = new MutationObserver(() => {
            if (open?.button.root === root && open.button.face === 'ask' && !native.classList.contains('ytp-ce-element-show')) open.button.setFace('ask', { native: false });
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

  // Only the viewer's own presses count.
  document.addEventListener('click', (event) => {
    const target = event.target;

    if (!event.isTrusted || !(target instanceof Element)) return;
    const native = target.closest(HIDE_BUTTON);

    if (native instanceof HTMLElement) {
      if (native.querySelector('button')?.getAttribute('aria-pressed') === 'false' && mayAsk('hideEndScreen')) endScreen(native);
    } else if (target.closest(CANCEL_BUTTON)) {
      if (mayAsk('disableAutoplay')) window.setTimeout(autoplay, 0);
    } else if (location.pathname === '/' && target.closest(MENU_ITEM) && mayAsk('hideShorts') && !document.querySelector(SHORTS_ANSWERED)) {
      shorts(20);
    }
  }, true);

  document.addEventListener('yt-navigate-start', close);

  /** @param {Partial<typeof memory>} [stored] */
  function recall(stored = {}) {
    memory = { asked: { ...stored.asked }, never: [...stored.never || []] };
  }

  Promise.all([sync.get(settings), local.get(MEMORY)]).then(([saved, kept]) => {
    for (const key of Object.keys(settings)) settings[key] = saved[key] === true;
    recall(kept[MEMORY]);
    ready = true;
  }, (error) => console.error('[Yūgen] Could not load offers; none are made.', error));

  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    // Asked again from the popup, or answered in another tab.
    if (area === 'local' && changes[MEMORY]) recall(changes[MEMORY].newValue);

    if (area !== 'sync') return;

    for (const key of Object.keys(settings)) if (changes[key]) settings[key] = changes[key].newValue !== undefined ? changes[key].newValue === true : key === 'extrasOffers' || key === 'animations';

    // Switched back on in the popup: start over, noes included.
    if (changes.extrasOffers?.newValue === true && !open) {
      memory = { asked: {}, never: [] };
      remember();
    }
  });
})();
