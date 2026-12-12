/**
 * What an app can tell its member about an update of the Terms & Conditions (docs/api-v1.md
 * §7.5; Agreement section 23: a summary of what changed, at every update). The answer used
 * to hold the newest version's summary alone: when a small version followed a material one,
 * a member who had yet to agree to the material one was asked to agree and told nothing.
 * The versions are simulated, so this holds whatever version is published.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AgreementDay } from "../helpers/agreement-versions";

const day = vi.hoisted(() => ({ versions: [], acceptances: [], broken: [] }) as AgreementDay);
vi.mock("@/lib/legal/agreement", async (importOriginal) =>
  (await import("../helpers/agreement-versions")).simulatedAgreement(
    await importOriginal<typeof import("@/lib/legal/agreement")>(),
    day,
  ),
);
vi.mock("@/lib/db/client", async () => ({
  prisma: (await import("../helpers/agreement-versions")).agreementDb(day),
}));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 599, resetAt: Date.now() + 60_000 }),
}));
vi.mock("@/lib/auth/app-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/app-session")>()),
  authenticateAccessToken: async () => ({
    user: {
      id: "emma",
      email: "emma@example.com",
      emailVerifiedAt: null,
      firstName: "Emma",
      lastName: "Dawson",
      language: "en",
      createdAt: new Date("2026-12-05"),
    },
    session: { id: "s1", platform: "ios", userId: "emma" },
  }),
}));
vi.mock("@/lib/observability", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { GET as agreementGet } from "@/app/api/v1/agreement/route";
import { agreementForMe } from "@/lib/api-v1/agreement";
import { authenticateAccessToken } from "@/lib/auth/app-session";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const LABELS_SUMMARY = "Sections 16 and 38 use the exact labels on the way to delete an account.";
const FIRST = { version: "2026-12-04", material: true, summary: null };
const LABELS = { version: "2026-12-06", material: false, summary: LABELS_SUMMARY };
const ASKED = {
  version: "2026-12-12",
  material: true,
  summary: { en: "Now also the Privacy Policy.", es: "Ahora también la Política de privacidad." },
};
const SMALL = {
  version: "2027-02-01",
  material: false,
  summary: { en: "A new support address.", es: "Una nueva dirección de ayuda." },
};

const IOS = { "x-client": "viafidei-ios/20" };
const agreement = (query = "", headers: Record<string, string> = {}) =>
  agreementGet(new NextRequest(`http://localhost/api/v1/agreement${query}`, { headers }));
const standing = async () => {
  const { user, session } = (await authenticateAccessToken("vfa_test"))!;
  return agreementForMe(user, session);
};

beforeEach(() => {
  day.versions = [FIRST, LABELS, ASKED, SMALL];
  day.acceptances = [];
  day.broken = [];
});

describe("GET /api/v1/agreement: changes", () => {
  it("gives every version so far, newest first: its day, whether it asked everyone, its summary", async () => {
    const body = await (await agreement("?locale=en", IOS)).json();
    expect(body.changes).toEqual([
      {
        version: "2027-02-01",
        effectiveDate: "2027-02-01",
        material: false,
        changeSummary: "A new support address.",
      },
      {
        version: "2026-12-12",
        effectiveDate: "2026-12-12",
        material: true,
        changeSummary: "Now also the Privacy Policy.",
      },
      {
        version: "2026-12-06",
        effectiveDate: "2026-12-06",
        material: false,
        changeSummary: LABELS_SUMMARY,
      },
      {
        version: "2026-12-04",
        effectiveDate: "2026-12-04",
        material: true,
        changeSummary: null,
      },
    ]);
    // The first of them is the version in force, as the fields beside the list have it.
    expect(body.changes[0]).toEqual({
      version: body.version,
      effectiveDate: body.effectiveDate,
      material: body.material,
      changeSummary: body.changeSummary,
    });
  });

  it("says them in the language of the text, the oldest summary's translation included", async () => {
    const body = await (await agreement("?locale=es", IOS)).json();
    expect(body.locale).toBe("es");
    expect(body.changes.map((c: { changeSummary: string | null }) => c.changeSummary)).toEqual([
      "Una nueva dirección de ayuda.",
      "Ahora también la Política de privacidad.",
      DICTIONARIES.es["terms.changed.2026-12-06"],
      null,
    ]);
    for (const locale of SUPPORTED_LOCALES) {
      if (locale === "en") continue;
      const told = await (await agreement(`?locale=${locale}&body=none`, IOS)).json();
      expect(told.changes[2].changeSummary, locale).toBe(
        DICTIONARIES[locale]["terms.changed.2026-12-06"],
      );
      expect(told.changes[2].changeSummary, locale).not.toBe(LABELS_SUMMARY);
    }
  });

  it("is the same for the website and any other caller", async () => {
    const app = await (await agreement("", IOS)).json();
    const web = await (await agreement()).json();
    expect(web.changes).toEqual(app.changes);
  });

  it("gives the version in force alone while the earlier ones cannot be read, and lets no cache keep that", async () => {
    day.broken = ["versions"];
    const cut = await agreement("", IOS);
    expect(cut.status).toBe(200);
    expect((await cut.json()).changes.map((c: { version: string }) => c.version)).toEqual([
      "2027-02-01",
    ]);
    expect(cut.headers.get("cache-control")).toBe("private, no-store");
    expect(cut.headers.get("vary")).toContain("X-Client");

    day.broken = [];
    expect((await agreement("", IOS)).headers.get("cache-control")).toContain("public");
  });
});

describe("/me: the last version a member agreed to", () => {
  /** What an app tells: the versions after the last one agreed to. */
  const toTell = async () => {
    const { lastAccepted } = await standing();
    const { changes } = await (await agreement("?locale=en", IOS)).json();
    return changes
      .filter((c: { version: string }) => !lastAccepted || c.version > lastAccepted.version)
      .map((c: { changeSummary: string | null }) => c.changeSummary);
  };

  it("is named also when a material version has ended it, so nothing that changed goes untold", async () => {
    day.acceptances = [
      { userId: "emma", version: "2026-12-04", platform: "web" },
      { userId: "emma", version: "2026-12-06", platform: "android" },
    ];
    const agreed = await standing();
    expect(agreed).toMatchObject({ required: true, accepted: null });
    expect(agreed.lastAccepted).toEqual({
      version: "2026-12-06",
      at: expect.stringMatching(/^2027-01-02T/),
      platform: "android",
    });
    // The small version's own summary alone would not say what she is asked to agree to.
    expect(await toTell()).toEqual(["A new support address.", "Now also the Privacy Policy."]);
  });

  it("is the acceptance that still holds, where one does", async () => {
    day.acceptances = [{ userId: "emma", version: "2026-12-12", platform: "ios" }];
    const agreed = await standing();
    expect(agreed.required).toBe(false);
    expect(agreed.accepted).toMatchObject({ version: "2026-12-12", platform: "ios" });
    expect(agreed.lastAccepted).toEqual(agreed.accepted);
    expect(await toTell()).toEqual(["A new support address."]);
  });

  it("is null for one who never agreed to any", async () => {
    day.acceptances = [{ userId: "someone-else", version: "2026-12-12", platform: "ios" }];
    expect(await standing()).toMatchObject({ required: true, accepted: null, lastAccepted: null });
  });
});
