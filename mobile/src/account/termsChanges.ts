import type { AgreementDoc } from "@/api/account";
import { formatDate } from "@/screens/time";

/** One version of the Terms & Conditions: the day it took effect, and what it changed. */
export type TermsChange = { version: string; effectiveDate: string; summary: string };

type Doc = Pick<
  AgreementDoc,
  "version" | "effectiveDate" | "material" | "changeSummary" | "changes"
>;

/** The versions this answer tells of, newest first, with nothing that is not one. */
function versionsIn(doc: Doc): (TermsChange & { material: boolean })[] {
  // A server from before the list tells only of the version in force.
  const told = Array.isArray(doc.changes) ? doc.changes : [doc];
  return told
    .flatMap((one) =>
      typeof one?.version === "string" && one.version <= doc.version
        ? {
            version: one.version,
            effectiveDate:
              typeof one.effectiveDate === "string" ? one.effectiveDate.slice(0, 10) : one.version,
            summary: typeof one.changeSummary === "string" ? one.changeSummary.trim() : "",
            material: one.material === true,
          }
        : [],
    )
    .sort((a, b) => b.version.localeCompare(a.version));
}

/**
 * Pure and tested: what changed in the Terms & Conditions since the version `agreed` that the
 * member last agreed to, newest first; nothing when that is the one in force. Where that is not
 * known (null: they never did, or not while this device could hear of it), it is what came with
 * the last version that asked everybody again, and since. A version without a line of its own is
 * left out.
 */
export function changesSince(doc: Doc, agreed: string | null): TermsChange[] {
  const versions = versionsIn(doc);
  const asking = versions.findIndex((v) => v.material);
  const since = agreed === null ? versions.slice(0, asking + 1) : newerThan(versions, agreed);
  return since.flatMap(({ version, effectiveDate, summary }) =>
    summary ? { version, effectiveDate, summary } : [],
  );
}

const newerThan = <V extends { version: string }>(versions: V[], agreed: string): V[] =>
  versions.filter((v) => v.version > agreed);

/** Pure and tested: the day of one of several changes, as the page and the notice write it. */
export function changeDay({ effectiveDate }: TermsChange, locale: string): string {
  return formatDate(effectiveDate, locale, { month: "long", day: "numeric", year: "numeric" });
}

/** Pure and tested: the changes as the update notice says them, or null when there are none. */
export function changesText(changes: readonly TermsChange[], locale: string): string | null {
  const [only, ...more] = changes;
  if (!only) return null;
  if (!more.length) return only.summary;
  return changes.map((c) => `${changeDay(c, locale)}\n${c.summary}`).join("\n\n");
}
