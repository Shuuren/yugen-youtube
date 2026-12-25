// Decisions: what the viewer settled while browsing, so nothing is asked
// twice. A part that was never decided may speak up at its own moment
// (offers.js, hide-buttons.js, moments.js). Once it has an answer, either
// one, it is quiet. The answer itself is the ordinary setting; `decided` only
// remembers that there is one.
(() => {
  const catalog = globalThis.YUGEN_EXTRAS;
  const sync = globalThis.chrome?.storage?.sync;

  if (!catalog || !sync) return;

  /** @type {DecisionValues} */
  const defaults = {
    extrasOffers: true, animations: true, decided: [], startupMode: 'theater', autoZen: true, hideHeader: true, hideLiveChat: true,
    ...Object.fromEntries(catalog.items.map((item) => [item.key, false]))
  };

  /** @type {DecisionValues} */
  let values = { ...defaults };
  let ready = false;

  /** @type {((changed: string[]) => void)[]} */
  const listeners = [];

  /** @param {DecisionValues} change */
  function save(change) {
    values = { ...values, ...change };
    void sync.set(change).catch((error) => console.error('[Yūgen] Could not save the decision.', error));
  }

  window.yugenDecisions = {
    value: (key) => values[key],
    // An Extra that is on needs no question: it was answered in the popup.
    open: (key) => ready && values.extrasOffers === true && !values.decided.includes(key) && values[key] !== true,
    settle(key, change = {}) {
      const before = Object.fromEntries(Object.keys(change).map((name) => [name, values[name]]));
      save({ ...change, decided: [...values.decided.filter((item) => item !== key), key] });

      return () => save({ ...before, decided: values.decided.filter((item) => item !== key) });
    },
    still: () => values.animations === false || matchMedia('(prefers-reduced-motion: reduce)').matches,
    listen: (listener) => { listeners.push(listener); }
  };

  /** Whatever is stored, or the default for it. @param {string} key @param {*} stored */
  function take(key, stored) {
    if (key === 'decided') values.decided = Array.isArray(stored) ? stored.map(String) : [];
    else if (key === 'startupMode') values[key] = stored === 'zen' ? 'zen' : 'theater';
    else values[key] = stored === true || stored === false ? stored : defaults[key];
  }

  /** @param {string[]} changed */
  const tell = (changed) => listeners.forEach((listener) => listener(changed));

  sync.get(defaults).then((saved) => {
    for (const key of Object.keys(defaults)) take(key, saved[key]);
    ready = true;
    tell([]);
  }, (error) => console.error('[Yūgen] Could not load decisions; nothing is asked.', error));

  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'sync') return;
    const changed = Object.keys(changes).filter((key) => key in defaults);

    if (!changed.length) return;

    for (const key of changed) take(key, changes[key].newValue);
    tell(changed);
  });
})();
