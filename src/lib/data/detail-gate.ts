/**
 * What every detail route does before anything is streamed (owner's item 24):
 *
 *   - the slug is a live item of the route's type(s): render it;
 *   - it is an old slug of one (renamed, or a duplicate merged into the row kept):
 *     308 to the item's current address, so shared links and bookmarks keep working;
 *   - otherwise: a real HTTP 404 with the route's own "not found" page.
 *
 * And a link that is nearly right still arrives: a slug typed in capitals or carried off
 * with the full stop of the sentence it ended ("/prayers/Our-Father", "…/memorare.") is
 * sent on with a 308 to its page, and a slug that has moved to another section (an item
 * filed under another kind, which changes its address but not its slug) with a 307 to
 * where it is now (`movedElsewhere`).
 *
 * It runs from each `[slug]/layout.tsx`. A page's `[slug]/loading.tsx` streams the
 * skeleton before the page itself runs, which fixed the status at 200 for a missing
 * item; the layout sits outside that boundary, so its notFound() and redirect still set
 * the status.
 */
import { ChecklistContentType } from "@prisma/client";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { prisma } from "@/lib/db/client";

import { liveItemForSlug } from "./slug-aliases";

/** No published slug comes near this long (the worker's slugify stops at 80). */
const MAX_SLUG_LENGTH = 300;

export interface DetailGateOptions {
  /** Slugs of another type that this route sends on (e.g. old /spiritual-life guides). */
  movedTo?: ReadonlyArray<{ contentType: ChecklistContentType; base: string }>;
}

/**
 * A slug as it was meant: lower case, without what a sentence or a copy left at its end
 * (a full stop, a comma, a closing bracket or quotation mark, a space). Slugs are only
 * ever lower-case letters, digits and hyphens.
 */
export function tidySlug(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[\s.,;:!?'"’”»)\]}>]+$/u, "");
}

export async function gateDetailRoute(
  contentTypes: readonly ChecklistContentType[],
  slug: string,
  options: DetailGateOptions = {},
): Promise<void> {
  // The slug exactly as the page reads it (Next has already decoded the segment).
  if (!slug || slug.length > MAX_SLUG_LENGTH) notFound();

  let target: Awaited<ReturnType<typeof liveItemForSlug>>;
  try {
    target = await liveItemForSlug(contentTypes, slug);
    const tidy = tidySlug(slug);
    if (!target && tidy && tidy !== slug) {
      const meant = await liveItemForSlug(contentTypes, tidy);
      if (meant) permanentRedirect(publicRouteFor(meant.contentType, meant.slug).slugPath);
    }
    if (!target && options.movedTo) {
      for (const moved of options.movedTo) {
        const elsewhere = await prisma.publishedContent.findFirst({
          where: { contentType: moved.contentType, slug: tidy || slug, isPublished: true },
          select: { slug: true },
        });
        if (elsewhere) redirect(`${moved.base}/${elsewhere.slug}`);
      }
    }
    if (!target && tidy) {
      const elsewhere = await movedElsewhere(contentTypes, tidy);
      if (elsewhere) redirect(publicRouteFor(elsewhere.contentType, elsewhere.slug).slugPath);
    }
  } catch (error) {
    // redirect() and notFound() throw on purpose; let them through.
    if (isNavigationSignal(error)) throw error;
    // The database could not answer: leave it to the page, which shows its own error.
    console.error("[detail-gate] lookup failed:", (error as Error)?.message ?? error);
    return;
  }
  if (!target) notFound();
  if (target.viaAlias) permanentRedirect(publicRouteFor(target.contentType, target.slug).slugPath);
}

function isNavigationSignal(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") ||
      digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") ||
      digest === "NEXT_NOT_FOUND")
  );
}

/**
 * The item a slug names in another section, when this one has none: an item filed under
 * another kind keeps its slug but changes its address ("/devotions/x" to "/prayers/x").
 * Followed through the other kinds' aliases too. Temporary (307), since it is a reading of
 * the slug and not a recorded move: an item of this kind may yet be published under it.
 */
async function movedElsewhere(
  contentTypes: readonly ChecklistContentType[],
  slug: string,
): Promise<{ contentType: ChecklistContentType; slug: string } | null> {
  const others = Object.values(ChecklistContentType).filter((type) => !contentTypes.includes(type));
  if (others.length === 0) return null;
  return liveItemForSlug(others, slug);
}
