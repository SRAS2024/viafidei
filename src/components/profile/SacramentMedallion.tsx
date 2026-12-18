import { medallionSrc, medallionSrcSet, type MedallionName } from "@/lib/sacraments/medallions";

/**
 * One of the owner's sacrament drawings in its round black medallion with a thin gold ring
 * (the ring is drawn here, in CSS, not in the picture). Seen only: what stands around it
 * says its name, and the name shows on hover. Its size is the CSS class's (.vf-medallion).
 */
export function SacramentMedallion({
  name,
  title,
  sizes = "1.5rem",
}: {
  name: MedallionName;
  /** The sacrament's name in the reader's language, shown on hover. */
  title: string;
  /** The width it is drawn at, for the browser's choice of file. */
  sizes?: string;
}) {
  return (
    <span className="vf-medallion" title={title} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a plain picture from public/, as every page here */}
      <img
        src={medallionSrc(name, 48)}
        srcSet={medallionSrcSet(name)}
        sizes={sizes}
        width={48}
        height={48}
        alt=""
        decoding="async"
        draggable={false}
      />
    </span>
  );
}
