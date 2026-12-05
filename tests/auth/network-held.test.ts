/**
 * A held connection on the website: the sign-in route sends the reader to
 * `/login?error=network_held&minutes=N`, and the page reads N back. Before 2026-12-05 the
 * page said "Too many requests. Please wait a moment and try again." for a hold that lasts
 * up to 15 minutes, with no word of the ways in that work at once.
 */
import { describe, expect, it } from "vitest";

import {
  NETWORK_HELD_ERROR,
  NETWORK_HOLD_MAX_MINUTES,
  networkHeldMinutes,
  networkHeldMinutesFromQuery,
  networkHeldPath,
} from "@/lib/auth/network-held";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

describe("a held connection's minutes", () => {
  it("are whole minutes rounded up, from 1 to the 15-minute window", () => {
    expect(networkHeldMinutes(600)).toBe(10);
    expect(networkHeldMinutes(601)).toBe(11);
    expect(networkHeldMinutes(1)).toBe(1);
    expect(networkHeldMinutes(0)).toBe(1);
    expect(networkHeldMinutes(60 * 60)).toBe(15);
    expect(networkHeldMinutes(Number.NaN)).toBe(15);
  });

  it("never outlast the connection's window", () => {
    expect(NETWORK_HOLD_MAX_MINUTES).toBe(RATE_POLICIES.loginNetwork.windowMs / 60_000);
  });

  it("travel to the sign-in page in its URL", () => {
    expect(NETWORK_HELD_ERROR).toBe("network_held");
    expect(networkHeldPath(600)).toBe("/login?error=network_held&minutes=10");
  });

  it("are read back only as a whole number from 1 to 15, else the whole window", () => {
    expect(networkHeldMinutesFromQuery("7")).toBe(7);
    expect(networkHeldMinutesFromQuery("07")).toBe(7);
    expect(networkHeldMinutesFromQuery("15")).toBe(15);
    for (const odd of ["0", "16", "99", "007", "-3", "2.5", "abc", "", undefined, ["3", "4"]]) {
      expect(networkHeldMinutesFromQuery(odd), String(odd)).toBe(15);
    }
  });
});
