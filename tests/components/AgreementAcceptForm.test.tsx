/**
 * @vitest-environment jsdom
 */
/**
 * The acceptance page's form, as a screen-reader user meets it: one empty box and Continue.
 * A message present when the page loads gets focus (a live region is not announced at load),
 * a post without JavaScript that left the box empty marks the box rather than saying "could
 * not be saved", and Terms & Conditions updated while the page was open open the page again
 * with a message saying so.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";

import {
  AgreementAcceptForm,
  type AgreementAcceptLabels,
} from "@/app/agreement/accept/AgreementAcceptForm";
import { createTranslator } from "@/lib/i18n/translator";
import { agreementConsentLabels } from "@/lib/legal/labels";

const t = createTranslator("en");
const labels: AgreementAcceptLabels = {
  consent: agreementConsentLabels(t),
  submit: t("common.continue"),
  accepting: t("agreement.accepting"),
  accepted: t("terms.accepted"),
  failed: t("agreement.failed"),
  outdated: t("agreement.outdated"),
};

function renderForm(error: string | null) {
  return render(
    <AgreementAcceptForm
      labels={labels}
      version="2026-12-01"
      sha256="abc"
      next="/profile?x=1"
      error={error}
    />,
  );
}

const box = () => screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
const button = () => screen.getByRole("button", { name: "Continue" });

/** The browser's address, with `assign` watched and nothing loaded. */
function watchAddress(): { assign: ReturnType<typeof vi.fn>; restore: () => void } {
  const assign = vi.fn();
  const original = window.location;
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...original, assign, reload: vi.fn() },
  });
  return {
    assign,
    restore: () =>
      Object.defineProperty(window, "location", { configurable: true, value: original }),
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the acceptance page's form", () => {
  it("is one empty box and Continue, and nothing more", async () => {
    const { container } = renderForm(null);
    expect(screen.getAllByRole("checkbox")).toEqual([box()]);
    expect(box()).not.toBeChecked();
    expect(screen.getAllByRole("button")).toEqual([button()]);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/terms"]);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("keeps a press with the box empty here, says why and goes to the box", () => {
    const post = vi.fn();
    vi.stubGlobal("fetch", post);
    renderForm(null);
    fireEvent.click(button());
    expect(screen.getByRole("alert")).toHaveTextContent("Check this box to continue.");
    expect(box()).toHaveFocus();
    expect(box()).toHaveAccessibleDescription("Check this box to continue.");
    expect(post).not.toHaveBeenCalled();
  });

  it("sends the one box with the version it was shown, says so, then goes on", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const post = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true }));
    vi.stubGlobal("fetch", post);
    const address = watchAddress();
    try {
      renderForm(null);
      fireEvent.click(box());
      fireEvent.click(button());
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "You agreed to the Terms & Conditions.",
        ),
      );
      // A second press while the next page opens sends nothing more.
      fireEvent.click(button());
      expect(post).toHaveBeenCalledTimes(1);
      const sent = [...(post.mock.calls[0]![1].body as FormData).entries()];
      expect(sent).toEqual([
        ["next", "/profile?x=1"],
        ["agreementVersion", "2026-12-01"],
        ["agreementSha256", "abc"],
        ["terms", "on"],
      ]);
      expect(address.assign).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_500);
      expect(address.assign).toHaveBeenCalledWith("/profile?x=1");
    } finally {
      address.restore();
    }
  });

  it("says when the answer never came, keeps the box checked and takes another press", async () => {
    const post = vi.fn().mockRejectedValueOnce(new TypeError("offline"));
    post.mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", post);
    renderForm(null);
    fireEvent.click(box());
    fireEvent.click(button());
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your acceptance could not be saved. Please try again.",
      ),
    );
    expect(box()).toBeChecked();
    fireEvent.click(button());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  });

  it("marks the box and focuses it after a plain post that left it empty", async () => {
    renderForm("missing");
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Check this box to continue.");
    expect(screen.queryByText(labels.failed)).not.toBeInTheDocument();
  });

  it("focuses the outdated message when the page opens with it", async () => {
    renderForm("outdated");
    const message = screen.getByText(
      "The Terms & Conditions were updated while this page was open. Please agree to them again.",
    );
    await waitFor(() => expect(message).toHaveFocus());
    expect(box()).not.toBeChecked();
  });

  it("moves nothing when there is no message", () => {
    renderForm(null);
    expect(document.body).toHaveFocus();
  });

  it("opens the page again with the outdated message when the text changed meanwhile", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: false }, { status: 409 })),
    );
    const address = watchAddress();
    try {
      renderForm(null);
      fireEvent.click(box());
      fireEvent.click(button());
      await waitFor(() =>
        expect(address.assign).toHaveBeenCalledWith(
          `/agreement/accept?error=outdated&next=${encodeURIComponent("/profile?x=1")}`,
        ),
      );
    } finally {
      address.restore();
    }
  });

  it("goes to log in, and back, when the member was signed out meanwhile", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "signed_out" }, { status: 401 })),
    );
    const address = watchAddress();
    try {
      renderForm(null);
      fireEvent.click(box());
      fireEvent.click(button());
      await waitFor(() =>
        expect(address.assign).toHaveBeenCalledWith(
          `/login?next=${encodeURIComponent("/profile?x=1")}`,
        ),
      );
    } finally {
      address.restore();
    }
  });
});
