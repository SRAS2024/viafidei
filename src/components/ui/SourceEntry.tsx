import { LICENCE_URLS, type Source } from "@/lib/content-shared/sources/catalogue";
import type { Translator } from "@/lib/i18n/translator";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** One source: its title, who made it and the edition, its licence, and a working link. */
export function SourceEntry({
  source,
  t,
  english,
}: {
  source: Source;
  t: Translator;
  english?: "en";
}) {
  const edition = [source.author, source.edition, source.publisher, source.year]
    .filter(Boolean)
    .join(" · ");
  const licenceUrl = LICENCE_URLS[source.licence];
  const licence = t(`sources.licence.${source.licence}`);
  return (
    <li id={`src-${source.key}`} className="vf-source">
      <p className="vf-source-title">
        <cite lang={source.titleLang ?? english}>{source.title}</cite>
      </p>
      {edition ? (
        <p className="vf-source-edition" lang={english}>
          {edition}
        </p>
      ) : null}
      {source.note ? (
        <p className="vf-source-note" lang={english}>
          {source.note}
        </p>
      ) : null}
      <p className="vf-source-licence">
        {licenceUrl ? (
          <>
            {t("sources.licence", { licence: "" }).trim()}{" "}
            <a href={licenceUrl} rel="license noopener noreferrer" target="_blank">
              {licence}
              <span className="sr-only"> {t("common.opensInNewTab")}</span>
            </a>
          </>
        ) : (
          t("sources.licence", { licence })
        )}
      </p>
      {source.credit ? (
        <p className="vf-source-credit" lang="en">
          {source.credit}
        </p>
      ) : null}
      <p className="vf-source-link">
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {hostOf(source.url)}
          <span className="sr-only"> {t("common.opensInNewTab")}</span>
        </a>
      </p>
    </li>
  );
}
