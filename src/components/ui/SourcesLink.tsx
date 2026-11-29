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

/**
 * The notice OpenStreetMap's licence (ODbL) asks for wherever its data is shown:
 * "© OpenStreetMap contributors", linked to its copyright page. The words of the notice
 * are OpenStreetMap's own and stay in English.
 */
export function OpenStreetMapNotice({ t }: { t: Translator }) {
  return (
    <p className="vf-fineprint vf-osm-notice">
      {t("sources.osmData")}:{" "}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        lang="en"
      >
        © OpenStreetMap contributors
        <span className="sr-only"> {t("common.opensInNewTab")}</span>
      </a>
    </p>
  );
}
