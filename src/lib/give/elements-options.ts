/**
 * What the Give page hands Stripe.js, in one place so the page, the unit tests and the
 * e2e test all read the same options.
 *
 * The server takes cards only: src/lib/give/intent.ts refuses any PaymentMethod whose
 * type is not "card" ("not_a_card") and creates the PaymentIntent with
 * payment_method_types ["card"]. Apple Pay and Google Pay are cards to Stripe (type
 * "card", card.wallet.type apple_pay / google_pay), so they stay. Everything else is
 * switched off here, in code, because the Via Fidei Stripe account turns several methods
 * on by default and Stripe.js would otherwise draw them:
 *
 * - Elements in deferred-intent mode get paymentMethodTypes ["card"], so the Payment
 *   Element draws no Bank, Klarna or other tab.
 * - Link is hidden everywhere: `wallets.link: "never"` on the Payment Element (no "Save my
 *   information for faster checkout" box, no Link-powered "Bank ($5 back)") and
 *   `paymentMethods.link: "never"` on the Express Checkout Element, with Klarna, PayPal
 *   and Amazon Pay "never" too. A Link payment would reach the server as type "link".
 * - The page still checks the PaymentMethod Stripe.js made before it sends it
 *   (isCardPaymentMethod), so a method the server would refuse is never sent.
 */

/** The only PaymentMethod type the server accepts. */
export const GIVE_PAYMENT_METHOD_TYPES = ["card"] as const;

export type GiveElementsTheme = "light" | "dark";

/** `stripe.elements(...)`: deferred intent, manual PaymentMethod creation, cards only. */
export function giveElementsOptions({
  amountCents,
  locale,
  theme,
}: {
  amountCents: number;
  locale: string;
  theme: GiveElementsTheme;
}) {
  const dark = theme === "dark";
  return {
    mode: "payment",
    amount: amountCents,
    currency: "usd",
    paymentMethodCreation: "manual",
    paymentMethodTypes: [...GIVE_PAYMENT_METHOD_TYPES],
    locale,
    appearance: {
      theme: dark ? "night" : "stripe",
      variables: {
        colorPrimary: dark ? "#9db4ff" : "#1f3a8a",
        colorText: dark ? "#fbf8f1" : "#111111",
        colorDanger: dark ? "#ffb4a8" : "#8b1a1a",
        fontSizeBase: "16px",
        borderRadius: "6px",
      },
    },
  };
}

/**
 * `elements.create("expressCheckout", ...)`: Apple Pay (the "support" button) and
 * Google Pay only; Link, PayPal, Amazon Pay and Klarna never.
 */
export function giveExpressCheckoutOptions() {
  return {
    buttonType: { applePay: "support", googlePay: "plain" },
    buttonHeight: 48,
    paymentMethods: {
      applePay: "auto",
      googlePay: "auto",
      link: "never",
      paypal: "never",
      amazonPay: "never",
      klarna: "never",
    },
  };
}

/**
 * `elements.create("payment", ...)`: the card form. The wallets have their own buttons
 * above it (the Express Checkout Element), so the Payment Element shows none of them,
 * and never Link.
 */
export function givePaymentElementOptions() {
  return {
    layout: "tabs",
    paymentMethodOrder: [...GIVE_PAYMENT_METHOD_TYPES],
    wallets: { applePay: "never", googlePay: "never", link: "never" },
  };
}

/** True only for a PaymentMethod the server will take (a card, wallet cards included). */
export function isCardPaymentMethod(method: { type?: unknown } | null | undefined): boolean {
  return method?.type === "card";
}
