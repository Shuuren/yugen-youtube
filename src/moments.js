// Yūgen's own settings, asked about when they matter instead of in the popup:
// the first video opened in theater, Yūgen mode once it was tried, the top bar
// and live chat once they were brought out or closed, the Back buttons once
// they were used. One of these for each video, on the video itself, so it
// comes and goes with the player's controls until it has its answer.
(() => {
  const decisions = window.yugenDecisions;
  const local = globalThis.chrome?.storage?.local;

  if (!decisions || !local) return;

  // How many videos invited to try Yūgen mode. On this computer only.
  const HINTS = 'yugenHints';

  const HINT_LIMIT = 3;

  // Passed over on this many videos, a Back button is asked about too.
  const IGNORED = 3;

  // Long enough to be read before it goes with the controls.
  const READ = 6000;

  const page = document.documentElement;

  /** Drawn as a key (offer-text.js). @param {string} name */
  const key = (name) => `\u2060${name}\u2060`;

  const T = key('T');

  const SHIFT_T = `${key('Shift')} ${T}`;

  /** @type {Record<string, {ask: string, done: string, kept: string, about: string, change?: DecisionValues, otherwise?: DecisionValues}>} */
  const QUESTIONS = {
    startInTheater: { ask: 'Always start in theater?', done: 'Starts in theater', kept: 'YouTube decides', about: 'starting in theater', change: { autoZen: true, startupMode: 'theater', theaterOnLoad: true }, otherwise: { autoZen: false } },
    startInYugen: { ask: 'Always start in Yūgen?', done: 'Starts in Yūgen', kept: `${SHIFT_T} brings it back`, about: 'starting in Yūgen', change: { autoZen: true, startupMode: 'zen', theaterOnLoad: true } },
    useT: { ask: `Use ${T} for Yūgen?`, done: `${T} turns on Yūgen`, kept: `It stays ${SHIFT_T}`, about: 'the T key', change: { zenShortcut: 't' } },
    keepTopBar: { ask: 'Keep the top bar?', done: 'Top bar stays', kept: 'Shows at the top edge', about: 'the top bar', change: { hideHeader: false } },
    keepLiveChat: { ask: 'Keep live chat open?', done: 'Live chat stays open', kept: 'Closed on start', about: 'live chat', change: { hideLiveChat: false } },
    closeLiveChat: { ask: 'Always close live chat?', done: 'Live chat stays closed', kept: 'Live chat stays open', about: 'live chat in theater', change: { closeChatInTheater: true } },
    keepVideoReturn: { ask: 'Keep Back to video?', done: 'Back to video stays', kept: 'Back to video is off', about: 'Back to video', otherwise: { videoReturnEnabled: false } },
    keepTimeReturn: { ask: 'Keep Back to timestamp?', done: 'Back to timestamp stays', kept: 'Back to timestamp is off', about: 'Back to timestamp', otherwise: { timeReturnEnabled: false } }
  };

  let hints = 0;
  let timer = 0;
  let waiting = 0;

  // Yūgen mode was turned on with the invitation.
  let tried = false;

  // The video that already had its question.
  let askedOn = '';

  /** @type {{key: string, button: OfferButton}|null} */
  let open = null;

  const isYugen = () => page.classList.contains('ytzt-watch-page');

  const player = () => document.querySelector('#movie_player');

  const video = () => new URLSearchParams(location.search).get('v') || location.pathname;

  const answered = () => open?.button.face === 'yes' || open?.button.face === 'kept';

  function close() {
    open?.button.remove();
    open = null;
  }

  /** From the right, clear of the queue button of Yūgen mode. The "i" button comes and goes: offers.css makes room for it. @param {Element} host */
  function corner(host) {
    const edge = host.getBoundingClientRect().right;
    const queue = host.querySelector('.ytp-playlist-menu-button')?.getBoundingClientRect();

    return queue?.width && queue.right > edge - 160 ? Math.round(edge - queue.left + 8) : 12;
  }

  /** @param {string} name @param {OfferButton} button */
  function place(name, button) {
    const host = player();

    // One thing at a time: a question waits for its answer. An answer makes way for the next question.
    if (open && (!open.button.root.isConnected || answered())) close();

    if (!host || host.querySelector(':scope > .yugen-offer') || host.classList.contains('ad-showing')) return false;
    button.root.classList.add('yugen-moment', 'makes-room');
    button.root.classList.toggle('lowered', page.classList.contains('ytzt-reveal-header'));
    button.root.style.right = `${corner(host)}px`;
    host.append(button.root);
    open = { key: name, button };
    window.setTimeout(() => button.root.classList.add('with-controls'), READ);

    return true;
  }

  /** @param {string} name @param {boolean} [follows] It belongs to what was just pressed: not one more question for this video or this day. */
  function ask(name, follows = false) {
    window.clearTimeout(waiting);

    if (!decisions.may(name, { daily: !follows }) || (!follows && askedOn === video()) || (open?.key === name && open.button.root.isConnected)) return;

    // An ad, a full screen or a tab in the back: it waits, as long as it is still about this video and this view.
    if (document.hidden || document.fullscreenElement || player()?.classList.contains('ad-showing')) {
      const [here, yugen] = [video(), isYugen()];
      waiting = window.setTimeout(() => { if (video() === here && isYugen() === yugen) ask(name, follows); }, 1000);

      return;
    }

    const { change, otherwise, ...words } = QUESTIONS[name];
    let undo = () => {};

    if (name === 'startInYugen' && decisions.value('zenShortcut') === 't') words.kept = `${T} brings it back`;

    const button = window.createOfferButton({
      ...words, hide: '', show: '', eye: null, choices: ['Yes', 'No'], still: decisions.still,
      press(part) {
        if (part === 'undo') {
          undo();
          button.setFace('choose');
        } else {
          undo = decisions.settle(name, part === 'this' ? change : otherwise);
          button.setFace(part === 'this' ? 'yes' : 'kept');
        }
      },
      gone() {
        const yes = button.face === 'yes';

        if (open?.button === button) close();
        else button.remove();

        // Theater is settled: the next thing can be tried right away, on this video.
        if (name === 'startInTheater' && yes) opened(8, 600);

        // Yūgen mode on every video is worth the easier key.
        if (name === 'startInYugen' && yes && isYugen() && decisions.value('zenShortcut') !== 't') ask('useT', true);
      }
    });

    if (!place(name, button)) return;
    askedOn = video();
    decisions.asked(name, { daily: !follows });
    requestAnimationFrame(() => button.setFace('choose'));
  }

  // An invitation, not a question: one button, and all of the pill presses it.
  function invite() {
    if (!decisions.may('startInYugen', { daily: false }) || hints >= HINT_LIMIT || isYugen() || location.pathname !== '/watch') return;

    const button = window.createOfferButton({ hide: '', show: '', eye: null, ask: 'Yūgen mode', done: '', about: 'Yūgen mode', choices: ['Try', ''], still: decisions.still, press() {} });

    button.root.classList.add('yugen-try');
    button.root.addEventListener('click', () => {
      tried = true;
      close();
      window.yugenToggle?.();
    });

    if (!place('try', button)) return;
    requestAnimationFrame(() => button.setFace('choose'));
    hints += 1;
    void local.set({ [HINTS]: hints }).catch(() => {});
  }

  /** What a video that just opened has to say, if anything. @param {number} [tries] @param {number} [wait] */
  function opened(tries = 8, wait = 2500) {
    window.clearTimeout(timer);

    if (location.pathname !== '/watch' || !(decisions.open('startInTheater') || decisions.open('startInYugen'))) return;
    timer = window.setTimeout(() => {
      if (open?.button.root.isConnected || isYugen()) return;
      const theater = decisions.may('startInTheater') && decisions.value('autoZen') && decisions.value('startupMode') === 'theater';

      // The tab is in the back, an ad is playing, or the video fills the screen: later. Theater may still be on its way.
      if (document.hidden || document.fullscreenElement || player()?.classList.contains('ad-showing')) {
        opened(tries);
      } else if (theater && !document.querySelector('ytd-watch-flexy[theater]')) {
        if (tries > 0) opened(tries - 1);
      } else if (theater) {
        ask('startInTheater');
      } else {
        invite();
      }
    }, wait);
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

      const invited = tried;
      tried = false;

      // The change of mode is let finish first.
      window.setTimeout(() => {
        if (!isYugen()) return;
        const byItself = decisions.value('startupMode') === 'zen' && decisions.value('autoZen') === true;

        // Started by itself: nothing was tried.
        if (!byItself && decisions.may('startInYugen', { daily: !invited })) ask('startInYugen', invited);
        // Asked before, and here again: the easier key may be welcome.
        else if (!decisions.may('startInYugen', { daily: false }) && !(byItself && decisions.open('startInYugen')) && decisions.value('zenShortcut') !== 't') ask('useT');
      }, 900);
    } else if (bar && decisions.value('hideHeader')) {
      ask('keepTopBar');
    } else if (chat && decisions.value('hideLiveChat')) {
      ask('keepLiveChat');
    }
  }

  // Live chat closed in theater with YouTube's own button. In Yūgen mode it has its own setting.
  let navigated = 0;

  /** @type {Element|null} */
  let host = null;

  const chats = new MutationObserver(() => {
    const frame = host?.querySelector('ytd-live-chat-frame#chat');

    // Not one that leaves with its video, or that Yūgen closed itself.
    if (!host || host.hasAttribute('live-chat-present-and-expanded') || !host.hasAttribute('theater') || !frame?.hasAttribute('collapsed')) return;

    if (!isYugen() && performance.now() - navigated > 3000 && !document.fullscreenElement && !decisions.value('closeChatInTheater')) ask('closeLiveChat');
  });

  function watchChat() {
    const next = location.pathname === '/watch' ? document.querySelector('ytd-watch-flexy') : null;

    if (next === host) return;
    chats.disconnect();
    host = next;

    if (host) chats.observe(host, { attributes: true, attributeFilter: ['live-chat-present-and-expanded'] });
  }

  // Which Back button was passed over on which video.
  /** @type {Set<string>} */
  const passed = new Set();

  // From the Back buttons (watch-returns.js): used, or passed over.
  /** @type {Window['yugenReturn']} */
  window.yugenReturn = (which, used) => {
    const name = which === 'video' ? 'keepVideoReturn' : 'keepTimeReturn';

    if (!decisions.may(name)) return;

    if (used) {
      ask(name);
    } else if (!passed.has(name + video())) {
      passed.add(name + video());

      if (decisions.ignored(name) >= IGNORED) ask(name);
    }
  };

  new MutationObserver(changed).observe(page, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('yt-navigate-start', () => {
    navigated = performance.now();
    close();
  });
  document.addEventListener('yt-navigate-finish', () => {
    navigated = performance.now();
    watchChat();
    opened();
  });

  local.get(HINTS).then((stored) => { hints = Number(stored?.[HINTS]) || 0; }, () => {});
  globalThis.chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[HINTS]) hints = Number(changes[HINTS].newValue) || 0;
  });
  decisions.listen((keys) => {
    if (!keys.length) opened();

    // Answered in the popup or another tab, or everything was switched off.
    if (open && !answered() && !decisions.open(open.key === 'try' ? 'startInYugen' : open.key)) close();
  });
})();
