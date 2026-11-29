import { describe, expect, it } from "vitest";
import { issueSignupFormToken } from "@/lib/auth/signup-guard";
import {
  checkSupportForm,
  issueSupportFormToken,
  SUPPORT_FORM_MAX_AGE_MS,
  supportFormProof,
} from "@/lib/support/form-guard";

const NOW = 1_764_331_200_000;
const fresh = () => issueSupportFormToken(NOW - 20_000);
const fields = (token: string, extra: Partial<Record<"trap" | "proof", unknown>> = {}) => ({
  token,
  trap: "",
  proof: supportFormProof(token),
  ...extra,
});

describe("the support form's guards", () => {
  it("lets a person's post through", () => {
    expect(checkSupportForm(fields(fresh()), NOW)).toMatchObject({ ok: true });
  });

  it("turns away the trap field, a missing script, and a forged or foreign note", () => {
    const token = fresh();
    expect(checkSupportForm(fields(token, { trap: "x" }), NOW)).toEqual({
      ok: false,
      reason: "trap_filled",
    });
    expect(checkSupportForm(fields(token, { proof: "" }), NOW)).toEqual({
      ok: false,
      reason: "no_script",
    });
    expect(checkSupportForm(fields(token, { proof: "00000000" }), NOW)).toEqual({
      ok: false,
      reason: "proof_wrong",
    });
    const forged = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    expect(checkSupportForm(fields(forged), NOW)).toMatchObject({ ok: false });
    // A sign-up form's note is signed with another key.
    const signup = issueSignupFormToken(NOW - 20_000);
    expect(checkSupportForm(fields(signup), NOW)).toEqual({ ok: false, reason: "token_forged" });
  });

  it("turns away a post sooner than a person could write, or a day old", () => {
    expect(checkSupportForm(fields(issueSupportFormToken(NOW - 1_000)), NOW)).toEqual({
      ok: false,
      reason: "too_fast",
    });
    expect(
      checkSupportForm(fields(issueSupportFormToken(NOW - SUPPORT_FORM_MAX_AGE_MS - 1)), NOW),
    ).toEqual({ ok: false, reason: "expired" });
  });
});
