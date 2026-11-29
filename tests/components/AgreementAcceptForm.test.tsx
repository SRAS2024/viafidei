/**
 * @vitest-environment jsdom
 */
/**
 * The acceptance screen, as a screen-reader user meets it: a message present when the page
 * loads gets focus (a live region is not announced at load), a post without JavaScript
 * that left a box unchecked marks the boxes rather than saying "could not be saved", and an
 * Agreement updated while the page was open opens the page again with a message saying so.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  AgreementAcceptForm,
  type AgreementAcceptLabels,
} from "@/app/agreement/accept/AgreementAcceptForm";

const labels: AgreementAcceptLabels = {
  consent: {
    legend: "Via Fidei Agreement",
    keyPoints: "The points that matter most",
    points: ["One point"],
    read: "Read the Via Fidei Agreement",
    agreement: "I agree to the Via Fidei Agreement",
    faith: "I consent to Via Fidei keeping what I save",
    englishGoverns: "The English text of the Agreement governs.",
    missing: "Check the boxes to continue.",
  },
  submit: "Agree and continue",
  accepting: "Saving your acceptance…",
  accepted: "Agreement accepted.",
  failed: "Your acceptance could not be saved. Please try again.",
  outdated: "The Agreement was updated while this page was open.",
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the acceptance screen", () => {
  it("marks the boxes and focuses the first after a plain post with a box unchecked", async () => {
    renderForm("missing");
    const box = screen.getByRole("checkbox", { name: labels.consent.agreement });
    await waitFor(() => expect(box).toHaveFocus());
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Check the boxes to continue.");
    expect(screen.queryByText(labels.failed)).not.toBeInTheDocument();
  });

  it("focuses the outdated message when the page opens with it", async () => {
    renderForm("outdated");
    const message = screen.getByText(labels.outdated);
    await waitFor(() => expect(message).toHaveFocus());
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
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, assign, reload: vi.fn() },
    });
    try {
      renderForm(null);
      fireEvent.click(screen.getByRole("checkbox", { name: labels.consent.agreement }));
      fireEvent.click(screen.getByRole("checkbox", { name: labels.consent.faith }));
      fireEvent.click(screen.getByRole("button", { name: labels.submit }));
      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith(
          `/agreement/accept?error=outdated&next=${encodeURIComponent("/profile?x=1")}`,
        ),
      );
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });
});
