/**
 * The licence and copyright notices an item's page must carry (item-notices.ts), as quiet
 * credit lines at its foot, in the same small print as the Wikipedia credit above them:
 * "Adapted from Wikipedia (Pope Urban III), CC BY-SA 4.0", the article and the licence
 * linked; "Excerpts from the English translation of The Roman Missal © 2010, …" as its
 * source words it. A credit is in English, and marked so on a page in another language, so
 * VoiceOver reads it in an English voice. Renders nothing when there is none.
 */

import type { ItemNotice } from "@/lib/content-shared/sources/item-notices";
import type { Translator } from "@/lib/i18n/translator";

/** Split the reader's "Adapted from {source}" around the source, whatever its word order. */
function aroundSource(t: Translator): [string, string] {
  const template = t("sources.notice.adapted");
  const at = template.indexOf("{source}");
  return at < 0 ? [`${template} `, ""] : [template.slice(0, at), template.slice(at + 8)];
}

export function ItemNotices({ notices, t }: { notices: readonly ItemNotice[]; t: Translator }) {
  if (notices.length === 0) return null;
  const locale = t.locale ?? "en";
  const newTab = t("common.opensInNewTab");
  const [before, after] = aroundSource(t);
  return (
    <>
      {notices.map((notice) =>
        notice.kind === "adapted" ? (
          <p key={`adapted:${notice.url}`} className="vf-fineprint">
            {before}
            <a href={notice.url} target="_blank" rel="noopener noreferrer">
              <span lang={notice.titleLang !== locale ? notice.titleLang : undefined}>
                {notice.work} ({notice.title})
              </span>
              <span className="sr-only"> {newTab}</span>
            </a>
            {after}
            {/* Between two links, a screen reader would stop on the comma alone. */}
            <span aria-hidden="true">, </span>
            <a
              href={notice.licence.url}
              target="_blank"
              rel="noopener noreferrer license"
              className="whitespace-nowrap"
            >
              {notice.licence.name}
              <span className="sr-only"> {newTab}</span>
            </a>
          </p>
        ) : (
          <p
            key={`credit:${notice.source}`}
            className="vf-fineprint"
            lang={locale !== "en" ? "en" : undefined}
          >
            {notice.url ? (
              <a href={notice.url} target="_blank" rel="noopener noreferrer">
                {notice.text}
                <span className="sr-only" lang={locale !== "en" ? locale : undefined}>
                  {" "}
                  {newTab}
                </span>
              </a>
            ) : (
              notice.text
            )}
          </p>
        ),
      )}
    </>
  );
}
