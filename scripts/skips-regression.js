// Undo for skips: what one undo takes back, which seeks are the viewer's, whose
// key a key is, and where a press near a chapter goes. The page is a stand-in;
// the marks are only asked to draw.
const fs = require('node:fs');

const path = require('node:path');

const vm = require('node:vm');

const root = path.join(__dirname, '..');

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const near = (a, b) => Math.abs(a - b) < 0.01;

class Element {
  constructor(classes = '') { this.names = new Set(classes.split(' ')); }

  get classList() { return { contains: (name) => this.names.has(name) }; }

  matches(selector) { return [...this.names].some((name) => name && selector.includes(`.${name}`)); }

  closest(selector) { return this.matches(selector) ? this : null; }

  contains(other) { return other === this; }

  getBoundingClientRect() { return { left: 0, top: 800, width: 1000, height: 6 }; }

  querySelectorAll() { return []; }

  dispatchEvent(event) { this.got = [...(this.got || []), event]; }
}

class Video extends Element {
  constructor() {
    super('html5-main-video');

    Object.assign(this, { duration: 1000, time: 0, paused: false, playbackRate: 1, seeking: false });
  }

  get currentTime() { return this.time; }

  set currentTime(time) {
    this.time = time;
    this.sought?.();
  }
}

function harness({ platform = 'MacIntel', links = [], active = true } = {}) {
  const listeners = {};
  const timers = [];
  let clock = 1000;
  const on = (type, fn) => { (listeners[type] ||= []).push(fn); };

  const send = (type, event) => (listeners[type] || []).forEach((fn) => fn(event));
  const bar = new Element('ytp-progress-bar');
  const player = new Element('movie');
  const video = new Video();
  const drawn = [];
  const reached = [];
  const state = { active, editable: false };
  player.querySelector = (selector) => (selector.includes('video') ? video : selector.includes('progress-bar') ? bar : selector === '.ytp-live' && state.live ? bar : null);

  const context = {
    URLSearchParams, HTMLElement: Element, HTMLVideoElement: Video, Element, Node: Element, WeakSet, Map,
    navigator: { platform },
    location: { search: '?v=one' },
    performance: { now: () => clock },
    setTimeout: (fn, ms) => timers.push({ fn, at: clock + ms }),
    clearTimeout: () => {},
    MouseEvent: class { constructor(type, values) { Object.assign(this, values, { type, isTrusted: false }); } },
    addEventListener: on,
    document: {
      addEventListener: on,
      querySelector: () => player,
      querySelectorAll: (selector) => (selector.includes('ytd-comments') ? [] : links).map((time) => ({ getAttribute: () => `/watch?v=one&t=${time}s` }))
    },
    createSkipMarks: () => ({ draw: (look) => drawn.push(look), say() {}, has: () => false, standsIn: () => true, hold() {}, remove: () => drawn.push(null), spots: () => (time) => time })
  };

  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read('src/skip-rules.js'), context, { filename: 'src/skip-rules.js' });
  vm.runInContext(read('src/skips.js'), context, { filename: 'src/skips.js' });
  const skips = context.createSkips({ active: () => state.active, editable: () => state.editable, still: () => false, timeReturns: () => true, reached: (time) => reached.push(time) });
  skips.bind();
  video.sought = () => send('seeking', { target: video });

  const wait = (ms) => {
    clock += ms;

    for (const timer of timers.filter((item) => item.at <= clock)) {
      timers.splice(timers.indexOf(timer), 1);
      timer.fn();
    }
  };

  return {
    skips, video, player, bar, state, reached, drawn, wait, rules: context.yugenSkipRules,
    look: () => (drawn.length ? drawn.at(-1) : { back: [], forward: [], gone: [], clears: false }),
    /** Plays on, a quarter of a second at a time. */
    play(seconds) {
      for (let i = 0; i < seconds * 4; i += 1) {
        wait(250);
        video.time += 0.25;
        send('timeupdate', { target: video });
      }
    },
    /** A key, and where YouTube seeks for it. */
    key(key, to, more = {}) {
      const event = { key, isTrusted: true, stopped: false, target: player, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...more };
      send('keydown', event);

      if (to !== undefined) video.currentTime = to;

      return event;
    },
    mouse(type, x, y = 803, target = bar) {
      const event = { type, clientX: x, clientY: y, button: 0, buttons: 1, isTrusted: true, target, stopImmediatePropagation() { this.stopped = true; } };
      send(type, event);

      return event;
    },
    touch: (type) => send(type, { type, isTrusted: true, target: bar, touches: [{ clientY: 803 }] }),
    click: (target) => send('click', { isTrusted: true, target })
  };
}

function testRules() {
  const page = harness();
  page.video.time = 60;
  page.play(1);

  for (const to of [300, 500, 200, 700]) {
    page.key('5', to);
    page.play(1);
  }

  assert(page.look().back.length === 1 && near(page.look().back[0], 61), 'skips made while looking for a place are more than one undo');
  page.key('z', undefined, { metaKey: true });
  assert(near(page.video.time, 61) && near(page.look().forward[0], 701), 'undo did not go back to where the viewer was watching');
  assert(near(page.reached[0], 61), 'Back to timestamp was not told about the undo');
  page.key('z', undefined, { metaKey: true, shiftKey: true });
  assert(near(page.video.time, 701), 'redo did not go on');
  page.play(6);
  page.key('2', 200);
  assert(page.look().back.length === 2, 'a place watched for five seconds is no place to go back to');

  // Played up to a place someone left: they are there again.
  const catching = harness();
  catching.video.time = 100;
  catching.play(6);
  catching.key('0', 50);
  assert(catching.look().back.length === 1, 'a skip back left no mark');
  catching.play(60);
  assert(catching.look().back.length === 0, 'a mark stays although the video has played up to it');

  // More than five are too many for a timeline.
  const many = harness();

  for (let at = 1; at <= 8; at += 1) {
    many.play(6);
    many.key('5', at * 100);
  }

  assert(many.look().back.length === 5, 'the timeline fills up with marks');
}

function testNudges() {
  const page = harness();
  page.video.time = 100;
  page.play(1);
  page.key('ArrowLeft', 96);
  assert(!page.look().back.length && !page.look().clears, 'one arrow key left a mark');
  page.key('z', undefined, { metaKey: true });
  assert(near(page.video.time, 101), 'undo does not take one arrow key back');
  page.key('ArrowLeft', 96);
  page.play(6);
  const event = page.key('z', undefined, { metaKey: true });
  assert(!event.prevented && !page.look().clears, 'an arrow key someone stayed with is still a place to go back to');

  for (let i = 1; i <= 4; i += 1) page.key('ArrowLeft', page.video.time - 5);
  assert(page.look().back.length === 1, 'four arrow keys are no skip');
}

function testWhoseSeek() {
  const page = harness();
  page.video.time = 100;
  page.play(6);
  page.video.currentTime = 400;
  assert(!page.look().clears, 'a seek of another extension left a mark');
  page.key('Meta');
  page.video.currentTime = 700;
  assert(!page.look().clears, '⌘ alone made a seek the viewer’s');
  page.key('l');
  page.wait(900);
  page.video.currentTime = 100;
  assert(!page.look().clears, 'a seek long after a key is taken for the key’s');
  page.player.names.add('ad-showing');
  page.key('5', 10);
  page.player.names.delete('ad-showing');
  assert(!page.look().clears, 'a seek in an ad left a mark');
  page.state.live = true;
  page.key('5', 600);
  assert(page.look() === null || !page.look().clears, 'a live stream got a mark');
  page.state.live = false;
  page.play(6);
  page.click(Object.assign(new Element('movie'), { closest: (selector) => (selector === '#movie_player' ? page.player : null) }));
  page.video.currentTime = 20;
  assert(page.look().back.length === 1, 'a press on a button in the player that seeks is no skip');
  page.skips.reset();
  assert(page.look() === null && !page.key('z', undefined, { metaKey: true }).prevented, 'another video starts with the marks of the last');
}

function testKeys() {
  const page = harness();
  page.video.time = 100;
  page.play(6);
  assert(!page.key('z', undefined, { metaKey: true }).prevented, '⌘Z was taken with nothing to undo');
  page.key('5', 500);
  page.state.editable = true;
  assert(!page.key('z', undefined, { metaKey: true }).prevented && near(page.video.time, 500), '⌘Z in a text field moved the video');
  page.state.editable = false;
  assert(!page.key('z', undefined, { ctrlKey: true }).prevented, 'Ctrl+Z was taken on a Mac');
  page.key('z', undefined, { metaKey: true });
  assert(!page.key('y', undefined, { metaKey: true }).prevented, '⌘Y is Chrome’s history on a Mac');

  // Clearing, and bringing back what was cleared until the next skip.
  page.key('Backspace', undefined, { metaKey: true });
  assert(!page.look().clears && page.look().gone.length === 1, '⌘⌫ did not clear');
  page.wait(60000);
  page.key('z', undefined, { metaKey: true });
  assert(page.look().clears, '⌘Z did not bring back what was cleared');
  page.key('Backspace', undefined, { metaKey: true });
  page.key('5', 800);
  page.key('z', undefined, { metaKey: true });
  assert(near(page.video.time, 106.5) || page.video.time < 110, 'after another skip ⌘Z is not about that skip');

  const windows = harness({ platform: 'Win32' });
  windows.video.time = 100;
  windows.play(6);
  windows.key('5', 500);
  assert(!windows.key('z', undefined, { metaKey: true }).prevented && windows.key('z', undefined, { ctrlKey: true }).stopped, 'the key is not Ctrl+Z on Windows');
  assert(windows.key('y', undefined, { ctrlKey: true }).prevented && near(windows.video.time, 500), 'Ctrl+Y does not redo on Windows');

  const off = harness({ active: false });
  off.video.time = 100;
  off.play(6);
  off.key('5', 500);
  assert(!off.key('z', undefined, { metaKey: true }).prevented && off.drawn.every((look) => look === null), 'switched off, or in the default view, it still acts');
  off.state.active = true;
  off.skips.update();
  assert(off.look().back.length === 1, 'in theater again, the marks are gone');
}

function testTimeline() {
  const page = harness({ links: [300] });
  page.video.time = 100;
  page.play(6);
  assert(!page.mouse('mousemove', 320).stopped, 'a move far from a chapter was changed');
  assert(page.mouse('mousemove', 304).stopped && page.bar.got.at(-1).clientX === 300, 'close to a chapter YouTube does not hear of the chapter');
  page.mouse('mousedown', 304);
  page.mouse('mouseup', 304);
  page.video.currentTime = 300.4;
  assert(near(page.video.time, 300) && page.look().back.length === 1, 'a press close to a chapter does not land on it');
  page.play(6);
  page.mouse('mousedown', 600);
  page.video.currentTime = 650;
  assert(page.look().back.length === 1, 'a drag left a mark before it was let go');
  assert(!page.mouse('mouseup', 304, 740).stopped, 'pulled up off the timeline it still holds');
  page.video.currentTime = 304;
  page.wait(300);
  assert(page.look().back.length <= 2 && near(page.video.time, 304), 'a drag is not one skip');
}

function testTouch() {
  const page = harness();
  page.video.time = 100;
  page.play(6);
  page.touch('touchstart');
  page.video.currentTime = 300;
  page.video.currentTime = 500;
  assert(!page.look().back.length, 'a finger left a mark before it was lifted');
  page.touch('touchend');
  page.video.currentTime = 600;
  page.wait(300);
  assert(page.look().back.length === 1 && near(page.look().back[0], 106), 'a finger that drags the timeline is no skip');
  page.play(6);
  page.touch('touchstart');
  page.video.currentTime = 200;
  page.touch('touchcancel');
  page.wait(300);
  page.play(1);
  assert(page.look().back.length === 2, 'a finger taken away by the browser left the timeline held');
}

// ⌘⌫ held down, or pressed once more: what SponsorBlock skips right then is no skip of the viewer's.
function testSpentKeys() {
  const page = harness();
  page.video.time = 60;
  page.play(6);
  page.key('5', 300);
  page.key('Backspace', undefined, { metaKey: true });
  page.key('Backspace', undefined, { metaKey: true, repeat: true });
  page.video.currentTime = 500;
  page.play(1);
  assert(!page.look().back.length, 'a seek of the page after a spent ⌘⌫ left a mark');
  page.key('z', undefined, { metaKey: true });
  page.key('z', undefined, { metaKey: true });
  page.key('z', undefined, { metaKey: true });
  const before = page.look().back.length;
  page.video.currentTime = 700;
  page.play(1);
  assert(page.look().back.length === before, 'a seek of the page after a spent ⌘Z left a mark');
}

// Cleared, brought back and cleared again while paused: each time it can be brought back, and the marks are seen going.
function testClearedAgain() {
  const page = harness();
  page.video.time = 60;
  page.play(6);
  page.key('5', 300);
  page.key('Backspace', undefined, { metaKey: true });
  const first = page.look().cleared;
  page.key('z', undefined, { metaKey: true });
  page.key('Backspace', undefined, { metaKey: true });
  assert(first && page.look().cleared && page.look().cleared !== first, 'the second clear in a row offers no Undo');
}

// An ad that starts while the timeline is held: letting go is no skip, and the timeline is not held for ever.
function testAdWhileHeld() {
  for (const [down, up] of [[(page) => page.mouse('mousedown', 300), (page) => page.mouse('mouseup', 300)], [(page) => page.touch('touchstart'), (page) => page.touch('touchend')]]) {
    const page = harness();
    page.video.time = 60;
    page.play(6);
    down(page);
    page.player.names.add('ad-showing');
    up(page);
    page.wait(300);
    page.player.names.delete('ad-showing');
    page.play(1);
    assert(!page.look().back.length, 'an ad that came while the timeline was held left a mark');
    page.key('5', 300);
    page.play(1);
    assert(page.look().back.length === 1, 'the timeline stayed held after an ad');
  }
}

// A long video names a place every few pixels: 7 px around each would leave nothing in between.
function testRoom() {
  const { near: place } = harness().rules;
  /** @param {...number} xs */
  const at = (...xs) => xs.map((x) => ({ time: x * 10, x }));
  assert(place([], at(100, 200), 107) === 1000 && place([], at(100, 200), 108) === null && place([], at(100, 200), 193) === 2000, 'a chapter with room around it holds at another distance than 7 px');

  for (const gap of [2, 6, 12, 20, 27]) {
    const spots = at(...Array.from({ length: 40 }, (_, index) => index * gap));
    const tries = Array.from({ length: 39 * gap * 10 - 1 }, (_, index) => index / 10);
    const free = tries.filter((x) => place([], spots, x) === null).length / tries.length;
    assert(free > 0.43, `with a place every ${gap} px only ${Math.round(free * 100)}% of the timeline is free`);
  }

  assert(place(at(106), at(100, 112), 109) === 1060 && place(at(106), at(100, 112), 111) === 1120, 'a mark of the viewer\'s own gave way to the chapters around it');
  assert(place([], at(100), 95) === 1000 && place([], [], 95) === null && place([], at(100, 110), 94) === 1000, 'the first and the last place hold less than others');
}

function testWiring() {
  const manifest = JSON.parse(read('manifest.json')).content_scripts.find((entry) => entry.js.includes('src/content.js'));
  const order = ['src/offer-button.js', 'src/skip-rules.js', 'src/skip-marks.js', 'src/skips.js', 'src/content.js'].map((file) => manifest.js.indexOf(file));
  assert(order.every((at, index) => at > (order[index - 1] ?? -1)), 'the files of Undo for skips are missing or load in the wrong order');
  assert(manifest.css.includes('src/skips.css'), 'the marks have no styles');

  assert(/#movie_player\.ytp-autohide > \.yugen-skips-tip \{ opacity: 0; \}/.test(read('src/skips.css')), 'a tooltip stays on the video after the controls hide');

  for (const file of ['src/content.js', 'popup/popup.js', 'popup/transfer.js']) assert(/skipUndoEnabled: true/.test(read(file)), `the switch is missing from ${file}`);
}

for (const test of [testRules, testNudges, testWhoseSeek, testKeys, testTimeline, testTouch, testSpentKeys, testClearedAgain, testAdWhileHeld, testRoom, testWiring]) test();

console.log('Skips regression passed.');
