/**
 * The milestones a member can record with one press: the sacraments, then the spiritual
 * ones. The slug is what the database keeps once per member, and the title is what it
 * stores, in English, so neither may change: the pages and the apps show each one's name
 * in the reader's language by its slug ("reconciliation" is shown as First Confession).
 *
 * Holy Orders is recorded by the order received: deacon, priest or bishop. The one
 * "holy-orders" of before stays known, because records hold it and the 1.4 apps still send
 * it, but it is no longer offered (UNOFFERED_PRESETS). Where a page shows one Holy Orders,
 * the highest order recorded is the one shown (src/lib/sacraments/received.ts).
 */
export const MILESTONE_PRESETS = {
  sacrament: [
    { slug: "baptism", title: "Baptism" },
    { slug: "confirmation", title: "Confirmation" },
    { slug: "first-communion", title: "First Holy Communion" },
    { slug: "reconciliation", title: "First Reconciliation" },
    { slug: "anointing", title: "Anointing of the Sick" },
    { slug: "holy-orders", title: "Holy Orders" },
    { slug: "holy-orders-deacon", title: "Holy Orders (Deacon)" },
    { slug: "holy-orders-priest", title: "Holy Orders (Priest)" },
    { slug: "holy-orders-bishop", title: "Holy Orders (Bishop)" },
    { slug: "matrimony", title: "Matrimony" },
  ],
  spiritual: [
    { slug: "pilgrimage", title: "Pilgrimage" },
    { slug: "consecration-mary", title: "Consecration to Our Lady" },
    { slug: "retreat", title: "Spiritual Retreat" },
    { slug: "rosary-daily", title: "Daily Rosary habit" },
    { slug: "scripture-reading", title: "Completed Scripture reading" },
    { slug: "divine-mercy", title: "Divine Mercy Novena" },
  ],
} as const;

export type PresetTier = keyof typeof MILESTONE_PRESETS;

/** Presets still known and named, and accepted from an app, but no longer offered to record. */
export const UNOFFERED_PRESETS: ReadonlySet<string> = new Set(["holy-orders"]);
