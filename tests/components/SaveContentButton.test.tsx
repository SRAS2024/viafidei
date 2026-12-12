/**
 * @vitest-environment jsdom
 */
/**
 * Favouriting a PARISH, end to end from the button.
 *
 * A parish must be favouritable exactly like a prayer or a saint, and a
 * signed-out visitor who taps Favorite must get the sign-in / create-account
 * popup — not a silent no-op, and not a raw 401 string beside the button.
 *
 * The long-slug case is the one that was actually broken: the worker slugifies
 * parish names up to 80 characters, so the request body carries ids far longer
 * than any prayer or saint slug.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const nav = vi.hoisted(() => ({
  path: "/parishes/cathedral-basilica-of-the-immaculate-conception",
}));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path }));

const server = vi.hoisted(() => ({
  user: null as { id: string } | null,
  saved: false,
}));
vi.mock("@/lib/auth", () => ({ requireUser: async () => server.user }));
vi.mock("@/lib/data/saved", () => ({ isSaved: async () => server.saved }));

const reader = vi.hoisted(() => ({ locale: "en" as Locale }));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: createTranslator(reader.locale) }) };
});

import { noteSaved } from "@/components/profile/saved-here";
import { SaveButton } from "@/components/profile/SaveButton";
import { SAVEABLE_CONTENT, SaveContentButton } from "@/components/profile/SaveContentButton";
import type { Locale } from "@/lib/i18n/locales";

/** A real 80-character parish slug shape — the worker's slugify cap. */
const LONG_PARISH_SLUG =
  "katedra-polowa-wojska-polskiego-najswietszej-maryi-panny-krolowej-polski-warszaw";

let assign: ReturnType<typeof vi.fn>;
let realLocation: Location;

beforeEach(() => {
  server.user = null;
  server.saved = false;
  reader.locale = "en";
  nav.path = "/parishes/cathedral-basilica-of-the-immaculate-conception";
  assign = vi.fn();
  // jsdom's own location.assign is "not implemented" and throws; the popup
  // deliberately uses a hard navigation, so it has to be stubbed to be observed.
  realLocation = window.location;
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: { ...realLocation, assign },
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: realLocation,
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SaveContentButton maps PARISH like every other saveable type", () => {
  it("points PARISH at the /api/saved/parishes route and the parish saved kind", () => {
    expect(SAVEABLE_CONTENT.PARISH).toEqual({ kind: "parishes", savedKind: "parish" });
    // Every saveable type is wired the same way; parishes are not a special case.
    expect(Object.keys(SAVEABLE_CONTENT).sort()).toEqual([
      "APPARITION",
      "CHURCH_DOCUMENT",
      "DEVOTION",
      "DOCTOR",
      "GUIDE",
      "LITURGICAL",
      "MARIAN_TITLE",
      "NOVENA",
      "PARISH",
      "POPE",
      "PRAYER",
      "RITE",
      "SACRAMENT",
      "SAINT",
      "SPIRITUAL_PRACTICE",
    ]);
  });

  it("renders the Favorite control for a signed-out visitor (not nothing)", async () => {
    render(await SaveContentButton({ contentType: "PARISH", slug: LONG_PARISH_SLUG }));
    const button = screen.getByRole("button", { name: "Favorite" });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("shows an already-favorited parish as Favorited for a signed-in user", async () => {
    server.user = { id: "user-1" };
    server.saved = true;
    render(await SaveContentButton({ contentType: "PARISH", slug: LONG_PARISH_SLUG }));
    expect(screen.getByRole("button", { name: "Favorited" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("a signed-out tap on a parish Favorite", () => {
  it("opens the login-required popup instead of calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SaveButton
        kind="parishes"
        entityId={LONG_PARISH_SLUG}
        initiallySaved={false}
        isAuthed={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("You must have an account for this action.");
    expect(screen.getByRole("button", { name: "Log In" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Account" })).toBeInTheDocument();
    // No request, so no 401 and no error text beside the button.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/unauthorized/i)).not.toBeInTheDocument();
  });

  it("sends the visitor back to the parish page after logging in", async () => {
    render(
      <SaveButton
        kind="parishes"
        entityId={LONG_PARISH_SLUG}
        initiallySaved={false}
        isAuthed={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
    fireEvent.click(await screen.findByRole("button", { name: "Log In" }));

    expect(assign).toHaveBeenCalledWith(
      "/login?next=%2Fparishes%2Fcathedral-basilica-of-the-immaculate-conception",
    );
  });

  it("offers account creation with the same return path", async () => {
    render(
      <SaveButton
        kind="parishes"
        entityId={LONG_PARISH_SLUG}
        initiallySaved={false}
        isAuthed={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create Account" }));

    expect(assign).toHaveBeenCalledWith(
      "/register?next=%2Fparishes%2Fcathedral-basilica-of-the-immaculate-conception",
    );
  });
});

describe("a signed-in tap on a parish Favorite", () => {
  it("POSTs the full slug to /api/saved/parishes and flips to Favorited", async () => {
    const fetchMock = vi.fn(
      async () => ({ ok: true, text: async () => "" }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<SaveButton kind="parishes" entityId={LONG_PARISH_SLUG} initiallySaved={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/saved/parishes");
    expect(init.method).toBe("POST");
    // The 80-char slug must survive untruncated — the API validates its length.
    expect(JSON.parse(String(init.body))).toEqual({ id: LONG_PARISH_SLUG });
    expect(LONG_PARISH_SLUG.length).toBe(80);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Favorited" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
  });

  it("unfavourites via DELETE after the dialog, and returns the control to Favorite", async () => {
    const fetchMock = vi.fn(
      async () => ({ ok: true, text: async () => "" }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<SaveButton kind="parishes" entityId={LONG_PARISH_SLUG} initiallySaved={true} />);
    fireEvent.click(screen.getByRole("button", { name: "Favorited" }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/saved/parishes?id=${encodeURIComponent(LONG_PARISH_SLUG)}`);
    expect(init.method).toBe("DELETE");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Favorite" })).toHaveAttribute(
        "aria-pressed",
        "false",
      ),
    );
  });

  it("keeps the parish favorited when the removal is cancelled", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<SaveButton kind="parishes" entityId={LONG_PARISH_SLUG} initiallySaved={true} />);
    fireEvent.click(screen.getByRole("button", { name: "Favorited" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Favorited" })).toBeInTheDocument();
  });

  it("explains a failed save in words, not the server's raw reply", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, text: async () => '{"error":"x"}' }) as unknown as Response),
    );
    render(<SaveButton kind="parishes" entityId={LONG_PARISH_SLUG} initiallySaved={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save. Please try again.");
  });
  it("opens the acceptance screen, then this page, when the Agreement is not accepted yet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: false, error: "agreement_required" }, { status: 403 })),
    );
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, pathname: "/parishes/x", search: "?a=1", hash: "", assign },
    });
    try {
      render(<SaveButton kind="parishes" entityId={LONG_PARISH_SLUG} initiallySaved={false} />);
      fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith(
          `/agreement/accept?next=${encodeURIComponent("/parishes/x?a=1")}`,
        ),
      );
      // Nothing was saved, so nothing claims it was.
      expect(screen.getByRole("button", { name: "Favorite" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });
});

describe("the Favorite control after Back, which brings a page as it was last read", () => {
  const button = (name: string) => screen.getByRole("button", { name });
  /** What the server says now; kept, it is what Back brings again. */
  const read = async (slug: string, saved: boolean) => {
    server.user = { id: "user-1" };
    server.saved = saved;
    return SaveContentButton({ contentType: "PARISH", slug });
  };
  const show = (page: Awaited<ReturnType<typeof read>>) => {
    cleanup();
    render(page);
  };
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true })),
    );
  });

  it("says what was pressed since, and not what the page was read with", async () => {
    const page = await read("st-mary", false);
    show(page);
    fireEvent.click(button("Favorite"));
    await waitFor(() => expect(button("Favorited")).toHaveAttribute("aria-pressed", "true"));
    show(page);
    expect(button("Favorited")).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(button("Favorited"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(button("Favorite")).toHaveAttribute("aria-pressed", "false"));
    show(page);
    expect(button("Favorite")).toHaveAttribute("aria-pressed", "false");
  });

  it("leaves the last word to a page that was read after the press", async () => {
    show(await read("st-john", false));
    fireEvent.click(button("Favorite"));
    await waitFor(() => expect(button("Favorited")).toBeInTheDocument());
    // Removed on another device, and the page then opened anew.
    show(await read("st-john", false));
    expect(button("Favorite")).toHaveAttribute("aria-pressed", "false");
  });

  it("knows what was removed in Profile > Favorites", async () => {
    const page = await read("st-luke", true);
    const other = await read("st-mark", true);
    show(page);
    show(other);
    noteSaved("parishes", "st-luke", false);
    show(page);
    expect(button("Favorite")).toHaveAttribute("aria-pressed", "false");
    show(other);
    expect(button("Favorited")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("the Favorite control and its popup, in the reader's language", () => {
  it.each([
    ["de", "Favorit", "Für diese Aktion brauchen Sie ein Konto.", "Anmelden", "Konto erstellen"],
    ["pl", "Do ulubionych", "Do tej czynności potrzebujesz konta.", "Zaloguj się", "Utwórz konto"],
    ["tl", "Paborito", "Kailangan mo ng account para rito.", "Mag-log in", "Gumawa ng account"],
  ] as const)(
    "speaks %s, with no English left",
    async (locale, favorite, needed, logIn, create) => {
      reader.locale = locale;
      render(await SaveContentButton({ contentType: "PARISH", slug: LONG_PARISH_SLUG }));
      fireEvent.click(screen.getByRole("button", { name: favorite }));
      const dialog = await screen.findByRole("dialog", { name: needed });
      expect(within(dialog).getByRole("button", { name: logIn })).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: create })).toBeInTheDocument();
      // Filipino says "Mag-log in"; a bare "Log in" would be the English button.
      expect(dialog).not.toHaveTextContent(/(?<!Mag-)log in|create account|account is required/i);
      expect(
        within(dialog).getByRole("button", { name: /schließen|zamknij|isara/i }),
      ).toBeVisible();
    },
  );

  it("is what it always said in English", async () => {
    render(await SaveContentButton({ contentType: "PARISH", slug: LONG_PARISH_SLUG }));
    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
    const dialog = await screen.findByRole("dialog", {
      name: "You must have an account for this action.",
    });
    expect(within(dialog).getByRole("button", { name: /^log in$/i })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^create account$/i })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});
