import { atMost } from "@/sync/atMost";
import { ApiError } from "./errors";

/**
 * The member's sign-in on this phone (docs/api-v1.md §7.1).
 *
 * Tokens live only in the Keychain / Android Keystore (expo-secure-store, this device only,
 * readable after the first unlock so reminders can refresh in the background). They are
 * never logged, never cached with responses, never put in a URL.
 *
 * One refresh runs at a time: every caller waiting on a 401 shares it. A refused refresh
 * (invalid, expired or reused) signs the phone out, as the contract says.
 *
 * The Keychain can fail for a moment (a phone not unlocked since it started, a busy Keystore). A
 * reading that fails is tried again, and says nothing about the login until one works: it is not
 * known yet, which is never "logged out". A new pair is stored before anything is asked with it:
 * until its first use the server goes on taking the one it replaces, so the login still works
 * when the app is closed in between.
 */
export type Tokens = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  /** Whose login it is, as the server said when it began; not part of the pairs it gives. */
  userId?: string;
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

/** The pauses before a reading or a change of the Keychain that failed is tried again. */
const AGAIN_AFTER_MS = [100, 300, 1000];
/** Those of a change that goes on failing: it goes on by itself, for about two minutes. */
const GO_ON_AFTER_MS = [...AGAIN_AFTER_MS, 3000, 10_000, 30_000, 30_000, 30_000];
/** A reading without any answer after this long has failed. */
const READING_MS = 5000;
/** Whoever waits for a change waits this long: the quick tries, and a little for each. */
export const STORING_MS = 3000;
/** A renewed pair that still could not be stored after this long is used all the same. */
export const UNSTORED_MS = 60_000;
/** The server's pair is for an hour (§7.1): for this long no clock is asked about it. */
const FRESH_MS = 30 * 60_000;

/** The Keychain does not answer now: what it holds is not known, and nothing was sent. */
const keychainSilent = () => new ApiError("unavailable", 0, { notSent: true });

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether `work` was done within `ms`; it goes on by itself after that. */
async function doneWithin(ms: number, work: Promise<unknown>): Promise<boolean> {
  let done = false;
  await atMost(
    ms,
    work.then(() => {
      done = true;
    }),
  );
  return done;
}

function tokensIn(raw: string | null): Tokens | null {
  try {
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

export class Session {
  /** Undefined while it is not known (not read yet, or the Keychain could not be read). */
  private tokens: Tokens | null | undefined;
  private reading: Promise<Tokens | null> | null = null;
  private refreshing: Promise<boolean> | null = null;
  private ended = 0;
  /** The pair of the last refresh while it waits for the Keychain, and since when. */
  private waiting: { tokens: Tokens; since: number } | null = null;
  /** When the server gave the pair in use, if that was a refresh of this run. */
  private renewedAt: number | null = null;
  /** What the Keychain is to hold (null: nothing), and the work on it. */
  private wanted: string | null = null;
  private storing: Promise<void> | null = null;
  private wantedChanged: () => void = () => undefined;
  /** What it does hold, as far as this run has seen (undefined: not seen). */
  private held: string | null | undefined;
  /** A reading failed for good: who is here has been unknown to the callers since. */
  private unread = false;
  private spareInstallId: string | null = null;

  constructor(
    private readonly store: SecretStore,
    private readonly refreshCall: (refreshToken: string) => Promise<Tokens | null>,
    private readonly now: () => number = Date.now,
    private readonly onSignedOut: () => void = () => undefined,
  ) {}

  /** Throws while the Keychain cannot be read. */
  private load(): Promise<Tokens | null> {
    if (this.tokens !== undefined) return Promise.resolve(this.tokens);
    this.reading ??= this.find().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private async find(): Promise<Tokens | null> {
    let raw: string | null;
    try {
      raw = await this.read(KEY.tokens);
    } catch (e) {
      this.unread = true;
      throw e;
    }
    // A login that began or ended meanwhile is newer than what was read.
    if (this.tokens !== undefined) return this.tokens;
    this.held = raw;
    this.tokens = tokensIn(raw);
    // The phone went on as if the member were here, and nobody is.
    if (!this.tokens && this.unread) this.onSignedOut();
    return this.tokens;
  }

  private async read(key: string): Promise<string | null> {
    for (const again of [...AGAIN_AFTER_MS, null]) {
      let raw: string | null = null;
      const answered = await doneWithin(
        READING_MS,
        this.store.get(key).then((value) => {
          raw = value;
        }),
      );
      if (answered) return raw;
      if (again !== null) await pause(again);
    }
    throw keychainSilent();
  }

  /**
   * Brings the Keychain to hold `raw` (null: nothing). One change at a time, and a newer one takes
   * the place of one that is still being tried. Rejects when it goes on failing to the end.
   */
  private keep(raw: string | null): Promise<void> {
    this.wanted = raw;
    this.wantedChanged();
    this.storing ??= this.bring();
    return this.storing;
  }

  private async bring(): Promise<void> {
    let tries = 0;
    try {
      for (;;) {
        const raw = this.wanted;
        const failed = await this.put(raw);
        if (this.wanted === raw) {
          if (!failed) return;
          if (tries === GO_ON_AFTER_MS.length) throw keychainSilent();
          const changed = new Promise<void>((resolve) => {
            this.wantedChanged = resolve;
          });
          await Promise.race([pause(GO_ON_AFTER_MS[tries++]), changed]);
        }
        if (this.wanted !== raw) tries = 0;
      }
    } finally {
      // At once, so that a change wanted from now on begins work of its own.
      this.storing = null;
    }
  }

  /** One try; whether it failed. */
  private async put(raw: string | null): Promise<boolean> {
    try {
      await (raw === null ? this.store.delete(KEY.tokens) : this.store.set(KEY.tokens, raw));
      this.held = raw;
      return false;
    } catch {
      return true;
    }
  }

  /** Rejects while that is not known (the Keychain cannot be read). */
  async signedIn(): Promise<boolean> {
    return (await this.load()) !== null;
  }

  /** Whose login is here; null: it does not say (it began before 1.4), or there is none. */
  async whose(): Promise<string | null> {
    return (await this.load())?.userId ?? null;
  }

  /**
   * Which login of this run it is: the next number once one has ended. A request that began in
   * one login is never sent again in the next one's name (ApiClient).
   */
  login(): number {
    return this.ended;
  }

  /**
   * A login begins with the pair the server gave. A Keychain that does not take it now is tried
   * further while the member goes on; but when an older login may still be in there, which the
   * next launch would find in this one's place, this one is refused.
   */
  async save(tokens: Tokens): Promise<void> {
    this.waiting = null;
    this.renewedAt = null;
    const stored = await doneWithin(STORING_MS, this.keep(JSON.stringify(tokens)));
    if (!stored && this.held !== null) {
      this.tokens = null;
      void this.keep(null).catch(() => undefined);
      throw keychainSilent();
    }
    this.tokens = tokens;
  }

  async signOut(): Promise<void> {
    this.tokens = null;
    this.waiting = null;
    this.renewedAt = null;
    this.ended++;
    await atMost(STORING_MS, this.keep(null));
    this.onSignedOut();
  }

  /**
   * A current access token, refreshed first when it ends within a minute. Null: nobody is
   * signed in here, or the server just refused the refresh (which signs the phone out).
   * A refresh that could not be asked (offline, a busy server) is neither: the token works
   * until it ends, and after that the refresh's own error is thrown. A phone without a
   * network must never be taken for one that is signed out.
   */
  async accessToken(): Promise<string | null> {
    const t = await this.load();
    if (!t) return null;
    const endsAt = Date.parse(t.accessTokenExpiresAt);
    if (this.fresh() || endsAt - this.now() > 60_000) return t.accessToken;
    try {
      return (await this.refresh()) ? (this.tokens?.accessToken ?? null) : null;
    } catch (e) {
      if (endsAt > this.now()) return t.accessToken;
      throw e;
    }
  }

  /** The pair came a short while ago: a clock that is set wrong cannot make it an old one. */
  private fresh(): boolean {
    const age = this.renewedAt === null ? -1 : this.now() - this.renewedAt;
    return age >= 0 && age < FRESH_MS;
  }

  /**
   * True: there is another access token than the one `refused` (without one: than now). False:
   * there is nothing to refresh, or the server refused and the phone is signed out. Throws when
   * the server could not be asked, or the new pair could not be stored yet: the tokens stay, and
   * the next call tries again.
   */
  async refresh(refused?: string): Promise<boolean> {
    // Refreshed already: another request was refused with the same token a moment earlier.
    if (refused && this.tokens && this.tokens.accessToken !== refused) return true;
    this.refreshing ??= this.renew().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async renew(): Promise<boolean> {
    const t = await this.load();
    if (!t) return false;
    if (!this.waiting) {
      const next = await this.refreshCall(t.refreshToken);
      // Signed out, or someone else signed in, while this was on its way: the answer is
      // about a session that is over, and changes nothing here.
      if (this.tokens !== t) return Boolean(this.tokens);
      if (!next) {
        await this.signOut();
        return false;
      }
      this.waiting = { tokens: { ...next, userId: t.userId }, since: this.now() };
    }
    const { tokens, since } = this.waiting;
    const stored = await doneWithin(STORING_MS, this.keep(JSON.stringify(tokens)));
    if (this.tokens !== t) return Boolean(this.tokens);
    if (!stored && Math.abs(this.now() - since) < UNSTORED_MS) throw keychainSilent();
    this.waiting = null;
    this.tokens = tokens;
    this.renewedAt = this.now();
    return true;
  }

  /** The random id this install sends with sign-in (§7.1), made once and kept in the Keychain. */
  async installId(randomBytes: (n: number) => Uint8Array): Promise<string> {
    let kept: string | null;
    try {
      kept = await this.read(KEY.installId);
    } catch {
      // It may well have one, which another must not take the place of: this one is for now.
      return (this.spareInstallId ??= randomInstallId(randomBytes));
    }
    if (kept) return kept;
    const id = (this.spareInstallId ??= randomInstallId(randomBytes));
    await atMost(STORING_MS, this.store.set(KEY.installId, id));
    return id;
  }
}
