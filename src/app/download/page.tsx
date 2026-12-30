import type { Metadata } from "next";
import { getTranslator } from "@/lib/i18n/server";
import { downloadMetadata } from "./_metadata";
import { DownloadContent } from "./DownloadContent";

/*
 * The link to give somebody for the apps (etviafidei.com/download).
 *
 * A phone whose store has a listing never sees this page: the middleware sends it to
 * its store before anything renders (@/lib/download). What arrives here is everything
 * else: desktops, the iPad whose Safari calls itself a Mac, and every link-preview fetcher
 * (which is why the share card lives here).
 *
 * Dynamic outright, so the page a crawler gets never sits in a cache that could hand it
 * to a phone in place of the redirect.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return downloadMetadata(t);
}

export default async function DownloadPage() {
  const { t } = await getTranslator();
  return <DownloadContent t={t} />;
}
