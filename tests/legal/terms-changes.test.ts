/**
 * What a member is told about an update of the Terms & Conditions (src/lib/legal/changes.ts):
 * every version since the one they agreed to, newest first, in their own language. On the
 * acceptance page when one of them asks everyone again, in the notice on Profile when none
 * does. The versions are simulated, so this holds whatever version is published.
 */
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
const logError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({
  logger: { error: logError, info: vi.fn(), warn: vi.fn() },
}));

import { createTranslator } from "@/lib/i18n/translator";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { agreementStatusFor } from "@/lib/legal/acceptance";
import {
  agreementChanges,
  changesToAccept,
  changesToTell,
  termsChangesSince,
  termsNoticeAccount,
} from "@/lib/legal/changes";

const OLD_SUMMARY =
  "Sections 16 and 38 use the exact labels on the way to delete an account (in the apps: Profile, then Account management, then Delete account).";
const FIRST = { version: "2026-12-04", material: true, summary: null };
const LABELS = { version: "2026-12-06", material: false, summary: OLD_SUMMARY };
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
const LATER = { version: "2027-03-09", material: false, summary: "Corrections only." };

const agreed = (version: string, platform: "web" | "ios" | "android" = "web") => {
  day.acceptances = [{ userId: "emma", version, platform }];
};

beforeEach(() => {
  day.versions = [FIRST, LABELS, ASKED, SMALL];
  day.acceptances = [];
  day.broken = [];
  logError.mockClear();
});

describe("termsChangesSince", () => {
  it("lists every version after the one given, newest first, each with its day and summary", async () => {
    expect(await termsChangesSince("2026-12-04", "en")).toEqual([
      {
        version: "2027-02-01",
        date: "February 1, 2027",
        summary: "A new support address.",
        lang: "en",
      },
      {
        version: "2026-12-12",
        date: "December 12, 2026",
        summary: "Now also the Privacy Policy.",
        lang: "en",
      },
      { version: "2026-12-06", date: "December 6, 2026", summary: OLD_SUMMARY, lang: "en" },
    ]);
  });

  it("gives each day and summary in the reader's language", async () => {
    const changes = await termsChangesSince("2026-12-06", "es");
    expect(changes.map((one) => [one.date, one.summary, one.lang])).toEqual([
      ["1 de febrero de 2027", "Una nueva dirección de ayuda.", "es"],
      ["12 de diciembre de 2026", "Ahora también la Política de privacidad.", "es"],
    ]);
  });

  // 2026-12-06 was stored with its English summary in every language's row.
  it("says what changed on 2026-12-06 in every language, though only the English was stored", async () => {
    const said = new Set<string>();
    for (const locale of SUPPORTED_LOCALES) {
      const changes = await termsChangesSince("2026-12-04", locale);
      const one = changes.find((change) => change.version === "2026-12-06")!;
      expect(one.lang, locale).toBe(locale);
      expect(one.summary, locale).toBe(
        locale === "en" ? OLD_SUMMARY : createTranslator(locale)("terms.changed.2026-12-06"),
      );
      said.add(one.summary!);
    }
    expect(said.size).toBe(SUPPORTED_LOCALES.length);
  });

  it("says it in every language when 2026-12-06 is the current version too", async () => {
    day.versions = [FIRST, LABELS];
    const [only, ...more] = await termsChangesSince("2026-12-04", "ko");
    expect(more).toEqual([]);
    expect(only).toMatchObject({ version: "2026-12-06", lang: "ko" });
    expect(only!.summary).toBe(createTranslator("ko")("terms.changed.2026-12-06"));
  });

  it("marks a summary that has no translation as English", async () => {
    day.versions = [FIRST, LATER];
    expect(await termsChangesSince("2026-12-04", "pl")).toEqual([
      { version: "2027-03-09", date: "9 marca 2027", summary: "Corrections only.", lang: "en" },
    ]);
    // The same for one between the two.
    day.versions = [FIRST, LATER, { ...SMALL, version: "2027-04-01" }];
    const [, between] = await termsChangesSince("2026-12-04", "es");
    expect(between).toMatchObject({ summary: "Corrections only.", lang: "en" });
  });

  it("is empty for the current version, and for one that was rolled back", async () => {
    expect(await termsChangesSince("2027-02-01", "en")).toEqual([]);
    expect(await termsChangesSince("2027-05-05", "en")).toEqual([]);
  });

  it("still gives the current version when the stored ones cannot be read, and logs it", async () => {
    day.broken = ["versions"];
    const changes = await termsChangesSince("2026-12-04", "es");
    expect(changes.map((one) => one.version)).toEqual(["2027-02-01"]);
    expect(logError).toHaveBeenCalledWith("legal.agreement.changes_unavailable", {
      message: "versions unreadable",
    });
  });
});

describe("agreementChanges, for the apps", () => {
  it("gives every version so far, each with whether it asked everyone again", async () => {
    const { changes, complete } = await agreementChanges("es");
    expect(complete).toBe(true);
    expect(changes).toEqual([
      {
        version: "2027-02-01",
        effectiveDate: "2027-02-01",
        material: false,
        changeSummary: SMALL.summary.es,
      },
      {
        version: "2026-12-12",
        effectiveDate: "2026-12-12",
        material: true,
        changeSummary: ASKED.summary.es,
      },
      {
        version: "2026-12-06",
        effectiveDate: "2026-12-06",
        material: false,
        changeSummary: createTranslator("es")("terms.changed.2026-12-06"),
      },
      { version: "2026-12-04", effectiveDate: "2026-12-04", material: true, changeSummary: null },
    ]);
  });

  it("says when the earlier versions could not be read", async () => {
    day.broken = ["versions"];
    const { changes, complete } = await agreementChanges("en");
    expect(complete).toBe(false);
    expect(changes.map((c) => c.version)).toEqual(["2027-02-01"]);
    expect(logError).toHaveBeenCalledWith("legal.agreement.changes_unavailable", {
      message: "versions unreadable",
    });
  });
});

describe("changesToAccept, for the acceptance page", () => {
  beforeEach(() => {
    day.versions = [FIRST, LABELS, ASKED];
  });

  it("tells a member what changed since the version they agreed to", async () => {
    agreed("2026-12-06");
    const one = await changesToAccept("emma", "es");
    expect(one.updated).toBe(true);
    expect(one.changes.map((c) => c.summary)).toEqual(["Ahora también la Política de privacidad."]);
    agreed("2026-12-04", "ios");
    const two = await changesToAccept("emma", "en");
    expect(two.changes.map((c) => c.version)).toEqual(["2026-12-12", "2026-12-06"]);
  });

  it("gives a member who never agreed the current summary alone, when the version asks everyone", async () => {
    const { updated, changes } = await changesToAccept("new", "en");
    expect(updated).toBe(true);
    expect(changes.map((c) => c.version)).toEqual(["2026-12-12"]);
  });

  // They are asked to agree to what it changed as much as to the small correction after it.
  it("goes on telling them of it when a small version has followed", async () => {
    day.versions = [FIRST, LABELS, ASKED, SMALL];
    const { updated, changes } = await changesToAccept("new", "es");
    expect(updated).toBe(true);
    expect(changes.map((c) => c.summary)).toEqual([SMALL.summary.es, ASKED.summary.es]);
  });

  it("only asks a member who never agreed when there is nothing to compare with", async () => {
    day.versions = [FIRST];
    expect(await changesToAccept("new", "en")).toEqual({ updated: false, changes: [] });
    day.versions = [FIRST, LABELS];
    expect(await changesToAccept("new", "en")).toEqual({ updated: false, changes: [] });
  });

  it("leaves out a version without a summary, and still says it was updated", async () => {
    day.versions = [FIRST, { version: "2027-01-05", material: true, summary: null }];
    agreed("2026-12-04");
    expect(await changesToAccept("emma", "en")).toEqual({ updated: true, changes: [] });
  });

  it("tells what the code itself knows when the database cannot be read", async () => {
    day.broken = ["versions", "acceptances"];
    agreed("2026-12-04");
    const { updated, changes } = await changesToAccept("emma", "en");
    expect(updated).toBe(true);
    expect(changes.map((c) => c.version)).toEqual(["2026-12-12"]);
    expect(logError).toHaveBeenCalled();
  });
});

describe("changesToTell, for the notice on Profile", () => {
  const tell = async (locale: "en" | "es" = "en") =>
    (await changesToTell(await agreementStatusFor("emma", "web"), locale)).map((c) => c.version);

  it("is the later versions, when none of them asks the member again", async () => {
    agreed("2026-12-12");
    expect(await tell()).toEqual(["2027-02-01"]);
    day.versions = [FIRST, LABELS, ASKED, SMALL, LATER];
    expect(await tell()).toEqual(["2027-03-09", "2027-02-01"]);
  });

  it("counts an acceptance made in an app", async () => {
    agreed("2026-12-12", "android");
    expect(await tell()).toEqual(["2027-02-01"]);
  });

  it("is nothing for a member who agreed to the current version", async () => {
    agreed("2027-02-01");
    expect(await tell()).toEqual([]);
  });

  it("is nothing for a member who must agree again: the acceptance page tells them", async () => {
    agreed("2026-12-06");
    expect((await agreementStatusFor("emma", "web")).required).toBe(true);
    expect(await tell()).toEqual([]);
    day.acceptances = [];
    expect(await tell()).toEqual([]);
  });

  it("is nothing when the member's standing cannot be read", async () => {
    expect(await changesToTell(null, "en")).toEqual([]);
    expect(await changesToTell(undefined, "en")).toEqual([]);
  });
});

describe("termsNoticeAccount", () => {
  it("is a short digest, the same each time and different for each member", () => {
    const one = termsNoticeAccount("clx0emma");
    expect(one).toMatch(/^[0-9a-f]{16}$/);
    expect(termsNoticeAccount("clx0emma")).toBe(one);
    expect(termsNoticeAccount("clx0marcus")).not.toBe(one);
    expect(one).not.toContain("emma");
  });
});
