import { describe, expect, it } from "vitest";
import { eraseBody, ticketBody } from "@/lib/support/outbox";

/**
 * The exact bytes Via Fidei sends to Averentium's desk (Help's POST /api/support/viafidei
 * and /erase). Help's schema is strict, so a renamed or extra key is refused with 400 and
 * the request is lost. The same JSON strings are pinned in Help's
 * web/tests/support-viafidei-contract.test.ts, which runs them through Help's own schema.
 * Change both together.
 */
export const MEMBER_TICKET =
  '{"v":1,"channel":"site","name":"Emma Dawson","email":"emma@example.com","subject":"A question","message":"Where is the Rosary?\\nThank you.","locale":"en","member":{"id":"cm3k9x0a10000vf8z2b7c4d5e"},"client":{"ip":"203.0.113.9","userAgent":"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"}}';
export const VISITOR_APP_TICKET =
  '{"v":1,"channel":"ios","name":"Marcus Bryan","email":"marcus@example.com","subject":"Prayer times","message":"The Angelus reminder","locale":"es","member":null,"client":{"ip":null,"userAgent":null}}';
export const ERASE = '{"v":1,"member":{"id":"cm3k9x0a10000vf8z2b7c4d5e"}}';

describe("the desk contract (pinned on both sides)", () => {
  it("sends a member's ticket exactly as Help reads it", () => {
    expect(
      ticketBody({
        name: "Emma Dawson",
        email: "emma@example.com",
        subject: "A question",
        message: "Where is the Rosary?\nThank you.",
        locale: "en",
        userId: "cm3k9x0a10000vf8z2b7c4d5e",
        visitorIp: "203.0.113.9",
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
        channel: "site",
      }),
    ).toBe(MEMBER_TICKET);
  });

  it("sends a visitor's app ticket, with no address it could not tell, exactly as Help reads it", () => {
    expect(
      ticketBody({
        name: "Marcus Bryan",
        email: "marcus@example.com",
        subject: "Prayer times",
        message: "The Angelus reminder",
        locale: "es",
        userId: null,
        visitorIp: null,
        channel: "ios",
      }),
    ).toBe(VISITOR_APP_TICKET);
  });

  it("never sends an address Help would refuse, and keeps the user agent within its limit", () => {
    const body = JSON.parse(
      ticketBody({
        name: "A",
        email: "a@example.com",
        subject: "S",
        message: "Hello",
        locale: "en",
        userId: null,
        visitorIp: "unknown",
        userAgent: "x".repeat(600),
        channel: "site",
      }),
    ) as { client: { ip: string | null; userAgent: string } };
    expect(body.client.ip).toBeNull();
    expect(body.client.userAgent).toHaveLength(512);
    const v6 = JSON.parse(
      ticketBody({
        name: "A",
        email: "a@example.com",
        subject: "S",
        message: "Hello",
        locale: "en",
        userId: null,
        visitorIp: "2001:db8::1",
        channel: "android",
      }),
    ) as { client: { ip: string } };
    expect(v6.client.ip).toBe("2001:db8::1");
  });

  it("sends the erase exactly as Help reads it", () => {
    expect(eraseBody("cm3k9x0a10000vf8z2b7c4d5e")).toBe(ERASE);
  });
});
