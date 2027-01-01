type PopupValues = Record<string, boolean | number | string | string[] | null>;

type TransferSettings = Record<string, boolean | string | string[]>;

interface Window {
  setPreviewPage?: (page: string) => void;
  YT_PREVIEW?: string;
  YT_PREVIEW_PARTS?: { icon: (d: string, size?: number) => string; I: Record<string, string> };
  YT_EXTRAS_PREVIEW?: { home: string; watch: string; player: string };
  showExtrasPreview?: (key: string | null) => void;
  updateExtrasPreview?: (settings: import('../popup/popup.js').PopupSettings) => void;
  startAnimationDemo?: (settings: import('../popup/popup.js').PopupSettings, first?: string) => void;
  updateAnimationDemo?: (settings: import('../popup/popup.js').PopupSettings) => void;
  stopAnimationDemo?: () => void;
  introZenPreview?: (page: string) => void;
  introMotionPreview?: (page: string) => void;
  yugenAdvanced?: { say(text: string, undoable?: boolean): void; download(name: string, text: string): void };
  yugenPageState?: () => Promise<PageReport|null>;
  getPopupSettings?: () => import('../popup/popup.js').PopupSettings;
  replaceSettings?: (values: TransferSettings) => Promise<void>;
  yugenOffers: { counts: string[]; answers(keys: PopupValues[string] | undefined): string[] };
  yugenTransfer?: {
    exportSettings(current: PopupValues): string;
    importSettings(text: string): TransferSettings;
    settingDifferences(a: PopupValues, b: PopupValues): number;
    defaults(): TransferSettings;
    pick(current: PopupValues): TransferSettings;
  };
  updateSettingsSummary?: (settings: import('../popup/popup.js').PopupSettings) => void;
  updateMotionPreview?: (settings: import('../popup/popup.js').PopupSettings) => void;
  showMotionPreview?: (shown: boolean) => void;
  updateZenPreview?: (settings: import('../popup/popup.js').PopupSettings) => void;
  renderPreviewScene: (settings: import('../popup/popup.js').PopupSettings, open: 'playlist' | null) => void;
}

/** What the page answers to 'yugen:report' (src/content.js). */
interface PageReport {
  watchPage: boolean;
  zen: boolean;
  fullscreen: boolean;
  player: string[];
  viewport: number[];
  scrolled: number;
  ended: boolean;
  stage: number[]|null;
  picture: number[]|null;
  extensions: string[];
  checks: { label: string; found: boolean; required: boolean }[];
}

interface Navigator {
  userAgentData?: { brands: { brand: string; version: string }[]; platform: string };
}
