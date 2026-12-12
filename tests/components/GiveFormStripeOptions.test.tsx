/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GiveForm, type GiveLabels } from "@/app/give/GiveForm";

// What the Give form hands Stripe.js: cards only, Link nowhere, Apple Pay and Google Pay
// kept (they are cards). And a PaymentMethod the server would refuse (any type but
// "card") is never sent to /api/give/intent. Stripe.js is a stand-in on window.Stripe.

const LABELS: GiveLabels = {
  amountLegend: "Choose an amount in US dollars",
  other: "Other amount",
  otherLabel: "Other amount, in US dollars",
  hint: "Any amount from $1.00 to $10,000.00.",
  feeLabel: "Add {fee} so Via Fidei receives your full {gift}",
  feeLabelPending: "Add the card fee so Via Fidei receives your full gift",
  feeNotice: "Card processing fees are added.",
  feeRemove: "Remove",
  total: "Total: {total}",
  emailLabel: "Email for your receipt (optional)",
  emailHint: "Stripe sends the receipt.",
  wallets: "Apple Pay or Google Pay",
  cardHeading: "Or pay by card",
  cardBrands:
    "Accepted cards: Visa, Mastercard, American Express, Discover, Diners Club, JCB and UnionPay",
  submit: "Give {total}",
  processing: "Processing",
  loading: "Loading",
  needsScript: "Needs JavaScript",
  leaveEmpty: "Leave this field empty.",
  errors: {
    amount: "Amount problem",
    email: "Email problem",
    declined: "Your payment did not go through.",
    retry: "Retry",
    rate: "Rate",
    paused: "Paused",
    unavailable: "Unavailable",
    offline: "Offline",
    form: "Form problem",
  },
};

type Created = { type: string; options: Record<string, unknown> };
type StubState = {
  elementsOptions?: Record<string, unknown>;
  created: Created[];
  paymentMethodType: string;
  handlers: Record<string, Record<string, (event: unknown) => void>>;
};

let state: StubState;
const ORIGINAL_FETCH = globalThis.fetch;

function installStripe() {
  state = { created: [], paymentMethodType: "card", handlers: {} };
  window.Stripe = (() => ({
    elements(options: Record<string, unknown>) {
      state.elementsOptions = options;
      return {
        update: () => undefined,
        submit: async () => ({}),
        create(type: "payment" | "expressCheckout", options: Record<string, unknown>) {
          state.created.push({ type, options });
          const handlers: Record<string, (event: unknown) => void> = {};
          state.handlers[type] = handlers;
          return {
            on(name: string, handler: (event: never) => void) {
              handlers[name] = handler as (event: unknown) => void;
            },
            mount() {
              setTimeout(() => {
                if (type === "payment") handlers.ready?.({});
                else handlers.ready?.({ availablePaymentMethods: { link: true } });
              }, 0);
            },
            destroy: () => undefined,
          };
        },
      };
    },
    createPaymentMethod: async () => ({
      paymentMethod: { id: "pm_unitStub0001", type: state.paymentMethodType },
    }),
    handleNextAction: async () => ({}),
    createRadarSession: async () => ({ radarSession: { id: "rse_unitStub" } }),
  })) as unknown as Window["Stripe"];
}

function renderForm() {
  return render(
    <GiveForm
      labels={LABELS}
      formToken="v1.unit"
      publishableKey="pk_test_unitStubOnly"
      intlLocale="en-US"
      stripeLocale="en"
      quickGifts={[1000, 2500, 5000, 10000]}
      defaultGift={2500}
    />,
  );
}

beforeEach(() => {
  installStripe();
  globalThis.fetch = vi.fn(
    async () =>
      new Response(JSON.stringify({ ok: false, outcome: "declined" }), {
        status: 402,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  delete window.Stripe;
});

async function ready() {
  await waitFor(() => expect(state.created).toHaveLength(2));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Give/ })).not.toHaveAttribute("aria-disabled"),
  );
}

describe("GiveForm: Stripe Elements", () => {
  it("asks Stripe.js for cards only, in deferred-intent mode", async () => {
    renderForm();
    await ready();
    expect(state.elementsOptions).toMatchObject({
      mode: "payment",
      amount: 2613,
      currency: "usd",
      paymentMethodCreation: "manual",
      paymentMethodTypes: ["card"],
    });
  });

  it("hides Link, PayPal, Amazon Pay and Klarna; keeps Apple Pay (support) and Google Pay", async () => {
    renderForm();
    await ready();
    const express = state.created.find((entry) => entry.type === "expressCheckout");
    expect(express?.options).toMatchObject({
      buttonType: { applePay: "support", googlePay: "plain" },
      paymentMethods: {
        applePay: "auto",
        googlePay: "auto",
        link: "never",
        paypal: "never",
        amazonPay: "never",
        klarna: "never",
      },
    });
    const payment = state.created.find((entry) => entry.type === "payment");
    expect(payment?.options).toEqual({
      layout: "tabs",
      paymentMethodOrder: ["card"],
      wallets: { applePay: "never", googlePay: "never", link: "never" },
    });
  });

  it("does not name the wallet group for Link alone", async () => {
    renderForm();
    await ready();
    expect(screen.queryByRole("group", { name: "Apple Pay or Google Pay" })).toBeNull();
  });

  it("never sends a PaymentMethod that is not a card", async () => {
    state.paymentMethodType = "link";
    renderForm();
    await ready();
    await userEvent.click(screen.getByRole("button", { name: /^Give/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your payment did not go through.");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("sends a card PaymentMethod to the server", async () => {
    renderForm();
    await ready();
    await userEvent.click(screen.getByRole("button", { name: /^Give/ }));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/give/intent");
    expect(JSON.parse(String(init.body))).toMatchObject({ paymentMethod: "pm_unitStub0001" });
  });
});

// Stripe draws its card form in steps (a 230px frame, then 75 more, then 25), and the
// Give button under it dropped each time. The form's room is held from the first paint.
describe("GiveForm: the card form's room", () => {
  function mount() {
    const cards = screen.getByRole("img", { name: /^Accepted cards:/ });
    return cards.nextElementSibling as HTMLElement;
  }

  it("is held while Stripe loads, with the loading line inside it", async () => {
    renderForm();
    const room = mount();
    expect(room).toHaveClass("vf-give-card-mount");
    const loading = screen.getByText("Loading");
    expect(loading).toHaveClass("vf-give-card-loading");
    expect(room.contains(loading)).toBe(true);
    await ready();
    // The line goes once the form is drawn; the room stays, so nothing under it moves.
    expect(screen.queryByText("Loading")).toBeNull();
    expect(mount()).toHaveClass("vf-give-card-mount");
  });

  it("is given up when Stripe cannot load, so no empty box stands where no form will come", async () => {
    delete window.Stripe;
    renderForm();
    expect(mount()).toHaveClass("vf-give-card-mount");
    const script = document.querySelector<HTMLScriptElement>('script[src*="js.stripe.com"]');
    expect(script).not.toBeNull();
    script!.dispatchEvent(new Event("error"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Unavailable");
    expect(mount()).not.toHaveClass("vf-give-card-mount");
    script!.remove();
  });
});

// The accepted cards' own marks, one row under "Or pay by card", spoken as one picture.
describe("GiveForm: the accepted card marks", () => {
  it("is one image with one name, in the card section right under its heading", () => {
    renderForm();
    const row = screen.getByRole("img", { name: LABELS.cardBrands });
    const heading = screen.getByRole("heading", { name: "Or pay by card" });
    expect(heading.nextElementSibling).toBe(row);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(row.getAttribute("aria-label")).toBe(
      "Accepted cards: Visa, Mastercard, American Express, Discover, Diners Club, JCB and UnionPay",
    );
  });

  it("draws the seven networks' self-hosted marks, in order, each hidden from a screen reader", () => {
    const { container } = renderForm();
    const marks = [...container.querySelectorAll(".vf-give-brands img")] as HTMLImageElement[];
    expect(marks.map((m) => m.getAttribute("src"))).toEqual(
      ["visa", "mastercard", "amex", "discover", "diners", "jcb", "unionpay"].map(
        (n) => `/give/cards/${n}.svg`,
      ),
    );
    for (const mark of marks) expect(mark.getAttribute("alt")).toBe("");
    // The names are never written out: only the row's one name says them.
    expect(container.querySelector(".vf-give-brands")?.textContent).toBe("");
  });

  it("has a file for every mark, and a licence note beside them", () => {
    const dir = join(process.cwd(), "public", "give", "cards");
    for (const n of ["visa", "mastercard", "amex", "discover", "diners", "jcb", "unionpay"]) {
      const svg = readFileSync(join(dir, `${n}.svg`), "utf8");
      expect(svg.startsWith("<svg"), n).toBe(true);
      expect(svg, n).not.toMatch(/<script|onload=|<image|href=/i);
    }
    expect(readFileSync(join(dir, "README.md"), "utf8")).toMatch(/Apache License 2\.0/);
  });
});
