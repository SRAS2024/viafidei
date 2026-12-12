import Link from "next/link";

import { AgreementBody } from "@/components/legal/AgreementBody";
import { linkParts } from "@/lib/i18n/link-text";
import { formatEffectiveDate } from "@/lib/legal/agreement";
import type { AgreementDocument } from "@/lib/legal/markdown";

/**
 * /terms, /privacy, /agreement and /agreement/{version}: the Agreement's own words, in the
 * reader's language when it has a translation (the English text governs, and the page
 * links to it), inside the page's chrome in the reader's language. /terms and /privacy
 * show some of its parts and name the other page under the title.
 */
export function AgreementPage({
  doc,
  version,
  effectiveDate,
  title,
  partIds,
  showOpening = !partIds,
  companion,
  partLinks,
  lang = "en",
  path,
  hasTranslation = false,
  t,
  locale,
}: {
  doc: AgreementDocument;
  version: string;
  effectiveDate: string;
  /** The page's level-1 heading (in the Agreement's language). */
  title: string;
  /** The parts this page shows; the whole text when omitted. */
  partIds?: readonly string[];
  /** The points that matter most, above the contents; the whole text has them by default. */
  showOpening?: boolean;
  /** The line under the title that links to the other page, its link in square brackets. */
  companion?: { sentence: string; href: string };
  /** Parts on a page of their own: the contents name them too, as links there. */
  partLinks?: Readonly<Record<string, string>>;
  /** The language of the Agreement's words. */
  lang?: string;
  /** This page's path, for the link between the translation and the English text. */
  path?: string;
  /** True when the reader's language has its own text of this version. */
  hasTranslation?: boolean;
  /** The reader's translator and language (the page's chrome). */
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: string;
}) {
  const chromeLang = locale !== lang ? locale : undefined;
  let languageNote: React.ReactNode = null;
  if (lang !== "en") {
    // A translation: English governs, and the English text is one link away.
    languageNote = (
      <p className="vf-form-note">
        {t("agreement.englishGoverns")}{" "}
        {path ? (
          <Link href={`${path}?text=en`} hrefLang="en" className="vf-link">
            {t("agreement.readEnglish")}
          </Link>
        ) : null}
      </p>
    );
  } else if (locale !== "en") {
    languageNote = (
      <p className="vf-form-note">
        {hasTranslation
          ? t("agreement.englishGoverns")
          : `${t("agreement.englishShown")} ${t("agreement.englishGoverns")}`}
        {hasTranslation && path ? (
          <>
            {" "}
            <Link href={path} hrefLang={locale} className="vf-link">
              {t("agreement.readTranslation")}
            </Link>
          </>
        ) : null}
      </p>
    );
  }
  const other = companion ? { ...linkParts(companion.sentence), href: companion.href } : null;
  return (
    <article className="vf-detail">
      <header className="vf-detail-header">
        <p className="vf-eyebrow">Via Fidei</p>
        <h1
          className="vf-detail-title vf-agreement-title"
          lang={lang !== locale ? lang : undefined}
        >
          {title}
        </h1>
        <p className="vf-lede">
          {t("agreement.version", { version, date: formatEffectiveDate(effectiveDate, locale) })}
        </p>
        {other ? (
          <p className="vf-lede">
            {other.before}
            <Link href={other.href} className="vf-link">
              {other.link}
            </Link>
            {other.after}
          </p>
        ) : null}
        {languageNote}
      </header>
      <div lang={lang}>
        <AgreementBody
          doc={doc}
          partIds={partIds}
          partLinks={partLinks}
          showPreamble={showOpening}
          contentsLabel={t("agreement.contents")}
          backLabel={t("agreement.backToContents")}
          chromeLang={chromeLang}
        />
      </div>
    </article>
  );
}
