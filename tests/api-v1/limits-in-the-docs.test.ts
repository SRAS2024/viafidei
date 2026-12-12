/**
 * The limits docs/api-v1.md gives are the ones the code holds (RATE_POLICIES). The app lanes
 * build against that document, and it had fallen behind twice: `passwordReset` said 5 an hour
 * for a limit of 20, and the sign-up rows named caps for a device check that does not exist.
 * It also promised the X-RateLimit headers on every answer, which only reads carry.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 7, resetAt: Date.now() + 60_000 }),
}));

import { ok, v1Route } from "@/lib/api-v1/http";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const DOC = readFileSync(path.resolve(__dirname, "../../docs/api-v1.md"), "utf8");

const WINDOW_MS: Record<string, number> = {
  min: 60_000,
  "15 min": 15 * 60_000,
  hour: 60 * 60_000,
  day: 24 * 60 * 60_000,
};

type Told = { policy: string; max: number; windowMs: number; row: string };

/** Every "`policy` … 5 / 15 min" of a table row: the policy in the first cell, or beside it. */
function limitsTold(): Told[] {
  const told: Told[] = [];
  for (const row of DOC.split("\n").filter((line) => line.startsWith("| `"))) {
    const cells = row.split("|").map((cell) => cell.trim());
    // §1.6: the policy in its own cell, the limit in the next. §7.6: both in one cell, and two
    // of them joined by "and".
    const own = /^`([a-zA-Z]+)`$/.exec(cells[1] ?? "");
    const pairs = own
      ? [`\`${own[1]}\` ${cells[2] ?? ""}`]
      : (cells[1] ?? "").split(" and ").filter((part) => part.includes(" / "));
    for (const pair of pairs) {
      const match = /^`([a-zA-Z]+)` ([\d,]+)(?: [a-z ]+)? \/ (15 min|min|hour|day)$/.exec(pair);
      if (!match) continue;
      told.push({
        policy: match[1]!,
        max: Number(match[2]!.replaceAll(",", "")),
        windowMs: WINDOW_MS[match[3]!]!,
        row,
      });
    }
  }
  return told;
}

describe("the limits in docs/api-v1.md", () => {
  const told = limitsTold();

  it("are the ones the code holds, each of them", () => {
    expect(told.length).toBeGreaterThan(20);
    for (const { policy, max, windowMs, row } of told) {
      expect(RATE_POLICIES, row).toHaveProperty(policy);
      expect({ max, windowMs }, row).toEqual(RATE_POLICIES[policy as keyof typeof RATE_POLICIES]);
    }
  });

  it("include every one an app's sign-up, its email and a new password can meet", () => {
    const named = new Set(told.map((limit) => limit.policy));
    for (const policy of [
      "appRegistrationToken",
      "appRegister",
      "appRegisterDaily",
      "appRegisterSiteDaily",
      "appWelcomeDaily",
      "appWelcomeSiteDaily",
      "emailVerification",
      "emailVerificationDaily",
      "emailVerificationMailboxDaily",
      "emailVerificationNetwork",
      "emailVerificationSiteDaily",
      "emailVerificationLink",
      "emailCodeAccount",
      "emailCodeAccountDaily",
      "emailCodeNetwork",
      "passwordReset",
      "passwordResetAddress",
      "passwordResetUnverified",
      "passwordResetUnverifiedMailbox",
      "passwordResetUnverifiedNetwork",
      "passwordResetUnverifiedSiteDaily",
    ]) {
      expect(named, policy).toContain(policy);
    }
  });

  // The document's "one of the first five rows (`api…` and `prayAlong`)".
  const READS = ["apiRead", "apiSearch", "apiNear", "apiBundle", "prayAlong"] as const;

  it("say which answers carry the X-RateLimit headers: those counted as reads, no others", async () => {
    const limitOf = async (policy: (typeof READS)[number] | null) => {
      const route = v1Route({ policy, cache: "none" }, async () => ok({}));
      const { headers } = await route(new NextRequest("http://localhost/api/v1/any"));
      return headers.get("x-ratelimit-limit");
    };
    for (const policy of READS) {
      expect(await limitOf(policy), policy).toBe(String(RATE_POLICIES[policy].max));
    }
    expect(await limitOf(null)).toBeNull();

    const routes = path.resolve(__dirname, "../../src/app/api/v1");
    const policies = readdirSync(routes, { recursive: true, encoding: "utf8" })
      .filter((file) => path.basename(file) === "route.ts")
      .flatMap((file) =>
        [...readFileSync(path.join(routes, file), "utf8").matchAll(/policy: "(\w+)"/g)].map(
          (match) => match[1]!,
        ),
      );
    expect([...new Set(policies)].sort()).toEqual([...READS].sort());

    expect(told.slice(0, READS.length).map((limit) => limit.policy)).toEqual([...READS]);
    const words = DOC.replace(/\s+/g, " ");
    expect(words).toContain(
      "one of the first five rows (`api…` and `prayAlong`), carries that row's",
    );
    expect(words).not.toContain("Every response carries `X-RateLimit");
  });

  it("claim no check of the device, which there is none of", () => {
    expect(DOC).toContain("The server makes no check of the device");
    expect(DOC).not.toMatch(/App Attest|Play Integrity|attestation is verified/i);
  });
});
