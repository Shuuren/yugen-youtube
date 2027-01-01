interface Window {
  createWatchReturns(watch: {
    readonly root: Element | null;
    readonly active: boolean;
    readonly timeReturn: 'video' | 'inline' | 'both' | 'off';
    readonly videoReturn: boolean;
    readonly animations: boolean;
    /** Goes back there as an undo of skips.js, if it knows the place. */
    skippedBack: (time: number) => boolean;
    headerControls: string;
    headerHeight: number;
    target: (url: string) => string;
    hasOverlay: () => boolean;
    editable: (target: Element | null) => boolean;
    visible: (element: Element) => boolean;
  }): {
    bind(): void;
    reset(): void;
    fullscreenChange(): void;
    reached(time: number): void;
    preferenceChanged(): void;
    scroll(): void;
    update(): void;
    away(): boolean;
    up(): void;
  };
}
