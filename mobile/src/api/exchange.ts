import { ApiError } from "./errors";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** The website's whole answer to one request. */
export type Answer = {
  status: number;
  ok: boolean;
  headers: Pick<Headers, "get">;
  /** Where the server sent the request on to (an old slug, §1.3), when it did. */
  redirectedTo?: string;
  text: string;
  /** What the text says; undefined where there is none (204, 304, an error page of the network's). */
  json: unknown;
};

/** A text longer than this is given more time to leave the phone: about 8 kB each second. */
const SENT_PER_MS = 8;
const SENDING_MAX_MS = 60_000;

/** An answer that cannot be followed as it comes may take this many times the limit in all. */
const UNSEEN = 4;

/** A timer later than this after its time did not run: the phone had put the app to sleep. */
const ASLEEP_MS = 2000;

const lost = () => new ApiError("offline", 0);

/**
 * Asks, and reads the whole answer, or throws ApiError("offline").
 *
 * `fetch` is done as soon as the first lines of an answer are in, and neither iOS nor Android ends
 * an answer whose text stops coming after them. So all of it is watched here: an answer may take
 * as long as it needs while something of it goes on coming, and after `quietMs` without anything
 * it is given up, as one that never came. An answer that breaks off is one that never came too
 * (Android hands over what it has as if it were all): a 2xx whose text is not whole JSON, and any
 * other that says it is JSON and is not.
 *
 * The request's own `signal` ends it at any moment.
 */
export async function exchange(
  fetch: FetchLike,
  url: string,
  init: RequestInit,
  quietMs: number,
): Promise<Answer> {
  const controller = new AbortController();
  let giveUp: () => void = () => undefined;
  const ended = new Promise<never>((_, reject) => {
    giveUp = () => {
      reject(lost());
      controller.abort();
    };
  });
  ended.catch(() => undefined);
  const watch = quietWatch(giveUp);
  const outer = init.signal;
  outer?.addEventListener?.("abort", giveUp);
  try {
    if (outer?.aborted) throw lost();
    const sending = typeof init.body === "string" ? init.body.length / SENT_PER_MS : 0;
    watch.allow(quietMs + Math.min(SENDING_MAX_MS, sending));
    const res = await Promise.race([ended, fetch(url, { ...init, signal: controller.signal })]);
    const { status, ok, headers } = res;
    const redirectedTo = redirectOf(url, res);
    const answer = { status, ok, headers, ...(redirectedTo ? { redirectedTo } : null) };
    if (status === 204 || status === 304) return { ...answer, text: "", json: undefined };
    const text = await Promise.race([ended, textOf(res, watch, quietMs)]);
    const json = parsed(text);
    if (json === undefined && (ok || /\bjson\b/i.test(headers.get("Content-Type") ?? ""))) {
      throw lost();
    }
    return { ...answer, text, json };
  } catch (e) {
    throw e instanceof ApiError ? e : lost();
  } finally {
    watch.stop();
    outer?.removeEventListener?.("abort", giveUp);
  }
}

/** The path of a URL, decoded, without its query. */
function pathOf(url: string): string {
  const path = url.replace(/^[a-z]+:\/\/[^/]+/i, "").split(/[?#]/)[0] ?? "";
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * Pure and tested: the address the answer came from, when the phone followed a redirect to get it
 * (an old slug, §1.3). React Native's fetch never says `redirected`; the address it ended at does.
 */
export function redirectOf(
  asked: string,
  res: Pick<Response, "redirected" | "url">,
): string | undefined {
  const final = typeof res.url === "string" ? res.url : "";
  if (!final) return undefined;
  if (res.redirected === true) return final;
  return pathOf(final) !== pathOf(asked) ? final : undefined;
}

type Watch = { allow: (ms: number) => void; stop: () => void };

/** Calls `giveUp` once the time allowed last is over; a phone that slept through it has it again. */
function quietWatch(giveUp: () => void): Watch {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const allow = (ms: number) => {
    clearTimeout(timer);
    const due = Date.now() + ms;
    timer = setTimeout(() => {
      if (Date.now() - due > ASLEEP_MS) allow(ms);
      else giveUp();
    }, ms);
  };
  return { allow, stop: () => clearTimeout(timer) };
}

/** The answer's text, read as it comes; each piece that comes gives it `quietMs` again. */
async function textOf(res: Response, watch: Watch, quietMs: number): Promise<string> {
  const reader = readerOf(res);
  if (!reader) {
    watch.allow(UNSEEN * quietMs);
    return res.text();
  }
  watch.allow(quietMs);
  const pieces: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // The first piece can be an empty one that the phone makes itself: nothing has come yet.
    if (!value?.length) continue;
    watch.allow(quietMs);
    pieces.push(value);
    length += value.length;
  }
  const whole = new Uint8Array(length);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return new TextDecoder().decode(whole);
}

/** What reads the answer piece by piece; none where the engine has no streams (some tests). */
function readerOf(res: Response): ReadableStreamDefaultReader<Uint8Array> | undefined {
  if (typeof TextDecoder !== "function") return undefined;
  try {
    return res.body?.getReader?.();
  } catch {
    return undefined;
  }
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
