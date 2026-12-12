import Link from "next/link";
import type { ChecklistContentType } from "@prisma/client";

import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { contentTypeLabel, getPublishedBySlug } from "@/lib/data/published";
import { requestLocale } from "@/lib/i18n/request-locale";
import { englishWhereUntranslated } from "@/lib/translation/shown-language";

/**
 * "See also" links between published content.
 *
 * Payloads store cross-references as slugs (`relatedPrayers: ["our-father"]`),
 * and a slug is not content: rendered raw it printed "apostles-creed,
 * our-father" under a heading. `resolveRelatedLinks` looks each slug up and
 * keeps only the ones that are actually published, so a link on the page
 * always leads somewhere — an unresolvable reference silently disappears
 * rather than becoming a dead link or a naked slug.
 */
export interface RelatedLink {
  slug: string;
  title: string;
  subtitle: string;
  typeLabel: string;
  href: string;
}

/**
 * Resolve reference slugs to published titles + hrefs, in the order given.
 * Unpublished or unknown slugs are dropped. Never throws: a failed lookup
 * costs a link, not the page.
 */
export async function resolveRelatedLinks(
  contentType: ChecklistContentType,
  slugs: unknown,
): Promise<RelatedLink[]> {
  const list = Array.isArray(slugs)
    ? slugs.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : [];
  if (list.length === 0) return [];
  const resolved = await Promise.all(
    list.map((slug) => getPublishedBySlug(contentType, slug).catch(() => null)),
  );
  return resolved
    .map((item) =>
      item
        ? {
            slug: item.slug,
            title: item.title,
            subtitle: item.subtitle ?? "",
            typeLabel: contentTypeLabel(
              item.contentType,
              typeof item.payload.prayerType === "string" ? item.payload.prayerType : null,
            ),
            href: publicRouteFor(item.contentType, item.slug).slugPath,
          }
        : null,
    )
    .filter((l): l is RelatedLink => l != null);
}

/** A titled list of related-content links. Renders nothing when empty. */
export function RelatedContentLinks({ title, links }: { title: string; links: RelatedLink[] }) {
  if (links.length === 0) return null;
  // The names are the stored ones, in English.
  const locale = requestLocale();
  return (
    <section className="vf-detail-section mt-[var(--space-related)]">
      <h2 className="vf-subhead">{title}</h2>
      <ul role="list" className="vf-plain-list vf-reading">
        {links.map((link) => (
          <li key={`${link.typeLabel}:${link.slug}`}>
            <Link
              href={link.href}
              className="vf-link"
              lang={englishWhereUntranslated(locale, link.title, link.title)}
            >
              {link.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
