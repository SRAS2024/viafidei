/**
 * @vitest-environment jsdom
 */
/**
 * The log in and create account pages take `error` and `next` straight from the URL, and
 * after a failed attempt they get the reader's words back from a cookie.
 *
 * `error` used to be looked up on a plain object, so /register?error=constructor found an
 * inherited function, which cannot be passed to a client component: the whole page answered
 * 500 and showed "Registration unavailable" where the form should be.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

let cookieJar: FakeCookieJar;
vi.mock("next/headers", () => ({
  cookies: () => cookieJar,
}));

vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: createTranslator("en"), locale: "en" }) };
});

import ForgotPasswordPage from "@/app/forgot-password/page";
import LoginPage from "@/app/login/page";
import RegisterPage, { generateMetadata as registerMetadata } from "@/app/register/page";
import ResetPasswordPage from "@/app/reset-password/page";
import { keepFormFields } from "@/lib/auth/form-flash";
import { checkSignupForm } from "@/lib/auth/signup-guard";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";

const EN = DICTIONARIES.en!;

async function showRegister(params: Record<string, string | string[]>) {
  render(await RegisterPage({ searchParams: Promise.resolve(params) }));
}

async function showLogin(params: Record<string, string | string[]>) {
  render(await LoginPage({ searchParams: Promise.resolve(params) as never }));
}

function hiddenNext(): string | null {
  return document.querySelector<HTMLInputElement>('input[name="next"]')?.value ?? null;
}

beforeEach(() => {
  cookieJar = createCookieJar();
});

afterEach(() => cleanup());

describe("/register", () => {
  // What a server page hands a client component must be data: a function here is the very
  // thing that made the page answer 500.
  it.each(["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"])(
    "hands the form no inherited member for ?error=%s",
    async (code) => {
      const page = await RegisterPage({ searchParams: Promise.resolve({ error: code }) });
      const form = (page.props as { children: ReactElement<{ errorField?: unknown }> }).children;
      expect(form.props.errorField).toBeUndefined();
    },
  );

  it.each(["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"])(
    "shows the generic error above a working form for ?error=%s",
    async (code) => {
      await showRegister({ error: code });
      expect(screen.getByLabelText(EN["auth.firstName"]!)).toBeInTheDocument();
      // It belongs to no field, so focus goes to the message and no field is marked.
      expect(screen.getByText(EN["auth.error.generic"]!)).toHaveFocus();
      expect(screen.getByLabelText(EN["auth.email"]!)).not.toHaveAttribute("aria-invalid");
    },
  );

  it("still ties a known failure to its field", async () => {
    await showRegister({ error: "exists" });
    const email = screen.getByLabelText(EN["auth.email"]!);
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveFocus();
  });

  it("copes with a repeated error parameter", async () => {
    await showRegister({ error: ["exists", "weak"] });
    expect(screen.getByText(EN["auth.error.generic"]!)).toHaveFocus();
  });

  it("carries a safe next into the form and the log in link", async () => {
    await showRegister({ next: "/prayers/hail-mary" });
    expect(hiddenNext()).toBe("/prayers/hail-mary");
    expect(screen.getByRole("link", { name: EN["auth.toLogin"]! })).toHaveAttribute(
      "href",
      "/login?next=%2Fprayers%2Fhail-mary",
    );
  });

  it.each(["/\t/evil.example", "//evil.example", "/\\evil.example", "https://evil.example"])(
    "keeps the hostile next %j out of the form and the link",
    async (next) => {
      await showRegister({ next });
      expect(hiddenNext()).toBeNull();
      expect(screen.getByRole("link", { name: EN["auth.toLogin"]! })).toHaveAttribute(
        "href",
        "/login",
      );
    },
  );

  it("gives back what the reader typed after a failure, and never a password", async () => {
    await keepFormFields("/register", {
      firstName: "María",
      lastName: "Ó Súilleabháin",
      email: "maria@example.test",
    });
    await showRegister({ error: "exists" });
    expect(screen.getByLabelText(EN["auth.firstName"]!)).toHaveValue("María");
    expect(screen.getByLabelText(EN["auth.lastName"]!)).toHaveValue("Ó Súilleabháin");
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("maria@example.test");
    expect(screen.getByLabelText(EN["auth.password"]!)).toHaveValue("");
    expect(screen.getByLabelText(EN["auth.passwordConfirm"]!)).toHaveValue("");
  });

  it("gives nothing back on a fresh visit, with or without the cookie", async () => {
    await keepFormFields("/register", { email: "maria@example.test" });
    await showRegister({});
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("");
  });

  it("hands each copy of the form its own note of when it was made, signed by the server", async () => {
    const before = Date.now();
    await showRegister({});
    const note = () =>
      document.querySelector<HTMLInputElement>('input[name="formToken"]')?.value ?? "";
    const first = note();
    const result = checkSignupForm(
      { token: first, trap: "", proof: signupFormProof(first) },
      before + 20_000,
    );
    expect(result.ok).toBe(true);
    expect(result.ok && result.issuedAt).toBeGreaterThanOrEqual(before);
    cleanup();
    await showRegister({});
    expect(note()).not.toBe(first);
  });

  // The form's bot guards sent the post back. Names and address come back; the password
  // never does, so the message stands above the password field and focus goes there.
  it("asks for the password again when the post was turned back", async () => {
    await keepFormFields("/register", { firstName: "María", email: "maria@example.test" });
    await showRegister({ error: "retry" });
    const password = screen.getByLabelText(EN["auth.password"]!);
    const message = EN["auth.error.retry"]!.replace("{button}", EN["auth.submitRegister"]!);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(message).toContain("Create account");
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(message);
    expect(screen.getByLabelText(EN["auth.firstName"]!)).toHaveValue("María");
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("maria@example.test");
  });

  // A refusal that belongs to no one field is what the reader is taken to, so a screen
  // reader says it; focus on "First name" said only "First name".
  it.each([
    ["daily_limit", "auth.error.dailyLimit"],
    ["rate_limited", "auth.error.rateLimited"],
    ["server", "auth.error.generic"],
    ["agreement_outdated", "auth.error.agreementOutdated"],
  ])("takes the reader to the reason for ?error=%s", async (code, key) => {
    await showRegister({ error: code });
    expect(screen.getByText(EN[key]!)).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says when no more accounts can be made today", () => {
    expect(EN["auth.error.dailyLimit"]).toMatch(/tomorrow/);
  });

  // One control (owner, 2026-12-11): nothing about agreements but the box and its link.
  it("asks with the one box, and says nothing else about agreements", async () => {
    await showRegister({});
    expect((await registerMetadata()).title).toBe(EN["auth.register"]);
    const box = screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
    expect(screen.getAllByRole("checkbox")).toEqual([box]);
    expect(box).not.toBeChecked();
    expect(
      screen.getByRole("link", { name: "Terms & Conditions (opens in a new tab)" }),
    ).toHaveAttribute("href", "/terms");
    expect(document.querySelector("a[href='/privacy'], a[href='/agreement']")).toBeNull();
    expect(document.body.textContent).not.toMatch(
      /privacy policy|Via Fidei Agreement|arbitration|matter most|English text|I consent/i,
    );
  });

  it("goes back to the box a plain post left empty, with the reason under it alone", async () => {
    await keepFormFields("/register", { firstName: "María", email: "maria@example.test" });
    await showRegister({ error: "agreement" });
    const box = screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription("Check this box to continue.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("maria@example.test");
  });

  it("says when the Terms & Conditions changed while the page was open, with the box empty", async () => {
    await keepFormFields("/register", { firstName: "María", email: "maria@example.test" });
    await showRegister({ error: "agreement_outdated" });
    const box = screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
    expect(box).not.toBeChecked();
    expect(box).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText(EN["auth.firstName"]!)).toHaveValue("María");
    // Everything that did not come back is empty, and the message asks for all of it.
    for (const key of [
      "auth.password",
      "auth.passwordConfirm",
      "auth.birthDate.month",
      "auth.birthDate.year",
    ]) {
      expect(screen.getByLabelText(EN[key]!)).toHaveValue("");
    }
    expect(
      screen.getByText(/were updated while this page was open, so your account was not created/),
    ).toHaveTextContent(
      "Please enter your password in both password fields and your month and year of birth again, then agree to the updated Terms & Conditions.",
    );
  });

  // The month and year of birth (Agreement section 4).
  it("asks for the month and year again when the server could not read them", async () => {
    await keepFormFields("/register", { firstName: "María", email: "maria@example.test" });
    await showRegister({ error: "birth_date_required" });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.birthDate.invalid"]!);
    const month = screen.getByLabelText(EN["auth.birthDate.month"]!);
    expect(month).toHaveFocus();
    expect(month).toHaveAttribute("aria-invalid", "true");
    // The names come back; the month and year never do, as they are never kept.
    expect(screen.getByLabelText(EN["auth.firstName"]!)).toHaveValue("María");
    expect(month).toHaveValue("");
    expect(screen.getByLabelText(EN["auth.birthDate.year"]!)).toHaveValue("");
  });

  it("says plainly that accounts are for people 13 and older", async () => {
    await showRegister({ error: "age_too_young" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Via Fidei accounts are for people 13 and older. You can still use Via Fidei without an account.",
    );
    expect(screen.getByLabelText(EN["auth.birthDate.month"]!)).toHaveFocus();
  });

  it("brings back the parent's or guardian's box the server asked for, with focus on it", async () => {
    await showRegister({ error: "parent_consent_required" });
    const box = screen.getByRole("checkbox", { name: EN["auth.age.parentConsent"]! });
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.age.parentMissing"]!);
  });

  it("names the twelve months, and shows no parent's box on a fresh visit", async () => {
    await showRegister({});
    const month = screen.getByLabelText(EN["auth.birthDate.month"]!);
    expect([...month.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      EN["auth.birthDate.chooseMonth"],
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ]);
    expect(screen.queryByRole("checkbox", { name: EN["auth.age.parentConsent"]! })).toBeNull();
  });
});

describe("/forgot-password, after a plain post of its form", () => {
  const show = async (params: Record<string, string | string[]>) =>
    render(await ForgotPasswordPage({ searchParams: Promise.resolve(params) }));

  it("is the bare form on a fresh visit", async () => {
    await show({});
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("confirms, naming the address from the cookie, not the URL", async () => {
    await keepFormFields("/forgot-password", { email: "maria@example.test" });
    await show({ sent: "1" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "If an account exists for maria@example.test,",
    );
    expect(screen.queryByLabelText(EN["auth.email"]!)).not.toBeInTheDocument();
  });

  it("claims nothing when the address is gone: a stale or hand-typed URL", async () => {
    await show({ sent: "1" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByLabelText(EN["auth.email"]!)).toBeInTheDocument();
  });

  it("says why it was refused, with the address kept", async () => {
    await keepFormFields("/forgot-password", { email: "maria@example" });
    await show({ error: "invalid" });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.forgot.invalidAddress"]!);
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("maria@example");
  });

  it("says when it was rate limited", async () => {
    await show({ error: "rate_limited" });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.forgot.rateLimitedFallback"]!);
  });

  it.each(["constructor", "__proto__", ["a", "b"]])("copes with ?error=%s", async (code) => {
    await show({ error: code });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.forgot.error"]!);
  });
});

describe("/reset-password, after a plain post of its form", () => {
  const show = async (params: Record<string, string | string[]>) =>
    render(await ResetPasswordPage({ searchParams: Promise.resolve(params) as never }));

  it("is the bare form on the link from the email", async () => {
    await show({ token: "tok" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(document.querySelector<HTMLInputElement>('input[name="token"]')!.value).toBe("tok");
  });

  it.each([
    ["weak", "auth.weakPassword"],
    ["mismatch", "auth.mismatch"],
    ["not_found", "auth.reset.invalidToken"],
    ["expired", "auth.reset.expiredToken"],
    ["used", "auth.reset.usedToken"],
    ["rate_limited", "auth.forgot.rateLimitedFallback"],
    ["server_error", "auth.forgot.error"],
    ["constructor", "auth.forgot.error"],
    ["__proto__", "auth.forgot.error"],
  ])("says why for ?error=%s, above the form", async (code, key) => {
    await show({ token: "tok", error: code });
    expect(screen.getByRole("alert")).toHaveTextContent(EN[key]!);
    expect(screen.getByRole("alert").textContent).not.toContain("{");
    expect(document.querySelector("form")).not.toBeNull();
  });
});

describe("/login", () => {
  it("carries a safe next into the form and the create account link", async () => {
    await showLogin({ next: "/prayers/hail-mary" });
    expect(hiddenNext()).toBe("/prayers/hail-mary");
    expect(screen.getByRole("link", { name: EN["auth.toRegister"]! })).toHaveAttribute(
      "href",
      "/register?next=%2Fprayers%2Fhail-mary",
    );
  });

  it.each(["/\t/evil.example", "/\n/evil.example", "//evil.example", "/.//evil.example"])(
    "keeps the hostile next %j out of the form and the link",
    async (next) => {
      await showLogin({ next });
      expect(hiddenNext()).toBeNull();
      expect(screen.getByRole("link", { name: EN["auth.toRegister"]! })).toHaveAttribute(
        "href",
        "/register",
      );
    },
  );

  it("gives back the address after a failure, with next, and never the password", async () => {
    await keepFormFields("/login", { email: "maria@example.test" });
    await showLogin({ error: "invalid", next: "/prayers/hail-mary" });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.invalid"]!);
    expect(hiddenNext()).toBe("/prayers/hail-mary");
    const email = screen.getByLabelText(EN["auth.email"]!);
    expect(email).toHaveValue("maria@example.test");
    expect(email).toHaveFocus();
    expect(screen.getByLabelText(EN["auth.password"]!)).toHaveValue("");
  });

  it("gives nothing back on a fresh visit, with or without the cookie", async () => {
    await keepFormFields("/login", { email: "maria@example.test" });
    await showLogin({});
    expect(screen.getByLabelText(EN["auth.email"]!)).toHaveValue("");
  });

  // Words that are on the page when it loads: a live region says nothing about those, so
  // focus goes to them and a screen reader reads them out.
  it.each([
    [
      "every device was logged out",
      { notice: "logged_out_everywhere" },
      "You were logged out of every device. Log in again wherever you want to use your account.",
    ],
    [
      "the login here had ended, so the other devices were not logged out",
      { notice: "login_ended", next: "/profile/settings" },
      "You were no longer logged in here, so this did not log out your other devices. Log in, then choose “Log out of every device” again.",
    ],
    ["the password was reset", { notice: "password_reset" }, EN["auth.login.passwordReset"]!],
    ["the account was made", { registered: "1" }, EN["auth.login.registered"]!],
  ])(
    "says that %s, with focus on the words and the form after them",
    async (_what, params, words) => {
      await showLogin(params as Record<string, string>);
      const notice = screen.getByText(words);
      expect(notice).toHaveFocus();
      expect(notice).toHaveAttribute("tabindex", "-1");
      const email = screen.getByLabelText(EN["auth.email"]!);
      expect(notice.compareDocumentPosition(email)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(email).not.toHaveAttribute("aria-invalid");
    },
  );

  it("takes the reader back to Settings after a login that had ended", async () => {
    await showLogin({ notice: "login_ended", next: "/profile/settings" });
    expect(hiddenNext()).toBe("/profile/settings");
  });

  it("leaves a reader who is already in a field where they are", async () => {
    const field = document.createElement("input");
    document.body.appendChild(field);
    field.focus();
    try {
      await showLogin({ notice: "logged_out_everywhere" });
      expect(field).toHaveFocus();
    } finally {
      field.remove();
    }
  });

  it.each([{}, { notice: "constructor" }, { notice: "anything" }, { registered: "2" }])(
    "says nothing, and moves nothing, for %j",
    async (params) => {
      await showLogin(params as Record<string, string>);
      expect(document.querySelector(".vf-notice")).toBeNull();
      expect(document.body).toHaveFocus();
    },
  );

  // A connection held after many wrong passwords from it (someone else's, on a shared
  // Wi-Fi or phone network) was told "Too many requests. Please wait a moment" until
  // 2026-12-05, for a hold of up to 15 minutes, with no word of the ways in that work now.
  it("says a held network is the network, for how long, and what lets the member in now", async () => {
    await keepFormFields("/login", { email: "maria@example.test" });
    await showLogin({ error: "network_held", minutes: "12", next: "/prayers/hail-mary" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Too many wrong passwords have come from this network, so logging in from it is paused for 12 minutes. Your account is not locked. To log in now, reset your password in this browser, or try again on another network, such as mobile data.",
    );
    expect(alert).not.toHaveTextContent(EN["auth.error.rateLimited"]!);
    // VoiceOver reads the field with the reason; the address typed comes back.
    const email = screen.getByLabelText(EN["auth.email"]!);
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("aria-describedby", alert.id);
    expect(email).toHaveValue("maria@example.test");
    expect(hiddenNext()).toBe("/prayers/hail-mary");
    // The way back in is one step away.
    expect(screen.getByRole("link", { name: EN["auth.forgot"]! })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("says one minute, not one minutes", async () => {
    await showLogin({ error: "network_held", minutes: "1" });
    expect(screen.getByRole("alert")).toHaveTextContent("is paused for 1 minute.");
  });

  it("says the whole window when the minutes in the URL make no sense", async () => {
    await showLogin({ error: "network_held", minutes: "999" });
    expect(screen.getByRole("alert")).toHaveTextContent("is paused for 15 minutes.");
  });

  it("keeps the account's own hold apart from the network's", async () => {
    await showLogin({ error: "account_locked" });
    expect(screen.getByRole("alert")).toHaveTextContent(EN["auth.error.accountLocked"]!);
  });

  // An admin put the account on hold (src/lib/accounts/holds.ts). Nothing typed was wrong, so
  // no field is marked: the sentence takes the focus and is read once, its address a link.
  it("says an account is on hold in one sentence, with support's address to write to", async () => {
    await keepFormFields("/login", { email: "emma@example.test" });
    await showLogin({ error: "account_held" });
    const said = document.querySelector<HTMLElement>(".vf-notice")!;
    expect(said).toHaveTextContent(
      /^This account is on hold: for help, write to support@averentium\.com\.$/,
    );
    expect(said).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "support@averentium.com" })).toHaveAttribute(
      "href",
      "mailto:support@averentium.com",
    );
    const email = screen.getByLabelText(EN["auth.email"]!);
    expect(email).toHaveValue("emma@example.test");
    expect(email).not.toHaveAttribute("aria-invalid");
  });
});
