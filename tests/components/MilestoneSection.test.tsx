/**
 * @vitest-environment jsdom
 */
/**
 * The milestones page, used as its readers use it: one press records a sacrament, a form
 * records one's own, and either can be taken away again. Over a connection that can fail,
 * nothing is recorded twice, what was typed stays, and every result is said where a screen
 * reader is listening: in a live region while focus stays on a chip, and by focus itself
 * when the pressed control has left the page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { GOAL_DESCRIPTION_MAX, GOAL_TITLE_MAX } from "@/app/profile/goals/limits";
import { milestoneLabels, namedPresets } from "@/app/profile/milestones/labels";
import { MilestoneSection, type MilestoneView } from "@/app/profile/milestones/MilestoneSection";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { colon } from "@/lib/i18n/typography";

const BAPTISM: MilestoneView = { id: "m1", slug: "baptism", name: "Baptism", description: null };
const RETREAT: MilestoneView = {
  id: "m2",
  slug: "personal-x",
  name: "First retreat",
  description: "Three days",
};

function section(
  tier: "SACRAMENT" | "PERSONAL",
  read: MilestoneView[] | null,
  locale: Locale = "en",
) {
  const t = createTranslator(locale);
  const presets = tier === "SACRAMENT" ? namedPresets(t, "sacrament") : [];
  const heading = t(`profile.milestones.${tier === "SACRAMENT" ? "sacraments" : "personal"}`);
  const labels = milestoneLabels(t, locale);
  return <MilestoneSection {...{ tier, heading, presets, read, labels }} />;
}

/** Answers each request in turn; `null` is an answer that never came. */
function server(...answers: (number | null | Promise<number>)[]) {
  const calls: { method: string; url: string; body: Record<string, unknown> | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = init.body ? JSON.parse(init.body as string) : null;
      calls.push({ method: init.method!, url, body });
      const status = await answers[calls.length - 1];
      if (!status) throw new TypeError("Load failed");
      return Response.json({}, { status });
    }),
  );
  return calls;
}

const button = (name: string) => screen.getByRole("button", { name });
const rows = () => screen.queryAllByRole("listitem").map((row) => row.textContent);
/** What has been said where no focus goes. */
const said = () => screen.getByRole("status").textContent;

/** An answer held back until the test gives it. */
function heldBack() {
  let give: (status: number) => void = () => {};
  const answer = new Promise<number>((resolve) => (give = resolve));
  return { answer, give: (status: number) => act(async () => give(status)) };
}

beforeEach(() => refresh.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the sacraments", () => {
  it("name the group and what is recorded already", async () => {
    const { container } = render(section("SACRAMENT", [BAPTISM]));
    const group = screen.getByRole("group", { name: "Record milestone: Sacraments" });
    // Holy Orders by the order received; the one Holy Orders of before is not offered.
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "✓Baptism",
      "Confirmation",
      "First Holy Communion",
      "First Confession",
      "Anointing of the Sick",
      "Holy Orders: Deacon",
      "Holy Orders: Priest",
      "Holy Orders: Bishop",
      "Matrimony",
    ]);
    expect(button("Baptism: Already recorded")).toHaveAttribute("aria-disabled", "true");
    expect(button("Confirmation")).toHaveAttribute("aria-disabled", "false");
    expect(button("Remove: Baptism")).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("record an order of Holy Orders under its stored title, beside the Holy Orders of before", async () => {
    const calls = server(200);
    const before: MilestoneView = {
      id: "m3",
      slug: "holy-orders",
      name: "Holy Orders",
      description: null,
    };
    render(section("SACRAMENT", [before]));
    // A record of the one Holy Orders does not stand for any order: each can still be recorded.
    expect(button("Holy Orders: Deacon")).toHaveAttribute("aria-disabled", "false");
    expect(rows()).toEqual([expect.stringContaining("Holy Orders")]);
    await userEvent.click(button("Holy Orders: Priest"));
    expect(calls[0]).toEqual({
      method: "POST",
      url: "/api/milestones",
      body: { tier: "SACRAMENT", slug: "holy-orders-priest", title: "Holy Orders (Priest)" },
    });
  });

  it("are recorded with one press, under the website's title, and say so", async () => {
    const calls = server(200);
    render(section("SACRAMENT", []));
    expect(screen.getByText("None recorded yet.")).toBeInTheDocument();
    await userEvent.click(button("First Holy Communion"));
    expect(calls).toEqual([
      {
        method: "POST",
        url: "/api/milestones",
        body: { tier: "SACRAMENT", slug: "first-communion", title: "First Holy Communion" },
      },
    ]);
    await waitFor(() => expect(said()).toBe("“First Holy Communion” has been recorded."));
    expect(button("First Holy Communion")).toHaveFocus();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("send the title that is stored, whatever language they are read in", async () => {
    const calls = server(200);
    render(section("SACRAMENT", [], "pl"));
    await userEvent.click(button("Chrzest"));
    expect(calls[0]!.body).toEqual({ tier: "SACRAMENT", slug: "baptism", title: "Baptism" });
    expect(await screen.findByText("Kamień milowy „Chrzest” został zapisany.")).toBeInTheDocument();
  });

  it("count one that was recorded elsewhere as recorded", async () => {
    server(409);
    render(section("SACRAMENT", []));
    await userEvent.click(button("Baptism"));
    expect(await screen.findByText("“Baptism” has been recorded.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("are not asked for again when pressed again, recorded or on their way", async () => {
    let answer: (status: number) => void = () => {};
    const calls = server(new Promise((resolve) => (answer = resolve)), 200);
    render(section("SACRAMENT", [BAPTISM]));
    await userEvent.click(button("Baptism: Already recorded"));
    await userEvent.click(button("Confirmation"));
    await userEvent.click(button("Confirmation"));
    expect(button("Confirmation")).toHaveAttribute("aria-busy", "true");
    expect(calls).toHaveLength(1);
    // Another one need not wait for it.
    await userEvent.click(button("Matrimony"));
    expect(calls.map((c) => c.body!.slug)).toEqual(["confirmation", "matrimony"]);
    expect(await screen.findByText("“Matrimony” has been recorded.")).toBeInTheDocument();
    answer(200);
    expect(await screen.findByText("“Confirmation” has been recorded.")).toBeInTheDocument();
    expect(button("Confirmation")).toHaveAttribute("aria-busy", "false");
  });

  it.each([
    [500, "Could not save that milestone. Please try again."],
    [429, /Too many changes/],
    [401, /logged out/],
    [null, /No answer came back/],
  ])("say why one was not recorded (%s), and can be pressed again", async (status, message) => {
    server(status, 200);
    render(section("SACRAMENT", []));
    await userEvent.click(button("Baptism"));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(said()).toBe("");
    expect(refresh).not.toHaveBeenCalled();
    await userEvent.click(button("Baptism"));
    expect(await screen.findByText("“Baptism” has been recorded.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("a personal milestone", () => {
  async function fillIn(title: string, description: string) {
    await userEvent.click(button("Add personal milestone"));
    expect(screen.getByLabelText("Title")).toHaveFocus();
    await userEvent.type(screen.getByLabelText("Title"), title);
    if (description) await userEvent.type(screen.getByLabelText(/Description/), description);
  }

  it("is recorded from the form, and the notice of it takes the focus", async () => {
    const calls = server(200);
    const { container } = render(section("PERSONAL", []));
    await fillIn(" First retreat ", "Three days");
    expect((await axe(container)).violations).toEqual([]);
    await userEvent.click(button("Save"));
    const notice = await screen.findByText("“First retreat” has been recorded.");
    expect(notice).toHaveFocus();
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
    expect(calls[0]!.body).toEqual({
      tier: "PERSONAL",
      slug: expect.stringMatching(/^personal-c[0-9a-f]{32}$/),
      title: "First retreat",
      description: "Three days",
    });
    // The next one starts empty, and is another milestone even in the same words.
    await fillIn("First retreat", "");
    await userEvent.click(button("Save"));
    expect(calls[1]!.body!.slug).not.toBe(calls[0]!.body!.slug);
  });

  it("keeps the words when no answer comes, and sends them again as the same one", async () => {
    const calls = server(null, 409);
    render(section("PERSONAL", []));
    await fillIn("First retreat", "Three days");
    await userEvent.click(button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);
    expect(screen.getByLabelText("Title")).toHaveValue("First retreat");
    expect(screen.getByLabelText(/Description/)).toHaveValue("Three days");
    // It had been recorded the first time.
    await userEvent.click(button("Save"));
    expect(await screen.findByText("“First retreat” has been recorded.")).toHaveFocus();
    expect(calls[1]).toEqual(calls[0]);
  });

  it("leaves a reader who has gone on to something else there, and tells them", async () => {
    const { answer, give } = heldBack();
    server(answer);
    render(
      <>
        {section("PERSONAL", [])}
        <input aria-label="Search" />
      </>,
    );
    await fillIn("First retreat", "");
    await userEvent.click(button("Save"));
    await userEvent.type(screen.getByLabelText("Search"), "Ign");
    await give(200);
    expect(screen.getByLabelText("Search")).toHaveFocus();
    expect(said()).toBe("“First retreat” has been recorded.");
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  });

  it("stays open for what has been typed since it was sent, which is another one", async () => {
    const { answer, give } = heldBack();
    const calls = server(answer, 200);
    render(section("PERSONAL", []));
    await fillIn("First retreat", "");
    await userEvent.click(button("Save"));
    await userEvent.type(screen.getByLabelText("Title"), " in silence");
    await give(200);
    expect(screen.getByLabelText("Title")).toHaveValue("First retreat in silence");
    expect(screen.getByLabelText("Title")).toHaveFocus();
    expect(said()).toBe("“First retreat” has been recorded.");
    await userEvent.click(button("Save"));
    expect(calls[1]!.body!.title).toBe("First retreat in silence");
    expect(calls[1]!.body!.slug).not.toBe(calls[0]!.body!.slug);
  });

  it("keeps more words than it takes, and says so under the field", async () => {
    const calls = server(null, 200);
    const { container } = render(section("PERSONAL", []));
    await fillIn("First retreat", "");
    const title = screen.getByLabelText("Title");
    const description = screen.getByLabelText(/Description/);
    const type = (field: HTMLElement, value: string) =>
      fireEvent.change(field, { target: { value } });
    await userEvent.click(button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No answer came back/);

    type(title, "t".repeat(GOAL_TITLE_MAX + 1));
    type(description, "d".repeat(GOAL_DESCRIPTION_MAX + 1));
    await userEvent.click(button("Save"));
    expect(title).toHaveFocus();
    expect(title).toHaveAccessibleDescription(
      "This is 201 characters long and the limit is 200. Shorten it, then try again.",
    );
    expect(description).toHaveAccessibleDescription(/4,001 characters long/);
    // What was said before is no longer so.
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect((await axe(container)).violations).toEqual([]);
    expect(calls).toHaveLength(1);

    type(title, "t".repeat(GOAL_TITLE_MAX));
    await userEvent.click(button("Save"));
    expect(description).toHaveFocus();
    expect(title).not.toHaveAttribute("aria-invalid");
    type(description, "d".repeat(GOAL_DESCRIPTION_MAX));
    await userEvent.click(button("Save"));
    expect(await screen.findByText(/has been recorded/)).toHaveFocus();
    expect(calls[1]!.body!.description).toHaveLength(GOAL_DESCRIPTION_MAX);
  });

  // A chip is one press: "your writing is still here" is said of the form only.
  it("says that its words are kept when the new Terms come first, and a chip does not", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ ok: false, error: "agreement_required" }, { status: 403 }),
    );
    const { change } = milestoneLabels(createTranslator("en"), "en");
    render(section("PERSONAL", []));
    await fillIn("First retreat", "");
    await userEvent.click(button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(change.typedAgreementNeeded);
    expect(screen.getByLabelText("Title")).toHaveValue("First retreat");
    cleanup();
    render(section("SACRAMENT", []));
    await userEvent.click(button("Baptism"));
    expect(await screen.findByRole("alert")).toHaveTextContent(change.agreementNeeded);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/writing/);
  });

  it("goes back to the button when the form is cancelled, and sends nothing", async () => {
    const calls = server();
    render(section("PERSONAL", []));
    await fillIn("Never mind", "");
    await userEvent.click(button("Cancel"));
    expect(button("Add personal milestone")).toHaveFocus();
    await userEvent.click(button("Add personal milestone"));
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(calls).toEqual([]);
  });
});

describe("removing a milestone", () => {
  async function remove(name = "Baptism") {
    await userEvent.click(button(`Remove: ${name}`));
    const dialog = screen.getByRole("dialog", { name: "Remove milestone" });
    expect(dialog).toHaveTextContent(name);
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
  }

  it("asks first, takes the row away at once, and says so where the focus is", async () => {
    const calls = server(200);
    const { rerender } = render(section("SACRAMENT", [BAPTISM]));
    await remove();
    const notice = await screen.findByText("“Baptism” has been removed from your milestones.");
    expect(notice).toHaveFocus();
    expect(calls).toEqual([{ method: "DELETE", url: "/api/milestones/m1", body: null }]);
    expect(rows()).toEqual([]);
    // It can be recorded anew without waiting for the page to be read again.
    expect(button("Baptism")).toHaveAttribute("aria-disabled", "false");
    expect(refresh).toHaveBeenCalledTimes(1);

    // Once it is, the notice that it was removed has gone.
    server(200);
    await userEvent.click(button("Baptism"));
    const recorded = await screen.findByText("“Baptism” has been recorded.");
    expect(recorded).not.toHaveFocus();
    expect(notice).not.toBeInTheDocument();
    rerender(section("SACRAMENT", [{ ...BAPTISM, id: "m9" }]));
    expect(button("Baptism: Already recorded")).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
  });

  it("counts one that has gone already as removed", async () => {
    server(404);
    render(section("PERSONAL", [RETREAT, { ...RETREAT, id: "m3", name: "Second retreat" }]));
    await remove("First retreat");
    expect(await screen.findByText(/“First retreat” has been removed/)).toHaveFocus();
    expect(rows()).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("leaves a reader who has gone on to another one there, and tells them", async () => {
    const { answer, give } = heldBack();
    server(answer);
    render(section("PERSONAL", [RETREAT, { ...RETREAT, id: "m3", name: "Second retreat" }]));
    await remove("First retreat");
    button("Remove: Second retreat").focus();
    await give(200);
    expect(button("Remove: Second retreat")).toHaveFocus();
    expect(said()).toBe("“First retreat” has been removed from your milestones.");
    expect(rows()).toHaveLength(1);
  });

  it("stays done when Back or Forward brings the list from before", async () => {
    server(200);
    const read = [BAPTISM];
    const { unmount } = render(section("SACRAMENT", read));
    await remove();
    await screen.findByText(/“Baptism” has been removed/);
    unmount();
    render(section("SACRAMENT", read));
    expect(rows()).toEqual([]);
    expect(button("Baptism")).toHaveAttribute("aria-disabled", "false");
  });

  it("is not done when it is cancelled, or could not be, and says why", async () => {
    const calls = server(500);
    render(section("SACRAMENT", [BAPTISM]));
    await userEvent.click(button("Remove: Baptism"));
    await userEvent.click(button("Cancel"));
    expect(button("Remove: Baptism")).toHaveFocus();
    expect(calls).toEqual([]);
    await remove();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not remove that milestone. Please try again.",
    );
    expect(rows()).toHaveLength(1);
  });
});

describe("when the milestones cannot be read", () => {
  it("does not say there are none, and keeps what was read before", () => {
    const { unmount } = render(section("SACRAMENT", null));
    expect(screen.queryByText("None recorded yet.")).not.toBeInTheDocument();
    expect(button("Baptism")).toBeInTheDocument();
    unmount();
    const { rerender } = render(section("SACRAMENT", [BAPTISM]));
    rerender(section("SACRAMENT", null));
    expect(rows()).toHaveLength(1);
  });
});

it("speaks each of the site's languages throughout", async () => {
  for (const locale of SUPPORTED_LOCALES) {
    server(200);
    const t = createTranslator(locale);
    const name = t("profile.milestones.preset.baptism");
    render(section("SACRAMENT", [{ ...BAPTISM, name }], locale));
    await userEvent.click(button(`${t("profile.milestones.delete")}${colon(locale)}${name}`));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(name);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("profile.milestones.delete") }),
    );
    // As it is written: French keeps its no-break spaces.
    const exactly = { normalizer: (text: string) => text };
    const notice = await screen.findByText(t("profile.milestones.removed", { name }), exactly);
    expect(notice).toHaveFocus();
    expect(notice.textContent).not.toMatch(/[{}]/);
    cleanup();
  }
});
