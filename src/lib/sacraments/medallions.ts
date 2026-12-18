/**
 * The owner's sacrament drawings as the website shows them: each a round black medallion
 * with a thin gold ring (SacramentMedallion.tsx), cut from the owner's sheet by
 * scripts/sacrament-medallions/make.ts into public/sacrament-medallions.
 *
 * Nine drawings for seven sacraments: Holy Orders has one for each order. Pure: the
 * generator imports this as well as the pages.
 */
export const MEDALLION_NAMES = [
  "baptism",
  "confirmation",
  "eucharist",
  "confession",
  "anointing",
  "matrimony",
  "deacon",
  "priest",
  "bishop",
] as const;

export type MedallionName = (typeof MEDALLION_NAMES)[number];

/**
 * The widths each drawing is written at. The line under a member's name is 24px at the
 * browser's usual text size and grows with it, up to 48px at 200%: 48 serves it on an
 * ordinary screen, 96 and 192 on sharper ones and at larger text.
 */
export const MEDALLION_WIDTHS = [48, 96, 192] as const;

/** Where one width of a drawing is served. */
export const medallionSrc = (name: MedallionName, width: (typeof MEDALLION_WIDTHS)[number]) =>
  `/sacrament-medallions/${name}-${width}.webp`;

/** Every width of a drawing, for an `<img srcset>` with `sizes`. */
export const medallionSrcSet = (name: MedallionName) =>
  MEDALLION_WIDTHS.map((width) => `${medallionSrc(name, width)} ${width}w`).join(", ");
