import type { Metadata } from "next";
import { SaveContentButton } from "@/components/profile";
import { notFound } from "next/navigation";

import { PublishedDetail } from "@/components/ui";
import { getPublishedBySlug, buildPublishedMetadata } from "@/lib/data/published";
import { getTranslator } from "@/lib/i18n/server";
import { localizeItem } from "@/lib/translation/localize";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return buildPublishedMetadata(await getPublishedBySlug("SACRAMENT", slug));
}

/**
 * A sacrament: what the Church teaches, its institution, matter and form,
 * minister, recipient, effects and preparation. The stored subtitle names its
 * group ("Sacrament of Christian Initiation"), so it is the label over the name,
 * in place of a bare "Sacrament" with the subtitle repeating the word beneath. The
 * Catechism paragraph references are sources and are no longer printed (structured
 * data keeps them); the lede is dropped automatically when it repeats the overview.
 */
export default async function SacramentDetailPage({ params }: Props) {
  const { slug } = await params;
  const item = await localizeItem(await getPublishedBySlug("SACRAMENT", slug));
  if (!item) notFound();
  // The stored English, which the label puts into the reader's language from the
  // dictionaries, in the Catechism's own words for each group.
  const group = item.subtitle;
  const { t } = await getTranslator();
  return (
    <PublishedDetail
      t={t}
      item={item}
      action={<SaveContentButton contentType="SACRAMENT" slug={item.slug} contentId={item.id} />}
      eyebrow={group || undefined}
      showSubtitle={false}
      primaryFields={[
        "theologicalOverview",
        "institution",
        "matterAndForm",
        "minister",
        "recipient",
        "effects",
        "preparation",
      ]}
    />
  );
}
