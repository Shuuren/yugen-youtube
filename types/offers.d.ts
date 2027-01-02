type OfferPart = 'show' | 'undo' | 'this' | 'any';

/** YouTube's own button, nothing yet, the decision, what was said after each answer, and the × with what it stopped. */
type OfferFace = 'youtube' | 'none' | 'choose' | 'yes' | 'kept' | 'which' | 'stopped';

/** Where a thing ends up, from the button's right edge, and how far from there it starts. */
type OfferSpan = { left: number; right: number; shift: number };

type OfferButton = {
  root: HTMLElement;
  readonly face: OfferFace;
  /** native: YouTube's Show still works. */
  setFace(face: OfferFace, state?: { native?: boolean }): void;
  /** Other words, from the next face on: the same button turns into the next suggestion. */
  say(more: { ask: string; done: string; kept: string; about: string; choices: string[] }): void;
  /** Takes it off the page, with everything it listens to. */
  remove(): void;
};

type DecisionValues = { [key: string]: boolean | string | string[] } & { decided?: string[] };

interface Window {
  /** Yūgen mode on or off, as its key does (content.js). */
  yugenToggle?: () => void;
  yugenDecisions?: {
    value(key: string): boolean | string | string[];
    /** Not decided yet, and allowed to ask. */
    open(key: string): boolean;
    agrees(key: string, face: OfferFace): boolean;
    /** Open, and not asked too often yet: three times each, three a day. */
    may(key: string, limits?: { daily?: boolean }): boolean;
    /** It was asked just now. */
    asked(key: string, limits?: { daily?: boolean }): void;
    /** Passed over once more. Returns how many times. */
    ignored(key: string): number;
    /** An answer, with the settings it changes. Returns its undo. */
    settle(key: string, change?: DecisionValues): () => void;
    /** No more suggestions at all. Returns its undo. */
    stop(): () => void;
    still(): boolean;
    /** Called when settings change, and with nothing once they are loaded. */
    listen(listener: (changed: string[]) => void): void;
  };
  offerMotion: {
    OFFER_SPRING: { duration: number; easing: string };
    commonRun(a: string, b: string): [number, number, number];
    piece(text: string, fine: boolean): HTMLElement;
    /** A sentence without the marks around its keys. */
    plain(text: string): string;
    roomAt(item: OfferSpan, before: OfferSpan, after: OfferSpan): number;
    /** A sentence with its keys drawn as keys. */
    write(holder: Element, text: string): void;
  };
  /** Counts down on an answered button, and calls `gone` once it has left. Returns how to stop it. */
  offerLeaves(root: HTMLElement, gone: () => void, stays?: () => boolean): () => void;
  /** An Extra on or off on this page at once, before it is saved (extras.js). */
  yugenExtra?: (key: string, value: boolean) => void;
  /** Keeps what comes out past the button's edge inside the window. Ends by itself once the button is gone. */
  offerRoom(root: HTMLElement): void;
  /** A button on the video: the top bar waits while the pointer heads for it. Returns how to end that. */
  offerUnderBar(root: HTMLElement): () => void;
  /** The pointer no longer heads for such a button (content.js). */
  yugenBarLeft?: () => void;
  /** Puts a button of ours in its corner of the player. */
  offerCorner(root: HTMLElement, player: Element): void;
  /** Yūgen's own question gives way (moments.js). */
  yugenMomentEnds?: () => void;
  /** Changes a row of ours, and moves what stands below it to its new place. */
  offerSlide(row: HTMLElement, still: boolean, change: () => void, part?: HTMLElement | null): void;
  /** Changes what Home shows. What is beside the button stays there, the rest moves to its new place. */
  offerRegroup(root: HTMLElement, still: boolean, change: () => void, beside?: Element | null): void;
  /** A Back button was used, or passed over (watch-returns.js to moments.js). */
  yugenReturn?: (which: 'video' | 'time', used: boolean) => void;
  createOfferButton(words: {
    /** A Hide button of ours, by its full name: pressing it is the answer. */
    own?: string;
    /** The two answers of a decision, and what is said after the second. */
    choices?: string[];
    kept?: string;
    hide: string;
    show: string;
    eye: Element | null;
    ask: string;
    done: string;
    about: string;
    still: () => boolean;
    press: (part: OfferPart) => void;
    /** The ×, on every suggestion: don't ask about this, or about anything. Returns its undo. */
    stop?: (all: boolean) => () => void;
    /** Instead of `stop`: what the × asks with its two answers, what an answer does, and whether there is only one to ask about. */
    which?: [string, string, string];
    clears?: (all: boolean) => void;
    alone?: () => boolean;
    /** It has its new words, and nothing has moved yet. */
    turned?: () => void;
    /** It had its answer and has left by itself. */
    gone?: () => void;
    /** Something else comes in its place, so it doesn't fade. `gone` is where it turns into it. */
    stays?: () => boolean;
  }): OfferButton;
}
