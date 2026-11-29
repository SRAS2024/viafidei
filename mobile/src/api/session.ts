/**
 * The member's sign-in on this phone (docs/api-v1.md §7.1).
 *
 * Tokens live only in the Keychain / Android Keystore (expo-secure-store, this device only,
 * readable after the first unlock so reminders can refresh in the background). They are
 * never logged, never cached with responses, never put in a URL.
 *
 * One refresh runs at a time: every caller waiting on a 401 shares it. A refused refresh
 * (invalid, expired or reused) signs the phone out, as the contract says.
 */
export type Tokens = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
};

export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

const KEY = { tokens: "vf.tokens", installId: "vf.installId" } as const;

/** expo-secure-store, required lazily (tests use a memory store). */
export function secureStore(): SecretStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SecureStore = require("expo-secure-store") as typeof import("expo-secure-store");
  const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
  return {
    get: (k) => SecureStore.getItemAsync(k, options),
    set: (k, v) => SecureStore.setItemAsync(k, v, options),
    delete: (k) => SecureStore.deleteItemAsync(k, options),
  };
}

export function randomInstallId(randomBytes: (n: number) => Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  return Array.from(randomBytes(32), (b) => alphabet[b & 63]).join("");
}

export class Session {
  private tokens: Tokens | null | undefined;
  private refreshing: Promise<boolean> | null = null;

  constructor(
    private readonly store: SecretStore,
    private readonly refreshCall: (refreshToken: string) => Promise<Tokens | null>,
    private readonly now: () => number = Date.now,
    private readonly onSignedOut: () => void = () => undefined,
  ) {}

  private async load(): Promise<Tokens | null> {
    if (this.tokens !== undefined) return this.tokens;
    const raw = await this.store.get(KEY.tokens).catch(() => null);
    try {
      this.tokens = raw ? (JSON.parse(raw) as Tokens) : null;
    } catch {
      this.tokens = null;
    }
    return this.tokens;
  }

  async signedIn(): Promise<boolean> {
    return (await this.load()) !== null;
  }

  async save(tokens: Tokens): Promise<void> {
    this.tokens = tokens;
    await this.store.set(KEY.tokens, JSON.stringify(tokens));
  }

  async signOut(): Promise<void> {
    this.tokens = null;
    await this.store.delete(KEY.tokens).catch(() => undefined);
    this.onSignedOut();
  }

  /** A current access token, refreshed first when it ends within a minute. */
  async accessToken(): Promise<string | null> {
    const t = await this.load();
    if (!t) return null;
    if (Date.parse(t.accessTokenExpiresAt) - this.now() > 60_000) return t.accessToken;
    return (await this.refresh()) ? (this.tokens?.accessToken ?? null) : null;
  }

  refresh(): Promise<boolean> {
    if (!this.refreshing) {
      this.refreshing = (async () => {
        const t = await this.load();
        if (!t) return false;
        let next: Tokens | null = null;
        try {
          next = await this.refreshCall(t.refreshToken);
        } catch {
          // Offline: keep the tokens; the next call tries again.
          return false;
        }
        if (!next) {
          await this.signOut();
          return false;
        }
        await this.save(next);
        return true;
      })().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  /** The random id this install sends with sign-in (§7.1), made once and kept in the Keychain. */
  async installId(randomBytes: (n: number) => Uint8Array): Promise<string> {
    const existing = await this.store.get(KEY.installId).catch(() => null);
    if (existing) return existing;
    const id = randomInstallId(randomBytes);
    await this.store.set(KEY.installId, id);
    return id;
  }
}
