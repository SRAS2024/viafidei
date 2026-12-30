import Link from "next/link";
import { downloadWords, STORE_LINKS } from "@/lib/download";
import type { Translator } from "@/lib/i18n/translator";
import { DOWNLOAD_IMAGE } from "./_metadata";

/*
 * One heading, then what can be had now, then a link to each store that has the app. The
 * icon above them is the app's own and says nothing the heading does not, so it has an
 * empty alt and a screen reader passes over it. Each store link's name says which app and
 * which store, so the links rotor tells them apart. The App Store comes first: the
 * iPad that asks for desktop sites lands here, and that is the store it wants.
 */
export function DownloadContent({ t }: { t: Translator }) {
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
      <p className="vf-lede">{t(downloadWords())}</p>
      {STORE_LINKS.appStore || STORE_LINKS.googlePlay ? (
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
      ) : null}
      <Link href="/" className="vf-link-action">
        {t("download.continue")}
      </Link>
    </section>
  );
}
