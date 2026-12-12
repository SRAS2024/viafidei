"use client";

import { useEffect, useRef, useState, version as reactVersion } from "react";
import {
  AgreementConsent,
  useAgreementConsent,
  type AgreementConsentLabels,
} from "@/components/legal/AgreementConsent";
import { ArrivalNotice } from "@/components/ui/ArrivalNotice";
import {
  ageBand,
  ageInYears,
  BIRTH_MONTH_FIELD,
  BIRTH_YEAR_FIELD,
  birthYearMonth,
  currentYearMonth,
  formBirthMonth,
  formBirthYear,
  PARENT_CONSENT_FIELD,
  type BirthDateLabels,
  type YearMonth,
} from "@/lib/auth/age-gate";
import { checkPasswordStrength, PASSWORD_MIN_LENGTH } from "@/lib/auth/schemas";
import {
  SIGNUP_FORM_MIN_FILL_MS,
  SIGNUP_FORM_PROOF_FIELD,
  SIGNUP_FORM_TOKEN_FIELD,
  SIGNUP_FORM_TRAP_FIELD,
  signupFormProof,
} from "@/lib/auth/signup-guard-fields";
import { visibleText } from "@/lib/content-shared/plain-text";
import { allFit, useLimit } from "../profile/useLimit";

const PASSWORD_MIN = PASSWORD_MIN_LENGTH;

// The server's own limits (personName and the email in lib/auth/schemas).
const NAME_MAX = 80;
const EMAIL_MAX = 200;

/** A little past the server's minimum, so the server's clock never sees a press as early. */
const HOLD_UNTIL_MS = SIGNUP_FORM_MIN_FILL_MS + 500;

const TRAP_ID = "register-website";

/**
 * `inert` takes the trap out of the Tab order, a screen reader's reach, iOS's previous and
 * next field arrows, and find-in-page. The pages run the React that Next bundles (19), where
 * `inert` is true or false and an empty string turns it off; React 18, which the unit tests
 * run, knows no `inert` and passes a string through as it is. Either way the page gets
 * `inert=""`, from its first paint.
 */
const INERT = (Number.parseInt(reactVersion, 10) >= 19 ? { inert: true } : { inert: "" }) as Record<
  string,
  boolean | string
>;

export type RegisterFormLabels = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  passwordConfirm: string;
  passwordRequirements: string;
  submit: string;
  show: string;
  hide: string;
  weakPassword: string;
  mismatch: string;
  /** The trap field's label, seen only where the page's styles never load. */
  leaveEmpty: string;
  /** Said where the browser runs no JavaScript, without which no account can be made. */
  needsScript: string;
  /** Said under a name or an email that is too long. Contains {count} and {max}. */
  tooLong: string;
  /** The reader's language, for the numbers in it. */
  locale: string;
  /** The month and year of birth, and the parent's box for ages 13 to 17. */
  birthDate: BirthDateLabels;
  /** The one control that agrees to the Terms & Conditions. */
  agreement: AgreementConsentLabels;
};

export type RegisterErrorField =
  | "email"
  | "password"
  | "passwordConfirm"
  | "birthDate"
  | "parentConsent"
  | "agreement";

function isStrongPassword(value: string): boolean {
  return checkPasswordStrength(value) === null;
}

type ValidationKind = "weak" | "mismatch";

/** What the page itself found wrong with the month and year when the button was pressed. */
type BirthProblem = "invalid" | "too_young";

const SERVER_ERROR_ID = "register-error";
const BIRTH_HINT_ID = "birthDate-hint";
const BIRTH_ERROR_ID = "birthDate-error";
const PARENT_ERROR_ID = "parentConsent-error";

/** The month and year as typed, read the way the server reads them, or null. */
function typedBirth(month: string, year: string, today: YearMonth): YearMonth | null {
  return birthYearMonth(formBirthMonth(month), formBirthYear(year), today);
}

export function RegisterForm({
  labels,
  formToken,
  next,
  values,
  error,
  errorField,
  agreement,
  today: todayProp,
}: {
  labels: RegisterFormLabels;
  /** The current Agreement version and its English text's SHA-256, posted back with the box. */
  agreement: { version: string; sha256: string };
  /** The server's signed note of when this copy of the form was made. */
  formToken?: string;
  next?: string;
  /** What the reader typed, apart from the passwords, when a failure sent them back. */
  values?: { firstName?: string; lastName?: string; email?: string };
  /** A failure the server sent the reader back with. */
  error?: string | null;
  /** The field that failure belongs to, when it belongs to one. */
  errorField?: RegisterErrorField;
  /** The server's year and month, which its age check counts from. */
  today?: YearMonth;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  // Validation kicks in only after the user has interacted with the password
  // fields. The requirements message is hidden by default and surfaces only
  // when a constraint is broken — never as a passive hint.
  const [touched, setTouched] = useState(false);
  // The server sends an empty box back as errorField "agreement": the box says so.
  const consent = useAgreementConsent(errorField === "agreement");
  // What is typed in the names and the email, kept only to say when it is too long.
  const [typed, setTyped] = useState({
    firstName: values?.firstName ?? "",
    lastName: values?.lastName ?? "",
    email: values?.email ?? "",
  });
  const firstNameLimit = useLimit<HTMLInputElement>(typed.firstName, NAME_MAX, labels);
  const lastNameLimit = useLimit<HTMLInputElement>(typed.lastName, NAME_MAX, labels);
  const emailLimit = useLimit<HTMLInputElement>(typed.email, EMAIL_MAX, labels);
  const firstNameRef = firstNameLimit.ref;
  const lastNameRef = lastNameLimit.ref;
  const emailRef = emailLimit.ref;
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  // The month and year of birth: read only here and by the server's check, never kept.
  const today = todayProp ?? currentYearMonth();
  const monthRef = useRef<HTMLSelectElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const parentRef = useRef<HTMLInputElement>(null);
  const [birth, setBirth] = useState({ month: "", year: "" });
  const [birthProblem, setBirthProblem] = useState<BirthProblem | null>(null);
  const [parentMissing, setParentMissing] = useState(false);
  // Set when the parent's box must take focus but is not on the page until the next render.
  const focusParentNext = useRef(false);
  // When the form appeared, and a press being held until it has been up long enough.
  const shownAt = useRef<number | null>(null);
  const heldSubmit = useRef<number | null>(null);
  // Written only here, once this script runs: the page as sent never carries it, so the
  // server can tell a browser from a script that only reads the page (see signupFormProof).
  const [proof, setProof] = useState<string | null>(null);
  useEffect(() => {
    setProof(formToken ? signupFormProof(formToken) : null);
  }, [formToken]);

  // The server turns away a form sent back within SIGNUP_FORM_MIN_FILL_MS of being made,
  // as only a script is that quick. Should a person with everything filled in for them
  // ever be that quick, their press is held here until then, rather than sending them
  // back to type their password again.
  useEffect(() => {
    shownAt.current = Date.now();
    return () => {
      if (heldSubmit.current !== null) window.clearTimeout(heldSubmit.current);
    };
  }, []);

  // These two fields have no value prop, so hydration cannot wipe what a reader or a
  // password manager put in them while the page's script was still on its way. This
  // picks that up, since the checks below read the state.
  useEffect(() => {
    if (passwordRef.current?.value) setPassword(passwordRef.current.value);
    if (confirmRef.current?.value) setPasswordConfirm(confirmRef.current.value);
    setTyped({
      firstName: firstNameRef.current?.value ?? "",
      lastName: lastNameRef.current?.value ?? "",
      email: emailRef.current?.value ?? "",
    });
    // The same for the month and year, whose answer decides whether the parent's box shows.
    const month = monthRef.current?.value ?? "";
    const year = yearRef.current?.value ?? "";
    if (month || year) setBirth({ month, year });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the refs never change
  }, []);

  // The parent's box appears only once the month and year say 13 to 17; a press that needs it
  // before it is on the page focuses it as soon as it is.
  useEffect(() => {
    if (focusParentNext.current && parentRef.current) {
      focusParentNext.current = false;
      parentRef.current.focus();
    }
  });

  // The server redirects back with the failure in the URL, so the message is on
  // the page from first paint and a live region stays silent. Focusing the field
  // it belongs to makes a screen reader read the field with its error; a failure
  // that belongs to no field is an ArrivalNotice, which takes the focus itself. The
  // browser's own scroll on focus centres the field, which at enlarged text put
  // the message above it off the screen, so the message and then the field are
  // each brought only as far as needed to be seen, below the sticky header. A
  // message too long to share the screen leaves the field in view, with the end of
  // the message directly above it.
  useEffect(() => {
    if (!error || !errorField) return;
    if (errorField === "agreement") {
      consent.boxRef.current?.focus({ preventScroll: true });
      consent.boxRef.current?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    const field: HTMLElement | null =
      errorField === "email"
        ? emailRef.current
        : errorField === "password"
          ? passwordRef.current
          : errorField === "passwordConfirm"
            ? confirmRef.current
            : errorField === "birthDate"
              ? monthRef.current
              : parentRef.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    document.getElementById(SERVER_ERROR_ID)?.scrollIntoView?.({ block: "nearest" });
    field.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the refs never change
  }, [error, errorField]);

  const validation: ValidationKind | null = (() => {
    if (!touched) return null;
    if (password.length === 0) return null;
    if (!isStrongPassword(password)) return "weak";
    if (passwordConfirm.length > 0 && password !== passwordConfirm) return "mismatch";
    return null;
  })();

  // 13 to 17 are asked for a parent's or guardian's agreement. When the server itself sent the
  // reader back for that box, it stays (unless the answer now says under 13), so the page can
  // never hide a box the server asks for.
  const birthNow = typedBirth(birth.month, birth.year, today);
  const band = birthNow ? ageBand(ageInYears(birthNow, today)) : null;
  const parentAsked = errorField === "parentConsent" && band !== "too_young";
  const askParent = band === "minor" || parentAsked;

  function onBirthChange() {
    setBirth({ month: monthRef.current?.value ?? "", year: yearRef.current?.value ?? "" });
    if (birthProblem) setBirthProblem(null);
  }

  /** False, with the reason said and focus on the place to fix it, when the answer cannot go. */
  function checkBirth(): boolean {
    const month = monthRef.current?.value ?? "";
    const year = yearRef.current?.value ?? "";
    setBirth({ month, year });
    const born = typedBirth(month, year, today);
    if (!born) {
      setBirthProblem("invalid");
      (formBirthMonth(month) === null ? monthRef : yearRef).current?.focus();
      return false;
    }
    const bandNow = ageBand(ageInYears(born, today));
    if (bandNow === "too_young") {
      setBirthProblem("too_young");
      monthRef.current?.focus();
      return false;
    }
    setBirthProblem(null);
    const needsParent = bandNow === "minor" || errorField === "parentConsent";
    if (needsParent && !parentRef.current?.checked) {
      setParentMissing(true);
      if (parentRef.current) parentRef.current.focus();
      else focusParentNext.current = true;
      return false;
    }
    return true;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // The browser has asked for a name left empty before this runs. One of spaces alone is
    // as empty to the server, so the browser is made to ask for it in the same way.
    const blank = [firstNameRef.current, lastNameRef.current].find(
      (name) => name?.value && !visibleText(name.value),
    );
    if (blank) {
      event.preventDefault();
      blank.value = "";
      blank.reportValidity();
      return;
    }
    if (!allFit(firstNameLimit, lastNameLimit, emailLimit)) {
      event.preventDefault();
      return;
    }
    setTouched(true);
    if (!isStrongPassword(password)) {
      event.preventDefault();
      passwordRef.current?.focus();
      return;
    }
    if (password !== passwordConfirm) {
      event.preventDefault();
      confirmRef.current?.focus();
      return;
    }
    if (!checkBirth()) {
      event.preventDefault();
      return;
    }
    if (!consent.check()) {
      event.preventDefault();
      return;
    }
    const wait = shownAt.current === null ? 0 : shownAt.current + HOLD_UNTIL_MS - Date.now();
    if (wait > 0) {
      event.preventDefault();
      // A second press while one is held sends nothing more.
      if (heldSubmit.current !== null) return;
      const form = event.currentTarget;
      heldSubmit.current = window.setTimeout(() => {
        heldSubmit.current = null;
        // requestSubmit passes through this handler again; the older submit() does not.
        if (typeof form.requestSubmit === "function") form.requestSubmit();
        else form.submit();
      }, wait);
    }
  }

  // The server's verdict on a field stands until the reader's own edit has been
  // checked here, so a field is never marked invalid for two reasons at once.
  const serverInvalid = (field: RegisterErrorField) =>
    error && errorField === field && !validation
      ? { "aria-invalid": true, "aria-describedby": SERVER_ERROR_ID }
      : null;

  // A failure that belongs to a field stands directly above that field, so the two
  // are read in order and fit on one screen together at any text size. One that
  // belongs to no field stands above the form and is what the reader is taken to.
  const noticeAbove = (field: RegisterErrorField) =>
    error && errorField === field ? (
      <p id={SERVER_ERROR_ID} role="alert" className="vf-notice vf-notice-error">
        {error}
      </p>
    ) : null;

  // The words a control is read with when something is wrong with it: the page's own
  // finding once the button has been pressed, the server's until then.
  const birthErrorId = birthProblem
    ? BIRTH_ERROR_ID
    : error && errorField === "birthDate"
      ? SERVER_ERROR_ID
      : null;
  const parentErrorId = parentMissing
    ? PARENT_ERROR_ID
    : error && errorField === "parentConsent"
      ? SERVER_ERROR_ID
      : null;

  return (
    <>
      {error && !errorField ? <ArrivalNotice id={SERVER_ERROR_ID} text={error} failed /> : null}
      <form method="post" action="/api/auth/register" className="vf-form" onSubmit={handleSubmit}>
        {/* Where to land after registering — set when an account-gated control
            (e.g. Favorite on a parish) sent the visitor here. */}
        {next ? <input type="hidden" name="next" value={next} /> : null}
        {formToken ? (
          <input type="hidden" name={SIGNUP_FORM_TOKEN_FIELD} value={formToken} />
        ) : null}
        {formToken && proof ? (
          <input type="hidden" name={SIGNUP_FORM_PROOF_FIELD} value={proof} />
        ) : null}
        {/* Only a browser that runs no JavaScript shows this; every other reader never meets it. */}
        <noscript>
          <p className="vf-notice vf-notice-error">{labels.needsScript}</p>
        </noscript>
        <div className="vf-field-pair">
          <div>
            <label htmlFor="firstName" className="vf-label">
              {labels.firstName}
            </label>
            <input
              ref={firstNameRef}
              id="firstName"
              name="firstName"
              type="text"
              required
              className="vf-input"
              autoComplete="given-name"
              autoCapitalize="words"
              defaultValue={values?.firstName}
              onChange={(e) => setTyped((was) => ({ ...was, firstName: e.target.value }))}
              {...firstNameLimit.aria}
            />
            {firstNameLimit.problem}
          </div>
          <div>
            <label htmlFor="lastName" className="vf-label">
              {labels.lastName}
            </label>
            <input
              ref={lastNameRef}
              id="lastName"
              name="lastName"
              type="text"
              required
              className="vf-input"
              autoComplete="family-name"
              autoCapitalize="words"
              defaultValue={values?.lastName}
              onChange={(e) => setTyped((was) => ({ ...was, lastName: e.target.value }))}
              {...lastNameLimit.aria}
            />
            {lastNameLimit.problem}
          </div>
        </div>

        {/* A box only a machine fills in: a post with anything in it makes no account. A
            person never meets it. It is off the screen (not display:none, which such
            machines know to pass over), inert and aria-hidden so neither the Tab key nor a
            screen reader reaches it, and kept from browsers' and password managers'
            autofill. It sits between the names and the email so that no password manager
            takes it for the username before the password. Its label is seen only where the
            page's styles never load. */}
        <div className="vf-form-trap" aria-hidden="true" {...INERT}>
          <label htmlFor={TRAP_ID}>{labels.leaveEmpty}</label>
          <input
            id={TRAP_ID}
            name={SIGNUP_FORM_TRAP_FIELD}
            type="text"
            tabIndex={-1}
            autoComplete="off"
            data-1p-ignore=""
            data-lpignore="true"
            data-bwignore=""
            data-form-type="other"
            defaultValue=""
          />
        </div>

        {noticeAbove("email")}
        <div>
          <label htmlFor="email" className="vf-label">
            {labels.email}
          </label>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            required
            className="vf-input"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={values?.email}
            onChange={(e) => setTyped((was) => ({ ...was, email: e.target.value }))}
            {...(emailLimit.problem ? emailLimit.aria : serverInvalid("email"))}
          />
          {emailLimit.problem}
        </div>

        {noticeAbove("password")}
        <div className="vf-field-split">
          <label htmlFor="password" className="vf-label">
            {labels.password}
          </label>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            minLength={PASSWORD_MIN}
            aria-describedby={validation === "weak" ? "password-error" : undefined}
            aria-invalid={validation === "weak"}
            className="vf-input"
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched(true)}
            {...serverInvalid("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="vf-field-toggle vf-link-action"
          >
            {showPassword ? labels.hide : labels.show}
          </button>
          {validation === "weak" ? (
            <p id="password-error" role="alert" className="vf-field-error">
              {labels.weakPassword}
            </p>
          ) : null}
        </div>

        {noticeAbove("passwordConfirm")}
        <div>
          <label htmlFor="passwordConfirm" className="vf-label">
            {labels.passwordConfirm}
          </label>
          <input
            ref={confirmRef}
            id="passwordConfirm"
            name="passwordConfirm"
            type={showPassword ? "text" : "password"}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            minLength={PASSWORD_MIN}
            aria-describedby={validation === "mismatch" ? "passwordConfirm-error" : undefined}
            aria-invalid={validation === "mismatch"}
            className="vf-input"
            autoComplete="new-password"
            onChange={(e) => setPasswordConfirm(e.target.value)}
            onBlur={() => setTouched(true)}
            {...serverInvalid("passwordConfirm")}
          />
          {validation === "mismatch" ? (
            <p id="passwordConfirm-error" role="alert" className="vf-field-error">
              {labels.mismatch}
            </p>
          ) : null}
        </div>

        {/* The month and year of birth (Agreement section 4), asked plainly with no hint of
            the limits, used for the check and never kept. After the passwords, so that no
            password manager takes the year for the username. The page's own finding stands
            above the group; the server's, when it sent the reader back, until then. */}
        {birthProblem ? (
          <p id={BIRTH_ERROR_ID} role="alert" className="vf-notice vf-notice-error">
            {birthProblem === "too_young" ? labels.birthDate.tooYoung : labels.birthDate.invalid}
          </p>
        ) : (
          noticeAbove("birthDate")
        )}
        <fieldset className="vf-birth-date">
          <legend className="vf-label">{labels.birthDate.legend}</legend>
          <p id={BIRTH_HINT_ID} className="vf-form-note">
            {labels.birthDate.hint}
          </p>
          <div className="vf-field-pair">
            <div>
              <label htmlFor={BIRTH_MONTH_FIELD} className="vf-label">
                {labels.birthDate.month}
              </label>
              <select
                ref={monthRef}
                id={BIRTH_MONTH_FIELD}
                name={BIRTH_MONTH_FIELD}
                required
                className="vf-input"
                autoComplete="bday-month"
                defaultValue=""
                onChange={onBirthChange}
                aria-describedby={birthErrorId ? `${BIRTH_HINT_ID} ${birthErrorId}` : BIRTH_HINT_ID}
                aria-invalid={birthErrorId ? true : undefined}
              >
                <option value="">{labels.birthDate.chooseMonth}</option>
                {labels.birthDate.months.map((name, index) => (
                  <option key={name} value={String(index + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={BIRTH_YEAR_FIELD} className="vf-label">
                {labels.birthDate.year}
              </label>
              <input
                ref={yearRef}
                id={BIRTH_YEAR_FIELD}
                name={BIRTH_YEAR_FIELD}
                type="text"
                inputMode="numeric"
                required
                maxLength={4}
                className="vf-input"
                autoComplete="bday-year"
                onChange={onBirthChange}
                aria-describedby={birthErrorId ?? undefined}
                aria-invalid={birthErrorId ? true : undefined}
              />
            </div>
          </div>
        </fieldset>

        {/* Always on the page, so a screen reader says the words the moment the box appears,
            right after the year is typed; out of sight and out of the layout while empty. */}
        <p role="status" className={askParent ? "vf-notice" : "sr-only"}>
          {askParent ? labels.birthDate.parentNeeded : null}
        </p>
        {askParent ? (
          <>
            {parentMissing ? (
              <p id={PARENT_ERROR_ID} role="alert" className="vf-notice vf-notice-error">
                {labels.birthDate.parentMissing}
              </p>
            ) : (
              noticeAbove("parentConsent")
            )}
            <div className="vf-consent-box">
              <input
                ref={parentRef}
                id={PARENT_CONSENT_FIELD}
                name={PARENT_CONSENT_FIELD}
                type="checkbox"
                value="on"
                onChange={() => parentMissing && setParentMissing(false)}
                aria-describedby={parentErrorId ?? undefined}
                aria-invalid={parentErrorId ? true : undefined}
              />
              <label htmlFor={PARENT_CONSENT_FIELD}>{labels.birthDate.parentConsent}</label>
            </div>
          </>
        ) : null}

        <AgreementConsent
          labels={labels.agreement}
          version={agreement.version}
          sha256={agreement.sha256}
          consent={consent}
          idPrefix="register-agreement"
        />

        <button type="submit" className="vf-btn vf-btn-primary vf-btn-block">
          {labels.submit}
        </button>
      </form>
    </>
  );
}
