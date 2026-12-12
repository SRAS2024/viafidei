/**
 * @vitest-environment jsdom
 */
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GiveForm, STRIPE_JS_URL, type GiveLabels } from "@/app/give/GiveForm";

// The Give page said "Something went wrong. Please reload the page and try again." with
// nothing wrong (owner, 2026-12-05). Every throw anywhere in the Stripe set-up said it.
// The page now says it only when no gift can be made (Stripe.js refused or unreachable,
// no card form, no key); the wallet buttons are extra and fail quietly; and a page reached
// by a move inside the site, whose policy refuses Stripe.js, loads itself afresh.

const paths = vi.hoisted(() => ({
  loadedAtGive: vi.fn<() => boolean | null>(() => null),
  reload: vi.fn<() => boolean>(() => true),
}));
vi.mock("@/lib/give/paths", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/give/paths")>()),
  documentLoadedAtGivePage: () => paths.loadedAtGive(),
  reloadGivePageOnce: () => paths.reload(),
}));

const UNAVAILABLE = "Something went wrong. Please reload the page and try again.";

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
    unavailable: UNAVAILABLE,
    offline: "Offline",
    form: "Form problem",
  },
};

type Trouble = {
  ctorThrows?: boolean;
  expressCreateThrows?: boolean;
  expressMountThrows?: boolean;
  expressLoadError?: boolean;
  cardLoadError?: boolean;
  cardMountThrows?: boolean;
  radarThrows?: boolean;
  wallets?: Record<string, boolean> | null;
};

type Seen = {
  constructed: number;
  created: string[];
  mounted: string[];
  destroyed: string[];
};

let seen: Seen;

function stripeStub(trouble: Trouble = {}) {
  return (() => {
    if (trouble.ctorThrows) throw new Error("IntegrationError: bad options");
    seen.constructed += 1;
    return {
      elements() {
        return {
          update: () => undefined,
          submit: async () => ({}),
          create(type: string) {
            if (type === "expressCheckout" && trouble.expressCreateThrows) {
              throw new Error("IntegrationError: expressCheckout");
            }
            seen.created.push(type);
            const handlers: Record<string, (event: unknown) => void> = {};
            return {
              on(name: string, handler: (event: never) => void) {
                handlers[name] = handler as (event: unknown) => void;
              },
              mount() {
                if (type === "expressCheckout" && trouble.expressMountThrows) {
                  throw new Error("IntegrationError: mount");
                }
                if (type === "payment" && trouble.cardMountThrows) {
                  throw new Error("IntegrationError: mount");
                }
                seen.mounted.push(type);
                setTimeout(() => {
                  if (type === "payment") {
                    if (trouble.cardLoadError) handlers.loaderror?.({ error: { type: "x" } });
                    else handlers.ready?.({});
                  } else if (trouble.expressLoadError) {
                    handlers.loaderror?.({ error: { type: "x" } });
                  } else {
                    handlers.ready?.({ availablePaymentMethods: trouble.wallets ?? undefined });
                  }
                }, 0);
              },
              destroy() {
                seen.destroyed.push(type);
              },
            };
          },
        };
      },
      createPaymentMethod: async () => ({ paymentMethod: { id: "pm_unitStub0001", type: "card" } }),
      handleNextAction: async () => ({}),
      createRadarSession: () => {
        if (trouble.radarThrows) throw new Error("radar");
        return Promise.resolve({ radarSession: { id: "rse_unitStub" } });
      },
    };
  }) as unknown as NonNullable<Window["Stripe"]>;
}

function form(publishableKey: string | null = "pk_test_unitStubOnly") {
  return (
    <GiveForm
      labels={LABELS}
      formToken="v1.unit"
      publishableKey={publishableKey}
      intlLocale="en-US"
      stripeLocale="en"
      quickGifts={[1000, 2500, 5000, 10000]}
      defaultGift={2500}
    />
  );
}

function stripeScripts() {
  return [...document.querySelectorAll<HTMLScriptElement>(`script[src="${STRIPE_JS_URL}"]`)];
}

function giveButton() {
  return screen.getByRole("button", { name: /^Give/ });
}

async function cardFormReady() {
  await waitFor(() => expect(giveButton()).not.toHaveAttribute("aria-disabled"));
  expect(screen.queryByText("Loading")).toBeNull();
}

const ORIGINAL_FETCH = globalThis.fetch;

beforeEach(() => {
  seen = { constructed: 0, created: [], mounted: [], destroyed: [] };
  paths.loadedAtGive.mockReset().mockReturnValue(null);
  paths.reload.mockReset().mockReturnValue(true);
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
  for (const script of stripeScripts()) script.remove();
});

describe("GiveForm: reached by a move from another page of the site", () => {
  it("loads the page afresh instead of saying something went wrong", async () => {
    paths.loadedAtGive.mockReturnValue(false);
    render(form());
    expect(paths.reload).toHaveBeenCalledTimes(1);
    // Stripe.js is not even asked for: the policy of this document would refuse it.
    expect(stripeScripts()).toHaveLength(0);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("in React's StrictMode too, it asks for one reload and starts nothing else", async () => {
    paths.loadedAtGive.mockReturnValue(false);
    // The second call would meet the guard; it must not even be made.
    paths.reload.mockReturnValueOnce(true).mockReturnValue(false);
    render(<StrictMode>{form()}</StrictMode>);
    expect(paths.reload).toHaveBeenCalledTimes(1);
    expect(stripeScripts()).toHaveLength(0);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("goes on as it is when it already reloaded (no loop) and Stripe.js is there", async () => {
    paths.loadedAtGive.mockReturnValue(false);
    paths.reload.mockReturnValue(false);
    window.Stripe = stripeStub();
    render(form());
    await cardFormReady();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not reload a page that was loaded at /give", async () => {
    paths.loadedAtGive.mockReturnValue(true);
    window.Stripe = stripeStub();
    render(form());
    await cardFormReady();
    expect(paths.reload).not.toHaveBeenCalled();
  });
});

describe("GiveForm: what fails quietly", () => {
  it.each<[string, Trouble]>([
    ["cannot be created", { expressCreateThrows: true }],
    ["cannot be mounted", { expressMountThrows: true }],
    ["fail to load", { expressLoadError: true }],
    ["have no Apple Pay or Google Pay on this device", { wallets: null }],
  ])(
    "the wallet buttons %s: the group stays hidden and the card form takes the gift",
    async (_, trouble) => {
      window.Stripe = stripeStub(trouble);
      render(form());
      await cardFormReady();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByRole("group", { name: "Apple Pay or Google Pay" })).toBeNull();
      await userEvent.click(giveButton());
      await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    },
  );

  it("Stripe's Radar session cannot be had: the gift goes without it", async () => {
    window.Stripe = stripeStub({ radarThrows: true });
    render(form());
    await cardFormReady();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Stripe.js is slow: the form waits, saying nothing but Loading, then works", async () => {
    render(form());
    expect(stripeScripts()).toHaveLength(1);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Loading")).toBeInTheDocument();
    window.Stripe = stripeStub();
    act(() => {
      stripeScripts()[0]!.dispatchEvent(new Event("load"));
    });
    await cardFormReady();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("GiveForm: what stops every gift, and is said", () => {
  it("no publishable key", () => {
    render(form(null));
    expect(screen.getByRole("alert")).toHaveTextContent(UNAVAILABLE);
    expect(stripeScripts()).toHaveLength(0);
  });

  it("Stripe.js cannot be reached: said once, with no Loading line left behind", async () => {
    render(form());
    act(() => {
      stripeScripts()[0]!.dispatchEvent(new Event("error"));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(UNAVAILABLE);
    expect(screen.queryByText("Loading")).toBeNull();
  });

  it.each<[string, Trouble]>([
    ["Stripe.js refuses the key or options", { ctorThrows: true }],
    ["the card form cannot be mounted", { cardMountThrows: true }],
    ["the card form fails to load", { cardLoadError: true }],
  ])("%s", async (_, trouble) => {
    window.Stripe = stripeStub(trouble);
    render(form());
    expect(await screen.findByRole("alert")).toHaveTextContent(UNAVAILABLE);
    expect(screen.queryByText("Loading")).toBeNull();
  });
});

describe("GiveForm: mounting and unmounting", () => {
  it("in React's StrictMode (mounted, unmounted and mounted again): one script, one form, no error", async () => {
    render(<StrictMode>{form()}</StrictMode>);
    expect(stripeScripts()).toHaveLength(1);
    window.Stripe = stripeStub();
    act(() => {
      stripeScripts()[0]!.dispatchEvent(new Event("load"));
    });
    await cardFormReady();
    expect(seen.constructed).toBe(1);
    expect(seen.mounted.sort()).toEqual(["expressCheckout", "payment"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("in StrictMode with Stripe.js already loaded: the first elements are never drawn", async () => {
    window.Stripe = stripeStub();
    render(<StrictMode>{form()}</StrictMode>);
    await cardFormReady();
    expect(seen.mounted.sort()).toEqual(["expressCheckout", "payment"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("leaving the page takes its elements away; coming back draws new ones", async () => {
    window.Stripe = stripeStub();
    const first = render(form());
    await cardFormReady();
    first.unmount();
    expect(seen.destroyed.sort()).toEqual(["expressCheckout", "payment"]);
    render(form());
    await cardFormReady();
    expect(seen.mounted.sort()).toEqual([
      "expressCheckout",
      "expressCheckout",
      "payment",
      "payment",
    ]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a load that failed is tried afresh on the next visit, not waited on for good", async () => {
    const first = render(form());
    const dead = stripeScripts()[0]!;
    act(() => {
      dead.dispatchEvent(new Event("error"));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(UNAVAILABLE);
    first.unmount();

    render(form());
    const scripts = stripeScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).not.toBe(dead);
    window.Stripe = stripeStub();
    act(() => {
      scripts[0]!.dispatchEvent(new Event("load"));
    });
    await cardFormReady();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
