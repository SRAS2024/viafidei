/**
 * @vitest-environment jsdom
 */
/**
 * The add control in place of Save on the seven sacraments' pages (SacramentAddButton): a
 * drawn plus and the sacrament's name, a check mark once added, a question before removing,
 * Holy Orders by the order received, and a sign-in popup for a reader who is not signed in.
 * Its name is the words it draws (a voice command finds it by them); what it does is its
 * description; what was done is said. The website's milestones API is a fake in memory.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/sacraments/baptism" }));

const server = vi.hoisted(() => ({
  user: null as { id: string } | null,
  milestones: [] as { id: string; tier: string; slug: string; title: string }[],
  /** The status the next POST answers with, when not the usual. */
  postAnswer: null as number | null,
  agreementNeeded: false,
}));
vi.mock("@/lib/auth", () => ({ requireUser: async () => server.user }));
vi.mock("@/lib/data/milestones", () => ({
  listMilestones: async () => server.milestones,
}));
vi.mock("@/lib/observability/page-errors", () => ({ logPageError: vi.fn() }));

const reader = vi.hoisted(() => ({ locale: "en" as Locale }));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({ t: createTranslator(reader.locale), locale: reader.locale }),
  };
});

import { SacramentAddButton } from "@/components/profile/SacramentAddButton";
import { fill } from "@/lib/i18n/fill";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import type { SacramentKey } from "@/lib/sacraments/received";

type Call = { method: string; url: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let next = 0;

/** The website's milestones API, as /api/milestones answers, over `server.milestones`. */
function fakeApi() {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(init.body as string) : null;
      calls.push({ method, url, body });
      if (method === "GET") return Response.json({ ok: true, milestones: server.milestones });
      if (method === "POST") {
        if (server.agreementNeeded) {
          return Response.json(
            { ok: false, error: "agreement_required", acceptUrl: "/agreement/accept" },
            { status: 403 },
          );
        }
        if (server.postAnswer) return Response.json({ ok: false }, { status: server.postAnswer });
        if (server.milestones.some((m) => m.slug === body.slug)) {
          return Response.json({ ok: false, error: "conflict" }, { status: 409 });
        }
        const milestone = { id: `new-${++next}`, ...body };
        server.milestones.push(milestone);
        return Response.json({ ok: true, milestone });
      }
      const id = decodeURIComponent(url.split("/").pop()!);
      const before = server.milestones.length;
      server.milestones = server.milestones.filter((m) => m.id !== id);
      return before === server.milestones.length
        ? Response.json({ ok: false }, { status: 404 })
        : Response.json({ ok: true, deleted: true });
    }),
  );
}

const held = (slug: string, title: string) => ({
  id: `id-${slug}`,
  tier: "SACRAMENT",
  slug,
  title,
});

async function show(sacrament: SacramentKey) {
  return render(await SacramentAddButton({ sacrament }));
}

const said = () => screen.getByRole("status").textContent;
const writes = () => calls.filter((c) => c.method !== "GET");

beforeEach(() => {
  server.user = { id: "emma" };
  server.milestones = [];
  server.postAnswer = null;
  server.agreementNeeded = false;
  reader.locale = "en";
  fakeApi();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a sacrament's add control", () => {
  it("is named by the words it draws, with its plus, and says what a press does", async () => {
    const { container } = await show("baptism");
    const button = screen.getByRole("button", { name: "Baptism" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toHaveAccessibleDescription(
      "Adds it to your sacraments. They show under your name in your profile.",
    );
    // A plus drawn as two lines, not the "+" sign, which a screen reader would read out.
    expect(button.textContent).toBe("Baptism");
    expect(button.querySelectorAll("svg path")).toHaveLength(2);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("adds the sacrament with one press, turns to a check mark, and says so", async () => {
    await show("baptism");
    await userEvent.click(screen.getByRole("button", { name: "Baptism" }));
    const button = screen.getByRole("button", { name: "Baptism" });
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(writes()).toEqual([
      {
        method: "POST",
        url: "/api/milestones",
        body: { tier: "SACRAMENT", slug: "baptism", title: "Baptism" },
      },
    ]);
    expect(said()).toBe("Baptism is now in your sacraments.");
    expect(button).toHaveAccessibleDescription("In your sacraments. Asks before removing it.");
    expect(button.querySelectorAll("svg path")).toHaveLength(1);
    expect(button).toHaveFocus();
  });

  it("asks before removing it; Cancel keeps it, Remove takes it away", async () => {
    server.milestones = [held("first-communion", "First Holy Communion")];
    await show("eucharist");
    const button = screen.getByRole("button", { name: "First Holy Communion" });
    expect(button).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(button);
    let dialog = screen.getByRole("dialog", {
      name: "Remove First Holy Communion from your sacraments?",
    });
    // A destructive question opens on Cancel.
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(writes()).toEqual([]);
    expect(button).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(button);
    dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
    expect(writes()).toEqual([
      { method: "DELETE", url: "/api/milestones/id-first-communion", body: null },
    ]);
    expect(said()).toBe("First Holy Communion is no longer in your sacraments.");
    expect(button).toHaveFocus();
  });

  it("draws the words the owner chose for the Anointing and First Confession", async () => {
    await show("anointing");
    const anointing = screen.getByRole("button", { name: "Received Anointing of the Sick" });
    await userEvent.click(anointing);
    await waitFor(() => expect(anointing).toHaveAttribute("aria-pressed", "true"));
    expect(writes()[0]!.body).toEqual({
      tier: "SACRAMENT",
      slug: "anointing",
      title: "Anointing of the Sick",
    });
    expect(said()).toBe("Anointing of the Sick is now in your sacraments.");
    cleanup();
    await show("reconciliation");
    expect(screen.getByRole("button", { name: "First Confession" })).toBeInTheDocument();
  });

  it("finds one recorded meanwhile elsewhere, and shows it added", async () => {
    await show("confirmation");
    // Added in the app since this page was read.
    server.milestones = [held("confirmation", "Confirmation")];
    const button = screen.getByRole("button", { name: "Confirmation" });
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(button);
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
    expect(server.milestones).toEqual([]);
  });

  it("says why when it could not add it, and stays as it was", async () => {
    server.agreementNeeded = true;
    await show("matrimony");
    const button = screen.getByRole("button", { name: "Matrimony" });
    await userEvent.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Terms & Conditions were updated, so nothing was changed/);
    expect(within(alert).getByRole("link")).toHaveAttribute(
      "href",
      expect.stringContaining("next=%2Fsacraments%2Fmatrimony"),
    );
    expect(button).toHaveAttribute("aria-pressed", "false");

    server.agreementNeeded = false;
    server.postAnswer = 500;
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save that milestone. Please try again.",
    );
    expect(said()).toBe("");
  });

  it("asks a reader who is not signed in to log in, and changes nothing", async () => {
    server.user = null;
    const { baseElement } = await show("baptism");
    await userEvent.click(screen.getByRole("button", { name: "Baptism" }));
    const dialog = screen.getByRole("dialog", {
      name: "Log in to keep your sacraments in your account. They show under your name in your profile.",
    });
    expect(within(dialog).getByRole("button", { name: /^log in$/i })).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: /^create account$/i })).toBeVisible();
    expect(calls).toEqual([]);
    expect((await axe(baseElement)).violations).toEqual([]);
  });
});

describe("Holy Orders", () => {
  const orders = () => screen.getByRole("dialog", { name: "Holy Orders" });

  it("opens the choice of the three orders, and records the one chosen", async () => {
    const { baseElement } = await show("holyOrders");
    const button = screen.getByRole("button", { name: "Holy Orders" });
    expect(button).not.toHaveAttribute("aria-pressed");
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveAccessibleDescription(
      "Opens the three orders: deacon, priest and bishop.",
    );

    await userEvent.click(button);
    const dialog = orders();
    const group = within(dialog).getByRole("group", { name: "Which order did you receive?" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("value"))).toEqual(["deacon", "priest", "bishop"]);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(radios[0]).toHaveFocus();
    const save = within(dialog).getByRole("button", { name: "Save" });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(within(dialog).queryByRole("button", { name: "Remove Holy Orders" })).toBeNull();
    expect((await axe(baseElement)).violations).toEqual([]);

    // Choosing moves the choice only; Save records it.
    await userEvent.click(within(group).getByRole("radio", { name: "Priest" }));
    expect(writes()).toEqual([]);
    await userEvent.click(save);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Change Ordination: Priest" })).toBeVisible(),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(writes()).toEqual([
      {
        method: "POST",
        url: "/api/milestones",
        body: { tier: "SACRAMENT", slug: "holy-orders-priest", title: "Holy Orders (Priest)" },
      },
    ]);
    const changed = screen.getByRole("button", { name: "Change Ordination: Priest" });
    expect(changed.textContent).toBe("Change Ordination");
    expect(changed).toHaveFocus();
    expect(said()).toBe("Holy Orders: Priest is now in your sacraments.");
  });

  it("changes the order: the new one first, then the others go, and says so", async () => {
    server.milestones = [
      held("holy-orders-deacon", "Holy Orders (Deacon)"),
      held("holy-orders-priest", "Holy Orders (Priest)"),
    ];
    await show("holyOrders");
    // The highest of the two.
    await userEvent.click(screen.getByRole("button", { name: "Change Ordination: Priest" }));
    expect(within(orders()).getByRole("radio", { name: "Priest" })).toBeChecked();
    expect(within(orders()).getByRole("radio", { name: "Priest" })).toHaveFocus();
    await userEvent.click(within(orders()).getByRole("radio", { name: "Bishop" }));
    await userEvent.click(within(orders()).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Change Ordination: Bishop" })).toBeVisible(),
    );
    expect(writes().map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST /api/milestones",
      "DELETE /api/milestones/id-holy-orders-deacon",
      "DELETE /api/milestones/id-holy-orders-priest",
    ]);
    expect(server.milestones.map((m) => m.slug)).toEqual(["holy-orders-bishop"]);
    expect(said()).toBe("Ordination changed: Bishop.");
  });

  it("names the Holy Orders of before, with no order chosen", async () => {
    server.milestones = [held("holy-orders", "Holy Orders")];
    await show("holyOrders");
    await userEvent.click(screen.getByRole("button", { name: "Change Ordination: Holy Orders" }));
    const radios = within(orders()).getAllByRole("radio");
    expect(radios.some((r) => (r as HTMLInputElement).checked)).toBe(false);
  });

  it("removes Holy Orders, every order of it, after asking", async () => {
    server.milestones = [held("holy-orders-priest", "Holy Orders (Priest)")];
    await show("holyOrders");
    const button = screen.getByRole("button", { name: "Change Ordination: Priest" });
    await userEvent.click(button);
    await userEvent.click(within(orders()).getByRole("button", { name: "Remove Holy Orders" }));
    const question = screen.getByRole("dialog", {
      name: "Remove Holy Orders: Priest from your sacraments?",
    });
    // The question opens on Cancel; Cancel goes back to the control, keeping it.
    expect(within(question).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(button).toHaveFocus();
    expect(writes()).toEqual([]);

    await userEvent.click(button);
    await userEvent.click(within(orders()).getByRole("button", { name: "Remove Holy Orders" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Holy Orders" })).toBeVisible());
    expect(server.milestones).toEqual([]);
    expect(said()).toBe("Holy Orders: Priest is no longer in your sacraments.");
    expect(screen.getByRole("button", { name: "Holy Orders" })).toHaveFocus();
  });

  it("keeps both orders, and says why, when the one before cannot be removed", async () => {
    server.milestones = [held("holy-orders-deacon", "Holy Orders (Deacon)")];
    await show("holyOrders");
    const fetcher = vi.mocked(fetch);
    const answer = fetcher.getMockImplementation()!;
    fetcher.mockImplementation(async (url, init) =>
      init?.method === "DELETE"
        ? Response.json({ ok: false }, { status: 500 })
        : answer(url as string, init),
    );
    await userEvent.click(screen.getByRole("button", { name: "Change Ordination: Deacon" }));
    await userEvent.click(within(orders()).getByRole("radio", { name: "Priest" }));
    await userEvent.click(within(orders()).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not remove that milestone. Please try again.",
    );
    // The new order is recorded, and is the one shown: the highest of the two.
    expect(screen.getByRole("button", { name: "Change Ordination: Priest" })).toBeVisible();
    expect(server.milestones.map((m) => m.slug)).toEqual([
      "holy-orders-deacon",
      "holy-orders-priest",
    ]);
    expect(said()).toBe("");
  });

  it("closes with Escape, saving nothing, and gives focus back", async () => {
    await show("holyOrders");
    const button = screen.getByRole("button", { name: "Holy Orders" });
    await userEvent.click(button);
    await userEvent.click(within(orders()).getByRole("radio", { name: "Deacon" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button).toHaveFocus();
    expect(writes()).toEqual([]);
    // Opened again, it starts from what is recorded, not from the choice left unsaved.
    await userEvent.click(button);
    expect(within(orders()).getByRole("radio", { name: "Deacon" })).not.toBeChecked();
  });
});

describe("its look", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const rule = (selector: string) => {
    const at = css.indexOf(`\n  ${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  };

  it("keeps its mark before the first word, and long words on the screen", async () => {
    await show("anointing");
    const words = screen
      .getByRole("button", { name: "Received Anointing of the Sick" })
      .querySelector(".vf-sacrament-add-words")!;
    // The mark and the words are one run of text, so they wrap together.
    expect(words.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(words.textContent).toBe("Received Anointing of the Sick");
    expect(rule(".vf-sacrament-add-words > .vf-btn-glyph")).toMatch(/display: inline-block;/);
    expect(rule(".vf-sacrament-add")).toMatch(/min-width: 0;/);
    expect(rule(".vf-sacrament-add-words")).toMatch(/overflow-wrap: break-word;/);
  });

  it("draws Remove Holy Orders in the site's red for words, on the paper and the charcoal", () => {
    expect(css).toMatch(
      /\n {2}\.vf-orders-remove,\n {2}html\[data-theme="dark"\] \.vf-orders-remove \{\n {4}color: var\(--error-ink\);/,
    );
  });
});

describe("in the reader's language", () => {
  it.each([
    ["de", "Taufe", "Taufe ist jetzt unter Ihren Sakramenten."],
    ["pl", "Chrzest", "Dodano do Twoich sakramentów: Chrzest."],
    ["ko", "세례성사", "내 성사에 “세례성사” 항목을 추가했습니다."],
  ] as const)("%s: draws, describes and says it there", async (locale, name, added) => {
    reader.locale = locale;
    await show("baptism");
    const button = screen.getByRole("button", { name });
    await userEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    await act(async () => {});
    expect(said()).toBe(added);
  });

  it.each(SUPPORTED_LOCALES)(
    "%s: Change Ordination's name begins with the words it draws (Voice Control)",
    (locale) => {
      const t = createTranslator(locale);
      for (const degree of ["deacon", "priest", "bishop"] as const) {
        const named = fill(t("sacraments.orders.changeNamed"), {
          degree: t(`label.role.${degree}`),
        });
        expect(named.startsWith(t("sacraments.orders.change")), named).toBe(true);
        expect(named).toContain(t(`label.role.${degree}`));
      }
    },
  );

  it.each([
    ["es", "Orden sagrado", "Orden sagrado: Sacerdote"],
    ["pl", "Sakrament święceń", "Sakrament święceń: Kapłan"],
  ] as const)(
    "%s: calls Holy Orders by the word its three orders begin with, on the control and its dialog",
    async (locale, name, priest) => {
      reader.locale = locale;
      await show("holyOrders");
      // Its name is the words it draws.
      const button = screen.getByRole("button", { name });
      expect(button).toHaveTextContent(name);
      await userEvent.click(button);
      expect(screen.getByRole("dialog", { name })).toBeVisible();
      // The order chosen is said under the same word.
      const t = createTranslator(locale);
      expect(t("profile.milestones.preset.holy-orders-priest")).toBe(priest);
      expect(priest.startsWith(name)).toBe(true);
    },
  );

  it("zh: names Holy Orders' orders in Chinese", async () => {
    reader.locale = "zh";
    server.milestones = [held("holy-orders-bishop", "Holy Orders (Bishop)")];
    await show("holyOrders");
    expect(screen.getByRole("button", { name: "更改圣秩：主教" })).toHaveTextContent("更改圣秩");
  });
});
