import { PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/pages";

/**
 * The footer's small links. Give, Support, Terms and Privacy have pages now. Sources has a
 * slot that stays hidden until its page exists: set `href` here when the page ships
 * (the lanes that build /give and /sources do), and the footer shows the link in every
 * language at once. A link is never shown to a page that is not there.
 */
export type FooterLink = {
  key: "support" | "privacy" | "give" | "sources" | "terms";
  /** Dictionary key of the link's words. */
  labelKey: string;
  href: string | null;
  /**
   * The page must be loaded afresh, never reached by a move inside the site: the Give page
   * needs its own security policy to load Stripe.js, and a move keeps the policy of the
   * page the browser loaded (@/lib/give/paths). The footer draws a plain <a> for it.
   */
  fullLoad?: boolean;
};

export const FOOTER_LINKS: readonly FooterLink[] = [
  { key: "give", labelKey: "footer.link.give", href: "/give", fullLoad: true },
  { key: "support", labelKey: "footer.link.support", href: "/support" },
  { key: "sources", labelKey: "footer.link.sources", href: "/sources" },
  // The Terms & Conditions: the whole Agreement, /agreement, keeps its address without one.
  { key: "terms", labelKey: "footer.link.terms", href: TERMS_PATH },
  { key: "privacy", labelKey: "footer.link.privacy", href: PRIVACY_PATH },
];

/**
 * The links a page shows. Opened from the apps (the `x-vf-app` marker, see
 * src/middleware.ts), the Give link is left out: nothing about giving in the apps.
 */
export function visibleFooterLinks(
  links: readonly FooterLink[] = FOOTER_LINKS,
  options: { fromApp?: boolean } = {},
): Array<FooterLink & { href: string }> {
  return links.filter(
    (link): link is FooterLink & { href: string } =>
      Boolean(link.href) && !(options.fromApp && link.key === "give"),
  );
}
