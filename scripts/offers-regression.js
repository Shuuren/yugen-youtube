// Offers: Yūgen offers an Extra only right after the viewer hides that thing
// themselves, three times at most and once per page. A yes switches the Extra
// on, Undo takes back exactly what was done, and the × can stop one or all.
const fs = require('node:fs');

const path = require('node:path');

const vm = require('node:vm');

const root = path.join(__dirname, '..');

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

class Element {
  constructor(name, parts = {}) {
    this.name = name;
    this.parts = parts;
    this.attributes = {};
    this.style = {};
    this.dataset = {};
    this.classes = new Set();
    this.children = [];
    this.isConnected = true;
    this.innerText = '';
    this.offsetHeight = 40;
    this.clicks = 0;
    const { classes } = this;
    this.classList = { add: (item) => classes.add(item), remove: (item) => classes.delete(item), contains: (item) => classes.has(item), toggle: (item, on) => (on ? classes.add(item) : classes.delete(item)) };
  }

  getAttribute(name) { return this.attributes[name] ?? null; }

  querySelector(selector) { return this.parts[selector] || null; }

  closest(selector) { return this.up?.(selector) || null; }

  getBoundingClientRect() { return { top: 0, right: 100, left: 0, bottom: 24, width: 100, height: 24 }; }

  append(child) { this.children.push(child); }

  before(row) { this.row = row; }

  addEventListener() {}

  prepend(child) { this.children.unshift(child); }

  remove() { this.isConnected = false; }

  click() { this.clicks += 1; this.onclick?.(); }
}

async function harness({ stored = {}, kept = {}, pathname = '/watch', search = '?v=one', script = '' } = {}) {
  const listeners = {};
  const storage = [];
  const sync = { ...stored };
  const local = { ...kept };
  const offers = [];
  const location = { pathname, search };

  // YouTube's Hide button on the end screen.
  const press = new Element('button');
  press.attributes['aria-pressed'] = 'false';
  press.innerText = 'Hide';
  press.onclick = () => {
    const hidden = press.attributes['aria-pressed'] === 'true';
    press.attributes['aria-pressed'] = String(!hidden);
    press.innerText = hidden ? 'Hide' : 'Show';
  };

  const player = new Element('player');
  const native = new Element('hide', { button: press });
  native.classes.add('ytp-ce-element-show');
  native.up = (selector) => (selector === '#movie_player' ? player : null);
  press.up = (selector) => (selector.includes('ytp-ce-hide') ? native : null);

  const cancel = new Element('cancel');
  cancel.up = (selector) => (selector.includes('upnext-cancel') ? cancel : null);
  const toggle = new Element('autoplay');
  toggle.attributes['aria-checked'] = 'true';
  toggle.onclick = () => { toggle.attributes['aria-checked'] = String(toggle.attributes['aria-checked'] !== 'true'); };

  const item = new Element('menu item');
  item.up = (selector) => (selector.includes('menu-service-item') ? item : null);
  const shelf = new Element('shelf');
  shelf.parentElement = new Element('section');
  const page = { answered: false };

  const emit = (changes) => storage.forEach((fn) => fn(changes, 'sync'));

  const context = {
    console, location, URLSearchParams, HTMLElement: Element, Element, clearTimeout,
    offerSlide: (_row, _still, change) => change(),
    offerRegroup: (_root, _still, change) => change(),
    offerUnderBar: () => () => {},
    offerCorner: () => {},
    offerRoom: (root) => { root.roomy = true; },
    getComputedStyle: () => ({ direction: 'ltr' }),
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame: (fn) => fn(),
    setTimeout: (fn) => { setImmediate(fn);

 return 0; },
    document: {
      documentElement: new Element('html'),
      createElement: () => new Element('row'),
      querySelector: (selector) => (selector.includes('autonav-toggle') ? toggle : selector === '#movie_player' || selector === 'ytd-watch-flexy[theater]' ? player : selector.includes('is-shorts') && page.answered ? shelf : null),
      addEventListener: (type, fn) => { listeners[type] = fn; }
    },
    createOfferButton(words) {
      const button = { root: new Element('offer'), words, face: words.own ? 'choose' : words.hide ? 'youtube' : 'none', state: {}, setFace(face, state = {}) { button.face = face; button.state = state; }, say(more) { Object.assign(words, more); }, remove() { button.root.remove(); } };
      offers.push(button);

      return button;
    },
    chrome: {
      runtime: { id: 'yugen' },
      storage: {
        sync: {
          get: (defaults) => Promise.resolve({ ...defaults, ...sync }),
          set(change) {
            Object.assign(sync, change);
            queueMicrotask(() => emit(Object.fromEntries(Object.entries(change).map(([key, newValue]) => [key, { newValue }]))));

            return Promise.resolve();
          }
        },
        local: { get: (key) => Promise.resolve({ [key]: local[key] }), set(change) { Object.assign(local, JSON.parse(JSON.stringify(change)));

 return Promise.resolve(); } },
        onChanged: { addListener: (fn) => storage.push(fn) }
      }
    }
  };

  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read('src/extras-catalog.js'), context, { filename: 'src/extras-catalog.js' });
  vm.runInContext(read('src/decisions.js'), context, { filename: 'src/decisions.js' });
  vm.runInContext(read('src/offers.js'), context, { filename: 'src/offers.js' });

  if (script) vm.runInContext(read(script), context, { filename: script });
  await flush();
  await flush();

  const tap = async (target, isTrusted = true) => {
    listeners.click({ target, isTrusted });
    target.click();

    for (let i = 0; i < 4; i += 1) await flush();
  };

  const go = (next) => {
    listeners['yt-navigate-start']();
    location.search = next;
    press.attributes['aria-pressed'] = 'false';
    press.innerText = 'Hide';
  };

  return { offers, sync, local, press, native, cancel, toggle, item, shelf, page, player, tap, go, emit, listeners, context };
}

async function main() {
  // Hide on the end screen: the offer takes YouTube's place, in YouTube's words.
  const end = await harness();
  await end.tap(end.press);
  const [offer] = end.offers;
  assert(end.offers.length === 1 && offer.face === 'choose' && offer.state.native === true, 'pressing Hide made no offer');
  assert(offer.words.hide === 'Hide' && offer.words.show === 'Show', 'the offer does not use the words YouTube shows');
  assert(end.native.classes.has('yugen-offer-stands-in') && end.player.children.includes(offer.root), 'the offer does not stand in for the Hide button');
  assert(end.sync.hideEndScreen === undefined, 'an offer changed a setting before an answer');

  // Yes, Undo, Show.
  offer.words.press('this');
  await flush();
  assert(offer.root.isConnected, 'the answer closed its own Undo');
  assert(end.sync.hideEndScreen === true && offer.face === 'yes', 'a yes did not switch the Extra on');
  offer.words.press('undo');
  assert(end.sync.hideEndScreen === false && end.sync.decided.length === 0 && offer.face === 'choose', 'Undo did not take the answer back');
  offer.words.press('show');

  for (let i = 0; i < 3; i += 1) await flush();
  assert(end.press.attributes['aria-pressed'] === 'false' && !end.native.classes.has('yugen-offer-stands-in') && !offer.root.isConnected, 'Show did not hand back to YouTube');

  // Hidden again on the same video: the same offer, and it does not count twice.
  await end.tap(end.press);
  assert(end.offers.length === 2 && end.local.extrasOffersMemory.asked.hideEndScreen === 1, 'hiding it again did not bring the offer back');
  await end.tap(end.cancel);
  assert(end.offers.length === 2, 'a second Extra was offered during one video');

  for (const [index, video] of ['?v=two', '?v=three', '?v=four', '?v=five'].entries()) {
    end.go(video);
    await end.tap(end.press);
    assert(end.offers.length === Math.min(index + 3, 4), `offer ${index + 2} broke the limit of three`);
  }

  assert(end.local.extrasOffersMemory.asked.hideEndScreen === 3, 'the count on this computer is wrong');

  // Answered on a different tab while this question was open.
  const other = await harness();
  await other.tap(other.press);
  other.emit({ decided: { newValue: ['hideEndScreen'] } });
  assert(!other.offers[0].root.isConnected && !other.native.classes.has('yugen-offer-stands-in'), 'another tab left a stale question');

  for (const yes of [false, true]) {
    const changed = await harness();
    await changed.tap(changed.press);
    const [answer] = changed.offers;
    answer.words.press(yes ? 'this' : 'any');
    await flush();
    assert(answer.root.isConnected, 'the answer lost its Undo');
    changed.emit({ hideEndScreen: { newValue: !yes } });
    assert(!answer.root.isConnected, 'the answer contradicted the popup');
  }

  // A temporary Hide lasts only until the row leaves, even if the write fails.
  for (const fails of [false, true]) {
    const page = await harness({ script: 'src/hide-buttons.js' });
    const part = new Element('description');
    part.up = (selector) => (selector.includes('#description') ? part : null);
    page.listeners.pointerover({ target: part });
    const [hide] = page.offers;

    if (fails) page.context.chrome.storage.sync.set = async () => { throw new Error('decision write failed'); };

    hide.words.press('this');
    assert(part.classes.has('yugen-part-hidden'), 'Hide did not take effect at once');

    if (fails) page.emit({ decided: { newValue: ['hideComments'] } });
    await flush();

    if (fails) assert(page.context.yugenDecisions.open('hideDescription') && !page.context.yugenDecisions.open('hideComments') && !hide.root.isConnected, 'a failed write kept the answer or lost a newer one');
    else hide.words.gone();
    assert(!part.classes.has('yugen-part-hidden'), 'the description stayed hidden after the row left');
  }

  // YouTube moves the recommendations to its other column with the window's width: the button goes along.
  {
    const page = await harness({ script: 'src/hide-buttons.js' });
    const part = new Element('related');
    const columns = [new Element('below'), new Element('secondary')];
    const before = [];
    part.up = (selector) => (selector.includes('#related') ? part : null);
    part.before = (row) => { row.parentElement = part.parentElement; before.push(row); };

    part.parentElement = columns[0];
    page.listeners.pointerover({ target: part });
    assert(page.offers[0].root.roomy, 'the button did not look how much room the window has');
    page.listeners.pointerover({ target: part });
    assert(before.length === 1, 'the button was put in its place again and again');
    part.parentElement = columns[1];
    page.listeners.pointerover({ target: part });
    assert(before.length === 2 && before[1] === before[0] && before[1].parentElement === columns[1] && page.offers.length === 1, 'the button stayed in the old column');
  }

  // The page never grows wider than the window for the ×: it keeps to the room there is, and follows the window.
  {
    let resized;
    let ended = false;
    const html = { clientWidth: 985 };
    const window = {};
    const context = { window, document: { documentElement: html, addEventListener() {} }, HTMLElement: Element, Element, getComputedStyle: () => ({ marginRight: '-20px' }), ResizeObserver: class { constructor(fn) { resized = fn; } observe() {} disconnect() { ended = true; } } };
    vm.runInNewContext(read('src/offer-leaving.js'), context);
    const root = new Element('offer');
    const row = new Element('row');
    const set = {};
    Object.assign(root, { offsetWidth: 139, offsetLeft: 826, offsetParent: row, parentElement: row });
    Object.assign(row, { offsetLeft: 24, offsetParent: null });
    root.style.setProperty = (name, value) => { set[name] = value; };

    Object.defineProperty(root, 'isConnected', { value: true, writable: true });
    window.offerRoom(root);
    assert(set['--room'] === '16px', `16 px beside the column, not ${set['--room']}`);
    html.clientWidth = 960;
    resized();
    assert(set['--room'] === '0px' && !ended, 'the room did not follow the window');
    root.isConnected = false;
    resized();
    assert(ended, 'a button that is gone was still measured');
    assert(/margin-right: calc\(-1 \* clamp\(0px, var\(--room, 100vw\) - 4px, var\(--away\)\)\)/.test(read('src/offers.css')), 'the × may come out further than there is room');
  }

  // What an answer hides or brings back is there in the same task, before the
  // setting is saved: the page made room first, and then jumped once more.
  {
    const page = await harness({ script: 'src/hide-buttons.js' });
    const seen = [];
    page.context.yugenExtra = (key, value) => seen.push([key, value]);
    const part = new Element('description');
    part.up = (selector) => (selector.includes('#description') ? part : null);
    page.listeners.pointerover({ target: part });
    const [hide] = page.offers;
    hide.words.press('this');
    assert(seen.length === 1 && String(seen[0]) === 'hideDescription,true', 'Hide waited for the setting to be saved');
    await flush();
    hide.words.press('undo');
    assert(seen.length === 2 && String(seen[1]) === 'hideDescription,false' && !part.classes.has('yugen-part-hidden'), 'Undo waited for the setting to be saved');
    await flush();
    page.context.chrome.storage.sync.set = async () => { throw new Error('decision write failed'); };

    hide.words.press('this');
    await flush();
    assert(String(seen[2]) === 'hideDescription,true' && String(seen[3]) === 'hideDescription,false', 'a failed write left the part hidden');
  }

  // Nothing without a real press, when the Extra is on, when it is switched off, or once it was decided.
  const script = await harness();
  await script.tap(script.press, false);
  const already = await harness({ stored: { hideEndScreen: true } });
  await already.tap(already.press);
  const off = await harness({ stored: { extrasOffers: false } });
  await off.tap(off.press);
  const decided = await harness({ stored: { decided: ['hideEndScreen'] } });
  await decided.tap(decided.press);
  assert([script, already, off, decided].every((page) => page.offers.length === 0 && !page.native.classes.has('yugen-offer-stands-in')), 'it asked when it should stay quiet');

  // No is an answer: kept, never asked again, and it can be undone.
  const no = await harness();
  await no.tap(no.press);
  const [asked] = no.offers;
  asked.words.press('any');
  assert(asked.face === 'kept' && no.sync.decided[0] === 'hideEndScreen' && !no.sync.hideEndScreen, 'a no was not kept');
  no.go('?v=two');
  await no.tap(no.press);
  assert(no.offers.length === 1, 'it asked again after a no');
  asked.words.press('undo');
  assert(asked.face === 'choose' && no.sync.decided.length === 0, 'a no could not be undone');

  // Autoplay: Undo also puts back YouTube's own switch, which extras.js turned off.
  const next = await harness();
  await next.tap(next.cancel);
  const [auto] = next.offers;
  assert(auto?.face === 'choose' && auto.words.about === 'autoplay', 'Cancel made no offer');
  auto.words.press('this');
  next.toggle.attributes['aria-checked'] = 'false';
  auto.words.press('undo');
  assert(next.sync.disableAutoplay === false && next.toggle.attributes['aria-checked'] === 'true', 'Undo left autoplay off');

  // Shorts: only once YouTube has answered, and Undo keeps its place after the shelf is gone.
  const home = await harness({ pathname: '/', search: '' });
  await home.tap(home.item);
  assert(home.offers.length === 0, 'any menu item on Home made an offer');
  home.page.answered = true;
  const answered = await harness({ pathname: '/', search: '' });
  answered.item.onclick = () => { answered.page.answered = true; };

  await answered.tap(answered.item);
  const [shorts] = answered.offers;
  assert(shorts?.face === 'choose' && shorts.words.about === 'Shorts', 'Show fewer Shorts made no offer');
  const [row] = answered.shelf.parentElement.children;
  shorts.words.press('this');
  assert(answered.sync.hideShorts === true && row.style.height === '40px', 'the row did not keep its place');
  shorts.words.press('undo');
  assert(row.style.height === '', 'Undo left an empty row');

  // An offer is for an Extra that exists, and the popup can name every one of them.
  const source = read('src/offers.js');
  const offered = Array.from(source.matchAll(/^ {4}(\w+): \{ ask: /gm), ([, key]) => key);
  assert(offered.length === 6 && offered.every((key) => read('popup/offers.js').includes(`${key}: `) && read('src/extras-catalog.js').includes(`key: '${key}'`)), 'an offer has no Extra, or no name in the popup');

  // A music video that opens with a Mix beside it is not a Mix.
  const rules = read('src/extras-catalog.js').match(/'[^'\n]*start_radio=1[^'\n]*'/g) || [];
  assert(rules.length === 2 && rules.every((rule) => rule.includes('yt-collections-stack')), 'Hide Mixes would hide ordinary videos');

  // Every question has a name for Ask again in the popup.
  const names = read('popup/offers.js');
  const questions = Array.from(read('src/moments.js').matchAll(/^ {4}(\w+): \{ ask: /gm), ([, key]) => key);
  const own = Array.from(read('src/hide-buttons.js').matchAll(/key: '(\w+)'/g), ([, key]) => key);
  assert(questions.length === 8 && [...questions, ...own].every((key) => names.includes(`${key}: `)), 'a question has no name in the popup');

  // Three questions a day, whatever they are about. A new day has room again.
  const full = await harness({ kept: { extrasOffersMemory: { asked: { useT: 1, hideShorts: 1, hideMixes: 1 }, day: new Date().toDateString(), today: 3 } } });
  await full.tap(full.press);
  const tomorrow = await harness({ kept: { extrasOffersMemory: { asked: { useT: 1 }, day: 'yesterday', today: 3 } } });
  await tomorrow.tap(tomorrow.press);
  assert(full.offers.length === 0 && tomorrow.offers.length === 1 && tomorrow.local.extrasOffersMemory.today === 1, 'the limit for a day does not hold, or does not end');

  // A standalone invitation takes one of today's questions.
  for (const today of [2, 3]) {
    const invitation = await harness({ script: 'src/moments.js', stored: { autoZen: false }, kept: { extrasOffersMemory: { day: new Date().toDateString(), today } } });
    assert(invitation.offers.length === 3 - today && invitation.local.extrasOffersMemory.today === 3, 'Try ignored the daily limit');
  }

  const third = await harness({ script: 'src/moments.js', kept: { extrasOffersMemory: { day: new Date().toDateString(), today: 2 } } });
  const [theater] = third.offers;
  theater.words.press('this');
  await flush();
  theater.words.gone();
  assert(theater.root.isConnected && theater.words.choices[0] === 'Try' && third.local.extrasOffersMemory.today === 3, 'Try after Yes counted as another question');

  // A standalone Try and a Back question cannot both start on the same video.
  const standalone = await harness({ script: 'src/moments.js', stored: { autoZen: false } });
  standalone.offers[0].words.stop(false);
  standalone.offers[0].words.gone();
  standalone.context.yugenReturn('video', true);
  assert(standalone.offers.length === 1, 'a second question followed a dismissed Try');

  // On a slow page the player comes after the question is due: it waits.
  const slow = await harness({ script: 'src/moments.js', stored: { autoZen: false, decided: ['startInTheater', 'startInYugen'] } });
  const { document: late } = slow.context;
  const find = late.querySelector;
  late.querySelector = (selector) => (selector === '#movie_player' ? null : find(selector));
  slow.context.yugenReturn('video', true);
  await flush();
  assert(slow.offers.length === 0, 'it asked without a player');
  late.querySelector = find;
  await flush();
  await flush();
  assert(slow.offers.length === 1, 'the question was lost because the player came late');

  // The ×: about this, or about anything. Either can be taken back, and neither changes the Extra.
  const crossed = await harness();
  await crossed.tap(crossed.press);
  const back = crossed.offers[0].words.stop(false);
  assert(crossed.sync.decided[0] === 'hideEndScreen' && !crossed.sync.hideEndScreen, 'the × did not stop this one');
  back();
  const again = crossed.offers[0].words.stop(true);
  assert(crossed.sync.decided.length === 0 && crossed.sync.extrasOffers === false, 'the × did not stop everything');
  crossed.go('?v=two');
  await crossed.tap(crossed.press);
  assert(crossed.offers.length === 1, 'it asked after everything was stopped');
  again();
  assert(crossed.sync.extrasOffers === true, 'stopping everything could not be undone');

  // Every suggestion has an ×.
  for (const file of ['src/offers.js', 'src/hide-buttons.js', 'src/moments.js']) {
    const text = read(file);
    assert((text.match(/createOfferButton\(/g) || []).length === (text.match(/\bstop: \(all\) =>/g) || []).length, `${file} has a suggestion without an ×`);
  }

  // Once it left by itself YouTube's button has its place back, and the answer stays.
  const left = await harness();
  await left.tap(left.press);
  left.offers[0].words.press('any');
  left.offers[0].words.gone();
  assert(!left.offers[0].root.isConnected && !left.native.classes.has('yugen-offer-stands-in') && left.sync.decided[0] === 'hideEndScreen', 'an answered button did not make way');

  // Yūgen was updated while the page stayed open: nothing can be saved there. A question leaves, and none is asked.
  for (const late of [false, true]) {
    const cut = await harness();
    await cut.tap(cut.press);
    const [stuck] = cut.offers;

    const throws = () => { throw new Error('Extension context invalidated.'); };

    cut.context.chrome.storage.sync.set = throws;
    cut.context.chrome.storage.local.set = throws;
    cut.context.chrome.runtime.id = undefined;

    if (late) stuck.words.press('this');
    else cut.listeners.pointerover({ target: stuck.root });
    await flush();
    await flush();
    assert(!stuck.root.isConnected, `a question stayed on a page that cannot save the answer (${late ? 'pressed' : 'pointed at'})`);
    assert(cut.sync.hideEndScreen === undefined && !cut.context.yugenDecisions.value('hideEndScreen') && !cut.context.yugenDecisions.open('hideEndScreen'), 'a page that cannot save still asks');
  }

  // The switch is a setting: saved, exported and on by default.
  assert(/id="extrasOffers"/.test(read('popup/popup.html')) && /extrasOffers: true/.test(read('popup/transfer.js')), 'the switch is missing from the popup or the settings file');
  // The top bar waits while a button on the video is reached for. A button that goes lets it go too: the pointer may not move again.
  {
    let left = 0;
    const player = new Element('player');
    const queue = new Element('queue');
    player.parts['.ytp-playlist-menu-button'] = queue;
    player.getBoundingClientRect = () => ({ left: 0, right: 1440 });
    let mirrored = false;

    class HTMLElement {}

    const context = { HTMLElement, AbortController, clearTimeout, setTimeout, queueMicrotask, performance, document: { addEventListener() {} }, getComputedStyle: () => ({ direction: mirrored ? 'rtl' : 'ltr' }), yugenBarLeft: () => { left += 1; } };
    context.window = context;
    vm.runInNewContext(read('src/offer-leaving.js'), context, { filename: 'src/offer-leaving.js' });
    const button = new Element('offer');
    const release = context.offerUnderBar(button);
    button.classList.add('yugen-aimed');
    release();
    assert(!button.classList.contains('yugen-aimed') && !left, 'the bar was let go while the button was still there');
    await flush();
    assert(left === 1, 'the bar waits for a button that is gone');

    // YouTube in Arabic or Hebrew has its buttons on the left, and the title where ours stood.
    queue.getBoundingClientRect = () => ({ left: 1392, right: 1428, width: 36 });
    context.offerCorner(button, player);
    assert(button.style.right === '56px' && button.style.left === 'auto', 'the button is not beside the queue button');
    mirrored = true;
    queue.getBoundingClientRect = () => ({ left: 12, right: 48, width: 36 });
    context.offerCorner(button, player);
    assert(button.style.left === '56px' && button.style.right === 'auto', 'the button covers the title of a page written from the right');

    // YouTube's "i" button comes and goes by its inline style, and ours makes room for it.
    let changed = () => {};

    let watching = false;
    Object.assign(context, { MutationObserver: class { constructor(run) { changed = run; } observe() { watching = true; } disconnect() { watching = false; } } });
    const card = Object.assign(new HTMLElement(), { isConnected: true, style: { display: 'none' } });
    const question = new Element('offer');
    question.classList.add('makes-room');
    Object.defineProperty(question, 'parentElement', { value: { querySelector: (selector) => (selector === '.ytp-cards-button' ? card : null) } });
    const end = context.offerUnderBar(question);
    assert(watching && !question.classList.contains('beside-card'), 'the button made room for nothing');
    card.style.display = '';
    changed();
    assert(question.classList.contains('beside-card'), 'the button covers the "i" button');
    card.style.display = 'none';
    changed();
    assert(!question.classList.contains('beside-card'), 'the button kept its distance from nothing');
    end();
    assert(!watching, 'a button that left still watches the player');
  }

  // YouTube writes an inline style at every move of its playhead. Asked about inside :has(), each restyled the whole page.
  for (const file of fs.readdirSync(path.join(__dirname, '../src')).filter((name) => name.endsWith('.css'))) {
    const text = read(`src/${file}`);

    for (let at = text.indexOf(':has('); at >= 0; at = text.indexOf(':has(', at + 1)) {
      let end = at + 5;

      for (let depth = 1; depth; end += 1) depth += { '(': 1, ')': -1 }[text[end]] || 0;
      assert(!text.slice(at, end).includes('[style'), `${file} looks at inline styles inside ${text.slice(at, end)}`);
    }
  }

  console.log('Offers regression passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
