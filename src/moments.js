// Yūgen's own settings, asked about when they matter instead of in the popup:
// the first video opened in theater, Yūgen mode once it was tried, the top bar
// and live chat once they were brought out. On the video, so it comes and goes
// with the player's controls.
(() => {
  const decisions = window.yugenDecisions;
  const local = globalThis.chrome?.storage?.local;

  if (!decisions || !local) return;

  // How many videos showed the hint to try Yūgen mode. On this computer only.
  const HINTS = 'yugenHints';

  const HINT_LIMIT = 3;

  // Long enough to be read before it goes with the controls.
  const READ = 6000;

  const page = document.documentElement;

  /** @type {Record<string, {ask: string, done: string, kept: string, about: string, change: DecisionValues, otherwise?: DecisionValues}>} */
  const QUESTIONS = {
    startInTheater: { ask: 'Always start in theater?', done: 'Starts in theater', kept: 'YouTube decides', about: 'starting in theater', change: { autoZen: true, startupMode: 'theater' }, otherwise: { autoZen: false } },
    startInYugen: { ask: 'Always start in Yūgen?', done: 'Starts in Yūgen', kept: 'T brings it back', about: 'starting in Yūgen', change: { autoZen: true, startupMode: 'zen' } },
    keepTopBar: { ask: 'Keep the top bar?', done: 'Top bar stays', kept: 'Shows at the top edge', about: 'the top bar', change: { hideHeader: false } },
    keepLiveChat: { ask: 'Keep live chat open?', done: 'Live chat stays open', kept: 'Closed on start', about: 'live chat', change: { hideLiveChat: false } }
  };

  let hints = 0;
  let timer = 0;

  /** @type {{key: string, button: OfferButton}|null} */
  let open = null;

  const isYugen = () => page.classList.contains('ytzt-watch-page');

  const player = () => document.querySelector('#movie_player');

  function close() {
    open?.button.root.remove();
    open = null;
  }

  /** @param {string} key @param {OfferButton} button */
  function place(key, button) {
    const host = player();

    // One thing at a time: a question waits for its answer. An answer makes way for the next question.
    if (open && (!open.button.root.isConnected || open.button.face === 'yes' || open.button.face === 'kept')) close();

    if (!host || host.querySelector(':scope > .yugen-offer') || host.classList.contains('ad-showing')) return false;
    button.root.classList.add('yugen-moment', 'makes-room');
    button.root.classList.toggle('lowered', page.classList.contains('ytzt-reveal-header'));
    host.append(button.root);
    open = { key, button };
    window.setTimeout(() => button.root.classList.add('with-controls'), READ);

    return true;
  }

  /** @param {string} key */
  function ask(key) {
    if (!decisions.open(key) || (open?.key === key && open.button.root.isConnected)) return;
    const { change, otherwise, ...words } = QUESTIONS[key];
    let undo = () => {};

    const button = window.createOfferButton({
      ...words, hide: '', show: '', eye: null, choices: ['Yes', 'No'], still: decisions.still,
      press(part) {
        if (part === 'undo') {
          undo();
          button.setFace('choose');
        } else {
          undo = decisions.settle(key, part === 'this' ? change : otherwise);
          button.setFace(part === 'this' ? 'yes' : 'kept');
        }
      }
    });

    if (place(key, button)) requestAnimationFrame(() => button.setFace('choose'));
  }

  function hint() {
    if (!decisions.open('startInYugen') || hints >= HINT_LIMIT || isYugen()) return;

    const button = window.createOfferButton({
      own: 'Try Yūgen, T', hide: 'Try Yūgen', show: '', eye: null, ask: '', done: '', about: 'Yūgen', still: decisions.still,
      press() {
        close();
        window.yugenToggle?.();
      }
    });

    if (!place('try', button)) return;
    hints += 1;
    void local.set({ [HINTS]: hints }).catch(() => {});
  }

  /** What a video that just opened has to say, if anything. @param {number} [tries] */
  function opened(tries = 8) {
    window.clearTimeout(timer);

    if (location.pathname !== '/watch' || !(decisions.open('startInTheater') || decisions.open('startInYugen'))) return;
    timer = window.setTimeout(() => {
      if (open?.button.root.isConnected || isYugen()) return;
      const theater = decisions.open('startInTheater') && decisions.value('autoZen') && decisions.value('startupMode') === 'theater';

      // An ad is playing, the tab is in the back, or theater is still on its way.
      if (document.hidden || player()?.classList.contains('ad-showing') || (theater && !document.querySelector('ytd-watch-flexy[theater]'))) {
        if (tries > 0) opened(tries - 1);
      } else if (theater) {
        ask('startInTheater');
      } else {
        hint();
      }
    }, 2500);
  }

  const seen = { yugen: false, bar: false, chat: false };

  function changed() {
    const now = { yugen: isYugen(), bar: page.classList.contains('ytzt-reveal-header'), chat: page.classList.contains('ytzt-chat-open') };
    const entered = now.yugen && !seen.yugen;
    const left = !now.yugen && seen.yugen;
    const bar = now.yugen && now.bar && !seen.bar;
    const chat = now.yugen && now.chat && !seen.chat;
    Object.assign(seen, now);

    // It stays down when the bar goes: reaching for it is what closes the bar.
    if (now.bar) open?.button.root.classList.add('lowered');

    if (left && open && open.button.face === 'choose') close();

    if (entered) {
      if (open?.key === 'try' || open?.button.face === 'choose') close();

      // Started by itself: nothing was tried. Otherwise the change of mode is let finish first.
      if (decisions.value('startupMode') !== 'zen' || !decisions.value('autoZen')) window.setTimeout(() => { if (isYugen()) ask('startInYugen'); }, 900);
    } else if (bar && decisions.value('hideHeader')) {
      ask('keepTopBar');
    } else if (chat && decisions.value('hideLiveChat')) {
      ask('keepLiveChat');
    }
  }

  new MutationObserver(changed).observe(page, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('yt-navigate-start', close);
  document.addEventListener('yt-navigate-finish', () => opened());

  local.get(HINTS).then((stored) => { hints = Number(stored?.[HINTS]) || 0; }, () => {});
  decisions.listen((keys) => {
    if (!keys.length) opened();

    // Answered in the popup or another tab, or everything was switched off.
    if (open && open.button.face !== 'yes' && open.button.face !== 'kept' && !decisions.open(open.key === 'try' ? 'startInYugen' : open.key)) close();
  });
})();
