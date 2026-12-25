type OfferPart = 'words' | 'show' | 'undo' | 'no' | 'this' | 'any';

type OfferButton = {
  root: HTMLElement;
  readonly face: 'youtube' | 'none' | 'ask' | 'yes' | 'which' | 'stopped';
  setFace(face: 'youtube' | 'none' | 'ask' | 'yes' | 'which' | 'stopped', state?: { native?: boolean; any?: boolean }): void;
};

interface Window {
  offerSpring: { duration: number; easing: string };
  setOfferText(cell: HTMLElement, text: string, still: boolean): void;
  createOfferButton(words: {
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
