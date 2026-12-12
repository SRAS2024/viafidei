/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { renderToStaticMarkup } from "react-dom/server";
import { SupportForm, type SupportFormLabels } from "@/app/support/SupportForm";
import { createTranslator } from "@/lib/i18n/translator";

vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator: make } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: make("en"), locale: "en" }) };
});

// The request headers the Footer reads: the app marker (x-vf-app) is set per test.
const requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));

import { Footer } from "@/components/layout/Footer";

const t = createTranslator("en");
const LABELS: SupportFormLabels = {
  name: t("support.name"),
  email: t("support.email"),
  subject: t("support.subject"),
  message: t("support.message"),
  fromAccount: t("support.fromAccount"),
  submit: t("support.submit"),
  sending: t("support.sending"),
  sentTitle: t("support.sent.title"),
  sentNumber: t("support.sent.number"),
  sentBody: t("support.sent.body"),
  queuedBody: t("support.queued.body"),
  another: t("support.another"),
  errors: {
    name: t("support.error.name"),
    email: t("support.error.email"),
    subject: t("support.error.subject"),
    message: t("support.error.message"),
    retry: t("support.error.retry", { button: t("support.submit") }),
    rate: t("support.error.rate"),
    busy: t("support.error.busy"),
    server: t("support.error.server"),
    offline: t("support.error.offline"),
    tooLong: t("profile.change.tooLong"),
  },
  locale: "en",
  needsScript: t("support.needsScript"),
  emailInstead: t("support.emailInstead"),
  privacyBefore: t("support.privacy.before"),
  privacyLink: t("support.privacy.link"),
  privacyAfter: t("support.privacy.after"),
  leaveEmpty: t("auth.leaveEmpty"),
};

const ORIGINAL_FETCH = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = vi.fn() as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  vi.useRealTimers();
});

const answer = (status: number, body: unknown) =>
  vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify(body), { status }));

async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Your name"), "Emma Dawson");
  await user.type(screen.getByLabelText("Your email address"), "emma@example.com");
  await user.type(screen.getByLabelText("Subject"), "Audio");
  await user.type(screen.getByLabelText("Message"), "The pray-along button is silent.");
  await user.click(screen.getByRole("button", { name: "Send request" }));
}

describe("SupportForm", () => {
  it("names every field, hides the trap, and passes axe", async () => {
    const { container } = render(
      <SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />,
    );
    for (const name of ["Your name", "Your email address", "Subject", "Message"]) {
      expect(screen.getByLabelText(name)).toBeTruthy();
    }
    expect(screen.queryByRole("textbox", { name: /leave this field empty/i })).toBeNull();
    expect(screen.getByRole("link", { name: "support@averentium.com" }).getAttribute("href")).toBe(
      "mailto:support@averentium.com?subject=Via%20Fidei%3A%20",
    );
    expect((await axe(container)).violations).toEqual([]);
  });

  it("shows the request number under a focused 'Thank you' heading", async () => {
    answer(201, { ok: true, outcome: "filed", number: "42" });
    const user = userEvent.setup();
    render(<SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000); // past the form's hold
    await fillAndSend(user);
    const heading = await screen.findByRole("heading", { name: "Thank you" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Your request number is 42.")).toBeTruthy();
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0]!;
    expect(url).toBe("/api/support");
    expect((init!.headers as Record<string, string>).accept).toBe("application/json");
    vi.restoreAllMocks();
  });

  it("puts a field's problem right above it and focuses the field, keeping what was typed", async () => {
    answer(400, { ok: false, outcome: "invalid", field: "email" });
    const user = userEvent.setup();
    render(<SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    await fillAndSend(user);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(LABELS.errors.email);
    const email = screen.getByLabelText("Your email address");
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toContain("silent");
    vi.restoreAllMocks();
  });

  it("checks the fields before sending anything", async () => {
    const user = userEvent.setup();
    render(<SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />);
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect((await screen.findByRole("alert")).textContent).toBe(LABELS.errors.name);
    expect(document.activeElement).toBe(screen.getByLabelText("Your name"));
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("takes a field in which nothing shows for an empty one", async () => {
    const user = userEvent.setup();
    render(<SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "\u2800\u200b" } });
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect((await screen.findByRole("alert")).textContent).toBe(LABELS.errors.name);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("says the connection failed and keeps the message", async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError("offline"));
    const user = userEvent.setup();
    render(<SupportForm labels={LABELS} formToken="v1.x" member={null} initial={null} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    await fillAndSend(user);
    expect((await screen.findByRole("alert")).textContent).toBe(LABELS.errors.offline);
    expect((screen.getByLabelText("Subject") as HTMLInputElement).value).toBe("Audio");
    vi.restoreAllMocks();
  });

  it("shows a member's own name and address, not editable", () => {
    render(
      <SupportForm
        labels={LABELS}
        formToken="v1.x"
        member={{ name: "Marcus Bryan", email: "marcus@example.com" }}
        initial={null}
      />,
    );
    const name = screen.getByLabelText("Your name") as HTMLInputElement;
    expect(name.value).toBe("Marcus Bryan");
    expect(name.readOnly).toBe(true);
    expect(screen.getByText(LABELS.fromAccount)).toBeTruthy();
  });

  it("shows the outcome a post without script came back with", () => {
    render(
      <SupportForm
        labels={LABELS}
        formToken="v1.x"
        member={null}
        initial={{ kind: "sent", number: null }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Thank you" })).toBeTruthy();
    expect(screen.getByText(LABELS.queuedBody)).toBeTruthy();
  });
});

describe("Footer", () => {
  it("lists Give, Support, Sources, Terms and Privacy in a named landmark, keeps the copyright", async () => {
    requestHeaders.delete("x-vf-app");
    const html = renderToStaticMarkup(await Footer());
    document.body.innerHTML = html;
    const nav = screen.getByRole("navigation", { name: "Site information" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => [
      a.textContent,
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["Give", "/give"],
      ["Support", "/support"],
      ["Sources", "/sources"],
      ["Terms", "/terms"],
      ["Privacy", "/privacy"],
    ]);
    // The owner's wording (2026-12-04); the licence of an adapted text is credited at the foot
    // of the item's own page (1.3).
    expect(html).toContain(`© ${new Date().getFullYear()} Via Fidei. All rights reserved.`);
    expect(html).not.toContain("except where noted");
    await act(async () => {});
  });

  it("loads the Give page afresh: its own security policy lets Stripe.js in", async () => {
    // A move inside the site (Next's <Link>) keeps the policy of the page the browser
    // loaded, which refuses Stripe.js: the Give page then said "Something went wrong"
    // (2026-12-05). Only Give is a plain link; the others stay moves inside the site.
    requestHeaders.delete("x-vf-app");
    document.body.innerHTML = renderToStaticMarkup(await Footer());
    const nav = screen.getByRole("navigation", { name: "Site information" });
    const fullLoads = Array.from(nav.querySelectorAll("a[data-full-load]")).map((a) =>
      a.getAttribute("href"),
    );
    expect(fullLoads).toEqual(["/give"]);
    await act(async () => {});
  });

  it("leaves out Give on a page the apps opened", async () => {
    requestHeaders.set("x-vf-app", "1");
    const html = renderToStaticMarkup(await Footer());
    expect(html).not.toContain("Give");
    expect(html).not.toContain("/give");
    expect(html).toContain('href="/support"');
    requestHeaders.delete("x-vf-app");
    await act(async () => {});
  });
});

describe("a request longer than the desk files", () => {
  it("stays as it was pasted, and its length is said", () => {
    render(<SupportForm labels={LABELS} formToken="token" member={null} initial={null} />);
    const message = screen.getByLabelText("Message");
    for (const [name, value] of [
      ["Your name", "Emma Dawson"],
      ["Your email address", "emma@example.com"],
      ["Subject", "Audio"],
      ["Message", "m".repeat(5001)],
    ] as const) {
      const field = screen.getByLabelText(name);
      expect(field).not.toHaveAttribute("maxlength");
      fireEvent.change(field, { target: { value } });
    }
    fireEvent.submit(message.closest("form")!);
    expect(message).toHaveValue("m".repeat(5001));
    expect(message).toHaveFocus();
    expect(message).toHaveAccessibleDescription(
      "This is 5,001 characters long and the limit is 5,000. Shorten it, then try again.",
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
