import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  deliveryHeaders,
  deskKeyFrom,
  postToDesk,
  readDeskAnswer,
  readDeskConfig,
  signDelivery,
} from "@/lib/support/desk";

/**
 * The signed door into Averentium's desk. The signature must be byte for byte what the
 * desk's Standard-Webhooks check computes, or every request would wait in the outbox
 * forever, so it is recomputed here from the spec, independently of the code.
 */

const KEY_BYTES = Buffer.alloc(32, 7);
const SECRET = `whsec_${KEY_BYTES.toString("base64")}`;

describe("the desk's secret", () => {
  it("is read as the base64 after whsec_", () => {
    expect(deskKeyFrom(SECRET)?.equals(KEY_BYTES)).toBe(true);
  });

  it("refuses anything else", () => {
    expect(deskKeyFrom(undefined)).toBeNull();
    expect(deskKeyFrom(KEY_BYTES.toString("base64"))).toBeNull();
    expect(deskKeyFrom("whsec_not base64!")).toBeNull();
    expect(deskKeyFrom(`whsec_${Buffer.alloc(8).toString("base64")}`)).toBeNull();
  });
});

describe("readDeskConfig", () => {
  it("is off until both variables are set", () => {
    expect(readDeskConfig({ VIAFIDEI_SUPPORT_SECRET: SECRET } as NodeJS.ProcessEnv)).toBeNull();
    expect(
      readDeskConfig({
        HELP_SUPPORT_URL: "https://averentium.com/api/support/viafidei",
      } as NodeJS.ProcessEnv),
    ).toBeNull();
  });

  it("derives the erase URL from the ticket URL", () => {
    const config = readDeskConfig({
      VIAFIDEI_SUPPORT_SECRET: SECRET,
      HELP_SUPPORT_URL: "https://averentium.com/api/support/viafidei/",
    } as NodeJS.ProcessEnv);
    expect(config?.ticketUrl).toBe("https://averentium.com/api/support/viafidei");
    expect(config?.eraseUrl).toBe("https://averentium.com/api/support/viafidei/erase");
  });

  it("posts to the Averentium Console's desk, the old name only while the new one is unset", () => {
    const both = readDeskConfig({
      VIAFIDEI_SUPPORT_SECRET: SECRET,
      AVERENTIUM_SUPPORT_URL: "https://console.averentium.com/api/support/viafidei",
      HELP_SUPPORT_URL: "https://averentium.com/api/support/viafidei",
    } as NodeJS.ProcessEnv);
    expect(both?.ticketUrl).toBe("https://console.averentium.com/api/support/viafidei");
    expect(both?.eraseUrl).toBe("https://console.averentium.com/api/support/viafidei/erase");
    const oldOnly = readDeskConfig({
      VIAFIDEI_SUPPORT_SECRET: SECRET,
      AVERENTIUM_SUPPORT_URL: "  ",
      HELP_SUPPORT_URL: "https://averentium.com/api/support/viafidei",
    } as NodeJS.ProcessEnv);
    expect(oldOnly?.ticketUrl).toBe("https://averentium.com/api/support/viafidei");
  });

  it("never sends over plain http except to this machine", () => {
    const env = (url: string) =>
      ({ VIAFIDEI_SUPPORT_SECRET: SECRET, HELP_SUPPORT_URL: url }) as NodeJS.ProcessEnv;
    expect(readDeskConfig(env("http://averentium.com/api/support/viafidei"))).toBeNull();
    expect(readDeskConfig(env("http://127.0.0.1:4000/api/support/viafidei"))).not.toBeNull();
  });
});

describe("the signature", () => {
  it("is v1, base64 HMAC-SHA256 over id.timestamp.body", () => {
    const body = JSON.stringify({ name: "Emma Dawson", message: "Grüß Gott — 你好" });
    const id = "6f1c2a4e-0b8e-4d0a-9a51-3b1f4f0d2c11";
    const expected = crypto
      .createHmac("sha256", KEY_BYTES)
      .update(Buffer.from(`${id}.1764331200.${body}`, "utf8"))
      .digest("base64");
    expect(signDelivery(KEY_BYTES, id, 1764331200, body)).toBe(`v1,${expected}`);
  });

  it("sends the Standard-Webhooks headers, with the timestamp in seconds", () => {
    const headers = deliveryHeaders(KEY_BYTES, "abc", "{}", 1_764_331_200_999);
    expect(headers["webhook-id"]).toBe("abc");
    expect(headers["webhook-timestamp"]).toBe("1764331200");
    expect(headers["webhook-signature"]).toBe(signDelivery(KEY_BYTES, "abc", 1764331200, "{}"));
    expect(headers["content-type"]).toContain("application/json");
  });
});

describe("the desk's answers", () => {
  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status });

  it("reads a filing and its number", async () => {
    expect(await readDeskAnswer(reply(201, { ok: true, number: 42 }))).toEqual({
      kind: "accepted",
      number: "42",
      erased: undefined,
    });
  });

  it("prefers the label, the number with Via Fidei's letter", async () => {
    const number = async (body: unknown) => {
      const answer = await readDeskAnswer(reply(201, body));
      return answer.kind === "accepted" ? answer.number : undefined;
    };
    expect(await number({ ok: true, number: 3, label: "V3" })).toBe("V3");
    expect(await number({ ok: true, duplicate: true, number: 3, label: "V3" })).toBe("V3");
    // Only a label is one: anything else leaves the number as it was.
    for (const label of ["#V3", "v3", "V", "VF-3", "<b>", 3, null]) {
      expect(await number({ ok: true, number: 3, label })).toBe("3");
    }
    expect(await number({ ok: true })).toBeNull();
  });

  it("reads how many conversations an erase deleted", async () => {
    expect(await readDeskAnswer(reply(200, { ok: true, deleted: 3 }))).toEqual({
      kind: "accepted",
      number: null,
      erased: 3,
    });
  });

  it("tells a field it will never take from a limit and from a failure", async () => {
    expect(
      await readDeskAnswer(reply(400, { ok: false, error: "invalid", field: "email" })),
    ).toEqual({
      kind: "invalid",
      field: "email",
    });
    expect(await readDeskAnswer(reply(429, { ok: false, error: "rate" }))).toEqual({
      kind: "rate",
    });
    expect(
      await readDeskAnswer(new Response("{}", { status: 429, headers: { "retry-after": "120" } })),
    ).toEqual({ kind: "rate", retryAfterSeconds: 120 });
    for (const status of [401, 404, 409, 500, 503]) {
      expect((await readDeskAnswer(reply(status))).kind).toBe("later");
    }
  });

  it("never trusts an odd number", async () => {
    expect(await readDeskAnswer(reply(201, { number: "<script>" }))).toMatchObject({
      number: null,
    });
  });
});

describe("postToDesk", () => {
  const config = {
    ticketUrl: "https://desk.test/t",
    eraseUrl: "https://desk.test/t/erase",
    key: KEY_BYTES,
  };

  it("posts the exact body, signed, to the right URL", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ ok: true, number: 7 }), { status: 201 }),
    );
    const answer = await postToDesk(
      config,
      "erase",
      "id-1",
      '{"a":1}',
      fetchImpl as unknown as typeof fetch,
      1_000_000,
    );
    expect(answer).toMatchObject({ kind: "accepted", number: "7" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://desk.test/t/erase");
    expect(init.body).toBe('{"a":1}');
    expect((init.headers as Record<string, string>)["webhook-signature"]).toBe(
      signDelivery(KEY_BYTES, "id-1", 1000, '{"a":1}'),
    );
  });

  it("answers 'later' when the desk cannot be reached", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(
      await postToDesk(config, "ticket", "id", "{}", fetchImpl as unknown as typeof fetch),
    ).toEqual({
      kind: "later",
      reason: "network",
    });
  });
});
