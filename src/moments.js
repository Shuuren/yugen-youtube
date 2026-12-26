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
    startInTheater: { ask: 'Always start in theater?', done: 'Starts in theater', kept: 'YouTube decides', about: 'theater', change: { autoZen: true, startupMode: 'theater', theaterOnLoad: true }, otherwise: { autoZen: false } },
    startInYugen: { ask: 'Always start in Yūgen?', done: 'Starts in Yūgen', kept: `${SHIFT_T} brings it back`, about: 'Yūgen mode', change: { autoZen: true, startupMode: 'zen', theaterOnLoad: true } },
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

  // The invitation was pressed, and Yūgen mode is on its way.
  let tried = false;

  // The video that already had its question.
  let askedOn = '';

  /** @type {{key: string, button: OfferButton, turn: (name: string) => void}|null} */
  let open = null;

  const isYugen = () => page.classList.contains('ytzt-watch-page');

  const player = () => document.querySelector('#movie_player');

  const video = () => new URLSearchParams(location.search).get('v') || location.pathname;

  const answered = () => ['yes', 'kept', 'stopped'].includes(open?.button.face || '');

  function close() {
    open?.button.remove();
    open = null;
  }

  /** From the right, clear of the queue button of Yūgen mode. The "i" button comes and goes: offers.css makes room for it. @param {Element} host */
  function corner(host) {
    const edge = host.getBoundingClientRect().right;
    const queue = host.querySelector('.ytp-playlist-menu-button')?.getBoundingClientRect();

    return queue?.width && queue.right > edge - 160 ? Math.round(edge - queue.left) : 8;
  }

  /** @param {string} name @param {OfferButton} button @param {(name: string) => void} turn */
  function place(name, button, turn) {
    const host = player();

    // One thing at a time: a question waits for its answer. An answer makes way for the next question.
    if (open && (!open.button.root.isConnected || answered())) close();

    if (!host || host.querySelector(':scope > .yugen-offer') || host.classList.contains('ad-showing')) return false;
    button.root.classList.add('yugen-moment', 'makes-room');
    button.root.classList.toggle('lowered', page.classList.contains('ytzt-reveal-header'));
    button.root.style.right = `${corner(host)}px`;
    host.append(button.root);
    open = { key: name, button, turn };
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

    if (!suggest(name)) return;
    askedOn = video();
    decisions.asked(name, { daily: !follows });
  }

  /** @param {string} name */
  function wordsOf(name) {
    if (name === 'try') return { ask: 'Yūgen mode', done: '', kept: '', about: 'Yūgen mode', choices: ['Try', ''] };
    const { ask: line, done, kept, about } = QUESTIONS[name];

    return { ask: line, done, about, choices: ['Yes', 'No'], kept: name === 'startInYugen' && decisions.value('zenShortcut') === 't' ? `${T} brings it back` : kept };
  }

  const mayInvite = (follows = false) => decisions.may('startInYugen', { daily: !follows }) && hints < HINT_LIMIT && !isYugen() && location.pathname === '/watch';

  /** One button on the video. After a yes it can turn into the next suggestion. @param {string} first */
  function suggest(first) {
    let now = first;
    let undo = () => {};

    // Theater is settled, so Yūgen mode can be tried right away. Yūgen mode on every video is worth the easier key.
    function next() {
      if (button.face !== 'yes') return '';

      if (now === 'startInTheater' && mayInvite(true)) return 'try';

      return now === 'startInYugen' && isYugen() && decisions.value('zenShortcut') !== 't' && decisions.may('useT', { daily: false }) ? 'useT' : '';
    }

    const press = () => {
      // Pressed twice, it would be off again.
      if (tried) return;
      tried = true;
      window.yugenToggle?.();
      window.setTimeout(() => { tried = false; }, 2000);
    };

    /** @param {string} name */
    function turn(name) {
      now = name;
      undo = () => {};

      if (open?.button === button) open.key = name;
      button.root.classList.toggle('yugen-try', name === 'try');
      button.say(wordsOf(name));
      button.setFace('choose');

      if (name === 'try') invited();
      else decisions.asked(name, { daily: false });
    }

    const button = window.createOfferButton({
      ...wordsOf(first), hide: '', show: '', eye: null, still: decisions.still,
      press(part) {
        if (part === 'undo') {
          undo();
          button.setFace('choose');
        } else if (now === 'try') {
          press();
        } else {
          undo = decisions.settle(now, part === 'this' ? QUESTIONS[now].change : QUESTIONS[now].otherwise);
          button.setFace(part === 'this' ? 'yes' : 'kept');
        }
      },
      // No more invitations is no more about starting in it either.
      stop: (all) => (all ? decisions.stop() : decisions.settle(now === 'try' ? 'startInYugen' : now)),
      stays: () => Boolean(next()),
      gone() {
        const following = next();

        if (following) turn(following);
        else if (open?.button === button) close();
        else button.remove();
      }
    });

    button.root.classList.add('tucks');
    button.root.classList.toggle('yugen-try', first === 'try');
    // All of the invitation presses it, but for its ×.
    button.root.addEventListener('click', (event) => {
      if (now === 'try' && button.face === 'choose' && event.target instanceof Element && !event.target.closest('button')) press();
    });

    if (!place(first, button, turn)) return false;
    requestAnimationFrame(() => button.setFace('choose'));

    return true;
  }

  function invited() {
    hints += 1;
    void local.set({ [HINTS]: hints }).catch(() => {});
  }

  function invite() {
    if (askedOn === video() || !mayInvite() || !suggest('try')) return;
    askedOn = video();
    invited();
    decisions.asked('try');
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

    const asking = open?.button.face === 'choose' || open?.button.face === 'which';

    if (left && asking) close();

    if (entered) {
      // The invitation turns into its question. Anything else that was asked is about the other view.
      const trying = open?.key === 'try' ? open : null;

      if (!trying && asking) close();

      // The change of mode is let finish first.
      window.setTimeout(() => {
        tried = false;

        if (!isYugen()) return;
        const byItself = decisions.value('startupMode') === 'zen' && decisions.value('autoZen') === true;

        if (trying && trying === open) {
          if (trying.button.face === 'choose' && decisions.may('startInYugen', { daily: false })) trying.turn('startInYugen');
          else if (!answered()) close();
        } else if (!byItself && decisions.may('startInYugen')) {
          // Started by itself: nothing was tried.
          ask('startInYugen');
        } else if (!decisions.may('startInYugen', { daily: false }) && !(byItself && decisions.open('startInYugen')) && decisions.value('zenShortcut') !== 't') {
          // Asked before, and here again: the easier key may be welcome.
          ask('useT');
        }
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
    if (open && answered() === decisions.open(open.key === 'try' ? 'startInYugen' : open.key)) close();
  });
})();
