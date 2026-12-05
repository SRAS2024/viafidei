/**
 * @vitest-environment jsdom
 */
/**
 * The Give page as the server hands it over. The owner, 2026-12-05: the line "Payments are
 * processed securely by Stripe. Via Fidei never sees your card number." is unnecessary. So
 * the page is the owner's message, the fee notice and the form, with no small print under
 * the form: not that line, and no empty paragraph where it was.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const seen = vi.hoisted(() => ({ form: null as null | { labels: Record<string, unknown> } }));

vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({ t: createTranslator("en"), locale: "en" }),
    getLocale: async () => "en",
  };
});

// The form has its own tests (tests/components/GiveFormStripeOptions.test.tsx, e2e/give.spec.ts);
// here a stand-in keeps what the page hands it.
vi.mock("@/app/give/GiveForm", () => ({
  GiveForm: (props: { labels: Record<string, unknown> }) => {
    seen.form = props;
    return <form aria-label="Gift form" />;
  },
}));

import GivePage from "@/app/give/page";
import { AccountPage } from "@/components/profile/AccountPage";
import { GIVE_DICTIONARIES } from "@/lib/i18n/dictionaries/give";

const EN = GIVE_DICTIONARIES.en;

afterEach(() => {
  cleanup();
  seen.form = null;
});

describe("/give", () => {
  it("shows the owner's message and the form with its fee notice, and no Stripe small print", async () => {
    const { container } = render(await GivePage());
    expect(screen.getByRole("heading", { level: 1, name: EN["give.heading"] })).toBeVisible();
    expect(screen.getByText(EN["give.message"]!)).toBeVisible();
    expect(screen.getByRole("form", { name: "Gift form" })).toBeInTheDocument();
    expect(seen.form?.labels.feeNotice).toBe(EN["give.fee.notice"]);

    // Nothing under the card: not the old line, and no empty paragraph in its place.
    expect(container.querySelector(".vf-account-note")).toBeNull();
    expect(container.textContent).not.toMatch(/processed securely|never sees your card/i);
    expect(container.textContent).not.toContain("Stripe");
    const lastChild = container.querySelector(".vf-account")?.lastElementChild;
    expect(lastChild).toHaveClass("vf-account-card");
  });
});

describe("AccountPage", () => {
  it("draws no small-print paragraph for a page without a note", () => {
    const { container } = render(<AccountPage title="Support our mission">{null}</AccountPage>);
    expect(container.querySelector(".vf-account-note")).toBeNull();
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });

  it("still draws the note for a page that has one", () => {
    render(
      <AccountPage title="Log in" note={<span>Small print</span>}>
        {null}
      </AccountPage>,
    );
    expect(screen.getByText("Small print").closest("p")).toHaveClass("vf-account-note");
  });
});
