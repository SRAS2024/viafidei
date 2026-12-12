/**
 * The milestones a member can record with one press: the sacraments, then the spiritual
 * ones. The slug is what the database keeps once per member, and the title is what it
 * stores, in English, so neither may change: the pages and the apps show each one's name
 * in the reader's language by its slug.
 */
export const MILESTONE_PRESETS = {
  sacrament: [
    { slug: "baptism", title: "Baptism" },
    { slug: "confirmation", title: "Confirmation" },
    { slug: "first-communion", title: "First Holy Communion" },
    { slug: "reconciliation", title: "First Reconciliation" },
    { slug: "anointing", title: "Anointing of the Sick" },
    { slug: "holy-orders", title: "Holy Orders" },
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
