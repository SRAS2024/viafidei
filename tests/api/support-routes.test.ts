import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const submit = vi.fn();
const rateLimitMock = vi.fn();
const rateLimitFullMock = vi.fn();
const sessionMember = vi.fn();
const bearerMember = vi.fn();

vi.mock("@/lib/support/outbox", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/support/outbox")>("@/lib/support/outbox");
  return { ...actual, submitSupportRequest: (...a: unknown[]) => submit(...a) };
});
vi.mock("@/lib/security/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
    "@/lib/security/rate-limit",
  );
  return {
    ...actual,
    rateLimit: (...a: unknown[]) => rateLimitMock(...a),
    rateLimitFull: (...a: unknown[]) => rateLimitFullMock(...a),
  };
});
vi.mock("@/lib/support/member", () => ({
  memberFromSession: () => sessionMember(),
  memberFromBearer: (token: string) => bearerMember(token),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "es" }),
}));

import { POST as sitePost } from "@/app/api/support/route";
import { POST as appPost } from "@/app/api/v1/support/route";
import { issueSupportFormToken, supportFormProof } from "@/lib/support/form-guard";

const FIELDS = {
  name: "Emma Dawson",
  email: "emma@example.com",
  subject: "Audio",
  message: "The pray-along button is silent on my phone.",
};

function siteRequest(
  overrides: Record<string, string | undefined> = {},
  init: { origin?: string | null; json?: boolean } = {},
): NextRequest {
  const token =
    "formToken" in overrides ? overrides.formToken : issueSupportFormToken(Date.now() - 20_000);
  const form = new FormData();
  const all: Record<string, string | undefined> = {
    ...FIELDS,
    formToken: token,
    formProof: token ? supportFormProof(token) : undefined,
    homepage: "",
    ...overrides,
  };
  for (const [k, v] of Object.entries(all)) if (v !== undefined) form.append(k, v);
  const headers: Record<string, string> = { "x-forwarded-for": "203.0.113.5" };
  if (init.origin !== null) headers.origin = init.origin ?? "http://localhost";
  if (init.json !== false) headers.accept = "application/json";
  return new Request("http://localhost/api/support", {
    method: "POST",
    body: form,
    headers,
  }) as unknown as NextRequest;
}

function appRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new Request("http://localhost/api/v1/support", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7", ...headers },
  }) as unknown as NextRequest;
}

beforeEach(() => {
  submit.mockReset().mockResolvedValue({ outcome: "filed", number: "42" });
  rateLimitMock
    .mockReset()
    .mockResolvedValue({ ok: true, remaining: 1, resetAt: Date.now() + 1000 });
  rateLimitFullMock.mockReset().mockResolvedValue({ full: false, resetAt: 0 });
  sessionMember.mockReset().mockResolvedValue(null);
  bearerMember.mockReset().mockResolvedValue(null);
});

describe("POST /api/support (the Support page)", () => {
  it("files the request and answers the page's script with the number", async () => {
    const res = await sitePost(siteRequest());
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, outcome: "filed", number: "42" });
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        ...FIELDS,
        userId: null,
        visitorIp: "203.0.113.5",
        channel: "site",
        locale: "es",
      }),
    );
  });

  it("says 'queued' when the desk will get it later", async () => {
    submit.mockResolvedValue({ outcome: "queued" });
    const res = await sitePost(siteRequest());
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ ok: true, outcome: "queued" });
  });

  it("sends a post without script back to the page with the outcome", async () => {
    const res = await sitePost(siteRequest({}, { json: false }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/support\?sent=1&n=42$/);
  });

  it("refuses a post from another site", async () => {
    const res = await sitePost(siteRequest({}, { origin: "https://evil.example" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ outcome: "retry" });
    expect(submit).not.toHaveBeenCalled();
  });

  it("refuses the trap field and a missing script, and hands out a fresh note", async () => {
    for (const overrides of [{ homepage: "http://spam" }, { formProof: undefined }]) {
      const res = await sitePost(siteRequest(overrides));
      const body = await res.json();
      expect(body.outcome).toBe("retry");
      expect(body.formToken).toMatch(/^v1\./);
    }
    expect(submit).not.toHaveBeenCalled();
  });

  it("names the field that is wrong", async () => {
    const res = await sitePost(siteRequest({ email: "not an address" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, outcome: "invalid", field: "email" });
    expect(body.formToken).toMatch(/^v1\./);
  });

  it("takes fields the database can keep, in which something shows", async () => {
    await sitePost(
      siteRequest({ name: "Em\ud83dma", subject: "Au\0dio", message: `${FIELDS.message}\ude00` }),
    );
    expect(submit.mock.lastCall![0]).toMatchObject({
      name: "Em\ufffdma",
      subject: "Audio",
      message: `${FIELDS.message}\ufffd`,
    });
    submit.mockClear();
    for (const [field, nothing] of [
      ["name", "\u200b"],
      ["subject", "\u2800 \u2800"],
      ["message", "\u3164".repeat(40)],
    ] as const) {
      const site = await sitePost(siteRequest({ [field]: nothing }));
      expect(await site.json()).toMatchObject({ outcome: "invalid", field });
      const app = await appPost(appRequest({ ...FIELDS, channel: "ios", [field]: nothing }));
      expect(await app.json()).toMatchObject({ outcome: "invalid", field });
    }
    expect(submit).not.toHaveBeenCalled();
  });

  it("hands out a fresh note with every refusal after the note was spent", async () => {
    // The desk's limit, a desk refusal it cannot map, and a failure: the next press
    // must be a new copy, never "retry".
    for (const result of [
      { outcome: "rate" },
      { outcome: "invalid", field: "client" },
      { outcome: "server" },
    ]) {
      submit.mockResolvedValueOnce(result);
      const res = await sitePost(siteRequest());
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.formToken).toMatch(/^v1\./);
    }
    submit.mockResolvedValueOnce({ outcome: "filed", number: "7" });
    const filed = await (await sitePost(siteRequest())).json();
    expect(filed.formToken).toBeUndefined();
  });

  it("takes a member's name, address and language from the account, never what was typed", async () => {
    sessionMember.mockResolvedValue({
      id: "u1",
      name: "Marcus Bryan",
      email: "marcus@example.com",
      language: "fr",
    });
    await sitePost(siteRequest({ name: "Someone Else", email: "victim@example.com" }));
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Marcus Bryan",
        email: "marcus@example.com",
        locale: "fr",
        userId: "u1",
      }),
    );
  });

  it("spends the form's note once, then counts the connection, the address and the site", async () => {
    await sitePost(siteRequest());
    const keys = rateLimitMock.mock.calls.map((c) => c[0] as string);
    expect(keys[0]).toMatch(/^support-form:[A-Za-z0-9_-]{16}$/);
    expect(keys[1]).toBe("support:ip:203.0.113.5");
    expect(keys[2]).toMatch(/^support-address:/);
    expect(keys[2]).not.toContain("emma");
    expect(keys[3]).toBe("support-site-day");
  });

  it("says when this connection, or the whole site, has sent enough", async () => {
    // And when to come back: when the limit that refused starts again.
    const full = (key: RegExp) =>
      rateLimitMock.mockImplementation(async (asked: string) => ({
        ok: !key.test(asked),
        remaining: 0,
        resetAt: Date.now() + 1_800_000,
      }));
    for (const post of [
      () => sitePost(siteRequest()),
      () => appPost(appRequest({ ...FIELDS, channel: "ios" })),
    ]) {
      full(/^support:ip/);
      let res = await post();
      expect(res.status).toBe(429);
      expect(res.headers.get("retry-after")).toBe("1800");
      expect(await res.json()).toMatchObject({ outcome: "rate" });
      full(/^support-site-day$/);
      res = await post();
      expect(res.status).toBe(429);
      expect(res.headers.get("retry-after")).toBe("1800");
      expect(await res.json()).toMatchObject({ outcome: "busy" });
    }
    expect(submit).not.toHaveBeenCalled();
  });

  it("passes on how long the desk itself wants to be left alone", async () => {
    submit.mockResolvedValueOnce({ outcome: "rate", retryAfterSeconds: 240 });
    expect((await sitePost(siteRequest())).headers.get("retry-after")).toBe("240");
    submit.mockResolvedValueOnce({ outcome: "rate" });
    const unsaid = await appPost(appRequest({ ...FIELDS, channel: "ios" }));
    expect(unsaid.status).toBe(429);
    expect(unsaid.headers.get("retry-after")).toBe("60");
  });
});

describe("POST /api/v1/support (the apps)", () => {
  it("takes a visitor's request with no token", async () => {
    const res = await appPost(appRequest({ ...FIELDS, channel: "android", locale: "pl" }));
    expect(res.status).toBe(201);
    // A number, which is all the apps tell the member of it (the website's page takes text).
    expect(await res.json()).toEqual({ ok: true, outcome: "filed", number: 42 });
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "android", locale: "pl", userId: null }),
    );
  });

  it("gives a number that is not one as it is, and none when the desk gave none", async () => {
    submit.mockResolvedValueOnce({ outcome: "filed", number: "VF-42" });
    expect(await (await appPost(appRequest(FIELDS))).json()).toMatchObject({ number: "VF-42" });
    submit.mockResolvedValueOnce({ outcome: "filed", number: null });
    expect(await (await appPost(appRequest(FIELDS))).json()).toEqual({
      ok: true,
      outcome: "filed",
    });
  });

  it("gives V3 as text to an app that shows it, and as a number with a label to the others", async () => {
    const answerTo = async (userAgent?: string) => {
      submit.mockResolvedValueOnce({ outcome: "filed", number: "V3" });
      const headers = userAgent ? { "user-agent": userAgent } : undefined;
      const { number, label } = await (await appPost(appRequest(FIELDS, headers))).json();
      return { number, label };
    };
    for (const app of [
      "ViaFidei/1.4.0 (ios; 18.1)",
      "ViaFidei/1.10.2 (android; 36)",
      "ViaFidei/2.0",
    ])
      expect(await answerTo(app), app).toEqual({ number: "V3", label: undefined });
    for (const app of [
      "ViaFidei/1.3.1 (ios; 18.1)",
      "ViaFidei/1.0 (iPhone)",
      "okhttp/4.9",
      undefined,
    ])
      expect(await answerTo(app), app).toEqual({ number: 3, label: "V3" });
  });

  it("takes a request with a token it cannot resolve as a visitor's, never refusing it", async () => {
    bearerMember.mockResolvedValue(null);
    const res = await appPost(
      appRequest(FIELDS, {
        authorization: "Bearer abcdefghijklmnopqrstuvwxyz",
        "user-agent": "ViaFidei/1.0 (iPhone)",
      }),
    );
    expect(res.status).toBe(201);
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: null,
        email: "emma@example.com",
        userAgent: "ViaFidei/1.0 (iPhone)",
      }),
    );
  });

  it("uses the token's member when it is valid", async () => {
    bearerMember.mockResolvedValue({
      id: "u2",
      name: "Emma Dawson",
      email: "emma@example.com",
      language: "de",
    });
    await appPost(
      appRequest(
        { ...FIELDS, email: "other@example.com" },
        { authorization: "Bearer abcdefghijklmnopqrstuvwxyz" },
      ),
    );
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u2", email: "emma@example.com", locale: "de" }),
    );
  });

  describe("the same request sent again after a lost answer", () => {
    const CLIENT_ID = "c0f1e2d3c4b5a69788796a5b4c3d2e1f0";
    const idOfCall = (n: number) => (submit.mock.calls[n]![0] as { id: string | null }).id;

    it("has one id, whatever connection it comes by and however the address is written", async () => {
      await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }));
      await appPost(
        appRequest(
          { ...FIELDS, email: "Emma@Example.com", clientId: CLIENT_ID },
          { "x-forwarded-for": "203.0.113.77" },
        ),
      );
      expect(idOfCall(0)).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(idOfCall(1)).toBe(idOfCall(0));
    });

    it("keeps its id for a member whose login has ended in between", async () => {
      bearerMember.mockResolvedValueOnce({
        id: "u2",
        name: "Emma Dawson",
        email: "emma@example.com",
        language: "en",
      });
      const headers = { authorization: "Bearer abcdefghijklmnopqrstuvwxyz" };
      await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }, headers));
      await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }, headers));
      expect(submit.mock.calls.map((c) => (c[0] as { userId: string | null }).userId)).toEqual([
        "u2",
        null,
      ]);
      expect(idOfCall(1)).toBe(idOfCall(0));
    });

    it("is a new request as soon as one word of it, or the app's id, is another", async () => {
      const bodies = [
        { ...FIELDS, clientId: CLIENT_ID },
        { ...FIELDS, clientId: CLIENT_ID, message: `${FIELDS.message} Also on the tablet.` },
        { ...FIELDS, clientId: CLIENT_ID, subject: "Audio again" },
        { ...FIELDS, clientId: CLIENT_ID, name: "Emma D." },
        { ...FIELDS, clientId: CLIENT_ID, email: "other@example.com" },
        { ...FIELDS, clientId: CLIENT_ID, channel: "android" },
        { ...FIELDS, clientId: `${CLIENT_ID.slice(0, -1)}1` },
      ];
      for (const body of bodies) await appPost(appRequest(body));
      expect(new Set(bodies.map((_, n) => idOfCall(n))).size).toBe(bodies.length);
    });

    it("has none of the app's making without a clientId, or with one of another shape", async () => {
      for (const clientId of [
        undefined,
        "short",
        "with a space in it 123",
        12345678901234567,
        null,
      ]) {
        const res = await appPost(appRequest({ ...FIELDS, clientId }));
        expect(res.status).toBe(201);
      }
      expect(submit.mock.calls.map((c) => (c[0] as { id: string | null }).id)).toEqual([
        null,
        null,
        null,
        null,
        null,
      ]);
      expect(rateLimitFullMock).not.toHaveBeenCalled();
    });

    it("is counted once: marked after its places were taken, then let through without more", async () => {
      await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }));
      const first = rateLimitMock.mock.calls.map((c) => c[0] as string);
      expect(first.slice(0, 3)).toEqual([
        "support:ip:198.51.100.7",
        expect.stringMatching(/^support-address:/),
        "support-site-day",
      ]);
      expect(first[3]).toBe(`support-counted:${idOfCall(0)}`);
      expect(first).toHaveLength(4);

      rateLimitMock.mockClear();
      rateLimitFullMock.mockResolvedValue({ full: true, resetAt: Date.now() + 1000 });
      const res = await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }));
      expect(res.status).toBe(201);
      expect(rateLimitMock.mock.calls.map((c) => c[0])).toEqual([`support-again:${idOfCall(0)}`]);
    });

    it("that was refused for a limit is not marked, so the next try is counted again", async () => {
      rateLimitMock.mockImplementation(async (key: string) => ({
        ok: key !== "support-site-day",
        remaining: 0,
        resetAt: 0,
      }));
      const res = await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }));
      expect(res.status).toBe(429);
      const keys = rateLimitMock.mock.calls.map((c) => c[0] as string);
      expect(keys.some((key) => key.startsWith("support-counted:"))).toBe(false);
      expect(submit).not.toHaveBeenCalled();
    });

    it("is stopped when it comes without end", async () => {
      rateLimitFullMock.mockResolvedValue({ full: true, resetAt: Date.now() + 1000 });
      rateLimitMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: 0 });
      const res = await appPost(appRequest({ ...FIELDS, clientId: CLIENT_ID }));
      expect(res.status).toBe(429);
      expect(submit).not.toHaveBeenCalled();
    });
  });

  it("answers bad JSON and a too-long body plainly", async () => {
    expect((await appPost(appRequest("{nope"))).status).toBe(400);
    expect((await appPost(appRequest({ ...FIELDS, message: "x".repeat(40_000) }))).status).toBe(
      413,
    );
    const res = await appPost(appRequest({ ...FIELDS, message: "x".repeat(5001) }));
    expect(await res.json()).toEqual({ ok: false, outcome: "invalid", field: "message" });
  });
});
