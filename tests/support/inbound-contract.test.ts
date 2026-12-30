import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/support/inbound/route";
import { handleInboundEmail, MAX_INBOUND_BYTES } from "@/lib/support/inbound";
import { signatureOf, signedHeaders, signingKeyFrom } from "@/lib/support/signatures";
import fixture from "./fixtures/inbound-vectors.json";

/**
 * The door the console's mail room hands Via Fidei's email in at (docs/support-inbound.md):
 * the signed bytes both sides agreed on, and every answer that needs no database. What is
 * filed is in tests/integration/support-inbound.test.ts.
 */

const URL_ = "https://etviafidei.com/api/support/inbound";
const key = signingKeyFrom(fixture.secret)!;
const nowMs = Number(fixture.vectors.fresh.timestamp) * 1000;

const post = (body: string, headers: Record<string, string>) =>
  new Request(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
const signed = (body: string, at = nowMs) =>
  post(body, signedHeaders(key, body, { id: "msg_1", nowMs: at }));
const answerOf = async (response: Response) => [response.status, await response.json()];

describe("the inbound contract", () => {
  it.each(Object.entries(fixture.vectors))("the %s vector's signature is ours", (_name, vector) => {
    const { id, timestamp, body, signature } = vector;
    expect(`v1,${signatureOf(key, id, timestamp, body)}`).toBe(signature);
  });

  it("the document shows the vectors as they are", () => {
    const doc = fs.readFileSync(path.join(process.cwd(), "docs/support-inbound.md"), "utf8");
    for (const { id, timestamp, body, signature } of Object.values(fixture.vectors)) {
      for (const shown of [id, timestamp, signature, `\n${body}\n`]) expect(doc).toContain(shown);
    }
  });

  it("refuses a wrong, an old and an altered signature, and one with no headers", async () => {
    const { id, timestamp, body, signature } = fixture.vectors.fresh;
    const headers = (over: Record<string, string> = {}) => ({
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": signature,
      ...over,
    });
    const refused = [
      [post(body, {}), nowMs],
      [post(body.replace("a", "b"), headers()), nowMs],
      [post(body, headers({ "webhook-id": "msg_other" })), nowMs],
      [post(body, headers({ "webhook-signature": "v1,AAAA" })), nowMs],
      [post(body, headers()), nowMs + 301_000],
      [post(body, headers()), nowMs - 301_000],
    ] as const;
    for (const [request, at] of refused) {
      const response = await handleInboundEmail(request, { keys: [key], nowMs: at });
      expect(response.status).toBe(401);
    }
    const other = signingKeyFrom(`whsec_${Buffer.alloc(32, 9).toString("base64")}`)!;
    expect((await handleInboundEmail(post(body, headers()), { keys: [other], nowMs })).status).toBe(
      401,
    );
  });

  it("refuses a body that is not JSON, not the agreed shape, or too long", async () => {
    const good = JSON.parse(fixture.vectors.fresh.body);
    for (const body of [
      "not json",
      "{}",
      JSON.stringify({ ...good, extra: 1 }),
      JSON.stringify({ ...good, v: 2 }),
    ]) {
      const [status, answer] = await answerOf(
        await handleInboundEmail(signed(body), { keys: [key], nowMs }),
      );
      expect(status).toBe(400);
      expect(answer).toEqual({ error: "invalid" });
      expect(JSON.stringify(answer)).not.toContain(good.email?.from ?? "example.com");
    }
    const long = signed("x".repeat(MAX_INBOUND_BYTES + 1));
    expect((await handleInboundEmail(long, { keys: [key], nowMs })).status).toBe(413);
  });
});

describe("POST /api/support/inbound", () => {
  beforeEach(() => vi.stubEnv("MAILROOM_SECRET_PREVIOUS", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("does not exist until the secret is set", async () => {
    vi.stubEnv("MAILROOM_SECRET", "");
    expect((await POST(signed(fixture.vectors.fresh.body, Date.now()) as never)).status).toBe(404);
  });

  it("answers 401 to anybody without the secret", async () => {
    vi.stubEnv("MAILROOM_SECRET", fixture.secret);
    expect((await POST(post(fixture.vectors.fresh.body, {}) as never)).status).toBe(401);
  });
});
