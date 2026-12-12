/**
 * One request and its whole answer (src/api/exchange.ts): a line that goes dead ends by the app's
 * own limit, wherever in the answer it happens, and a slow one that lives is waited for. The second
 * half goes through Expo's own fetch, with the part of it that iOS and Android have of their own
 * played here as their code has it.
 */
// The streams that the app has on a phone (Metro puts them into every bundle).
import "expo/virtual/streams.js";

import { exchange, type FetchLike } from "@/api/exchange";
import { native } from "./support/expoFetch";

jest.mock("expo/src/winter/fetch/ExpoFetchModule", () => jest.requireActual("./support/expoFetch"));

const URL = "https://etviafidei.com/api/v1/agreement";
const LIMIT = 15_000;
const JSON_TYPE = { "Content-Type": "application/json; charset=utf-8" };

/** An answer whose text the test sends on, piece by piece. */
function line(status = 200, headers: Record<string, string> = JSON_TYPE) {
  let source!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (source = c) });
  const answer = { status, ok: status < 300, headers: new Headers(headers), body };
  return {
    answer: answer as unknown as Response,
    piece: (part: string | Uint8Array) =>
      source.enqueue(typeof part === "string" ? new Uint8Array(Buffer.from(part, "utf8")) : part),
    done: () => source.close(),
    breaks: () => source.error(new Error("connection lost")),
  };
}

/** An answer without a stream (what some engines and the tests of other pages have). */
const plain = (status: number, text: () => Promise<string>, headers = JSON_TYPE) =>
  ({ status, ok: status < 300, headers: new Headers(headers), text }) as unknown as Response;

const never = () => new Promise<never>(() => undefined);

/** Asks; `state` is how it has ended so far, and `signals` what the request was given. */
function ask(fetch: FetchLike, init: RequestInit = {}) {
  const signals: (AbortSignal | null | undefined)[] = [];
  const asked = exchange(
    (url, i) => {
      signals.push(i?.signal);
      return fetch(url, i);
    },
    URL,
    init,
    LIMIT,
  );
  const state = { now: "waiting" };
  asked.then(
    () => (state.now = "answered"),
    (e: { code?: string }) => (state.now = String(e.code)),
  );
  return { asked, state, aborted: () => signals[0]?.aborted };
}

beforeEach(() => {
  jest.useFakeTimers();
  native.system = "ios";
});
afterEach(() => jest.useRealTimers());
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe("a line that goes dead", () => {
  it("before anything came", async () => {
    const { state, aborted } = ask(never);
    await pass(LIMIT - 1);
    expect(state.now).toBe("waiting");
    await pass(1);
    expect(state.now).toBe("offline");
    expect(aborted()).toBe(true);
  });

  it("after the first lines: the text never comes", async () => {
    const { answer } = line();
    const { state, aborted } = ask(async () => answer);
    await pass(LIMIT);
    expect(state.now).toBe("offline");
    expect(aborted()).toBe(true);
  });

  it("half way: fifteen seconds after the last of it", async () => {
    const { answer, piece } = line();
    const { state } = ask(async () => answer);
    await pass(10_000);
    piece('{"items":["Our Fa');
    await pass(LIMIT - 1);
    expect(state.now).toBe("waiting");
    await pass(1);
    expect(state.now).toBe("offline");
  });

  it("an empty piece is no sign of life", async () => {
    const { answer, piece } = line();
    const { state } = ask(async () => answer);
    await pass(10_000);
    piece("");
    await pass(5000);
    expect(state.now).toBe("offline");
  });

  it("where the text cannot be followed as it comes, a minute in all", async () => {
    const { state } = ask(async () => plain(200, never));
    await pass(4 * LIMIT - 1);
    expect(state.now).toBe("waiting");
    await pass(1);
    expect(state.now).toBe("offline");
  });

  it("in a refusal too", async () => {
    const { answer } = line(401);
    const { state } = ask(async () => answer);
    await pass(LIMIT);
    expect(state.now).toBe("offline");
  });
});

it("a slow line that lives is waited for: 71 kB in four minutes", async () => {
  const { answer, piece, done } = line();
  const { asked, state } = ask(async () => answer);
  const text = JSON.stringify({ text: "Ω".repeat(35_500) });
  const bytes = new Uint8Array(Buffer.from(text, "utf8"));
  for (let at = 0; at < bytes.length; at += 3000) {
    await pass(10_000);
    expect(state.now).toBe("waiting");
    // Cut wherever it falls, in the middle of a letter too.
    piece(bytes.subarray(at, at + 3000));
  }
  done();
  await expect(asked).resolves.toMatchObject({ status: 200, ok: true, text });
  expect(bytes.length).toBeGreaterThan(71_000);
});

it("what is sent has the time it needs on a slow line, and no more", async () => {
  const photo = "x".repeat(80_000);
  const { state } = ask(never, { method: "PUT", body: photo });
  await pass(LIMIT + 10_000 - 1);
  expect(state.now).toBe("waiting");
  await pass(1);
  expect(state.now).toBe("offline");
});

it("an answer that broke off is none, however its text ended", async () => {
  for (const cut of ['{"items":["Our Fa', ""]) {
    await expect(ask(async () => plain(200, async () => cut)).asked).rejects.toMatchObject({
      code: "offline",
      notSent: false,
    });
    // A refusal that said it is JSON: which one it was is not known.
    await expect(ask(async () => plain(401, async () => cut)).asked).rejects.toMatchObject({
      code: "offline",
    });
  }
  const { answer, piece, breaks } = line();
  const { asked } = ask(async () => answer);
  piece('{"items":[');
  breaks();
  await expect(asked).rejects.toMatchObject({ code: "offline" });
  await expect(
    ask(async () => {
      throw new TypeError("Network request failed");
    }).asked,
  ).rejects.toMatchObject({ code: "offline" });
});

it("an error page that is not ours keeps its status; 204 and 304 have no text to wait for", async () => {
  const page = plain(502, async () => "<html>Bad gateway</html>", { "Content-Type": "text/html" });
  await expect(ask(async () => page).asked).resolves.toMatchObject({ status: 502, ok: false });
  for (const status of [204, 304]) {
    const { json, text } = await ask(async () => plain(status, never)).asked;
    expect([json, text]).toEqual([undefined, ""]);
  }
});

it("the page that asked can end it at any moment", async () => {
  const page = new AbortController();
  const { answer, piece } = line();
  const { state, aborted } = ask(async () => answer, { signal: page.signal });
  piece("{");
  await pass(0);
  page.abort();
  await pass(0);
  expect(state.now).toBe("offline");
  expect(aborted()).toBe(true);
  const again = ask(never, { signal: page.signal });
  await pass(0);
  expect(again.state.now).toBe("offline");
});

it("a phone that slept through the limit gives the line its time again", async () => {
  const { answer, piece, done } = line();
  const { asked, state } = ask(async () => answer);
  await pass(0);
  // Asleep for ten minutes: the timer comes then, and what had arrived meanwhile after it.
  jest.setSystemTime(Date.now() + 600_000);
  await pass(LIMIT);
  expect(state.now).toBe("waiting");
  piece('{"ok":true}');
  done();
  await expect(asked).resolves.toMatchObject({ json: { ok: true } });
});

describe("through Expo's fetch", () => {
  const { fetch } = jest.requireActual("expo/src/winter/fetch/fetch") as { fetch: FetchLike };
  const headers: [string, string][] = [["content-type", "application/json"]];
  const asking = async () => {
    const it = ask(fetch);
    await pass(0);
    return { ...it, line: native.last! };
  };

  it.each(["ios", "android"] as const)(
    "%s: an answer that is in, and one on its way",
    async (s) => {
      native.system = s;
      const whole = await asking();
      whole.line.arrived(200, headers);
      whole.line.piece('{"a":');
      whole.line.piece('"é"}');
      whole.line.done();
      await expect(whole.asked).resolves.toMatchObject({ status: 200, json: { a: "é" } });

      const slow = await asking();
      slow.line.arrived(200, headers);
      slow.line.piece('{"a":');
      await pass(10_000);
      slow.line.piece('"b');
      await pass(10_000);
      slow.line.piece('"}');
      slow.line.done();
      await expect(slow.asked).resolves.toMatchObject({ json: { a: "b" } });
    },
  );

  it.each(["ios", "android"] as const)("%s: one that stops, and one that breaks off", async (s) => {
    native.system = s;
    const stops = await asking();
    stops.line.arrived(200, headers);
    stops.line.piece('{"a":');
    await pass(LIMIT);
    expect(stops.state.now).toBe("offline");

    const breaks = await asking();
    breaks.line.arrived(200, headers);
    await pass(0);
    breaks.line.piece('{"a":');
    breaks.line.breaks();
    await pass(0);
    expect(breaks.state.now).toBe("offline");
  });

  it.each(["ios", "android"] as const)(
    "%s: one that had broken off before it was read",
    async (s) => {
      native.system = s;
      const { line, state } = await asking();
      line.arrived(200, headers);
      line.piece('{"items":["Our Fa');
      line.breaks();
      // iOS never says so (its own limit ends it), Android hands over what it has.
      await pass(s === "ios" ? LIMIT : 0);
      expect(state.now).toBe("offline");
    },
  );
});
