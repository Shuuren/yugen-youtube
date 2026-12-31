// The video when the top bar comes to stay, or goes for good (the answer to
// "Keep the top bar?", and the popup's switch). The bar takes 56 px off the
// player, which used to happen in one frame.
//
// It always moves inside the larger player, the one without the bar: coming,
// the page changes once everything already stands where it will be; going, it
// changes first and everything starts from where it was. So nothing is cut off
// and nothing jumps. On the bar's own clock (header-motion.js).
const STAGE_MOTION = { duration: 250, easing: 'cubic-bezier(.42, 0, .58, 1)', fill: /** @type {const} */ ('both') };

const STAGE_PANELS = 'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], ytd-playlist-panel-renderer#playlist, ytd-live-chat-frame#chat';

// These stay where they are, or are moved by themselves.
const STAGE_APART = '.html5-video-container, .ytp-chrome-bottom, .yugen-offer';

// The picture before the first press on play. It is drawn as large as fits, as the video is.
const STAGE_STILL = '.ytp-cued-thumbnail-overlay-image';

/** Everything that is drawn on the player, outer boxes first. @param {Element|null} player */
function stageParts(player) {
  const parts = Array.from(player?.children ?? []);

  const inside = parts.filter((part) => !part.matches(STAGE_APART) && part.getBoundingClientRect().height)
    .flatMap((part) => Array.from(part.querySelectorAll('*'))).filter((part) => !part.parentElement?.closest('svg'));

  return [...parts, ...inside, ...document.querySelectorAll(STAGE_PANELS)];
}

/** @param {() => void} settle Puts the page in its new layout, for a bar that comes to stay. */
window.createStageMotion = function createStageMotion(settle) {
  const page = document.documentElement;

  /** @type {Animation[]} */
  let moves = [];
  let arriving = false;

  function read() {
    const player = document.querySelector('#movie_player');
    const boxes = new Map(stageParts(player).map((node) => [node, node.getBoundingClientRect()]));

    return { player, boxes, picture: window.pictureRect(player) };
  }

  /** How everything stands in the small player, seen from the large one. @param {ReturnType<typeof read>} large @param {ReturnType<typeof read>} small */
  function plan(large, small) {
    /** @type {[Element, Keyframe, Keyframe][]} */
    const planned = [];
    const video = large.player?.querySelector('video.html5-main-video');

    if (video && large.picture && small.picture) {
      const [from, to] = [large.picture, small.picture];
      planned.push([video, { translate: '0 0', scale: '1' }, { translate: `${to.x + to.width / 2 - from.x - from.width / 2}px ${to.y + to.height / 2 - from.y - from.height / 2}px`, scale: `${to.width / from.width}` }]);
    }

    /** @type {Set<Element>} */
    const moved = new Set();

    for (const [node, from] of large.boxes) {
      const to = small.boxes.get(node);

      if (!to || node.contains(video ?? null)) continue;

      // It goes with the box it stands in.
      if (node.parentElement && moved.has(node.parentElement)) {
        moved.add(node);
      } else if (node.matches(STAGE_PANELS)) {
        // A docked panel stands on the bottom of the player and gets shorter from above.
        if (from.height - to.height > 1) planned.push([node, { '--ytzt-panel-drop': '0px' }, { '--ytzt-panel-drop': `${from.height - to.height}px` }]);
      } else if (node.matches(STAGE_STILL)) {
        const fits = (/** @type {DOMRect} */ box) => Math.min(box.width, box.height * 16 / 9);

        if (from.height && to.height) planned.push([node, { translate: '0 0', scale: '1' }, { translate: `0 ${to.top + to.height / 2 - from.top - from.height / 2}px`, scale: `${fits(to) / fits(from)}` }]);
      } else if (Math.abs(from.height - to.height) < 1) {
        // Otherwise it is a box as high as the player: what stands in it is looked at next.
        const by = to.top - from.top;
        const moves = Math.abs(by) > 0.5;

        // The loading spinner is drawn around a point: no height, but it moves.
        if (from.height || moves) moved.add(node);

        if (moves) planned.push([node, { translate: '0 0' }, { translate: `0 ${by}px` }]);
      }
    }

    return planned;
  }

  // Leaves the page as it is: whoever stops it gives it its new layout.
  function stop() {
    for (const move of moves) {
      move.onfinish = null;
      move.cancel();
    }

    moves = [];
    arriving = false;
    page.classList.remove('ytzt-stage-moving');
  }

  function finish() {
    if (!moves.length) return;
    const settles = arriving;
    stop();

    if (settles) settle();
  }

  /** @param {boolean} comes The bar comes to stay. @param {() => void} change To the layout it ends in. @param {() => void} [back] Out of it again, once it was measured. */
  function run(comes, change, back) {
    finish();
    // Yūgen's own button is told not to slide by itself (offers.css).
    page.classList.add('ytzt-stage-moving');
    const before = read();
    change();
    const after = read();
    back?.();
    const planned = comes ? plan(before, after) : plan(after, before);
    arriving = comes;
    moves = planned.map(([node, large, small]) => node.animate(comes ? [large, small] : [small, large], STAGE_MOTION));

    if (moves.length) moves[0].onfinish = finish;
    else if (comes) settle();

    if (!moves.length) stop();
  }

  return { run, finish, stop, arriving: () => arriving };
};
