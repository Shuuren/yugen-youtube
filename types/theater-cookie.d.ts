interface Window {
  createTheaterCookie(): {
    load(): Promise<void>;
    sync(want: boolean, starting?: boolean): void;
    /** Keeps what the cookie was, before YouTube's theater button is pressed. */
    remember(): void;
    release(): void;
    own(): 'default' | 'theater' | null;
  };
}
