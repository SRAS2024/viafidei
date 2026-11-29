import Link from "next/link";

import { AgreementBody } from "@/components/legal/AgreementBody";
import { formatEffectiveDate } from "@/lib/legal/agreement";
import type { AgreementDocument } from "@/lib/legal/markdown";

/**
 * /agreement, /agreement/{version} and /privacy: the Agreement's own words (English,
 * which governs) inside the page's chrome in the reader's language.
 */
export function AgreementPage({
  doc,
  version,
  effectiveDate,
  title,
  partIds,
  lang = "en",
  t,
  locale,
}: {
  doc: AgreementDocument;
  version: string;
  effectiveDate: string;
  /** The page's level-1 heading. */
  title: string;
  partIds?: readonly string[];
  /** The language of the Agreement's words. */
  lang?: string;
  /** The reader's translator and language (the page's chrome). */
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: string;
}) {
  return (
    <article className="vf-detail">
      <header className="vf-detail-header">
        <p className="vf-eyebrow">Via Fidei</p>
        <h1 className="vf-detail-title" lang={partIds ? lang : undefined}>
          {title}
        </h1>
        <p className="vf-lede">
          {t("agreement.version", { version, date: formatEffectiveDate(effectiveDate) })}
        </p>
        {partIds ? (
          <p className="vf-lede">
            {t("agreement.privacyPart")}{" "}
            <Link href="/agreement" className="vf-link">
              {t("agreement.readWhole")}
            </Link>
          </p>
        ) : null}
        {locale !== lang ? (
          <p className="vf-form-note">
            {t("agreement.englishShown")} {t("agreement.englishGoverns")}
          </p>
        ) : null}
      </header>
      <div lang={lang}>
        <AgreementBody
          doc={doc}
          partIds={partIds}
          showPreamble={!partIds}
          contentsLabel={t("agreement.contents")}
          backLabel={t("agreement.backToContents")}
        />
      </div>
    </article>
  );
}
