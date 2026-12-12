"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  version as reactVersion,
} from "react";
import { useFieldAsLeft } from "@/components/ui/useFieldAsLeft";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import {
  GIVE_EMAIL_MAX,
  GIVE_FORM_MIN_FILL_MS,
  GIVE_FORM_TRAP_FIELD,
  MIN_GIFT_CENTS,
  type GiveOutcome,
} from "@/lib/give/config";
import {
  giveElementsOptions,
  giveExpressCheckoutOptions,
  givePaymentElementOptions,
  isCardPaymentMethod,
} from "@/lib/give/elements-options";
import { formatUsd, isGiftAmount, parseAmountToCents, quoteGift } from "@/lib/give/fee";
import { documentLoadedAtGivePage, reloadGivePageOnce } from "@/lib/give/paths";

/**
 * The Give form. Stripe.js draws the wallet buttons and the card fields in its own
 * frames (each with its own accessible labels); everything else is plain HTML: the
 * amounts are a radio group in a fieldset, the card-fee line a checkbox that starts
 * checked, and the total a polite live region, so VoiceOver says the new total each time
 * the amount or the fee line changes. The fee line is decided before any wallet sheet
 * opens: the sheet is always shown the total on the page.
 *
 * The card is turned into a PaymentMethod in the browser; the server makes and confirms
 * the payment (src/lib/give/intent.ts) and the page only ever says one generic sentence
 * when it fails. Success goes to /give/thank-you, which asks Stripe itself.
 */

type ErrorKey =
  | "amount"
  | "email"
  | "declined"
  | "retry"
  | "rate"
  | "paused"
  | "unavailable"
  | "offline"
  | "form";

export type GiveLabels = {
  /** "By giving, you agree to the {Terms & Conditions}, including …" (the document's section 2). */
  agreementBefore?: string;
  agreementLink?: string;
  agreementAfter?: string;
  amountLegend: string;
  other: string;
  otherLabel: string;
  hint: string;
  /** Contains {fee} and {gift}. */
  feeLabel: string;
  /** The fee line while a typed amount is unfinished: names no amount. */
  feeLabelPending: string;
  feeNotice: string;
  feeRemove: string;
  /** Contains {total}. */
  total: string;
  emailLabel: string;
  emailHint: string;
  wallets: string;
  cardHeading: string;
  /** The one name of the row of accepted card marks. */
  cardBrands: string;
  /** Contains {total}. */
  submit: string;
  processing: string;
  loading: string;
  needsScript: string;
  leaveEmpty: string;
  errors: Record<ErrorKey, string>;
};

/* Stripe.js, as far as this page uses it. */
type StripeError = { type?: string; message?: string };
type StripeElement = {
  mount: (target: HTMLElement) => void;
  on: (event: string, handler: (event: never) => void) => void;
  destroy: () => void;
};
type StripeElements = {
  create: (type: "payment" | "expressCheckout", options: Record<string, unknown>) => StripeElement;
  update: (options: Record<string, unknown>) => void;
  submit: () => Promise<{ error?: StripeError }>;
};
type StripeJs = {
  elements: (options: Record<string, unknown>) => StripeElements;
  createPaymentMethod: (options: {
    elements: StripeElements;
  }) => Promise<{ paymentMethod?: { id: string; type?: string }; error?: StripeError }>;
  handleNextAction: (options: { clientSecret: string }) => Promise<{ error?: StripeError }>;
  createRadarSession?: () => Promise<{ radarSession?: { id: string }; error?: StripeError }>;
};
declare global {
  interface Window {
    Stripe?: (key: string, options?: Record<string, unknown>) => StripeJs;
  }
}

export const STRIPE_JS_URL = "https://js.stripe.com/v3/";

// See RegisterForm: `inert` is a boolean in React 19 (the pages) and a string in 18 (tests).
const INERT = (Number.parseInt(reactVersion, 10) >= 19 ? { inert: true } : { inert: "" }) as Record<
  string,
  boolean | string
>;

/** The accepted networks, in the order the row draws them: files in public/give/cards. */
const CARD_BRANDS = [
  "visa",
  "mastercard",
  "amex",
  "discover",
  "diners",
  "jcb",
  "unionpay",
] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOLD_UNTIL_MS = GIVE_FORM_MIN_FILL_MS + 300;

type StripeConstructor = NonNullable<Window["Stripe"]>;

/** The one load of Stripe.js in flight, shared by every mount (React mounts twice in dev). */
let stripeJsLoad: Promise<StripeConstructor> | null = null;

/**
 * Stripe.js, loaded once. Once it is in, window.Stripe answers. A load that failed is
 * forgotten, and the script tag it left is taken away (it never fires again), so the next
 * visit to the page tries afresh: it used to wait on that dead tag for good, and the card
 * form never came.
 */
export function loadStripeJs(): Promise<StripeConstructor> {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  if (stripeJsLoad) return stripeJsLoad;
  const load = new Promise<StripeConstructor>((resolve, reject) => {
    for (const dead of document.querySelectorAll(`script[src="${STRIPE_JS_URL}"]`)) dead.remove();
    const script = document.createElement("script");
    script.addEventListener("load", () =>
      window.Stripe ? resolve(window.Stripe) : reject(new Error("no_stripe")),
    );
    script.addEventListener("error", () => reject(new Error("stripe_load_failed")));
    script.src = STRIPE_JS_URL;
    script.async = true;
    document.head.appendChild(script);
  });
  stripeJsLoad = load;
  const settled = () => {
    if (stripeJsLoad === load) stripeJsLoad = null;
  };
  load.then(settled, settled);
  return load;
}

function destroyQuietly(element: StripeElement | null) {
  try {
    element?.destroy();
  } catch {
    // Already gone.
  }
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

const OUTCOME_ERROR: Partial<Record<GiveOutcome, ErrorKey>> = {
  declined: "declined",
  invalid: "retry",
  retry: "retry",
  rate: "rate",
  paused: "paused",
  unavailable: "unavailable",
};

export function GiveForm({
  labels,
  formToken: initialToken,
  publishableKey,
  intlLocale,
  stripeLocale,
  quickGifts,
  defaultGift,
}: {
  labels: GiveLabels;
  formToken: string;
  /** Null while Stripe is not set up on this server: the page says giving is unavailable. */
  publishableKey: string | null;
  intlLocale: string;
  stripeLocale: string;
  quickGifts: number[];
  defaultGift: number;
}) {
  const ids = useId();
  const otherId = `${ids}-other`;
  const hintId = `${ids}-hint`;
  const errorId = `${ids}-error`;
  const totalId = `${ids}-total`;
  const emailHintId = `${ids}-email-hint`;
  const cardHeadingId = `${ids}-card`;
  const statusId = `${ids}-status`;
  const feeNoticeId = `${ids}-fee-notice`;

  const [choice, setChoice] = useState<number | "other">(defaultGift);
  const [otherText, setOtherText] = useState("");
  const [coverFee, setCoverFee] = useState(true);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ key: ErrorKey; field?: "amount" | "email" } | null>(
    publishableKey ? null : { key: "unavailable" },
  );
  const [stripeReady, setStripeReady] = useState(false);
  /** Stripe.js or its card form could not be had: no gift can be made on this page. */
  const [stripeFailed, setStripeFailed] = useState(false);
  const [walletsShown, setWalletsShown] = useState(false);

  const shownAt = useRef<number>(0);
  /** The page is loading itself afresh: nothing more is started (React mounts twice in dev). */
  const reloading = useRef(false);
  const stripeRef = useRef<StripeJs | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const radarRef = useRef<string | null>(null);
  const walletRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const otherRef = useRef<HTMLInputElement>(null);
  const feeRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const trapRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  const giftCents = choice === "other" ? parseAmountToCents(otherText) : choice;
  const validGift = isGiftAmount(giftCents);
  const quote = useMemo(
    () => quoteGift(validGift ? (giftCents as number) : MIN_GIFT_CENTS, coverFee),
    [giftCents, validGift, coverFee],
  );
  const money = useCallback((cents: number) => formatUsd(cents, intlLocale), [intlLocale]);
  // While a typed amount is unfinished the fee line names no amount (VoiceOver would
  // otherwise read out a gift the donor did not choose).
  const feeLine = validGift
    ? fill(labels.feeLabel, {
        fee: money(quoteGift(giftCents as number, true).feeCents),
        gift: money(giftCents as number),
      })
    : labels.feeLabelPending;
  const totalText = validGift ? fill(labels.total, { total: money(quote.totalCents) }) : "";

  // Values the Stripe handlers read when they fire (they are registered once).
  const live = useRef({ validGift, quote, email, token, proof });
  live.current = { validGift, quote, email, token, proof };

  useEffect(() => {
    setProof(signupFormProof(token));
  }, [token]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  // The gift is what its donor chose, though this script was still on its way: the next
  // render would put the first choice, and the fee, back without a word.
  useFieldAsLeft(formRef, (form) => {
    const left = new FormData(form);
    const amount = left.get("amount");
    if (amount) setChoice(amount === "other" ? "other" : Number(amount));
    setCoverFee(left.has("coverFee"));
    setEmail(String(left.get("email") ?? ""));
  });

  // The wallet sheet is always shown the total on the page.
  useEffect(() => {
    if (validGift) elementsRef.current?.update({ amount: quote.totalCents });
  }, [validGift, quote.totalCents]);

  const fail = useCallback((key: ErrorKey, field?: "amount" | "email") => {
    setProblem({ key, field });
    window.requestAnimationFrame(() => {
      if (field === "amount") otherRef.current?.focus();
      else if (field === "email") emailRef.current?.focus();
      errorRef.current?.scrollIntoView?.({ block: "nearest" });
    });
  }, []);

  /** What would stop a gift before anything is sent. */
  const precheck = useCallback((): { key: ErrorKey; field: "amount" | "email" } | null => {
    if (!live.current.validGift) return { key: "amount", field: "amount" };
    const typed = live.current.email.trim();
    if (typed && (!EMAIL_PATTERN.test(typed) || typed.length > GIVE_EMAIL_MAX)) {
      return { key: "email", field: "email" };
    }
    return null;
  }, []);

  const finish = useCallback(
    async (response: Response): Promise<boolean> => {
      const body = (await response.json().catch(() => ({}))) as {
        outcome?: GiveOutcome;
        donationId?: string;
        clientSecret?: string;
        formToken?: string;
      };
      if (body.formToken) {
        setToken(body.formToken);
        shownAt.current = Date.now();
      }
      let outcome = body.outcome ?? "unavailable";
      if (
        outcome === "requires_action" &&
        body.clientSecret &&
        body.donationId &&
        stripeRef.current
      ) {
        const action = await stripeRef.current.handleNextAction({
          clientSecret: body.clientSecret,
        });
        const confirm = await fetch("/api/give/confirm", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ donationId: body.donationId }),
        });
        const confirmed = (await confirm.json().catch(() => ({}))) as {
          outcome?: GiveOutcome;
          formToken?: string;
        };
        if (confirmed.formToken) setToken(confirmed.formToken);
        outcome = action.error ? "declined" : (confirmed.outcome ?? "declined");
      }
      if ((outcome === "succeeded" || outcome === "processing") && body.donationId) {
        window.location.assign(`/give/thank-you?gift=${encodeURIComponent(body.donationId)}`);
        return true;
      }
      fail(OUTCOME_ERROR[outcome] ?? "unavailable");
      return false;
    },
    [fail],
  );

  /** Sends the PaymentMethod to the server; true when the gift went through. */
  const send = useCallback(
    async (paymentMethodId: string): Promise<boolean> => {
      const wait = shownAt.current + HOLD_UNTIL_MS - Date.now();
      if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
      const current = live.current;
      try {
        const response = await fetch("/api/give/intent", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            giftCents: current.quote.giftCents,
            coverFee: current.quote.coverFee,
            email: current.email.trim() || null,
            paymentMethod: paymentMethodId,
            radarSession: radarRef.current,
            formToken: current.token,
            formProof: current.proof,
            [GIVE_FORM_TRAP_FIELD]: trapRef.current?.value ?? "",
          }),
        });
        return await finish(response);
      } catch {
        fail("offline");
        return false;
      }
    },
    [fail, finish],
  );

  /** Card form and wallet sheet alike: Stripe checks the fields, makes the PaymentMethod. */
  const payWithElements = useCallback(async (): Promise<boolean> => {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements) {
      fail("unavailable");
      return false;
    }
    const submitted = await elements.submit();
    if (submitted.error) {
      fail("form");
      return false;
    }
    const made = await stripe.createPaymentMethod({ elements });
    if (made.error || !made.paymentMethod) {
      fail(made.error?.type === "validation_error" ? "form" : "declined");
      return false;
    }
    // The server takes cards only (Apple Pay and Google Pay are cards); anything else
    // would be refused there, so it is not sent.
    if (!isCardPaymentMethod(made.paymentMethod)) {
      fail("declined");
      return false;
    }
    return send(made.paymentMethod.id);
  }, [fail, send]);

  // Stripe.js and its two elements, once. Only what stops every gift is said on the page:
  // Stripe.js refused or unreachable, or no card form. The wallet buttons are extra: if
  // they cannot be drawn, their group stays hidden and the card form takes the gift. (Any
  // throw anywhere in this chain used to say "Something went wrong".)
  useEffect(() => {
    if (!publishableKey || reloading.current) return;
    // Reached by a move from another page of the site, this document still has that page's
    // security policy, which refuses Stripe.js: load the page afresh (@/lib/give/paths).
    if (documentLoadedAtGivePage() === false && reloadGivePageOnce()) {
      reloading.current = true;
      return;
    }
    let cancelled = false;
    const mounted: StripeElement[] = [];
    const cannotGive = () => {
      if (cancelled) return;
      setStripeFailed(true);
      fail("unavailable");
    };
    // Stripe calls back after an element is gone; nothing then reaches the page.
    const whileMounted =
      <E,>(handler: (event: E) => void) =>
      (event: E) => {
        if (!cancelled) handler(event);
      };

    loadStripeJs().then(
      (StripeCtor) => {
        if (cancelled || !walletRef.current || !cardRef.current) return;
        let stripe: StripeJs;
        let elements: StripeElements;
        try {
          stripe = StripeCtor(publishableKey, { locale: stripeLocale });
          // Cards only, Link nowhere: see src/lib/give/elements-options.ts.
          elements = stripe.elements(
            giveElementsOptions({
              amountCents: live.current.quote.totalCents,
              locale: stripeLocale,
              theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
            }),
          );
        } catch {
          cannotGive();
          return;
        }
        stripeRef.current = stripe;
        elementsRef.current = elements;

        mountWallets(elements, walletRef.current);

        let card: StripeElement | null = null;
        try {
          card = elements.create("payment", givePaymentElementOptions());
          card.on("ready", whileMounted(() => setStripeReady(true)) as never);
          // Stripe could not draw the card form (its frame failed to load).
          card.on(
            "loaderror",
            whileMounted(() => {
              destroyQuietly(card);
              cannotGive();
            }) as never,
          );
          card.mount(cardRef.current);
          mounted.push(card);
        } catch {
          destroyQuietly(card);
          cannotGive();
          return;
        }

        void Promise.resolve()
          .then(() => stripe.createRadarSession?.())
          .then((result) => {
            if (result?.radarSession?.id) radarRef.current = result.radarSession.id;
          })
          .catch(() => undefined);
      },
      () => cannotGive(),
    );

    /** Apple Pay and Google Pay, when the device has them; nothing at all when it cannot. */
    function mountWallets(elements: StripeElements, target: HTMLElement) {
      let wallets: StripeElement | null = null;
      try {
        wallets = elements.create("expressCheckout", giveExpressCheckoutOptions());
        wallets.on(
          "ready",
          whileMounted((event: { availablePaymentMethods?: Record<string, boolean> | null }) => {
            // Only the two wallets this page offers name the group (both are cards).
            const available = event?.availablePaymentMethods;
            setWalletsShown(Boolean(available?.applePay || available?.googlePay));
          }) as never,
        );
        wallets.on("loaderror", whileMounted(() => setWalletsShown(false)) as never);
        wallets.on(
          "click",
          whileMounted((event: { resolve: (options?: Record<string, unknown>) => void }) => {
            const stop = precheck();
            if (stop) {
              fail(stop.key, stop.field);
              return;
            }
            setProblem(null);
            event.resolve();
          }) as never,
        );
        wallets.on(
          "confirm",
          whileMounted((event: { paymentFailed: (options?: { reason?: string }) => void }) => {
            setBusy(true);
            void payWithElements()
              .then((ok) => {
                if (!ok) event.paymentFailed({ reason: "fail" });
              })
              .finally(() => setBusy(false));
          }) as never,
        );
        wallets.mount(target);
        mounted.push(wallets);
      } catch {
        // No wallet buttons: the group stays hidden, and the card form below takes the gift.
        destroyQuietly(wallets);
        setWalletsShown(false);
      }
    }

    return () => {
      cancelled = true;
      for (const element of mounted) destroyQuietly(element);
    };
    // Mounted once per page; the handlers read current values through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishableKey, stripeLocale]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !stripeReady) return;
    const stop = precheck();
    if (stop) {
      fail(stop.key, stop.field);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await payWithElements();
    } finally {
      setBusy(false);
    }
  }

  const amountInvalid = problem?.field === "amount";
  const emailInvalid = problem?.field === "email";

  return (
    <form
      ref={formRef}
      className="vf-form vf-give"
      noValidate
      onSubmit={handleSubmit}
      aria-busy={busy || undefined}
    >
      <noscript>
        <p className="vf-notice vf-notice-error">{labels.needsScript}</p>
      </noscript>
      {problem ? (
        <p id={errorId} ref={errorRef} role="alert" className="vf-notice vf-notice-error">
          {labels.errors[problem.key]}
        </p>
      ) : null}

      <fieldset className="vf-give-amounts">
        <legend className="vf-label">{labels.amountLegend}</legend>
        <div className="vf-give-choices">
          {quickGifts.map((cents) => (
            <label key={cents} className="vf-give-choice">
              <input
                type="radio"
                name="amount"
                value={String(cents)}
                checked={choice === cents}
                onChange={() => {
                  setChoice(cents);
                  if (problem?.field === "amount") setProblem(null);
                }}
              />
              <span suppressHydrationWarning>{money(cents)}</span>
            </label>
          ))}
          <label className="vf-give-choice">
            <input
              type="radio"
              name="amount"
              value="other"
              checked={choice === "other"}
              onChange={() => {
                setChoice("other");
                window.requestAnimationFrame(() => otherRef.current?.focus());
              }}
            />
            <span>{labels.other}</span>
          </label>
        </div>
        {choice === "other" ? (
          <div className="vf-give-other">
            <label htmlFor={otherId} className="vf-label">
              {labels.otherLabel}
            </label>
            <input
              ref={otherRef}
              id={otherId}
              name="otherAmount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="vf-input"
              value={otherText}
              onChange={(event) => setOtherText(event.target.value)}
              aria-describedby={amountInvalid ? `${errorId} ${hintId}` : hintId}
              aria-invalid={amountInvalid || undefined}
              maxLength={12}
            />
          </div>
        ) : null}
        <p id={hintId} className="vf-form-note">
          {labels.hint}
        </p>
      </fieldset>

      {coverFee ? (
        <p className="vf-give-fee-notice">
          <span id={feeNoticeId}>{labels.feeNotice}</span>{" "}
          <button
            type="button"
            className="vf-give-fee-remove"
            aria-describedby={feeNoticeId}
            onClick={() => {
              setCoverFee(false);
              // The button goes with the notice: the focus moves to the fee line, now
              // unchecked, and the new total is announced by the polite region below.
              window.requestAnimationFrame(() => feeRef.current?.focus());
            }}
          >
            {labels.feeRemove}
          </button>
        </p>
      ) : null}
      <label className="vf-give-fee">
        <input
          ref={feeRef}
          type="checkbox"
          name="coverFee"
          checked={coverFee}
          onChange={(event) => setCoverFee(event.target.checked)}
        />
        <span suppressHydrationWarning>{feeLine}</span>
      </label>

      <p
        id={totalId}
        className="vf-give-total"
        aria-live="polite"
        aria-atomic="true"
        suppressHydrationWarning
      >
        {totalText}
      </p>

      <div>
        <label htmlFor={`${ids}-email`} className="vf-label">
          {labels.emailLabel}
        </label>
        <input
          ref={emailRef}
          id={`${ids}-email`}
          name="email"
          type="email"
          className="vf-input"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={GIVE_EMAIL_MAX}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-describedby={emailInvalid ? `${errorId} ${emailHintId}` : emailHintId}
          aria-invalid={emailInvalid || undefined}
        />
        <p id={emailHintId} className="vf-form-note">
          {labels.emailHint}
        </p>
      </div>

      {/* A box only a machine fills in; see RegisterForm for why it is built so. */}
      <div className="vf-form-trap" aria-hidden="true" {...INERT}>
        <label htmlFor={`${ids}-trap`}>{labels.leaveEmpty}</label>
        <input
          ref={trapRef}
          id={`${ids}-trap`}
          name={GIVE_FORM_TRAP_FIELD}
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

      {labels.agreementLink ? (
        <p className="vf-form-note" data-testid="give-agreement">
          {labels.agreementBefore}
          <a href="/terms#giving" target="_blank" rel="noopener" className="vf-link">
            {labels.agreementLink}
          </a>
          {labels.agreementAfter}
        </p>
      ) : null}

      <div
        role="group"
        aria-label={labels.wallets}
        className="vf-give-wallets"
        hidden={!walletsShown}
      >
        <div ref={walletRef} />
      </div>

      <section aria-labelledby={cardHeadingId} className="vf-give-card">
        <h2 id={cardHeadingId} className="vf-give-card-heading">
          {labels.cardHeading}
        </h2>
        {/* The cards this gift can be paid with, each in its own network's mark, as one picture
            to a screen reader: the row's name says which, so no mark is read alone. */}
        <div role="img" aria-label={labels.cardBrands} className="vf-give-brands">
          {CARD_BRANDS.map((brand) => (
            <span key={brand} className="vf-give-brand">
              {/* eslint-disable-next-line @next/next/no-img-element -- a self-hosted SVG mark, drawn to the network's own */}
              <img src={`/give/cards/${brand}.svg`} alt="" width={39} height={25} />
            </span>
          ))}
        </div>
        {/* The card form's room is held while Stripe draws it, with the loading line inside
            it, so the Give button under it stays where it is: it used to drop some 230px,
            then another 70-100 in two more steps, as the form arrived. Given up if Stripe
            cannot load, when there is no form to hold room for. */}
        <div className={publishableKey && !stripeFailed ? "vf-give-card-mount" : undefined}>
          {publishableKey && !stripeReady && !stripeFailed ? (
            <p className="vf-form-note vf-give-card-loading">{labels.loading}</p>
          ) : null}
          <div ref={cardRef} />
        </div>
      </section>

      <button
        type="submit"
        className="vf-btn vf-btn-primary vf-btn-block"
        aria-disabled={busy || !stripeReady || undefined}
        aria-describedby={totalId}
        suppressHydrationWarning
      >
        {fill(labels.submit, { total: validGift ? money(quote.totalCents) : "" }).trim()}
      </button>
      <p id={statusId} role="status" className="vf-form-note">
        {busy ? labels.processing : ""}
      </p>
    </form>
  );
}
