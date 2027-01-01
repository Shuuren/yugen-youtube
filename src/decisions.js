// Decisions: what the viewer settled while browsing, so nothing is asked
// twice. A part that was never decided may speak up at its own moment
// (offers.js, hide-buttons.js, moments.js). Once it has an answer, either
// one, it is quiet. The answer itself is the ordinary setting; `decided` only
// remembers that there is one.
//
// Leaving a question alone is no answer, but three times is enough: it stops
// and the setting stays as it is. No more than three questions a day.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const sync = globalThis.chrome?.storage?.sync;
  const local = globalThis.chrome?.storage?.local;

  if (!catalog || !sync || !local) return;

  const PER_QUESTION = 3;

  const PER_DAY = 3;

  // How often each was asked, on this computer only. Not a setting: never exported.
  const MEMORY = 'extrasOffersMemory';

  /** @type {DecisionValues} */
  const defaults = {
    extrasOffers: true, animations: true, decided: [], startupMode: 'theater', zenShortcut: 'shift-t', autoZen: true, theaterOnLoad: false, hideHeader: true, hideLiveChat: true,
    closeChatInTheater: false, videoReturnEnabled: true, timeReturnEnabled: true,
    ...Object.fromEntries(catalog.items.map((item) => [item.key, false]))
  };

  /** @type {DecisionValues} */
  let values = { ...defaults };
  let ready = false;
  let cut = false;

  /** @type {{asked: Record<string, number>, ignored: Record<string, number>, day: string, today: number}} */
  let memory = { asked: {}, ignored: {}, day: '', today: 0 };

  /** @type {((changed: string[]) => void)[]} */
  const listeners = [];

  const day = () => new Date().toDateString();

  // When Yūgen is updated, pages that were open keep this script but lose the
  // storage: a write throws instead of failing later.
  /** @param {chrome.storage.StorageArea} area @param {Record<string, *>} change */
  const write = async (area, change) => area.set(change);

  /** @param {Partial<typeof memory>} [stored] */
  function recall(stored = {}) {
    memory = { asked: { ...stored.asked }, ignored: { ...stored.ignored }, day: stored.day || '', today: Number(stored.today) || 0 };
  }

  /** @param {Partial<typeof memory>} change */
  function remember(change) {
    memory = { ...memory, ...change };
    void write(local, { [MEMORY]: memory }).catch(() => {});
  }

  // An answer could not be kept on such a page, so its questions leave and
  // none is asked until it is loaded again. Everything else goes on working.
  function retire() {
    if (!ready || globalThis.chrome?.runtime?.id) return false;
    ready = false;
    cut = true;
    tell([]);

    return true;
  }

  // Before the question comes out or is pressed: this script is the first to hear of it.
  for (const type of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(type, retire, { capture: true, passive: true });

  /** @type {Map<string, DecisionValues>} */
  const latest = new Map();

  /** @param {DecisionValues} change */
  function save(change) {
    const before = values;
    values = { ...values, ...change };
    const keys = Object.keys(change);

    for (const key of keys) latest.set(key, change);
    void write(sync, change).catch((error) => {
      const restore = keys.filter((key) => latest.get(key) === change);

      for (const key of restore) {
        take(key, before[key]);
        window.yugenExtra?.(key, before[key] === true);
      }

      if (retire()) return;
      console.error('[Yūgen] Could not save the decision.', error);

      if (restore.length) tell(restore);
    });
  }

  // An Extra that is on needs no question: it was answered in the popup.
  /** @param {string} key */
  const open = (key) => !retire() && ready && values.extrasOffers === true && !values.decided.includes(key) && values[key] !== true;

  window.yugenDecisions = {
    value: (key) => values[key],
    open,
    agrees(key, face) {
      if (cut) return false;

      if (face === 'yes') return values[key] === true;

      if (face === 'kept' || face === 'stopped') return !open(key) && values[key] !== true;

      return open(key);
    },
    may: (key, { daily = true } = {}) => open(key) && (memory.asked[key] || 0) < PER_QUESTION && (!daily || memory.day !== day() || memory.today < PER_DAY),
    asked(key, { daily = true } = {}) {
      const today = memory.day === day() ? memory.today : 0;
      remember({ asked: { ...memory.asked, [key]: (memory.asked[key] || 0) + 1 }, day: day(), today: daily ? today + 1 : today });
    },
    ignored(key) {
      const times = (memory.ignored[key] || 0) + 1;
      remember({ ignored: { ...memory.ignored, [key]: times } });

      return times;
    },
    settle(key, change = {}) {
      const before = Object.fromEntries(Object.keys(change).map((name) => [name, values[name]]));
      save({ ...change, decided: [...values.decided.filter((item) => item !== key), key] });

      return () => save({ ...before, decided: values.decided.filter((item) => item !== key) });
    },
    stop() {
      save({ extrasOffers: false });

      return () => save({ extrasOffers: true });
    },
    still: () => values.animations === false || matchMedia('(prefers-reduced-motion: reduce)').matches,
    listen: (listener) => { listeners.push(listener); }
  };

  /** Whatever is stored, or the default for it. @param {string} key @param {*} stored */
  function take(key, stored) {
    latest.delete(key);

    if (key === 'decided') values.decided = Array.isArray(stored) ? stored.map(String) : [];
    else if (key === 'startupMode') values[key] = stored === 'zen' ? 'zen' : 'theater';
    else if (key === 'zenShortcut') values[key] = stored === 't' ? 't' : 'shift-t';
    else values[key] = stored === true || stored === false ? stored : defaults[key];
  }

  /** @param {string[]} changed */
  const tell = (changed) => listeners.forEach((listener) => listener(changed));

  /** @returns {Promise<Record<string, *>>} */
  const kept = () => local.get(MEMORY).catch(() => ({}));

  Promise.all([sync.get(defaults), kept()]).then(([saved, counts]) => {
    for (const key of Object.keys(defaults)) take(key, saved[key]);
    recall(counts[MEMORY]);
    ready = true;
    tell([]);
  }, (error) => console.error('[Yūgen] Could not load decisions; nothing is asked.', error));

  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    // Asked in another tab, or Ask again in the popup.
    if (area === 'local' && changes[MEMORY]) recall(changes[MEMORY].newValue);

    if (area !== 'sync') return;
    const changed = Object.keys(changes).filter((key) => key in defaults);

    if (!changed.length) return;

    for (const key of changed) take(key, changes[key].newValue);
    tell(changed);
  });
})();
