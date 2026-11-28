import type { Metadata } from "next";
import { SaveContentButton } from "@/components/profile";
import { notFound } from "next/navigation";

import { PublishedDetail } from "@/components/ui";
import { factLabel, translateFacts } from "@/lib/content-shared/detail-labels";
import { getPublishedBySlug, buildPublishedMetadata } from "@/lib/data/published";
import { getTranslator } from "@/lib/i18n/server";
import { localizeItem } from "@/lib/translation/localize";

import { riteFactItems, riteSummaryIsFiller } from "./facts";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return buildPublishedMetadata(await getPublishedBySlug("RITE", slug));
}

/**
 * A rite: the facts (what it is, its tradition, where it is celebrated and by how
 * many), then its history and its liturgy. The stored subtitle said the same as the
 * first two. "Family: alexandrian", "Entry kind: liturgical_rite", "Content
 * subtype" and a second copy of the summary are gone.
 */
export default async function RiteDetailPage({ params }: Props) {
  const { slug } = await params;
  const item = await localizeItem(await getPublishedBySlug("RITE", slug));
  if (!item) notFound();
  const { t } = await getTranslator();
  return (
    <PublishedDetail
      t={t}
      item={item}
      action={<SaveContentButton contentType="RITE" slug={item.slug} contentId={item.id} />}
      // "Rite" over "Roman (Latin) Rite" says nothing.
      eyebrow={/\brite\b/i.test(item.title) ? null : undefined}
      showSubtitle={false}
      lede={!riteSummaryIsFiller(item.payload)}
      factItems={translateFacts(riteFactItems(item.payload), t)}
      factsInSubtitle={["Type", "Tradition", "Place"].map((label) => factLabel(label, t))}
      primaryFields={["history", "background"]}
    />
  );
}
