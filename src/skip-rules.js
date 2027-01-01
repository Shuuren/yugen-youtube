// What a skip leaves behind, and what undo and redo do with it (skips.js).
// Times in seconds, in and out: nothing here knows the page or the video.
//
// One undo goes back to where someone was watching, however many skips they
// made since. A place counts as watched after five seconds.
(() => {
const SETTLE = 5;

// No more marks than this on a timeline.
const MOST = 5;

/** @type {SkipPlaces} */
const NONE = { back: [], forward: [], landed: 0, watched: 0, looking: false };

/** Under this it is a nudge: one arrow key is 5 seconds, J and L are 10. @param {number} duration */
const nudgeOf = (duration) => Math.max(5.5, Math.min(14, duration * 0.05));

/** Two places this close are one. @param {number} duration */
const sameOf = (duration) => Math.max(2, Math.min(8, duration * 0.03));

/** So far only a nudge: undo takes it back, but it gets no mark. @param {SkipPlaces} places @param {number} duration */
function nudged(places, duration) {
  const left = places.back.at(-1);

  return places.looking && left !== undefined && Math.abs(places.landed - left) < nudgeOf(duration);
}

/** @param {SkipPlaces} places @param {number} from @param {number} to @param {number} duration @returns {SkipPlaces} */
function skip(places, from, to, duration) {
  const same = places.looking && places.watched < SETTLE && places.back.length > 0;
  const back = same ? [...places.back] : [...places.back.filter((time) => Math.abs(time - from) >= sameOf(duration)), from].slice(-MOST);
  // Back near where they left, by hand: nothing to undo.
  const home = same && Math.abs(to - back[back.length - 1]) < 3;

  if (home) back.pop();

  return { back, forward: [], landed: to, watched: 0, looking: !home };
}

/** Time goes by. A nudge someone stays with is no place to go back to. @param {SkipPlaces} places @param {number} seconds @param {number} duration @returns {SkipPlaces} */
function watch(places, seconds, duration) {
  const next = { ...places, watched: places.watched + seconds };

  return nudged(next, duration) && next.watched >= SETTLE ? { ...next, back: next.back.slice(0, -1), looking: false } : next;
}

/** Several steps when a place further back is pressed. @param {SkipPlaces} places @param {number} now @param {number} [steps] @returns {[SkipPlaces, number|null]} */
function undo(places, now, steps = 1) {
  if (!places.back.length) return [places, null];
  const taken = places.back.slice(-steps);
  const to = taken[0];

  return [{ back: places.back.slice(0, -steps), forward: [...places.forward, now, ...taken.slice(1).reverse()], landed: to, watched: 0, looking: false }, to];
}

/** @param {SkipPlaces} places @param {number} now @param {number} [steps] @returns {[SkipPlaces, number|null]} */
function redo(places, now, steps = 1) {
  const [turned, to] = undo({ ...places, back: places.forward, forward: places.back }, now, steps);

  return [{ ...turned, back: turned.forward, forward: turned.back }, to];
}

/** @param {SkipPlaces} places @param {(time: number) => boolean} stays @returns {SkipPlaces} */
const only = (places, stays) => ({ ...places, back: places.back.filter(stays), forward: places.forward.filter(stays) });

/** Played on to a place someone left: they are there again, so it goes by itself. @param {SkipPlaces} places @param {number} before @param {number} now */
function reach(places, before, now) {
  /** @param {number} time */
  const met = (time) => time > before && time <= now;

  return places.back.some(met) || places.forward.some(met) ? only(places, (time) => !met(time)) : places;
}

// A press this close to a place on the timeline means that place, in px.
const HOLD = 7;

/**
 * The place a press at `x` means, or null. Where a long video names one every few pixels, half of the way between two
 * of them stays free, or there would be no going anywhere else.
 * @param {SkipSpot[]} marks @param {SkipSpot[]} named In order. @param {number} x
 */
function near(marks, named, x) {
  const after = named.findIndex((spot) => spot.x > x);
  const sides = after < 0 ? named.slice(-1) : named.slice(Math.max(0, after - 1), after + 1);
  const hold = sides.length > 1 ? Math.min(HOLD, (sides[1].x - sides[0].x) / 4) : HOLD;
  const held = [...marks.filter((spot) => Math.abs(spot.x - x) <= HOLD), ...sides.filter((spot) => Math.abs(spot.x - x) <= hold)];

  return held.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]?.time ?? null;
}

window.yugenSkipRules = {
  NONE, near, skip, watch, undo, redo, reach, nudgeOf,
  clear: (places, place) => ({ ...only(places, (time) => place !== undefined && time !== place), looking: false }),
  // The places that get a mark, the next to go back to last.
  marked: (places, duration) => (nudged(places, duration) ? places.back.slice(0, -1) : places.back)
};
})();
