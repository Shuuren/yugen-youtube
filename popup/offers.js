// Extras, Ask again: what was decided while browsing, and the way back.
// The answers are the ordinary settings. This only forgets that they were
// given and how often each was asked (src/decisions.js).
(() => {
  const MEMORY = 'extrasOffersMemory';

  const HINTS = 'yugenHints';

  // How often Back to video introduced itself (src/watch-returns.js).
  const INTROS = 'backToVideoIntroCount';

  const NAMES = Object.entries({
    hideEndScreen: 'end screens', disableAutoplay: 'autoplay', hideShorts: 'Shorts', hideMerch: 'shopping', hideInfoCards: 'info cards', hideMixes: 'Mixes',
    hideDescription: 'the description', hideComments: 'comments', hideRelated: 'recommendations', startInTheater: 'theater', startInYugen: 'Yūgen mode', useT: 'the T key', keepTopBar: 'the top bar', keepLiveChat: 'live chat',
    closeLiveChat: 'live chat in theater', keepVideoReturn: 'Back to video', keepTimeReturn: 'Back to timestamp'
  });

  const LIMIT = 3;

  window.yugenOffers = {
    counts: [MEMORY, HINTS, INTROS],
    answers: (keys) => NAMES.flatMap(([key]) => (Array.isArray(keys) && keys.includes(key) ? [key] : []))
  };

  const again = document.getElementById('offers-again');
  const quiet = document.getElementById('offers-quiet');
  const sync = globalThis.chrome?.storage?.sync;
  const local = globalThis.chrome?.storage?.local;

  if (!again || !quiet || !sync || !local) return;

  async function show() {
    /** @type {{decided?: string[]}} */
    const { decided = [] } = await sync.get({ decided: [] });

    /** @type {{asked?: Record<string, number>}} */
    const { asked = {} } = (await local.get(MEMORY))[MEMORY] || {};
    const names = NAMES.flatMap(([key, name]) => (decided.includes(key) || (asked[key] || 0) >= LIMIT ? [name] : []));
    again.hidden = !names.length;
    quiet.textContent = names.length > 3 ? `No longer asks about ${names.length} things` : `No longer asks about ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]}`;
  }

  again.addEventListener('click', async () => {
    await sync.remove('decided');
    await local.remove(window.yugenOffers.counts);
    document.getElementById('extrasOffers')?.focus();
    await show();
  });

  globalThis.chrome.storage.onChanged?.addListener((changes) => {
    if (changes.decided || changes[MEMORY]) void show();
  });

  void show();
})();
