/**
 * The limits docs/api-v1.md gives are the ones the code holds (RATE_POLICIES). The app lanes
 * build against that document, and it had fallen behind twice: `passwordReset` said 5 an hour
 * for a limit of 20, and the sign-up rows named caps for a device check that does not exist.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { RATE_POLICIES } from "@/lib/security/rate-limit";

const DOC = readFileSync(path.resolve(__dirname, "../../docs/api-v1.md"), "utf8");

const WINDOW_MS: Record<string, number> = {
  min: 60_000,
  "15 min": 15 * 60_000,
  hour: 60 * 60_000,
  day: 24 * 60 * 60_000,
};

type Told = { policy: string; max: number; windowMs: number; burst?: number; row: string };

const number = (written: string) => Number(written.replaceAll(",", ""));

/**
 * Every "`policy` … 5 / 15 min" of a table row, and a limit on reads, "`policy` … 3,000 at once,
 * then 60 / min": the policy in the first cell, or beside it.
 */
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
      const match =
        /^`([a-zA-Z]+)` (?:([\d,]+) at once, then )?([\d,]+)(?: [a-z ]+)? \/ (15 min|min|hour|day)$/.exec(
          pair,
        );
      if (!match) continue;
      told.push({
        policy: match[1]!,
        ...(match[2] ? { burst: number(match[2]) } : {}),
        max: number(match[3]!),
        windowMs: WINDOW_MS[match[4]!]!,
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
    for (const { policy, row, ...limit } of told) {
      expect(RATE_POLICIES, row).toHaveProperty(policy);
      expect(limit, row).toEqual(RATE_POLICIES[policy as keyof typeof RATE_POLICIES]);
    }
  });

  it("include every limit on reads", () => {
    const named = new Set(told.filter((limit) => limit.burst).map((limit) => limit.policy));
    const reads = Object.entries(RATE_POLICIES).filter(([, policy]) => "burst" in policy);
    expect([...named].sort()).toEqual(reads.map(([name]) => name).sort());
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

  it("claim no check of the device, which there is none of", () => {
    expect(DOC).toContain("The server makes no check of the device");
    expect(DOC).not.toMatch(/App Attest|Play Integrity|attestation is verified/i);
  });
});
