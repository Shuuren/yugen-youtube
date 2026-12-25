// Extras, Ask again: what Yūgen no longer offers on YouTube, and the way back.
// src/offers.js counts on this computer; clearing the count starts it over.
(() => {
  const MEMORY = 'extrasOffersMemory';

  // As offers.js names them, and its limit.
  const NAMES = Object.entries({ hideEndScreen: 'end screens', disableAutoplay: 'autoplay', hideShorts: 'Shorts', hideMerch: 'shopping', hideInfoCards: 'info cards', hideMixes: 'Mixes' });

  const LIMIT = 3;

  const again = document.getElementById('offers-again');
  const quiet = document.getElementById('offers-quiet');
  const local = globalThis.chrome?.storage?.local;

  if (!again || !quiet || !local) return;

  async function show() {
    /** @type {{never?: string[], asked?: Record<string, number>}} */
    const stored = (await local.get(MEMORY))[MEMORY] || {};
    const names = NAMES.flatMap(([key, name]) => (stored.never?.includes(key) || (stored.asked?.[key] || 0) >= LIMIT ? [name] : []));
    again.hidden = !names.length;
    quiet.textContent = `No longer asks about ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]}`;
  }

  again.addEventListener('click', async () => {
    await local.remove(MEMORY);
    document.getElementById('extrasOffers')?.focus();
    await show();
  });

  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[MEMORY]) void show();
  });

  void show();
})();
