import type { TermsChange } from "@/lib/legal/changes";

/**
 * What changed in the Terms & Conditions: one version's summary as a sentence, several as a
 * list, newest first, each under its day. `dated` gives a single one its day too. A summary
 * that exists only in English carries its language, so a screen reader reads it in English.
 */
export function TermsChanges({
  changes,
  locale,
  dated = false,
}: {
  changes: readonly TermsChange[];
  locale: string;
  dated?: boolean;
}) {
  const body = (one: TermsChange, withDate: boolean) => (
    <>
      {withDate ? <p className="vf-terms-change-date">{one.date}</p> : null}
      {one.summary ? <p lang={one.lang !== locale ? one.lang : undefined}>{one.summary}</p> : null}
    </>
  );
  if (changes.length === 0) return null;
  if (changes.length === 1) {
    return <div className="vf-terms-changes">{body(changes[0]!, dated)}</div>;
  }
  return (
    <ul className="vf-terms-changes">
      {changes.map((one) => (
        <li key={one.version}>{body(one, true)}</li>
      ))}
    </ul>
  );
}
