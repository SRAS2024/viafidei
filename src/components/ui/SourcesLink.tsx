import Link from "next/link";

import type { Translator } from "@/lib/i18n/translator";

/**
 * The one small link at the very end of an item's page to the sources it draws on
 * (/sources/for/<id>). No heading and no list: the sources themselves are one click
 * away, where each keeps its edition details and licence. VoiceOver hears
 * "Sources for <title>, link", so the link makes sense out of context (rotor).
 */
export function SourcesLink({ id, title, t }: { id: string; title: string; t: Translator }) {
  return (
    <p className="vf-sources-link vf-fineprint">
      <Link
        href={`/sources/for/${encodeURIComponent(id)}`}
        aria-label={t("sources.linkLabel", { title })}
      >
        {t("sources.link")}
      </Link>
    </p>
  );
}
