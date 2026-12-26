// Settings file format for Advanced → Export and Import. Pure functions only.
(() => {
  const FORMAT = 'yugen/settings';

  const VERSION = 1;

  // Extras are listed once, in src/extras-catalog.js.
  const EXTRA_KEYS = (globalThis.YUGEN_EXTRAS?.items || []).map((item) => item.key);

  /** @type {Record<string, (boolean|string)[]>} */
  const CHOICES = {
    autoZen: [true, false],
    startupMode: ['zen', 'theater'],
    theaterOnLoad: [true, false],
    shortcutEnabled: [true, false],
    zenShortcut: ['t', 'shift-t'],
    hideHeader: [true, false],
    revealHeaderOnHover: [true, false],
    hideRecommendations: [true, false],
    hideLiveChat: [true, false],
    closeChatInTheater: [true, false],
    playlistLocation: ['card', 'page', 'hidden'],
    animations: [true, false],
    animatePanels: [true, false],
    animateTopBar: [true, false],
    animateReturns: [true, false],
    animateModes: [true, false],
    timeReturn: ['video', 'inline', 'both'],
    timeReturnEnabled: [true, false],
    videoReturnEnabled: [true, false],
    extrasOffers: [true, false],
    ...Object.fromEntries(EXTRA_KEYS.map((key) => [key, [true, false]]))
  };

  /** @type {TransferSettings} */
  const DEFAULTS = {
    autoZen: true,
    startupMode: 'theater',
    theaterOnLoad: false,
    shortcutEnabled: true,
    zenShortcut: 'shift-t',
    hideHeader: true,
    revealHeaderOnHover: true,
    hideRecommendations: true,
    hideLiveChat: true,
    closeChatInTheater: false,
    playlistLocation: 'card',
    animations: true,
    animatePanels: true,
    animateTopBar: true,
    animateReturns: true,
    animateModes: true,
    timeReturn: 'video',
    timeReturnEnabled: true,
    videoReturnEnabled: true,
    extrasOffers: true,
    ...Object.fromEntries(EXTRA_KEYS.map((key) => [key, false]))
  };

  /** @param {string} key @param {boolean|number|string|string[]|null|undefined} value @returns {value is boolean|string} */
  function allowed(key, value) {
    return Object.hasOwn(CHOICES, key) && CHOICES[key].some((choice) => choice === value);
  }

  /** @param {PopupValues} current @returns {TransferSettings} */
  function pick(current) {
    const settings = Object.fromEntries(Object.keys(CHOICES).map((key) => [key, allowed(key, current[key]) ? current[key] : DEFAULTS[key]]));

    return { ...settings, decided: window.yugenOffers.answers(current.decided) };
  }

  /** @param {PopupValues} current */
  function exportSettings(current) {
    return JSON.stringify({ format: FORMAT, version: VERSION, settings: pick(current) }, null, 2);
  }

  /** @param {string} text @returns {TransferSettings} */
  function importSettings(text) {
    /** @type {{format?: string, version?: number, settings?: TransferSettings}|null} */
    const file = JSON.parse(text);
    const settings = file?.settings;

    if (file?.format !== FORMAT || file.version !== VERSION || Object.prototype.toString.call(settings) !== '[object Object]') {
      throw new Error('Choose a settings file exported by Yūgen.');
    }

    for (const [key, value] of Object.entries(settings)) {
      if (key === 'decided' && Array.isArray(value)) {
        settings.decided = window.yugenOffers.answers(value);
        continue;
      }

      if (!allowed(key, value)) {
        throw new Error('This file contains unsupported settings.');
      }
    }

    return { ...DEFAULTS, ...settings };
  }

  /** @param {PopupValues} a @param {PopupValues} b */
  function settingDifferences(a, b) {
    const left = pick(a);
    const right = pick(b);

    // Older files leave the current answers alone.
    const answers = Object.hasOwn(b, 'decided') && String(left.decided) !== String(right.decided);

    return Object.keys(CHOICES).filter((key) => left[key] !== right[key]).length + Number(answers);
  }

  window.yugenTransfer = { exportSettings, importSettings, settingDifferences, defaults: () => ({ ...DEFAULTS, decided: [] }), pick };
})();
