/**
 * The one line a detail page gives a public-domain source it quotes, in the
 * same place and style as the Wikipedia credit: "Text from the Catholic
 * Encyclopedia (1913), “St. Ita”, public domain" or "Text from the Roman
 * Martyrology (1916), public domain", the work linked to the page the text was
 * taken from. Renders nothing when no shown prose came from such a work. No
 * licence asks for it, so only the pages that keep their source lines (a Church
 * document, a parish) show it; PublishedDetail decides.
 */

import { publicDomainTextSource } from "@/lib/content-shared/public-domain-attribution";
import { requestLocale } from "@/lib/i18n/request-locale";
import { markEnglish } from "@/lib/translation/page-language";

import { NewTabNote } from "./WikipediaAttribution";

export function PublicDomainAttribution({ payload }: { payload: Record<string, unknown> }) {
  const source = publicDomainTextSource(payload);
  if (!source) return null;
  return (
    <p className="vf-fineprint" lang={markEnglish(requestLocale())}>
      Text from{" "}
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {source.work}
        <NewTabNote />
      </a>
      {source.title ? `, “${source.title}”` : null}, public domain
    </p>
  );
}
