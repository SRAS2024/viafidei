import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_FETCH = globalThis.fetch;

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("sendTransactionalEmail (Resend)", () => {
  it("returns delivery=skipped when RESEND_API_KEY is unset — even in production", async () => {
    // Email is a transport-layer optional. Without an API key, sends are
    // skipped cleanly and the calling routes surface
    // `email_not_configured` so the user knows delivery did not happen.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const result = await sendTransactionalEmail({
      to: "x@example.com",
      subject: "s",
      textBody: "t",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.delivery).toBe("skipped");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns delivery=skipped in development when RESEND_API_KEY is unset (no fetch call)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const result = await sendTransactionalEmail({
      to: "x@example.com",
      subject: "s",
      textBody: "t",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.delivery).toBe("skipped");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("ignores the legacy RESEND env var — only RESEND_API_KEY is honored", async () => {
    // Earlier revisions of this code accepted both RESEND_API_KEY and
    // RESEND. The contract is now strict: only RESEND_API_KEY (the name
    // Resend documents) is read. A deployment that has only `RESEND` set
    // is treated as unconfigured, matching what the diagnostic reports.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND", "re_short_form_key");
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail, isEmailConfigured } = await import("@/lib/email/resend");
    expect(isEmailConfigured()).toBe(false);
    const result = await sendTransactionalEmail({
      to: "to@example.com",
      subject: "s",
      textBody: "t",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.delivery).toBe("skipped");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("uses RESEND_API_KEY exactly as set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "re_canonical");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    await sendTransactionalEmail({ to: "to@example.com", subject: "s", textBody: "t" });
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer re_canonical");
  });

  it("posts to Resend when configured and returns delivery=sent on 200", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const result = await sendTransactionalEmail({
      to: "to@example.com",
      subject: "Hello",
      textBody: "Body",
      htmlBody: "<p>Body</p>",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.delivery).toBe("sent");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer test-resend-key");
    const body = JSON.parse(init.body as string) as {
      from: string;
      to: string;
      subject: string;
      text: string;
      html?: string;
      reply_to: string;
      headers: Record<string, string>;
    };
    // The from address comes from the hardcoded app config — there is no
    // EMAIL_FROM_ADDRESS environment variable. It MUST go out as
    // "Display Name <address>" so inbox providers show a friendly
    // sender column; bare emails dramatically increase spam-filter
    // false positives for new sender domains.
    expect(body.from).toBe("Via Fidei <notifications@etviafidei.com>");
    expect(body.to).toBe("to@example.com");
    expect(body.subject).toBe("Hello");
    expect(body.text).toBe("Body");
    // Reply-To rides on every send. etviafidei.com receives no mail: an answer, such as the
    // one that stops announcements (Agreement, section 31(j)), goes to Support's mailbox.
    expect(body.reply_to).toBe("support@averentium.com");
    expect(body.reply_to).not.toContain("@etviafidei.com");
    // Account-flow mail is one-to-one transactional, not bulk marketing.
    // It MUST NOT carry List-Unsubscribe / List-Unsubscribe-Post — those
    // headers nudge low-volume new-sender domains into spam — and it
    // MUST carry Auto-Submitted: auto-generated so receivers route it
    // into the transactional bucket rather than the marketing one.
    expect(body.headers["Auto-Submitted"]).toBe("auto-generated");
    expect(body.headers["X-Auto-Response-Suppress"]).toBe("All");
    expect(body.headers["List-Unsubscribe"]).toBeUndefined();
    expect(body.headers["List-Unsubscribe-Post"]).toBeUndefined();
    expect(body.html).toBe("<p>Body</p>");
  });

  it("returns delivery_failed when Resend responds non-2xx", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 400 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const result = await sendTransactionalEmail({
      to: "to@example.com",
      subject: "Hello",
      textBody: "Body",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("delivery_failed");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("logs Resend's structured error name + message on a 422 unverified-domain reply", async () => {
    // Verifies the diagnostic path operators rely on when a sender domain
    // hasn't been verified in Resend: the JSON body must be parsed for
    // `name` and `message` and surfaced in the structured log line so the
    // remediation ("verify the domain in Resend") is obvious from the log
    // alone — not an opaque "non-2xx".
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    const errorBody = JSON.stringify({
      name: "validation_error",
      message: "The example.com domain is not verified.",
      statusCode: 422,
    });
    const fetchSpy = vi.fn(async () => new Response(errorBody, { status: 422 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const result = await sendTransactionalEmail({
      to: "to@example.com",
      subject: "Hello",
      textBody: "Body",
    });
    expect(result.ok).toBe(false);
    const logLine = errorSpy.mock.calls
      .map((c) => String(c[0] ?? ""))
      .find((s) => s.includes('"msg":"email.delivery_failed"'));
    expect(logLine).toBeTruthy();
    if (logLine) {
      expect(logLine).toContain('"errorName":"validation_error"');
      expect(logLine).toContain('"errorMessage":"The example.com domain is not verified."');
      expect(logLine).toContain('"from":"notifications@etviafidei.com"');
      // The structured `category` field maps the free-form Resend name +
      // message into one of four operator-fixable buckets; a sender
      // domain that has not been verified must land in
      // sender_domain_rejected so a grep finds it.
      expect(logLine).toContain('"category":"sender_domain_rejected"');
    }
    errorSpy.mockRestore();
  });

  it("emits an `email.skipped_not_configured` log line when RESEND_API_KEY is missing", async () => {
    // The structured log line is the single source of truth that
    // operators search for when accounts are not getting verification
    // links. If this log changes shape or stops firing, the dashboard
    // banner is the user's only signal — make sure it's loud.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    await sendTransactionalEmail({ to: "to@example.com", subject: "s", textBody: "t" });
    const logLine = errorSpy.mock.calls
      .map((c) => String(c[0] ?? ""))
      .find((s) => s.includes('"msg":"email.skipped_not_configured"'));
    expect(logLine).toBeTruthy();
    if (logLine) {
      expect(logLine).toContain('"reason":"RESEND_API_KEY missing"');
    }
    errorSpy.mockRestore();
  });

  it("classifies `restricted_api_key` errors into the operator-readable category", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    const errorBody = JSON.stringify({
      name: "restricted_api_key",
      message: "The API key is restricted to sending test emails only.",
      statusCode: 403,
    });
    const fetchSpy = vi.fn(async () => new Response(errorBody, { status: 403 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    await sendTransactionalEmail({ to: "to@example.com", subject: "s", textBody: "t" });
    const logLine = errorSpy.mock.calls
      .map((c) => String(c[0] ?? ""))
      .find((s) => s.includes('"msg":"email.delivery_failed"'));
    expect(logLine).toContain('"category":"restricted_api_key"');
    errorSpy.mockRestore();
  });
});

describe("a send that does not go through at once", () => {
  const EMAIL = { to: "to@example.com", subject: "Your code", textBody: "123456" };
  type Try = { at: number; key: string; body: string };
  /** Answers the tries in turn with these; "broken" is a line that breaks, "silent" no answer. */
  async function send(
    answers: Array<Response | "broken" | "silent">,
    email: Parameters<typeof import("@/lib/email/resend").sendTransactionalEmail>[0] = EMAIL,
  ) {
    const started = Date.now();
    const tries: Try[] = [];
    globalThis.fetch = ((_url: string, init: RequestInit) => {
      tries.push({
        at: Date.now() - started,
        key: (init.headers as Record<string, string>)["Idempotency-Key"]!,
        body: String(init.body),
      });
      const answer = answers[tries.length - 1] ?? "silent";
      if (answer === "broken") return Promise.reject(new TypeError("fetch failed"));
      if (answer !== "silent") return Promise.resolve(answer);
      return new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () =>
          reject(new DOMException("This operation was aborted", "AbortError")),
        );
      });
    }) as unknown as typeof fetch;
    const { sendTransactionalEmail } = await import("@/lib/email/resend");
    const sending = sendTransactionalEmail(email).then((result) => ({
      result,
      took: Date.now() - started,
    }));
    await vi.advanceTimersByTimeAsync(60_000);
    return { ...(await sending), tries };
  }
  const refused = (status: number, name: string, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify({ name, message: name, statusCode: status }), { status, headers });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is tried again when more are sent in a second than Resend takes, after the wait it asks for", async () => {
    const { result, tries } = await send([
      refused(429, "rate_limit_exceeded", { "retry-after": "1" }),
      new Response("{}", { status: 200 }),
    ]);
    expect(result).toEqual({ ok: true, delivery: "sent" });
    expect(tries.map((t) => t.at)).toEqual([0, 1000]);
  });

  it("says the same thing under the same key each time, so no second copy is ever sent", async () => {
    const { result, tries } = await send([
      "broken",
      refused(409, "concurrent_idempotent_requests"),
      new Response("{}", { status: 200 }),
    ]);
    expect(result).toEqual({ ok: true, delivery: "sent" });
    expect(tries).toHaveLength(3);
    expect(tries[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(tries.map((t) => `${t.key} ${t.body}`)).size).toBe(1);
  });

  it("keeps the key its caller gave, and gives two sends two keys", async () => {
    const ok = () => new Response("{}", { status: 200 });
    expect((await send([ok()], { ...EMAIL, idempotencyKey: "thank-you:1" })).tries[0]!.key).toBe(
      "thank-you:1",
    );
    const [a, b] = [await send([ok()]), await send([ok()])];
    expect(a.tries[0]!.key).not.toBe(b.tries[0]!.key);
  });

  it("is not tried again when the day's or the month's emails are used up, or the address is refused", async () => {
    for (const [status, name] of [
      [429, "daily_quota_exceeded"],
      [429, "monthly_quota_exceeded"],
      [422, "validation_error"],
      [401, "missing_api_key"],
      [409, "invalid_idempotent_request"],
    ] as const) {
      const { result, tries, took } = await send([refused(status, name)]);
      expect(result).toMatchObject({ ok: false, errorName: name, statusCode: status });
      expect(tries).toHaveLength(1);
      expect(took).toBe(0);
    }
  });

  it("gives up after three tries", async () => {
    const { result, tries } = await send([
      refused(500, "application_error"),
      refused(500, "application_error"),
      refused(503, "application_error"),
      new Response("{}", { status: 200 }),
    ]);
    expect(result).toMatchObject({ ok: false, reason: "delivery_failed", statusCode: 503 });
    expect(tries.map((t) => t.at)).toEqual([0, 500, 1500]);
  });

  it("has an answer within eight seconds when Resend gives none, long before the apps stop waiting", async () => {
    const { result, took, tries } = await send(["silent", "silent", "silent"]);
    expect(result).toMatchObject({ ok: false, errorMessage: "no answer in time" });
    expect(took).toBeLessThanOrEqual(8_000);
    expect(tries).toHaveLength(2);
  });

  it("goes out on a new connection when the first one was dead", async () => {
    const { result, took } = await send(["silent", new Response("{}", { status: 200 })]);
    expect(result).toEqual({ ok: true, delivery: "sent" });
    expect(took).toBe(4_500);
  });

  it("gives an email with a file more time", async () => {
    const files = [{ filename: "report.pdf", content: "JVBERi0=" }];
    const { took } = await send(["silent", "silent"], { ...EMAIL, attachments: files });
    expect(took).toBeGreaterThan(8_000);
    expect(took).toBeLessThanOrEqual(30_000);
  });

  it("never waits longer than its time for a wait Resend asks for", async () => {
    const { result, tries, took } = await send([
      refused(429, "rate_limit_exceeded", { "retry-after": "60" }),
    ]);
    expect(result).toMatchObject({ ok: false, statusCode: 429 });
    expect(tries).toHaveLength(1);
    expect(took).toBe(0);
  });
});
