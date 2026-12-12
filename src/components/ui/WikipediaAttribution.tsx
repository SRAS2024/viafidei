/**
 * The one line a detail page owes Wikipedia when it quotes an article:
 * "Text from Wikipedia (Hildegard Burjan), CC BY-SA 4.0", linking the article
 * and the licence. CC BY-SA requires that credit; the site shows no other
 * source lists, so this stays a single small line at the foot of the page and
 * renders nothing when no shown prose came from Wikipedia.
 */

import {
  WIKIPEDIA_LICENSE,
  wikipediaEditionName,
  wikipediaTextSource,
} from "@/lib/content-shared/wikipedia-attribution";
import { requestLocale } from "@/lib/i18n/request-locale";
import { createTranslator } from "@/lib/i18n/translator";
import { markEnglish } from "@/lib/translation/page-language";

/**
 * " (opens in a new tab)" in the request's language. PublishedDetail hands this line
 * no translator, so it asks the request; with none chosen, it is said in English.
 */
export function newTabNote(): string {
  const locale = requestLocale();
  return locale ? createTranslator(locale)("common.opensInNewTab") : "(opens in a new tab)";
}

/** That note after a link of a credit: the credit is in English, the note in the page's language. */
export function NewTabNote() {
  const locale = requestLocale();
  return (
    <span className="sr-only" lang={markEnglish(locale) ? (locale ?? undefined) : undefined}>
      {" "}
      {newTabNote()}
    </span>
  );
}

export function WikipediaAttribution({
  contentType,
  payload,
}: {
  contentType: string;
  payload: Record<string, unknown>;
}) {
  const source = wikipediaTextSource(contentType, payload);
  if (!source) return null;
  return (
    <p className="vf-fineprint" lang={markEnglish(requestLocale())}>
      Text from{" "}
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {wikipediaEditionName(source.lang)} ({source.title})
        <NewTabNote />
      </a>
      {/* Between two links, a screen reader would stop on the comma alone. */}
      <span aria-hidden="true">, </span>
      <a
        href={WIKIPEDIA_LICENSE.url}
        target="_blank"
        rel="noopener noreferrer license"
        className="whitespace-nowrap"
      >
        {WIKIPEDIA_LICENSE.name}
        <NewTabNote />
      </a>
    </p>
  );
}
