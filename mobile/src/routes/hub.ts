import type { SectionKey } from "@/api/types";
import type { MessageKey } from "@/i18n";

/** The website's navigation groups, in its order (HeaderNav.tsx); parishes have their own tab. */
export const HUB_GROUPS: {
  title: MessageKey;
  sections: { key: SectionKey; title: MessageKey }[];
}[] = [
  {
    title: "site:nav.prayers",
    sections: [
      { key: "prayers", title: "site:nav.prayers" },
      { key: "litanies", title: "site:nav.litanies" },
      { key: "devotions", title: "site:nav.devotions" },
      { key: "novenas", title: "site:nav.novenas" },
    ],
  },
  {
    title: "site:nav.saintsTab",
    sections: [
      { key: "saints", title: "site:nav.saintsTab" },
      { key: "our-lady", title: "site:nav.spiritualGuidance" },
      { key: "doctors", title: "site:nav.doctors" },
      { key: "popes", title: "site:nav.popes" },
    ],
  },
  {
    title: "site:nav.sacraments",
    sections: [
      { key: "sacraments", title: "site:nav.sacraments" },
      { key: "spiritual-life", title: "site:nav.spiritualLife" },
    ],
  },
  { title: "site:nav.guides", sections: [{ key: "guides", title: "site:nav.guides" }] },
  {
    title: "site:nav.liturgy",
    sections: [
      { key: "liturgy", title: "site:nav.liturgy" },
      { key: "rites", title: "site:nav.rites" },
    ],
  },
  {
    title: "site:nav.history",
    sections: [
      { key: "history", title: "site:nav.history" },
      { key: "church-documents", title: "site:nav.churchDocuments" },
    ],
  },
];
