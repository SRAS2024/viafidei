import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { STORE_PATHS } from "@/lib/download";
import { getTranslator } from "@/lib/i18n/server";
import { downloadMetadata } from "../_metadata";
import { DownloadContent } from "../DownloadContent";

/*
 * /download/ios and /download/android, where the store badges lead. The middleware sends
 * every browser on to the store (@/lib/download); what arrives here is a link-preview
 * fetcher, shown the same card as /download, and nothing keeps the answer.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ store: string }> };

function pathOf(store: string): string {
  if (store === "ios" || store === "android") return STORE_PATHS[store];
  notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = pathOf((await params).store);
  const { t } = await getTranslator();
  return downloadMetadata(t, path);
}

export default async function StoreDownloadPage({ params }: Props) {
  pathOf((await params).store);
  const { t } = await getTranslator();
  return <DownloadContent t={t} />;
}
