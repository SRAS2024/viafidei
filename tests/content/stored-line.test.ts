/**
 * The one line kept with an entry, as a page shows it: a colon where the stored line has a
 * dash, in the search rows and in the preview of a shared link. What is stored, and what the
 * apps are answered, keeps its dash.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import { ALL_CURATED_ENTRIES } from "@/lib/checklist";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";
import { shownLine } from "@/lib/content-shared/stored-line";
import { buildPublishedMetadata, type PublishedItem } from "@/lib/data/published";

describe("the line kept with an entry, on a page", () => {
  it("has a colon for the dash, and a range of years as it stands", () => {
    expect(shownLine("Priest · Doctor of the Church — Angelic Doctor · Feast January 28")).toBe(
      "Priest · Doctor of the Church: Angelic Doctor · Feast January 28",
    );
    expect(shownLine("264th Pope · 1978–2005")).toBe("264th Pope · 1978–2005");
    expect(shownLine("")).toBe("");
  });

  it("has the colon of the language it is in", () => {
    expect(shownLine("Docteur de l’Église — Docteur angélique", "fr")).toBe(
      "Docteur de l’Église\u00a0: Docteur angélique",
    );
    expect(shownLine("教会圣师 — 天使博士", "zh")).toBe("教会圣师：天使博士");
    expect(shownLine("Doktor Kościoła — Doktor Anielski", "pl")).toBe(
      "Doktor Kościoła: Doktor Anielski",
    );
  });

  it("has no long dash for any entry of the library", () => {
    const stored = ALL_CURATED_ENTRIES.map((entry) =>
      generateContentSubtitle({
        contentType: entry.contentType,
        contentSubtype: null,
        fields: entry.payload as Record<string, unknown>,
      }),
    );
    expect(stored.filter((line) => line.includes("—")).length).toBeGreaterThan(30);
    expect(stored.map((line) => shownLine(line)).filter((line) => line.includes("—"))).toEqual([]);
  });

  it("is the preview of a shared link where the entry has no summary", () => {
    const doctor = {
      id: "doctor-thomas-aquinas",
      contentType: "DOCTOR",
      slug: "doctor-thomas-aquinas",
      title: "Saint Thomas Aquinas",
      subtitle: "Priest · Doctor of the Church — Angelic Doctor · Feast January 28",
      payload: {},
    } as unknown as PublishedItem;
    const said = "Priest · Doctor of the Church: Angelic Doctor · Feast January 28";
    const metadata = buildPublishedMetadata(doctor);
    expect(metadata.description).toBe(said);
    expect(metadata.openGraph?.description).toBe(said);
    expect(metadata.twitter?.description).toBe(said);
  });
});
