/**
 * @vitest-environment jsdom
 */
/**
 * What is done to a page on a slow connection, before its script arrives. Nobody heard it:
 * a goal's step was ticked, and a screen reader said so; then the script came, the box was
 * unticked again, nothing had been saved and nothing was said. The Church chosen in Settings
 * stayed in its menu and went nowhere, and a gift went back to the first amount.
 * (AccountFormsHydration.test covers the forms whose fields keep their own text.)
 */
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { GiveForm, type GiveLabels } from "@/app/give/GiveForm";
import { HistoryShell } from "@/app/history/HistoryShell";
import { HistoryYearSlider } from "@/app/history/HistoryYearSlider";
import { GoalManager } from "@/app/profile/goals/GoalManager";
import { goalLabels } from "@/app/profile/goals/labels";
import { RitePicker } from "@/app/profile/settings/RitePicker";
import { HISTORY_ERAS } from "@/lib/content-shared/church-history/types";
import { createTranslator } from "@/lib/i18n/translator";

const t = createTranslator("en");
let root: Root | null = null;

/** The server's page, with what its reader does to it as it is, and then its script. */
async function thenHydrate(page: ReactElement, reader: () => void) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  container.innerHTML = renderToString(page);
  reader();
  await act(async () => {
    root = hydrateRoot(container, page);
  });
}

type Sent = { url: string; method?: string; body: unknown };
function server(status = 200): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      sent.push({ url, method: init?.method, body: JSON.parse(String(init?.body ?? "null")) });
      return Response.json({}, { status });
    }),
  );
  return sent;
}

beforeEach(() => {
  router.push.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  cleanup();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a goal's steps", () => {
  // A new list each time: the page remembers what was done to the one it was given.
  const goals = () => (
    <GoalManager
      read={{
        goals: [
          {
            id: "g1",
            title: "Pray daily",
            description: null,
            status: "ACTIVE",
            dueDate: null,
            checklist: [
              { id: "c1", label: "Find the rosary", sortOrder: 0, isCompleted: false },
              { id: "c2", label: "Light a candle", sortOrder: 1, isCompleted: true },
            ],
          },
        ],
        completedCount: 0,
      }}
      labels={goalLabels(t, "en")}
    />
  );
  const box = (name: string) => screen.getByRole("checkbox", { name });

  it("are saved as they were ticked and unticked, and stay so", async () => {
    const sent = server();
    await thenHydrate(goals(), () => {
      box("Find the rosary").click();
      box("Light a candle").click();
    });
    expect(sent).toEqual([
      { url: "/api/goals/g1/checklist/c1", method: "PATCH", body: { isCompleted: true } },
      { url: "/api/goals/g1/checklist/c2", method: "PATCH", body: { isCompleted: false } },
    ]);
    expect(box("Find the rosary")).toBeChecked();
    expect(box("Light a candle")).not.toBeChecked();
    expect(screen.getByText("Checklist · 1/2")).toBeInTheDocument();
  });

  it("go back, and say why, when they could not be saved", async () => {
    server(500);
    await thenHydrate(goals(), () => box("Find the rosary").click());
    expect(await screen.findByRole("alert")).toHaveTextContent(goalLabels(t, "en").stepSaveFailed);
    expect(box("Find the rosary")).not.toBeChecked();
  });

  it("send nothing when nobody touched them", async () => {
    const sent = server();
    await thenHydrate(goals(), () => {});
    expect(sent).toEqual([]);
    // What the browser puts back on a page gone back to is not a press.
    for (const step of screen.getAllByRole("checkbox")) {
      expect(step).toHaveAttribute("autocomplete", "off");
    }
  });

  it("keep the words of a new one that was half typed", async () => {
    const sent = server();
    const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Add step" });
    await thenHydrate(goals(), () => (field().value = "Kneel"));
    expect(field()).toHaveValue("Kneel");
    // Anything that draws the card again took them away.
    fireEvent.click(box("Find the rosary"));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(field()).toHaveValue("Kneel");
    expect(screen.getByRole("button", { name: "Add step" })).toBeEnabled();
  });
});

describe("the Church, in Settings", () => {
  const picker = (
    <RitePicker
      initialRite="roman"
      groups={[
        {
          label: "Churches",
          options: [
            { value: "roman", label: "Roman" },
            { value: "maronite", label: "Maronite" },
          ],
        },
      ]}
      label="Church"
      savedLabel="Saved"
      failedLabel="Not saved"
      loggedOut={{ signedOut: "Kept here", logInNewTab: "Log in" }}
    />
  );
  const menu = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Church" });

  it("is kept in the account as it was chosen", async () => {
    vi.useFakeTimers();
    const sent = server();
    await thenHydrate(picker, () => (menu().value = "maronite"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(sent.map(({ body }) => body)).toEqual([{ church: "maronite" }]);
    expect(menu()).toHaveValue("maronite");
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("is sent by nobody who did not choose it", async () => {
    vi.useFakeTimers();
    const sent = server();
    await thenHydrate(picker, () => {});
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(sent).toEqual([]);
    // Chromium and Safari look for this on the form, not on the menu.
    expect(menu().form).toHaveAttribute("autocomplete", "off");
  });
});

describe("a gift", () => {
  const labels: GiveLabels = {
    amountLegend: "Choose an amount",
    other: "Other amount",
    otherLabel: "Other amount, in US dollars",
    hint: "From $1.00.",
    feeLabel: "Add {fee} so that {gift} arrives",
    feeLabelPending: "Add the card fee",
    feeNotice: "Fees are added.",
    feeRemove: "Remove",
    total: "Total: {total}",
    emailLabel: "Email for your receipt (optional)",
    emailHint: "Stripe sends it.",
    wallets: "Apple Pay or Google Pay",
    cardHeading: "Or pay by card",
    cardBrands: "Accepted cards",
    submit: "Give {total}",
    processing: "Processing",
    loading: "Loading",
    needsScript: "Needs JavaScript",
    leaveEmpty: "Leave this field empty.",
    errors: {
      amount: "Amount",
      email: "Email",
      declined: "Declined",
      retry: "Retry",
      rate: "Rate",
      paused: "Paused",
      unavailable: "Unavailable",
      offline: "Offline",
      form: "Form",
    },
  };
  const form = (
    <GiveForm
      labels={labels}
      formToken="token"
      publishableKey={null}
      intlLocale="en-US"
      stripeLocale="en"
      quickGifts={[1000, 2500, 5000]}
      defaultGift={2500}
    />
  );
  const total = () => document.querySelector(".vf-give-total");
  const choose = (name: string) => {
    screen.getByRole("radio", { name }).click();
    // The React that Next bundles leaves a radio as it finds it. React 18, which these tests
    // run on, marks the first choice again unless every radio has been set by somebody.
    for (const radio of screen.getAllByRole<HTMLInputElement>("radio")) {
      radio.checked = radio.matches(":checked");
    }
  };

  it("is the one its donor chose, fee and receipt too", async () => {
    await thenHydrate(form, () => {
      choose("$10.00");
      screen.getByRole("checkbox").click();
      screen.getByRole<HTMLInputElement>("textbox").value = "emma@example.test";
    });
    expect(screen.getByRole("radio", { name: "$10.00" })).toBeChecked();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("textbox")).toHaveValue("emma@example.test");
    expect(total()).toHaveTextContent("$10.00");
  });

  it("asks for the amount when the donor chose another one", async () => {
    await thenHydrate(form, () => choose("Other amount"));
    expect(screen.getByRole("radio", { name: "Other amount" })).toBeChecked();
    expect(screen.getByRole("textbox", { name: /Other amount, in/ })).toBeInTheDocument();
  });

  it("is the first choice, with the fee, when the donor chose nothing yet", async () => {
    await thenHydrate(form, () => {});
    expect(screen.getByRole("radio", { name: "$25.00" })).toBeChecked();
    expect(screen.getByRole("checkbox")).toBeChecked();
  });
});

describe("the timeline's year", () => {
  const slider = (
    <HistoryShell>
      <HistoryYearSlider
        min={33}
        max={2026}
        value={1000}
        valueEraLabel={null}
        eras={HISTORY_ERAS.map(({ key, label, from, to }) => ({ key, label, from, to }))}
        keep={{ theme: "all", q: "", order: "oldest" }}
        labels={{ box: "Go to a year", hint: "Five years a press" }}
      />
    </HistoryShell>
  );
  const thumb = () => screen.getByRole<HTMLInputElement>("slider");

  it("is the one the thumb was left on, and the list goes there", async () => {
    vi.useFakeTimers();
    await thenHydrate(slider, () => (thumb().value = "1517"));
    expect(thumb()).toHaveValue("1517");
    expect(thumb()).toHaveAttribute("aria-valuetext", expect.stringMatching(/^1517/));
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push.mock.calls[0]![0]).toContain("year=1517");
  });

  it("goes nowhere when nobody moved it", async () => {
    vi.useFakeTimers();
    await thenHydrate(slider, () => {});
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
    expect(router.push).not.toHaveBeenCalled();
    expect(thumb()).toHaveAttribute("autocomplete", "off");
  });
});
