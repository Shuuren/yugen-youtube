/** Where someone was before they skipped. Undo goes to the last of `back`, redo to the last of `forward`. */
interface SkipPlaces {
  back: number[];
  forward: number[];
  /** Where the last skip landed. */
  landed: number;
  /** Seconds watched since. */
  watched: number;
  /** Still looking: the next skip belongs to the same search. */
  looking: boolean;
}

/** A place on the timeline, in px from its start. */
interface SkipSpot {
  time: number;
  x: number;
}

interface SkipMark {
  time: number;
  element: HTMLElement;
  chip: HTMLElement;
  go: HTMLButtonElement;
  button: OfferButton;
  /** How far the button reaches past its mark. */
  rest: number;
  next: boolean;
}

interface Window {
  yugenSkipRules: {
    NONE: SkipPlaces;
    near(marks: SkipSpot[], named: SkipSpot[], x: number): number | null;
    skip(places: SkipPlaces, from: number, to: number, duration: number): SkipPlaces;
    watch(places: SkipPlaces, seconds: number, duration: number): SkipPlaces;
    undo(places: SkipPlaces, now: number, steps?: number): [SkipPlaces, number | null];
    redo(places: SkipPlaces, now: number, steps?: number): [SkipPlaces, number | null];
    reach(places: SkipPlaces, before: number, now: number): SkipPlaces;
    nudgeOf(duration: number): number;
    /** One place, or all of them. */
    clear(places: SkipPlaces, place?: number): SkipPlaces;
    marked(places: SkipPlaces, duration: number): number[];
  };
  createSkips(watch: {
    active: () => boolean;
    editable: (event: KeyboardEvent) => boolean;
    still: () => boolean;
    /** Back to timestamp shows a button of its own. */
    timeReturns: () => boolean;
    /** Undo or redo went there. */
    reached: (time: number) => void;
  }): {
    bind(): void;
    reset(): void;
    update(): void;
    /** Goes back to a place it knows. False: it doesn't know it. */
    back(time: number): boolean;
  };
  createSkipMarks(hands: {
    still: () => boolean;
    mac: boolean;
    go(time: number): void;
    clear(time?: number): void;
    restore(): void;
  }): {
    spots(bar: Element, duration: number): (time: number) => number;
    draw(state: { player: HTMLElement; duration: number; back: number[]; forward: number[]; shown: boolean; gone: number[]; clears: boolean; cleared: SkipPlaces | null }): void;
    say(player: HTMLElement, way: 'back' | 'forward', time: number): void;
    has(node: Node): boolean;
    standsIn(player: HTMLElement): boolean;
    hold(on: boolean): void;
    remove(): void;
  };
}
