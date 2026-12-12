/**
 * @vitest-environment jsdom
 */
/**
 * The one-time notice on Profile that the Terms & Conditions were updated, for a version
 * that asks no one to agree again (owner, 2026-12-11: members are "notified of any
 * updates"). Once per version, per account, per browser; said by a screen reader when it
 * comes; OK closes it and leaves focus on the page's heading.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TermsChanges } from "@/components/legal/TermsChanges";
import { TermsUpdateNotice } from "@/components/legal/TermsUpdateNotice";
import { LOADING_SPOKEN_AFTER_MS } from "@/components/ui/LoadingStatus";
import { createTranslator } from "@/lib/i18n/translator";
import type { TermsChange } from "@/lib/legal/changes";
import {
  forgetTermsToldSinceLoad,
  TERMS_READ_STORAGE_KEY,
  termsToldTo,
} from "@/lib/legal/terms-notice-store";

const t = createTranslator("en");
const labels = {
  title: t("terms.updatedTitle"),
  read: t("terms.notice.read"),
  ok: t("terms.notice.ok"),
};
const FEBRUARY: TermsChange = {
  version: "2027-02-01",
  date: "February 1, 2027",
  summary: "A new support address.",
  lang: "en",
};
const MARCH: TermsChange = {
  version: "2027-03-09",
  date: "March 9, 2027",
  summary: "Corrections only.",
  lang: "en",
};

function Profile({
  changes = [FEBRUARY],
  account = "0f3a9c1d22e4b817",
  locale = "en",
}: {
  changes?: TermsChange[];
  account?: string;
  locale?: string;
}) {
  return (
    <main>
      <TermsUpdateNotice
        account={account}
        changes={changes}
        labels={labels}
        locale={locale}
        focusId="profile-name"
      />
      <h1 id="profile-name" tabIndex={-1}>
        Emma Dawson
      </h1>
      <a href="/profile/settings">Settings</a>
    </main>
  );
}

const PAGE_CHANGES = [FEBRUARY];
let root: Root | null = null;
/** The page as a browser opens it: the server's HTML, then its script. */
async function openPage(props: Parameters<typeof Profile>[0] = { changes: PAGE_CHANGES }) {
  const node = <Profile {...props} />;
  const html = renderToString(node);
  document.body.innerHTML = `<div id="app">${html}</div>`;
  const app = document.getElementById("app")!;
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await act(async () => {
    root = hydrateRoot(app, node);
  });
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  return { app, html };
}

const notice = () => screen.queryByRole("region", { name: "The Terms & Conditions were updated" });

beforeEach(() => {
  window.localStorage.clear();
  forgetTermsToldSinceLoad();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  cleanup();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the notice when Profile opens", () => {
  it("says the day and what changed, with a link to read them and OK", async () => {
    await openPage();
    const region = notice()!;
    expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(
      "The Terms & Conditions were updated",
    );
    expect(region).toHaveTextContent("February 1, 2027");
    expect(region).toHaveTextContent("A new support address.");
    const read = within(region).getByRole("link", { name: "Read the Terms & Conditions" });
    expect(read).toHaveAttribute("href", "/terms");
    expect(within(region).getByRole("button", { name: "OK" })).toHaveAttribute("type", "button");
    expect((await axe(document.body)).violations).toEqual([]);
  });

  it("arrives in a status region that the page had from the start, moving no focus", async () => {
    const { html } = await openPage();
    // Sent empty: a notice someone closed is never shown for a moment.
    expect(html).toContain('<div role="status" class="vf-terms-notice"></div>');
    const status = screen.getByRole("status");
    expect(status).toContainElement(notice());
    expect(document.body).toHaveFocus();
  });

  it("comes before the page's heading, so it is the first thing read", async () => {
    await openPage();
    expect(
      notice()!.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("lists several versions under their days, newest first", async () => {
    await openPage({ changes: [MARCH, FEBRUARY] });
    const items = within(notice()!).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "March 9, 2027Corrections only.",
      "February 1, 2027A new support address.",
    ]);
  });
});

describe("after a link within the site, where the browser makes the page", () => {
  it("puts the empty region there first and fills it a moment later, so it is said", () => {
    vi.useFakeTimers();
    render(<Profile changes={PAGE_CHANGES} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    act(() => void vi.advanceTimersByTime(LOADING_SPOKEN_AFTER_MS));
    expect(screen.getByRole("status")).toContainElement(notice());
  });

  it("never fills it for a member who left the page meanwhile", () => {
    vi.useFakeTimers();
    const { unmount } = render(<Profile changes={PAGE_CHANGES} />);
    unmount();
    expect(() => vi.advanceTimersByTime(LOADING_SPOKEN_AFTER_MS)).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("OK", () => {
  it("closes it for good, and puts focus on the page's heading", async () => {
    await openPage();
    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(notice()).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(termsToldTo("0f3a9c1d22e4b817")).toBe("2027-02-01");

    act(() => root?.unmount());
    root = null;
    forgetTermsToldSinceLoad();
    await openPage();
    expect(notice()).toBeNull();
  });

  it("works from the keyboard: Read, then OK, then the rest of the page", async () => {
    const user = userEvent.setup();
    await openPage();
    await user.tab();
    expect(screen.getByRole("link", { name: "Read the Terms & Conditions" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "OK" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveFocus();
  });

  it("closes it in a browser that keeps nothing, until the page is loaded again", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    await openPage();
    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(notice()).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });
});

describe("once per version, per account, per browser", () => {
  it("comes back only for what is newer than the version closed", async () => {
    window.localStorage.setItem(
      TERMS_READ_STORAGE_KEY,
      JSON.stringify([["0f3a9c1d22e4b817", "2027-02-01"]]),
    );
    await openPage({ changes: [MARCH, FEBRUARY] });
    expect(notice()).toHaveTextContent("March 9, 2027");
    expect(notice()).not.toHaveTextContent("February 1, 2027");
    expect(within(notice()!).queryByRole("listitem")).toBeNull();
  });

  it("is shown to another member of the same browser", async () => {
    window.localStorage.setItem(
      TERMS_READ_STORAGE_KEY,
      JSON.stringify([["0f3a9c1d22e4b817", "2027-02-01"]]),
    );
    await openPage({ changes: PAGE_CHANGES, account: "77aa0c5be1f04d19" });
    expect(notice()).not.toBeNull();
  });

  it("counts reading them as being told", async () => {
    await openPage();
    const read = screen.getByRole("link", { name: "Read the Terms & Conditions" });
    read.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(read);
    expect(JSON.parse(window.localStorage.getItem(TERMS_READ_STORAGE_KEY)!)).toEqual([
      ["0f3a9c1d22e4b817", "2027-02-01"],
    ]);
  });
});

describe("what changed", () => {
  it("is a plain sentence for one version, with its day only when asked", () => {
    const { container } = render(<TermsChanges changes={[FEBRUARY]} locale="en" />);
    expect(container.textContent).toBe("A new support address.");
    expect(container.querySelector("ul")).toBeNull();
    expect(container.querySelector("[lang]")).toBeNull();
  });

  it("marks a summary that exists only in English, so it is read in English", () => {
    const { container } = render(<TermsChanges changes={[MARCH, FEBRUARY]} locale="ko" />);
    const marked = [...container.querySelectorAll("[lang=en]")].map((p) => p.textContent);
    expect(marked).toEqual(["Corrections only.", "A new support address."]);
  });

  it("gives the day alone for a version without a summary, and nothing for no versions", () => {
    const bare = { ...FEBRUARY, summary: null };
    const { container, rerender } = render(<TermsChanges changes={[bare]} locale="en" dated />);
    expect(container.textContent).toBe("February 1, 2027");
    rerender(<TermsChanges changes={[]} locale="en" dated />);
    expect(container).toBeEmptyDOMElement();
  });
});
