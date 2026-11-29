import { describe, expect, it } from "vitest";
import {
  GIVE_PAYMENT_METHOD_TYPES,
  giveElementsOptions,
  giveExpressCheckoutOptions,
  givePaymentElementOptions,
  isCardPaymentMethod,
} from "@/lib/give/elements-options";

// The live page (2026-11-28) drew Card | Bank ($5 back) | Klarna tabs and a Link
// "Save my information" box because the Via Fidei Stripe account turns those on by
// default, while the server takes cards only. These options are what keeps Stripe.js to
// cards (Apple Pay and Google Pay being cards), whatever the account turns on.

describe("Give: Stripe Elements options", () => {
  it("cards are the only method type, as on the server", () => {
    expect(GIVE_PAYMENT_METHOD_TYPES).toEqual(["card"]);
  });

  it("Elements run in deferred-intent mode with cards only", () => {
    const options = giveElementsOptions({ amountCents: 2613, locale: "es", theme: "light" });
    expect(options).toMatchObject({
      mode: "payment",
      amount: 2613,
      currency: "usd",
      paymentMethodCreation: "manual",
      paymentMethodTypes: ["card"],
      locale: "es",
    });
    expect(options.appearance.theme).toBe("stripe");
    expect(
      giveElementsOptions({ amountCents: 100, locale: "en", theme: "dark" }).appearance.theme,
    ).toBe("night");
    // No account-wide payment method configuration and no automatic methods.
    expect(options).not.toHaveProperty("paymentMethodConfiguration");
    expect(options).not.toHaveProperty("automaticPaymentMethods");
  });

  it("each call gets its own list (no shared array to mutate)", () => {
    const one = giveElementsOptions({ amountCents: 100, locale: "en", theme: "light" });
    one.paymentMethodTypes.push("link" as never);
    expect(
      giveElementsOptions({ amountCents: 100, locale: "en", theme: "light" }).paymentMethodTypes,
    ).toEqual(["card"]);
  });

  it("the Express Checkout Element offers Apple Pay (support) and Google Pay only", () => {
    const options = giveExpressCheckoutOptions();
    expect(options.buttonType).toEqual({ applePay: "support", googlePay: "plain" });
    expect(options.paymentMethods).toEqual({
      applePay: "auto",
      googlePay: "auto",
      link: "never",
      paypal: "never",
      amazonPay: "never",
      klarna: "never",
    });
  });

  it("the Payment Element shows the card form only, never Link or a wallet", () => {
    expect(givePaymentElementOptions()).toEqual({
      layout: "tabs",
      paymentMethodOrder: ["card"],
      wallets: { applePay: "never", googlePay: "never", link: "never" },
    });
  });

  it("only a card PaymentMethod is sent to the server", () => {
    expect(isCardPaymentMethod({ type: "card" })).toBe(true);
    for (const type of [
      "link",
      "us_bank_account",
      "klarna",
      "paypal",
      "amazon_pay",
      "",
      undefined,
    ]) {
      expect(isCardPaymentMethod({ type })).toBe(false);
    }
    expect(isCardPaymentMethod(null)).toBe(false);
    expect(isCardPaymentMethod(undefined)).toBe(false);
  });
});
