type OfferPart = 'words' | 'show' | 'undo' | 'this' | 'any';

/** YouTube's own button, nothing yet, the decision, and what was said after each answer. */
type OfferFace = 'youtube' | 'none' | 'choose' | 'yes' | 'kept';

/** Where a thing ends up, from the button's right edge, and how far from there it starts. */
type OfferSpan = { left: number; right: number; shift: number };

type OfferButton = {
  root: HTMLElement;
  readonly face: OfferFace;
  /** native: YouTube's Show still works. */
  setFace(face: OfferFace, state?: { native?: boolean }): void;
};

type DecisionValues = { [key: string]: boolean | string | string[] } & { decided?: string[] };

interface Window {
  /** Yūgen mode on or off, as its key does (content.js). */
  yugenToggle?: () => void;
  yugenDecisions?: {
    value(key: string): boolean | string | string[];
    /** Not decided yet, and allowed to ask. */
    open(key: string): boolean;
    /** An answer, with the settings it changes. Returns its undo. */
    settle(key: string, change?: DecisionValues): () => void;
    still(): boolean;
    /** Called when settings change, and with nothing once they are loaded. */
    listen(listener: (changed: string[]) => void): void;
  };
  offerMotion: {
    OFFER_SPRING: { duration: number; easing: string };
    commonRun(a: string, b: string): [number, number, number];
    piece(text: string, fine: boolean): HTMLElement;
    roomAt(item: OfferSpan, before: OfferSpan, after: OfferSpan): number;
  };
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
  }): OfferButton;
}
