import { notFound, permanentRedirect } from "next/navigation";

import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { prisma } from "@/lib/db/client";
import { followSuccessor } from "@/lib/data/slug-aliases";

export const dynamic = "force-dynamic";

const ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * The stable address of an item: /i/<id> answers 308 to the item's current page, however
 * its slug has changed since the link was made. A duplicate merged into another row
 * leads to the row kept. Apps and notifications link here when they hold only an id.
 */
export default async function StableItemLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) notFound();
  const row = await prisma.publishedContent.findUnique({
    where: { id },
    select: { id: true, contentType: true, slug: true, isPublished: true },
  });
  if (!row) notFound();
  if (row.isPublished) permanentRedirect(publicRouteFor(row.contentType, row.slug).slugPath);
  const kept = await followSuccessor(row.contentType, row.id, row.slug);
  if (kept) permanentRedirect(publicRouteFor(kept.contentType, kept.slug).slugPath);
  notFound();
}
