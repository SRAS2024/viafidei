/**
 * Matching an official parish record (diocese, eparchy, bishops' conference) to the
 * directory's own listing (owner item 10; plan lanes/parishes-plan.md §4).
 *
 * The official side is the truth for what it states; the directory's row is matched by
 * independent signals and confirmed only when they agree:
 *   - the same name (folded, stop words dropped: `normalizedParishName`) AND the same town;
 *   - plus, where our row has them, the same website host or the same phone number;
 *   - and no rival: exactly one of our rows fits, and it fits no other official record.
 * Anything less is "ambiguous" (reported, never written) or "unmatched".
 */
import { normalizedParishName } from "@/lib/admin-worker/parish-address";

export interface OfficialParishRecord {
  officialId: string;
  sourceUrl: string;
  name: string;
  street: string;
  city: string;
  stateCode: string;
  postalCode: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  diocese: string;
}

export interface DirectoryParishRow {
  id: string;
  slug: string;
  title: string;
  payload: Record<string, unknown>;
}

export type MatchVerdict =
  | { kind: "matched"; official: OfficialParishRecord; row: DirectoryParishRow; signals: string[] }
  | {
      kind: "ambiguous";
      official: OfficialParishRecord;
      candidates: DirectoryParishRow[];
      reason: string;
    }
  | { kind: "unmatched"; official: OfficialParishRecord };

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function fold(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "St." / "Saint" / "St" are one word; "Mission" and "Chapel" are not part of a name. */
export function matchName(name: string): string {
  const base = normalizedParishName(name.replace(/\b(?:mission|chapel|shrine)\b/gi, " "));
  return base
    .split(" ")
    .filter(Boolean)
    .filter((w) => !["mission", "chapel", "shrine", "basilica", "cathedral"].includes(w))
    .join(" ");
}

export function websiteHost(url: unknown): string | null {
  try {
    const host = new URL(text(url)).hostname.toLowerCase();
    return host.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function phoneDigits(phone: unknown): string | null {
  const digits = text(phone)
    .replace(/\D/g, "")
    .replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

const US_STATES: Record<string, string> = { FL: "florida", GA: "georgia" };

function sameTown(official: OfficialParishRecord, row: DirectoryParishRow): boolean {
  return fold(text(row.payload.city)) === fold(official.city);
}

function sameState(official: OfficialParishRecord, row: DirectoryParishRow): boolean {
  const state = fold(text(row.payload.state));
  return (
    !state ||
    state === official.stateCode.toLowerCase() ||
    state === (US_STATES[official.stateCode] ?? "")
  );
}

/** Each official record against the rows of its area. */
export function matchOfficialRecords(
  officials: readonly OfficialParishRecord[],
  rows: readonly DirectoryParishRow[],
): MatchVerdict[] {
  const byName = new Map<string, DirectoryParishRow[]>();
  for (const row of rows) {
    const key = matchName(row.title);
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), row]);
  }
  const first = officials.map((official): MatchVerdict => {
    const key = matchName(official.name);
    const host = websiteHost(official.website);
    const phone = phoneDigits(official.phone);
    const named = (byName.get(key) ?? []).filter((r) => sameState(official, r));
    const inTown = named.filter((r) => sameTown(official, r));
    // Our row's own website or phone naming the same parish is as good as the town.
    const byContact = rows.filter(
      (r) =>
        (host !== null && websiteHost(r.payload.website) === host) ||
        (phone !== null && phoneDigits(r.payload.phone) === phone),
    );
    const contactAndName = byContact.filter((r) => matchName(r.title) === key);
    const pool = inTown.length > 0 ? inTown : contactAndName;
    if (pool.length === 1) {
      const row = pool[0]!;
      const signals = ["name"];
      if (sameTown(official, row)) signals.push("town");
      if (host && websiteHost(row.payload.website) === host) signals.push("website");
      if (phone && phoneDigits(row.payload.phone) === phone) signals.push("phone");
      if (signals.length < 2) {
        return { kind: "ambiguous", official, candidates: pool, reason: "name only" };
      }
      return { kind: "matched", official, row, signals };
    }
    if (pool.length > 1) {
      return {
        kind: "ambiguous",
        official,
        candidates: pool,
        reason: "several rows with this name in town",
      };
    }
    if (named.length > 0) {
      return { kind: "ambiguous", official, candidates: named, reason: "same name, another town" };
    }
    return { kind: "unmatched", official };
  });
  // No row may be confirmed as two official parishes.
  const claims = new Map<string, number>();
  for (const v of first)
    if (v.kind === "matched") claims.set(v.row.id, (claims.get(v.row.id) ?? 0) + 1);
  return first.map((v) =>
    v.kind === "matched" && (claims.get(v.row.id) ?? 0) > 1
      ? {
          kind: "ambiguous",
          official: v.official,
          candidates: [v.row],
          reason: "row claimed twice",
        }
      : v,
  );
}
