/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { renderToString } from "react-dom/server";
import { RegisterForm } from "@/app/register/RegisterForm";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { createTranslator } from "@/lib/i18n/translator";
import { agreementConsentLabels } from "@/lib/legal/labels";

const TEST_AGREEMENT = { version: "2026-12-01", sha256: "a".repeat(64) };

const labels = {
  firstName: "First name",
  lastName: "Last name",
  email: "Email",
  password: "Password",
  passwordConfirm: "Re-enter password",
  passwordRequirements:
    "Use at least 8 characters with one uppercase letter, one lowercase letter, one number, and one special character.",
  submit: "Create account",
  show: "Show",
  hide: "Hide",
  weakPassword:
    "Password must be at least 8 characters and include one uppercase letter, one lowercase letter, one number, and one special character.",
  mismatch: "Passwords do not match.",
  leaveEmpty: "Leave this field empty.",
  needsScript: "Creating an account needs JavaScript.",
  tooLong: "This is {count} characters long and the limit is {max}. Shorten it, then try again.",
  locale: "en",
  birthDate: {
    legend: "Month and year of birth",
    hint: "Used only to confirm your age. It is not saved.",
    month: "Month",
    chooseMonth: "Choose a month",
    months: [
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
    ],
    year: "Year",
    invalid: "Choose the month, and type the year you were born in four digits.",
    tooYoung:
      "Via Fidei accounts are for people 13 and older. You can still use Via Fidei without an account.",
    parentNeeded:
      "Because you are under 18, a parent or guardian must agree too. Check the box below.",
    parentConsent:
      "My parent or guardian has reviewed the Terms & Conditions and agrees to them with me.",
    parentMissing: "Check the box to confirm that your parent or guardian agrees.",
  },
  // The page's own words, as the server hands them over.
  agreement: agreementConsentLabels(createTranslator("en")),
};

const STRONG_PASSWORD = "Strong1Pass!Word";
const ANOTHER_STRONG_PASSWORD = "D1fferent!P@ssword";

/** The server's year and month the form counts from in these tests: December 2026. */
const TODAY = { year: 2026, month: 12 };

/** Answers the month and year of birth as a reader does: a month chosen, a year typed. */
function answerBirth(month: string, year: string) {
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: month } });
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: year } });
}

/** The one box that agrees to the Terms & Conditions. */
const termsBox = () =>
  screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" }) as HTMLInputElement;

describe("RegisterForm", () => {
  it("renders the required fields", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    expect(screen.getByLabelText("First name")).toBeInTheDocument();
    expect(screen.getByLabelText("Last name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Re-enter password")).toBeInTheDocument();
  });

  it("does not show the password requirements hint by default", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    expect(screen.queryByText(labels.weakPassword)).not.toBeInTheDocument();
  });

  it("shows the spec-mandated red alert when the password is too weak", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "weak" } });
    fireEvent.blur(password);
    const message = screen.getByText(labels.weakPassword);
    expect(message).toBeInTheDocument();
    expect(message).toHaveAttribute("role", "alert");
    // The spec mandates the exact wording — pin it so a future i18n
    // edit cannot silently weaken the on-screen rule.
    expect(message.textContent).toContain("Password must be at least 8 characters");
    expect(message.textContent).toContain("uppercase letter");
    expect(message.textContent).toContain("lowercase letter");
    expect(message.textContent).toContain("number");
    expect(message.textContent).toContain("special character");
  });

  it("shows the mismatch message when the two passwords differ", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    const confirm = screen.getByLabelText("Re-enter password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: STRONG_PASSWORD } });
    fireEvent.change(confirm, { target: { value: ANOTHER_STRONG_PASSWORD } });
    fireEvent.blur(confirm);
    const message = screen.getByText(labels.mismatch);
    expect(message).toBeInTheDocument();
    expect(message).toHaveAttribute("role", "alert");
  });

  it("clears the validation message once the password becomes valid", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    const confirm = screen.getByLabelText("Re-enter password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "weak" } });
    fireEvent.blur(password);
    expect(screen.getByText(labels.weakPassword)).toBeInTheDocument();
    fireEvent.change(password, { target: { value: STRONG_PASSWORD } });
    fireEvent.change(confirm, { target: { value: STRONG_PASSWORD } });
    expect(screen.queryByText(labels.weakPassword)).not.toBeInTheDocument();
    expect(screen.queryByText(labels.mismatch)).not.toBeInTheDocument();
  });

  it("rejects an 11-char password (one short of the minimum) and shows the rule", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    // 7 chars, includes upper / lower / digit / special, but too short.
    fireEvent.change(password, { target: { value: "Aa1!Pra" } });
    fireEvent.blur(password);
    expect(screen.getByText(labels.weakPassword)).toBeInTheDocument();
  });

  it("rejects a 12-char password missing a special character", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "PadreAlb1noXY" } });
    fireEvent.blur(password);
    expect(screen.getByText(labels.weakPassword)).toBeInTheDocument();
  });

  it("accepts a 12-char password that includes every required class", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: STRONG_PASSWORD } });
    fireEvent.blur(password);
    expect(screen.queryByText(labels.weakPassword)).not.toBeInTheDocument();
  });

  it("ties a failure from the server to its field, and moves focus there", () => {
    render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        error="That email is taken."
        errorField="email"
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("That email is taken.");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription("That email is taken.");
    expect(email).toHaveFocus();
  });

  // At 200% text the browser's own scroll on focus centred the Email field and left
  // "An account already exists for that email." above the top of the screen.
  it("puts a field's failure directly above it, and brings the two into view itself", () => {
    const scrolled: string[] = [];
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.id);
    };
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    try {
      render(
        <RegisterForm
          agreement={TEST_AGREEMENT}
          labels={labels}
          error="That email is taken."
          errorField="email"
        />,
      );
      const email = screen.getByLabelText("Email");
      expect(screen.getByRole("alert").nextElementSibling).toContainElement(email);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(email).toHaveFocus();
      // The message first, then the field: a message too long to share the screen
      // still leaves the field with focus in view.
      expect(scrolled).toEqual(["register-error", "email"]);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
      focus.mockRestore();
    }
  });

  it("puts each password failure above its own field", () => {
    const { unmount } = render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        error="Too weak."
        errorField="password"
      />,
    );
    expect(screen.getByRole("alert").nextElementSibling).toContainElement(
      screen.getByLabelText("Password"),
    );
    unmount();
    render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        error="No match."
        errorField="passwordConfirm"
      />,
    );
    expect(screen.getByRole("alert").nextElementSibling).toContainElement(
      screen.getByLabelText("Re-enter password"),
    );
  });

  // The message is on the page from its first paint, where a live region says nothing, and
  // no field carries it: with focus on "First name" a screen reader said only that.
  it("takes a reader to the message itself for a failure that belongs to no field", () => {
    const { container } = render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} error="Too many requests." />,
    );
    const message = screen.getByText("Too many requests.");
    expect(message).toHaveFocus();
    expect(message).toHaveAttribute("id", "register-error");
    expect(message).toHaveClass("vf-notice-error");
    // Said by the focus and by nothing else, and read before the form.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(message.nextElementSibling).toBe(container.querySelector("form"));
    for (const field of container.querySelectorAll("input, select")) {
      expect(field).not.toHaveAttribute("aria-invalid", "true");
    }
  });

  it("asks the browser for the right autofill on every field", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    expect(screen.getByLabelText("First name")).toHaveAttribute("autocomplete", "given-name");
    expect(screen.getByLabelText("Last name")).toHaveAttribute("autocomplete", "family-name");
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Re-enter password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
  });

  it("puts the Show control after the field it reveals, in reading and tab order", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const password = screen.getByLabelText("Password");
    const toggle = screen.getByRole("button", { name: "Show" });
    expect(password.compareDocumentPosition(toggle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Re-enter password")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide" })).toBeInTheDocument();
  });

  it("has no obvious accessibility violations in its initial render", async () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});

// From September 2026 two bots signed strangers' addresses up through this form. These are
// the parts of the form that tell them apart, which a person must never meet.
describe("RegisterForm bot guards", () => {
  const trap = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>("input[name='website']")!;

  it("sends the server's signed note of when the form was made", () => {
    const { container } = render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
    );
    const note = container.querySelector<HTMLInputElement>("input[name='formToken']");
    expect(note).toHaveAttribute("type", "hidden");
    expect(note).toHaveValue("v1.note");
  });

  // Neither bot of 2026 ran the page's scripts, and every browser does.
  it("writes what the server checks only once the page's script has run", () => {
    const sent = renderToString(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
    );
    expect(sent).toContain('name="formToken"');
    expect(sent).not.toContain('name="formProof"');

    const { container } = render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
    );
    const proof = container.querySelector<HTMLInputElement>("input[name='formProof']");
    expect(proof).toHaveAttribute("type", "hidden");
    expect(proof).toHaveValue(signupFormProof("v1.note"));
  });

  it("tells a browser without JavaScript, and only that one, that signing up needs it", () => {
    const sent = renderToString(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
    );
    expect(sent).toMatch(
      /<noscript><p class="vf-notice vf-notice-error">Creating an account needs JavaScript\.<\/p><\/noscript>/,
    );
  });

  it("has a field for machines that a screen reader never reads", () => {
    const { container } = render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
    );
    const field = trap(container);
    expect(field).toHaveValue("");
    const box = field.closest(".vf-form-trap");
    expect(box).toHaveAttribute("aria-hidden", "true");
    expect(box).toHaveAttribute("inert");
    // Not in the accessibility tree: no textbox carries its label, and the form's own
    // fields are all a screen reader finds.
    expect(screen.queryByRole("textbox", { name: labels.leaveEmpty })).toBeNull();
    expect(screen.getAllByRole("textbox").map((input) => input.getAttribute("name"))).toEqual([
      "firstName",
      "lastName",
      "email",
      "birthYear",
    ]);
  });

  it("keeps the field out of the Tab order and out of every autofill", async () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const field = trap(container);
    expect(field).toHaveAttribute("tabindex", "-1");
    expect(field).toHaveAttribute("autocomplete", "off");
    for (const optOut of ["data-1p-ignore", "data-lpignore", "data-bwignore", "data-form-type"]) {
      expect(field).toHaveAttribute(optOut);
    }
    const user = userEvent.setup();
    const reached: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      await user.tab();
      reached.push(document.activeElement?.getAttribute("name") ?? "");
    }
    expect(reached).not.toContain("website");
    expect(reached.slice(0, 3)).toEqual(["firstName", "lastName", "email"]);
  });

  it("stands between the names and the email, never just before a password", () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const order = [...container.querySelectorAll("input:not([type=hidden])")].map((input) =>
      input.getAttribute("name"),
    );
    // The year of birth comes after both passwords, so no password manager takes it for
    // the username either.
    expect(order).toEqual([
      "firstName",
      "lastName",
      "website",
      "email",
      "password",
      "passwordConfirm",
      "birthYear",
      "terms",
    ]);
  });

  it("is hidden by moving it off the screen, not with display:none", () => {
    const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    const rule = css.match(/\.vf-form-trap\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/position:\s*absolute/);
    expect(rule).toMatch(/left:\s*-\d+px/);
    expect(rule).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });

  describe("a press within moments of the form appearing", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    function fillIn() {
      fireEvent.change(screen.getByLabelText("Password"), { target: { value: STRONG_PASSWORD } });
      fireEvent.change(screen.getByLabelText("Re-enter password"), {
        target: { value: STRONG_PASSWORD },
      });
      answerBirth("3", "1987");
      fireEvent.click(termsBox());
    }

    // Only a person with every field filled for them could be this quick. The server would
    // send them back for their password; the form holds the press instead and sends it once
    // the form has been up long enough.
    it("is held, then sent once, by itself", () => {
      vi.useFakeTimers();
      const sent = vi
        .spyOn(HTMLFormElement.prototype, "requestSubmit")
        .mockImplementation(() => {});
      const { container } = render(
        <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
      );
      const form = container.querySelector("form")!;
      fillIn();
      vi.advanceTimersByTime(1_000);

      expect(fireEvent.submit(form)).toBe(false);
      // A second press while the first is held sends nothing more.
      expect(fireEvent.submit(form)).toBe(false);
      vi.advanceTimersByTime(2_000);
      expect(sent).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_000);
      expect(sent).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(10_000);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("is not held once the form has been up for a few seconds", () => {
      vi.useFakeTimers();
      const sent = vi
        .spyOn(HTMLFormElement.prototype, "requestSubmit")
        .mockImplementation(() => {});
      const { container } = render(
        <RegisterForm agreement={TEST_AGREEMENT} labels={labels} formToken="v1.note" />,
      );
      fillIn();
      vi.advanceTimersByTime(4_000);
      // fireEvent answers false when a handler called preventDefault.
      expect(fireEvent.submit(container.querySelector("form")!)).toBe(true);
      expect(sent).not.toHaveBeenCalled();
    });

    it("has the browser ask for a name in which nothing shows, as for an empty one", () => {
      const asked: string[] = [];
      vi.spyOn(HTMLInputElement.prototype, "reportValidity").mockImplementation(function (
        this: HTMLInputElement,
      ) {
        asked.push(`${this.name}:${this.validity.valueMissing}`);
        return false;
      });
      const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
      const form = container.querySelector("form")!;
      fillIn();
      const first = screen.getByLabelText("First name");
      const last = screen.getByLabelText("Last name");
      fireEvent.change(first, { target: { value: "  " } });
      fireEvent.change(last, { target: { value: "\u200b" } });
      expect(fireEvent.submit(form)).toBe(false);
      expect(asked).toEqual(["firstName:true"]);
      fireEvent.change(first, { target: { value: "Emma" } });
      expect(fireEvent.submit(form)).toBe(false);
      expect(asked).toEqual(["firstName:true", "lastName:true"]);
      expect(first).toHaveValue("Emma");
    });

    it("still stops first for a password that is too weak", () => {
      vi.useFakeTimers();
      const sent = vi
        .spyOn(HTMLFormElement.prototype, "requestSubmit")
        .mockImplementation(() => {});
      const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
      fireEvent.change(screen.getByLabelText("Password"), { target: { value: "weak" } });
      expect(fireEvent.submit(container.querySelector("form")!)).toBe(false);
      vi.advanceTimersByTime(10_000);
      expect(sent).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Password")).toHaveFocus();
    });
  });
});

// One control (owner, 2026-12-11): "that agreement button, all it needs to say is I Agree with
// Terms & Conditions ... this is just to reduce page noise".
describe("RegisterForm: I Agree with Terms & Conditions", () => {
  function fillTheRest() {
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: STRONG_PASSWORD } });
    fireEvent.change(screen.getByLabelText("Re-enter password"), {
      target: { value: STRONG_PASSWORD },
    });
    answerBirth("3", "1987");
  }

  it("asks with one empty box, named with the whole sentence", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toEqual([termsBox()]);
    expect(termsBox()).not.toBeChecked();
    expect(termsBox()).not.toHaveAttribute("aria-invalid");
    expect(termsBox()).toHaveAttribute("name", "terms");
    expect(termsBox()).toHaveAttribute("value", "on");
  });

  it("underlines Terms & Conditions as a link to /terms that says it opens in a new tab", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const link = screen.getByRole("link", { name: "Terms & Conditions (opens in a new tab)" });
    expect(link).toHaveAttribute("href", "/terms");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveClass("vf-link");
    // The words round it are the box's name already: not said a second time.
    const around = link.parentElement!.querySelectorAll("[aria-hidden=true]");
    expect([...around].map((el) => el.textContent)).toEqual(["I Agree with "]);
  });

  it("says nothing else about agreements: no privacy line, key points, second box or note", () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/terms"]);
    expect(screen.queryByTestId("register-privacy-notice")).toBeNull();
    expect(container.textContent).not.toMatch(
      /privacy|arbitration|consent to|English text|points that matter|Via Fidei Agreement/i,
    );
    const consent = screen.getByTestId("agreement-consent");
    expect(consent.textContent).toBe("I Agree with Terms & Conditions (opens in a new tab)");
  });

  it("checks the box from its words, and leaves it alone when the link is pressed", async () => {
    const user = userEvent.setup();
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    const link = screen.getByRole("link", { name: /^Terms & Conditions/ });
    // jsdom opens no page; what matters is that the press is not the box's.
    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    expect(termsBox()).not.toBeChecked();
    await user.click(screen.getByText("I Agree with"));
    expect(termsBox()).toBeChecked();
    await user.click(link);
    expect(termsBox()).toBeChecked();
  });

  it("comes to the box, then the link, then Create account, by keyboard", async () => {
    const user = userEvent.setup();
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    screen.getByLabelText("Year").focus();
    await user.tab();
    expect(termsBox()).toHaveFocus();
    await user.keyboard(" ");
    expect(termsBox()).toBeChecked();
    await user.tab();
    expect(screen.getByRole("link", { name: /^Terms & Conditions/ })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Create account" })).toHaveFocus();
  });

  it("posts the version and the hash with the box", () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    expect(container.querySelector<HTMLInputElement>("input[name=agreementVersion]")!.value).toBe(
      TEST_AGREEMENT.version,
    );
    expect(container.querySelector<HTMLInputElement>("input[name=agreementSha256]")!.value).toBe(
      TEST_AGREEMENT.sha256,
    );
  });

  it("keeps a press with the box empty here, says why under the box and goes to it", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    fillTheRest();
    const form = document.querySelector("form")!;
    expect(fireEvent.submit(form)).toBe(false);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Check this box to continue.");
    expect(termsBox()).toHaveFocus();
    expect(termsBox()).toHaveAttribute("aria-invalid", "true");
    expect(termsBox()).toHaveAccessibleDescription("Check this box to continue.");
    // Its name stays the sentence alone.
    expect(termsBox()).toHaveAccessibleName("I Agree with Terms & Conditions");
    expect(termsBox().compareDocumentPosition(alert)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      alert.compareDocumentPosition(screen.getByRole("button", { name: "Create account" })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // The button is never disabled: a disabled one would say nothing.
    expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
  });

  it("says it again at a second press, as a new message", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    fillTheRest();
    const form = document.querySelector("form")!;
    fireEvent.submit(form);
    const first = screen.getByRole("alert");
    screen.getByRole("button", { name: "Create account" }).focus();
    fireEvent.submit(form);
    const second = screen.getByRole("alert");
    // A live region that keeps the same words says nothing; a new one is said.
    expect(second).not.toBe(first);
    expect(second).toHaveTextContent("Check this box to continue.");
    expect(termsBox()).toHaveFocus();
  });

  it("takes the message away once the box is checked, and lets the press go on", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    fillTheRest();
    const form = document.querySelector("form")!;
    fireEvent.submit(form);
    fireEvent.click(termsBox());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(termsBox()).not.toHaveAttribute("aria-invalid");
    expect(termsBox()).not.toHaveAttribute("aria-describedby");
    const later = Date.now() + 10_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    try {
      expect(fireEvent.submit(form)).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("focuses the box when the server sent the reader back for it", () => {
    render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        error={labels.agreement.missing}
        errorField="agreement"
      />,
    );
    expect(termsBox()).toHaveFocus();
    expect(termsBox()).toHaveAccessibleDescription("Check this box to continue.");
    expect(screen.getByRole("alert")).toHaveTextContent("Check this box to continue.");
  });

  it("has no obvious accessibility violations with the message shown", async () => {
    const { container } = render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} />);
    fillTheRest();
    fireEvent.submit(document.querySelector("form")!);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});

// The month and year of birth (owner, 2026-12-04; Agreement section 4): asked plainly, with
// the parent's or guardian's box only for 13 to 17, said as it appears, and every refusal
// tied to the control it is about.
describe("RegisterForm: the month and year of birth", () => {
  function fillPasswords() {
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: STRONG_PASSWORD } });
    fireEvent.change(screen.getByLabelText("Re-enter password"), {
      target: { value: STRONG_PASSWORD },
    });
  }
  const parentBox = () => screen.queryByRole("checkbox", { name: labels.birthDate.parentConsent });
  const form = () => document.querySelector("form")!;

  it("asks in one named group, a month to choose and a year to type, with its note", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    const group = screen.getByRole("group", { name: "Month and year of birth" });
    const month = screen.getByRole("combobox", { name: "Month" });
    const year = screen.getByRole("textbox", { name: "Year" });
    expect(group).toContainElement(month);
    expect(group).toContainElement(year);
    expect(month).toHaveAccessibleDescription(labels.birthDate.hint);
    expect(month).toHaveAttribute("name", "birthMonth");
    expect(month).toHaveAttribute("autocomplete", "bday-month");
    expect(month).toBeRequired();
    expect(month).toHaveValue("");
    const options = [...month.querySelectorAll("option")];
    expect(options.map((option) => option.value)).toEqual([
      "",
      ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
    ]);
    expect(options[0]).toHaveTextContent("Choose a month");
    expect(options[1]).toHaveTextContent("January");
    expect(options[12]).toHaveTextContent("December");
    expect(year).toHaveAttribute("name", "birthYear");
    expect(year).toHaveAttribute("inputmode", "numeric");
    expect(year).toHaveAttribute("autocomplete", "bday-year");
    expect(year).toHaveAttribute("maxlength", "4");
    expect(year).toBeRequired();
    expect(year).toHaveValue("");
    // Nothing says what age is needed, and no box is asked for, until there is an answer.
    expect(group.textContent).not.toMatch(/1[38]/);
    expect(parentBox()).toBeNull();
  });

  it("shows the parent's box for 13 to 17 only, and says why the moment it appears", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    // On the page from the start, empty, so a screen reader says what is put in it.
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("");

    answerBirth("11", "2013"); // 13 since November
    expect(parentBox()).toBeInTheDocument();
    expect(parentBox()).not.toBeChecked();
    expect(parentBox()).toHaveAttribute("name", "parentConsent");
    expect(parentBox()).toHaveAttribute("value", "on");
    expect(status).toHaveTextContent(labels.birthDate.parentNeeded);
    expect(status.compareDocumentPosition(parentBox()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    answerBirth("12", "2013"); // 13 only at the end of this month: still 12
    expect(parentBox()).toBeNull();
    expect(status).toHaveTextContent("");

    answerBirth("12", "2008"); // 18 this month: still 17
    expect(parentBox()).toBeInTheDocument();

    answerBirth("11", "2008"); // 18
    expect(parentBox()).toBeNull();
    expect(status).toHaveTextContent("");

    answerBirth("1", "201"); // a year still being typed
    expect(parentBox()).toBeNull();
  });

  it("keeps a press without a four-digit year here, says why and goes to the year", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    fillPasswords();
    answerBirth("3", "87");
    expect(fireEvent.submit(form())).toBe(false);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(labels.birthDate.invalid);
    const year = screen.getByLabelText("Year");
    expect(year).toHaveFocus();
    expect(year).toHaveAttribute("aria-invalid", "true");
    expect(year).toHaveAccessibleDescription(labels.birthDate.invalid);
    expect(screen.getByLabelText("Month")).toHaveAccessibleDescription(
      `${labels.birthDate.hint} ${labels.birthDate.invalid}`,
    );
    // The page's finding stands above the group, read before it.
    const group = screen.getByRole("group", { name: "Month and year of birth" });
    expect(alert.compareDocumentPosition(group)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // An edit takes the finding away until the next press.
    answerBirth("3", "1987");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(year).not.toHaveAttribute("aria-invalid");
  });

  it("treats a month of birth still to come as no answer", () => {
    render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={{ year: 2026, month: 6 }} />,
    );
    fillPasswords();
    answerBirth("7", "2026");
    expect(fireEvent.submit(form())).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent(labels.birthDate.invalid);
  });

  it("turns away a press under 13 in plain words, with focus on the month", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    fillPasswords();
    answerBirth("6", "2015");
    fireEvent.click(termsBox());
    expect(fireEvent.submit(form())).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent(labels.birthDate.tooYoung);
    const month = screen.getByLabelText("Month");
    expect(month).toHaveFocus();
    expect(month).toHaveAttribute("aria-invalid", "true");
    expect(parentBox()).toBeNull();
  });

  it("keeps a press from 13 to 17 without the parent's box here, on the box", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    fillPasswords();
    answerBirth("1", "2010"); // 16
    fireEvent.click(termsBox());
    expect(fireEvent.submit(form())).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent(labels.birthDate.parentMissing);
    const box = parentBox()!;
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAccessibleDescription(labels.birthDate.parentMissing);
    // Ticking it takes the finding away, and the next press goes on.
    fireEvent.click(box);
    expect(screen.queryByRole("alert")).toBeNull();
    const later = Date.now() + 10_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    try {
      expect(fireEvent.submit(form())).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("lets an adult's press go on with no box to tick", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    fillPasswords();
    answerBirth("11", "2008");
    fireEvent.click(termsBox());
    const later = Date.now() + 10_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    try {
      expect(fireEvent.submit(form())).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ties the server's refusal to the group and puts focus on the month", () => {
    render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        today={TODAY}
        error={labels.birthDate.tooYoung}
        errorField="birthDate"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(labels.birthDate.tooYoung);
    const month = screen.getByLabelText("Month");
    expect(month).toHaveFocus();
    expect(month).toHaveAttribute("aria-invalid", "true");
    expect(month).toHaveAccessibleDescription(
      `${labels.birthDate.hint} ${labels.birthDate.tooYoung}`,
    );
    expect(screen.getByLabelText("Year")).toHaveAccessibleDescription(labels.birthDate.tooYoung);
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid");
  });

  it("shows the parent's box the server asked for, even before the answer is given again", () => {
    render(
      <RegisterForm
        agreement={TEST_AGREEMENT}
        labels={labels}
        today={TODAY}
        error={labels.birthDate.parentMissing}
        errorField="parentConsent"
      />,
    );
    const box = parentBox()!;
    expect(box).toBeInTheDocument();
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAccessibleDescription(labels.birthDate.parentMissing);
    expect(screen.getByRole("status")).toHaveTextContent(labels.birthDate.parentNeeded);
    // Unless the answer now says under 13.
    answerBirth("6", "2015");
    expect(parentBox()).toBeNull();
  });

  it("has no obvious accessibility violations with the parent's box shown", async () => {
    const { container } = render(
      <RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />,
    );
    answerBirth("5", "2011");
    expect(parentBox()).toBeInTheDocument();
    fillPasswords();
    fireEvent.submit(form());
    expect(screen.getByRole("alert")).toHaveTextContent(labels.birthDate.parentMissing);
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});

describe("a name or an email longer than the website keeps", () => {
  it("stays as it was pasted, and its length is said under it", () => {
    render(<RegisterForm agreement={TEST_AGREEMENT} labels={labels} today={TODAY} />);
    const cases = [
      [screen.getByLabelText(labels.firstName), "n".repeat(81), "81", "80"],
      [screen.getByLabelText(labels.lastName), "n".repeat(95), "95", "80"],
      [screen.getByLabelText(labels.email), `${"e".repeat(200)}@example.com`, "212", "200"],
    ] as const;
    for (const [field, long, count, max] of cases) {
      expect(field).not.toHaveAttribute("maxlength");
      fireEvent.change(field, { target: { value: long } });
      expect(fireEvent.submit(field.closest("form")!)).toBe(false);
      expect(field).toHaveValue(long);
      expect(field).toHaveFocus();
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(
        `This is ${count} characters long and the limit is ${max}. Shorten it, then try again.`,
      );
      fireEvent.change(field, { target: { value: "emma@example.com" } });
      expect(field).not.toHaveAttribute("aria-invalid");
    }
  });
});
