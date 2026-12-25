type OfferPart = 'words' | 'show' | 'undo' | 'no' | 'back' | 'this' | 'any';

/** YouTube's own button, nothing yet, the offer, a yes, "don't ask about what?", a no. */
type OfferFace = 'youtube' | 'none' | 'ask' | 'yes' | 'which' | 'stopped' | 'choose' | 'kept';

/** Where a thing ends up, from the button's right edge, and how far from there it starts. */
type OfferSpan = { left: number; right: number; shift: number };

type OfferButton = {
  root: HTMLElement;
  readonly face: OfferFace;
  /** native: YouTube's Show still works. any: every offer was stopped. */
  setFace(face: OfferFace, state?: { native?: boolean; any?: boolean }): void;
};

interface Window {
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
    choices?: [string, string];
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
