/**
 * The footer's small links. Support and Privacy have pages now. Give and Sources have
 * slots that stay hidden until their pages exist: set `href` here when the page ships
 * (the lanes that build /give and /sources do), and the footer shows the link in every
 * language at once. A link is never shown to a page that is not there.
 */
export type FooterLink = {
  key: "support" | "privacy" | "give" | "sources";
  /** Dictionary key of the link's words. */
  labelKey: string;
  href: string | null;
};

export const FOOTER_LINKS: readonly FooterLink[] = [
  { key: "give", labelKey: "footer.link.give", href: null },
  { key: "support", labelKey: "footer.link.support", href: "/support" },
  { key: "sources", labelKey: "footer.link.sources", href: null },
  { key: "privacy", labelKey: "footer.link.privacy", href: "/privacy" },
];

export function visibleFooterLinks(
  links: readonly FooterLink[] = FOOTER_LINKS,
): Array<FooterLink & { href: string }> {
  return links.filter((link): link is FooterLink & { href: string } => Boolean(link.href));
}
