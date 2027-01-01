// Help and about: two ways to report, one press each. Both open with a short
// report filled in, in plain lines: a link has no room for the whole file
// that Advanced → Copy report makes, and people read it before they send it.
(() => {
  const github = document.getElementById('report-github');

  const email = document.getElementById('report-email');

  const version = document.getElementById('about-version');

  const transfer = window.yugenTransfer;

  const pageState = window.yugenPageState;

  if (!(github instanceof HTMLAnchorElement) || !(email instanceof HTMLAnchorElement) || !version || !transfer || !pageState) return;

  const number = chrome.runtime?.getManifest?.().version || '';

  version.textContent = `Version ${number}. Free and open source`;

  const links = { github, email };
  const [GITHUB, EMAIL] = [github.href, email.href];

  // GitHub asks people to sign in first and puts the whole link inside another
  // one, which makes it longer again. Past this it would be refused.
  const ROOM = 1500;

  /** "Chrome 159 on macOS" */
  function browser() {
    const agent = navigator.userAgentData;
    const brands = (agent?.brands || []).filter((item) => !/not.*brand/i.test(item.brand));
    const own = brands.find((item) => item.brand !== 'Chromium') || brands[0];

    return own ? `${own.brand} ${own.version} on ${agent?.platform || 'an unknown system'}` : navigator.userAgent;
  }

  function changedSettings() {
    const now = transfer.pick(window.getPopupSettings());
    const defaults = transfer.defaults();

    const changed = Object.keys(defaults).filter((key) => JSON.stringify(now[key]) !== JSON.stringify(defaults[key]))
      .map((key) => `${key} ${[now[key]].flat().join(' ') || 'none'}`);

    return changed.length ? changed.join(', ') : 'none';
  }

  /** @param {PageReport|null} page */
  function pageLines(page) {
    if (!page) return ['Page: no YouTube page answered (none open, or not reloaded since an update)'];

    if (!page.watchPage) return ['Page: YouTube, not a video'];
    const missing = page.checks.filter((check) => check.required && !check.found).map((check) => check.label);
    const box = (/** @type {number[]} */ [x, y, width, height]) => `${width} x ${height} at ${x}, ${y}`;

    return [
      `Page: Yūgen mode ${page.zen ? 'on' : 'off'}, ${[...page.player, page.fullscreen && 'full screen', page.ended && 'video ended'].filter(Boolean).join(', ')}`,
      `Window: ${page.viewport[0]} x ${page.viewport[1]}, scale ${page.viewport[2]}, scrolled ${page.scrolled}`,
      page.stage && page.picture && `Player: ${box(page.stage)}. Picture: ${box(page.picture)}`,
      missing.length && `Missing: ${missing.join(', ')}`,
      `Other extensions seen: ${page.extensions?.join(', ') || 'none'}`
    ].filter(Boolean);
  }

  async function fill() {
    const lines = [`Yūgen ${number}`, `Settings changed: ${changedSettings()}`, ...pageLines(await pageState())];
    const report = lines.join('\n').slice(0, ROOM);

    // The names are the form's own fields (.github/ISSUE_TEMPLATE/bug.yml).
    links.github.href = `${GITHUB}&browser=${encodeURIComponent(browser())}&report=${encodeURIComponent(report)}`;
    links.email.href = `${EMAIL}&body=${encodeURIComponent(`What happened?\n\n\n\nPictures help.\n\n${browser()}\n${report}`)}`;
  }

  document.querySelector('[data-open="help"]')?.addEventListener('click', () => void fill());
})();
