/**
 * @vitest-environment jsdom
 */
/**
 * The step after sign-up (owner, 2026-12-05): "We have sent a verification email to <address>.
 * Open it and select “Verify email”, or enter the 6-digit code below." One labelled field, a
 * refusal tied to it and announced, success that takes focus, and Resend that reports in a
 * status region present from the start. The owner uses VoiceOver: every state is checked
 * through the accessibility tree and axe.
 */
import { normalizeEmailCode } from "@/lib/auth/email-code-format";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

import { VerifyCodeForm, type VerifyCodeLabels } from "@/app/verify-email/VerifyCodeForm";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";

const EN = DICTIONARIES.en!;
const LABELS: VerifyCodeLabels = {
  sent: EN["auth.verify.code.sent"]!,
  notSent: EN["auth.verify.code.notSent"]!,
  leadLinkOnly: EN["auth.verify.code.leadLinkOnly"]!,
  leadExpired: EN["auth.verify.code.leadExpired"]!,
  label: EN["auth.verify.code.label"]!,
  submit: EN["auth.verify.code.submit"]!,
  format: EN["auth.verify.code.format"]!,
  wrong: EN["auth.verify.code.wrong"]!,
  wrongLeft: {
    one: EN["auth.verify.code.wrongLeft.one"]!,
    other: EN["auth.verify.code.wrongLeft.other"]!,
  },
  expired: EN["auth.verify.code.expired"]!,
  tooManyTries: EN["auth.verify.code.tooManyTries"]!,
  rateLimited: EN["auth.verify.code.rateLimited"]!,
  error: EN["auth.verify.code.error"]!,
  success: EN["auth.verify.success"]!,
  alreadyVerified: EN["auth.verify.alreadyVerified"]!,
  resend: EN["auth.verify.resend"]!,
  resent: EN["auth.verify.code.resent"]!,
  resendRateLimited: EN["auth.verify.resendRateLimited"]!,
  resendDeliveryFailed: EN["auth.verify.resendDeliveryFailed"]!,
  resendError: EN["auth.verify.resendError"]!,
  later: EN["auth.verify.code.later"]!,
  continue: EN["auth.verify.code.continue"]!,
};
const EMAIL = "emma@example.com";

const fetchMock = () => globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const ORIGINAL_FETCH = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = vi.fn() as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  vi.restoreAllMocks();
});

function setup(props: Partial<Parameters<typeof VerifyCodeForm>[0]> = {}) {
  const user = userEvent.setup();
  const view = render(
    <VerifyCodeForm
      email={EMAIL}
      next="/parishes/st-marys"
      notSent={false}
      labels={LABELS}
      {...props}
    />,
  );
  const field = screen.getByLabelText(LABELS.label);
  return { user, view, field };
}

describe("VerifyCodeForm", () => {
  it("says where the email went, then offers one labelled code field, Verify, Resend and Not now", async () => {
    const { view, field } = setup();
    expect(
      screen.getByText(
        (_, el) => el?.tagName === "P" && el.textContent === LABELS.sent.replace("{email}", EMAIL),
      ),
    ).toBeInTheDocument();
    // One plain sentence: no inline markup to split it into several VoiceOver stops.
    expect(view.container.querySelector(".vf-verify-lead")?.children).toHaveLength(0);
    expect(field).toHaveAttribute("name", "code");
    expect(field).toHaveAttribute("inputmode", "numeric");
    expect(field).toHaveAttribute("autocomplete", "one-time-code");
    expect(field).toHaveAttribute("type", "text");
    expect(field).not.toHaveAttribute("aria-invalid");
    // Nothing takes focus on arrival: a screen reader starts with the heading and the message.
    expect(field).not.toHaveFocus();
    expect(screen.getByRole("button", { name: LABELS.submit })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: LABELS.resend })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: LABELS.later })).toHaveAttribute(
      "href",
      "/parishes/st-marys",
    );
    // The status region is there, empty, before anything is sent, so its words are announced.
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    // Real posts with a way back, so a press before the script has run still works.
    const forms = view.container.querySelectorAll("form");
    expect([...forms].map((f) => f.getAttribute("action"))).toEqual([
      "/api/auth/verify-email/code",
      "/api/auth/verify-email/resend",
    ]);
    for (const form of forms) {
      expect(form.querySelector('input[name="next"]')).toHaveValue("/parishes/st-marys");
    }
    expect((await axe(view.container)).violations).toEqual([]);
  });

  it("refuses text that is not six digits at once, tied to the field, without asking the server", async () => {
    const { user, view, field } = setup();
    await user.type(field, "12a");
    await user.click(screen.getByRole("button", { name: LABELS.submit }));
    expect(screen.getByRole("alert")).toHaveTextContent(LABELS.format);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(LABELS.format);
    expect(field).toHaveFocus();
    expect(fetchMock()).not.toHaveBeenCalled();
    expect((await axe(view.container)).violations).toEqual([]);
    // Editing answers it.
    await user.type(field, "4");
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the code as typed and says a wrong one is wrong, back in the field", async () => {
    fetchMock().mockResolvedValueOnce(
      answer(400, {
        ok: false,
        error: "invalid",
        message: "invalid_code",
        details: { triesLeft: 4 },
      }),
    );
    const { user, field } = setup();
    await user.type(field, "042 918");
    await user.click(screen.getByRole("button", { name: LABELS.submit }));
    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.wrong);
    expect(field).toHaveAccessibleDescription(LABELS.wrong);
    expect(field).toHaveFocus();
    const [url, init] = fetchMock().mock.calls[0]!;
    expect(url).toBe("/api/auth/verify-email/code");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ code: "042 918" });
  });

  it.each([
    ["expired", LABELS.expired],
    ["too_many_tries", LABELS.tooManyTries],
  ])(
    "explains %s and leaves focus where it was (the fix is Resend or the link)",
    async (message, text) => {
      fetchMock().mockResolvedValueOnce(answer(400, { ok: false, error: "invalid", message }));
      const { user, field } = setup();
      await user.type(field, "042917");
      const verify = screen.getByRole("button", { name: LABELS.submit });
      await user.click(verify);
      expect(await screen.findByRole("alert")).toHaveTextContent(text);
      expect(field).toHaveAccessibleDescription(text);
      expect(field).not.toHaveFocus();
    },
  );

  it("says when there have been too many tries from this account or connection", async () => {
    fetchMock().mockResolvedValueOnce(answer(429, { ok: false, error: "rate_limited" }));
    const { user, field } = setup();
    await user.type(field, "042917");
    await user.click(screen.getByRole("button", { name: LABELS.submit }));
    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.rateLimited);
  });

  it("on success, replaces the form with the message, moves focus to it, and offers Continue", async () => {
    fetchMock().mockResolvedValueOnce(answer(200, { ok: true, verified: true }));
    const { user, view, field } = setup();
    await user.type(field, "042917");
    await user.click(screen.getByRole("button", { name: LABELS.submit }));
    const done = await screen.findByRole("status");
    expect(done).toHaveTextContent("Your email is verified. Thank you!");
    expect(done).toHaveFocus();
    expect(screen.queryByLabelText(LABELS.label)).toBeNull();
    expect(screen.getByRole("link", { name: LABELS.continue })).toHaveAttribute(
      "href",
      "/parishes/st-marys",
    );
    expect((await axe(view.container)).violations).toEqual([]);
  });

  it("Resend reports in the status region that was there from the start", async () => {
    fetchMock().mockResolvedValueOnce(answer(200, { ok: true, requested: true, email: EMAIL }));
    const { user } = setup();
    const status = screen.getByRole("status");
    await user.click(screen.getByRole("button", { name: LABELS.resend }));
    expect(await screen.findByText(`We have sent a new verification email to ${EMAIL}.`)).toBe(
      status,
    );
    expect(fetchMock().mock.calls[0]![0]).toBe("/api/auth/verify-email/resend");
  });

  it("Resend says when it must wait, or could not send", async () => {
    fetchMock().mockResolvedValueOnce(answer(429, { ok: false, error: "rate_limited" }));
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: LABELS.resend }));
    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.resendRateLimited);
    fetchMock().mockResolvedValueOnce(
      answer(500, { ok: false, error: "server_error", message: "delivery_failed" }),
    );
    await user.click(screen.getByRole("button", { name: LABELS.resend }));
    expect(await screen.findByText(LABELS.resendDeliveryFailed)).toHaveAttribute("role", "alert");
  });

  it("an address verified meanwhile (the link, on another device) is said so", async () => {
    fetchMock().mockResolvedValueOnce(answer(409, { ok: false, error: "conflict" }));
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: LABELS.resend }));
    const done = await screen.findByRole("status");
    expect(done).toHaveTextContent(LABELS.alreadyVerified);
    expect(done).toHaveFocus();
  });

  it("when the sign-up email could not be sent, says so instead of 'We have sent', until Resend works", async () => {
    fetchMock().mockResolvedValueOnce(answer(200, { ok: true, requested: true, email: EMAIL }));
    const { user, view } = setup({ lead: "notSent" });
    expect(screen.getByText(LABELS.notSent)).toBeInTheDocument();
    expect(screen.queryByText(LABELS.sent.replace("{email}", EMAIL))).toBeNull();
    // Both forms carry it, so a plain post comes back saying the same.
    expect(view.container.querySelectorAll('input[name="sent"][value="0"]')).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: LABELS.resend }));
    await screen.findByText(`We have sent a new verification email to ${EMAIL}.`);
    expect(screen.queryByText(LABELS.notSent)).toBeNull();
    expect(screen.getByText(LABELS.sent.replace("{email}", EMAIL))).toBeInTheDocument();
    expect(view.container.querySelectorAll('input[name="sent"]')).toHaveLength(0);
  });

  // All past their 24 hours, or none ever sent (an app's sign-up on a day when the automatic
  // emails were used up): the page cannot tell which, so the words are true of both.
  it("when no email is live, leads with Resend instead of 'We have sent'", () => {
    setup({ lead: "expired" });
    expect(
      screen.getByText(
        "Your verification email has expired or could not be sent. Select “Resend verification email” to get a new link and code.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/We have sent/)).toBeNull();
  });

  it("when the live email is from before codes, says its button works and Resend brings a code", () => {
    setup({ lead: "linkOnly" });
    expect(screen.getByText(LABELS.leadLinkOnly.replace("{email}", EMAIL))).toBeInTheDocument();
  });

  it("says how many tries are left once two or fewer remain, in the reader's plural", async () => {
    const { user, field } = setup();
    for (const [left, said] of [
      [3, LABELS.wrong],
      [2, "That code is not right. You have 2 tries left."],
      [1, "That code is not right. You have 1 try left."],
    ] as const) {
      fetchMock().mockResolvedValueOnce(
        answer(400, {
          ok: false,
          error: "invalid",
          message: "invalid_code",
          details: { triesLeft: left },
        }),
      );
      await user.clear(field);
      await user.type(field, "000000");
      await user.click(screen.getByRole("button", { name: LABELS.submit }));
      await expect.poll(() => field.getAttribute("aria-invalid")).toBe("true");
      expect(field).toHaveAccessibleDescription(said);
      expect(field).toHaveFocus();
    }
  });

  it("a plain post's refusal arrives with focus on the field, whose description says why", () => {
    setup({ arrival: { kind: "code_error", reason: "invalid_code" } });
    const field = screen.getByLabelText(LABELS.label);
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(LABELS.wrong);
  });

  it("a plain post's Resend arrives with focus on what it says", () => {
    setup({ arrival: { kind: "resent" } });
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(`email to ${EMAIL}`);
  });
});

describe("a code copied with the space of the email around it", () => {
  it("is neither cut nor refused", () => {
    setup();
    const field = screen.getByLabelText(LABELS.label);
    expect(field).not.toHaveAttribute("maxlength");
    const copied = `${" ".repeat(12)}123 456\u00a0${" ".repeat(12)}`;
    expect(normalizeEmailCode(copied)).toBe("123456");
  });
});
