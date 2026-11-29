import { describe, expect, it } from "vitest";

import {
  APP_REGISTRATION_MAX_AGE_MS,
  APP_REGISTRATION_MIN_MS,
  checkAppRegistrationToken,
  issueAppRegistrationToken,
} from "@/lib/auth/app-registration";

describe("the app's registration note", () => {
  const now = Date.UTC(2026, 10, 28, 12);

  it("is accepted between its earliest and latest moments, with its nonce", () => {
    const note = issueAppRegistrationToken(now);
    const check = checkAppRegistrationToken(note.token, now + APP_REGISTRATION_MIN_MS);
    expect(check).toEqual({ ok: true, nonce: note.challenge });
    expect(new Date(note.notBefore).getTime()).toBe(now + APP_REGISTRATION_MIN_MS);
  });

  it("is refused sooner than a person could fill the screen in, or once it is old", () => {
    const { token } = issueAppRegistrationToken(now);
    expect(checkAppRegistrationToken(token, now + 500)).toEqual({ ok: false, reason: "too_fast" });
    expect(checkAppRegistrationToken(token, now + APP_REGISTRATION_MAX_AGE_MS + 1)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(checkAppRegistrationToken(token, now - 10 * 60_000)).toEqual({
      ok: false,
      reason: "from_future",
    });
  });

  it("is refused when forged or malformed", () => {
    const { token } = issueAppRegistrationToken(now);
    const forged = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    expect(checkAppRegistrationToken(forged, now + 5_000)).toEqual({ ok: false, reason: "forged" });
    expect(checkAppRegistrationToken("v1.whatever", now)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(checkAppRegistrationToken(42, now)).toEqual({ ok: false, reason: "malformed" });
  });
});
