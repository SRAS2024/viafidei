/**
 * What every detail route does before anything is streamed (owner's item 24):
 *
 *   - the slug is a live item of the route's type(s): render it;
 *   - it is an old slug of one (renamed, or a duplicate merged into the row kept):
 *     308 to the item's current address, so shared links and bookmarks keep working;
 *   - otherwise: a real HTTP 404 with the route's own "not found" page.
 *
 * It runs from each `[slug]/layout.tsx`. A page's `[slug]/loading.tsx` streams the
 * skeleton before the page itself runs, which fixed the status at 200 for a missing
 * item; the layout sits outside that boundary, so its notFound() and redirect still set
 * the status.
 */
import type { ChecklistContentType } from "@prisma/client";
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
    if (!target && options.movedTo) {
      for (const moved of options.movedTo) {
        const elsewhere = await prisma.publishedContent.findFirst({
          where: { contentType: moved.contentType, slug, isPublished: true },
          select: { slug: true },
        });
        if (elsewhere) redirect(`${moved.base}/${elsewhere.slug}`);
      }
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
