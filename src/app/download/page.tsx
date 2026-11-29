import type { Metadata } from "next";
import Link from "next/link";
import { anyStoreLive, STORE_LINKS } from "@/lib/download";
import { getTranslator } from "@/lib/i18n/server";
import { DOWNLOAD_IMAGE, downloadMetadata } from "./_metadata";

/*
 * The link to give somebody for the apps (etviafidei.com/download).
 *
 * A phone whose store has a listing never sees this page: the middleware sends it to
 * its store before anything renders (@/lib/download). What arrives here is everything
 * else: desktops, the iPad whose Safari calls itself a Mac, every link-preview fetcher
 * (which is why the share card lives here), and, until the listings exist, every phone,
 * which is told the apps are coming soon and shown no store link that would lead
 * nowhere.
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
  const live = anyStoreLive();

  /*
   * One heading, then either the store links or the "coming soon" line. The icon above
   * them is the app's own and says nothing the heading does not, so it has an empty
   * alt and a screen reader passes over it. Each store link's name says which app and
   * which store, so the links rotor tells them apart. The App Store comes first: the
   * iPad that asks for desktop sites lands here, and that is the store it wants.
   */
  return (
    <section className="vf-download">
      {/* eslint-disable-next-line @next/next/no-img-element -- the icon as it ships, unaltered */}
      <img
        src={DOWNLOAD_IMAGE.url}
        width={DOWNLOAD_IMAGE.width}
        height={DOWNLOAD_IMAGE.height}
        alt=""
        className="vf-download-icon"
      />
      <h1 className="vf-account-title">{t("download.title")}</h1>
      {live ? (
        <>
          <p className="vf-lede">{t("download.description")}</p>
          <div className="vf-download-actions">
            {STORE_LINKS.appStore ? (
              <a href={STORE_LINKS.appStore} className="vf-btn vf-btn-primary">
                {t("download.appStore")}
              </a>
            ) : null}
            {STORE_LINKS.googlePlay ? (
              <a href={STORE_LINKS.googlePlay} className="vf-btn vf-btn-primary">
                {t("download.googlePlay")}
              </a>
            ) : null}
          </div>
        </>
      ) : (
        <p className="vf-lede">{t("download.comingSoon")}</p>
      )}
      <Link href="/" className="vf-link-action">
        {t("download.continue")}
      </Link>
    </section>
  );
}
