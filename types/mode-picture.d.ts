interface Window {
  /** Where the frame is drawn on screen (stage-motion.js needs it too). */
  pictureRect(player: Element | null): { x: number; y: number; width: number; height: number } | null;
  createModePicture(): {
    before(): void;
    after(): void;
    play(): void;
    clear(): void;
  };
}
