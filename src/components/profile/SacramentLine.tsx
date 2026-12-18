import { colon, comma } from "@/lib/i18n/typography";
import { medallionFor, type Received } from "@/lib/sacraments/received";

import { SacramentMedallion } from "./SacramentMedallion";

/**
 * The sacraments a member has received, under their name on /profile: one centred line of
 * small medallions (24px at the browser's usual text size, growing with it), in the
 * Catechism's order, Holy Orders by its highest order. A screen reader hears it as one line,
 * "Sacraments: Baptism, Confirmation, First Holy Communion", and nothing else; nothing stands
 * here for a member who has recorded none.
 */
export function SacramentLine({
  received,
  names,
  label,
  locale,
}: {
  received: readonly Received[];
  /** Each sacrament's name in the reader's language, in the same order. */
  names: readonly string[];
  /** "Sacraments", in the reader's language. */
  label: string;
  locale: string;
}) {
  if (received.length === 0) return null;
  return (
    <p className="vf-sacrament-line">
      <span className="sr-only">{`${label}${colon(locale)}${names.join(comma(locale))}`}</span>
      {received.map((r, i) => (
        <SacramentMedallion key={r.id} name={medallionFor(r)} title={names[i] ?? ""} />
      ))}
    </p>
  );
}
