interface Window {
  createStageMotion(settle: () => void): {
    run(comes: boolean, change: () => void, back?: () => void): void;
    finish(): void;
    stop(): void;
    arriving(): boolean;
  };
}
