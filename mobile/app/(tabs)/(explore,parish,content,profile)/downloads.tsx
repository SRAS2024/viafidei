import { useEffect } from "react";

import { Notice, Text } from "@/components";
import { counted, useLocale, useT } from "@/i18n";
import { cardKey, DownloadCard, sizeLabel } from "@/mycontent/cards";
import { SavedPage } from "@/mycontent/SavedParts";
import { nameDownloadsInReadersLanguage, useDownloads } from "@/offline/downloads";
import { space } from "@/theme/tokens";

/**
 * Downloads (1.2: website cards): what is kept on this phone for offline use, newest first, each
 * with its size and whether its audio is there, Update (a box) and Remove (red) at its foot; the
 * total above, and the airplane-mode note under them.
 */
export default function DownloadsScreen() {
  const t = useT();
  const locale = useLocale();
  const items = useDownloads((s) => s.items);
  const total = items.reduce((n, d) => n + d.bytes, 0);
  // Each page by its title in the reader's language, as its page says it (also one
  // downloaded in another language, or before 1.1 build 4).
  const count = items.length;
  useEffect(() => {
    if (count) void nameDownloadsInReadersLanguage();
  }, [locale, count]);

  return (
    <SavedPage
      title={t("profile.downloads")}
      lede={t("downloads.lede")}
      testID="screen-downloads"
      items={items}
      idOf={cardKey}
      card={(d) => <DownloadCard d={d} />}
      empty={{ text: t("downloads.empty"), testID: "downloads-empty" }}
      above={
        count ? (
          <Text
            variant="meta"
            tone="faint"
            style={{ textAlign: "center", paddingBottom: space.close }}
            testID="downloads-total"
          >
            {counted(t, "downloads.total", count, { size: sizeLabel(total, locale) })}
          </Text>
        ) : null
      }
      below={<Notice text={t("downloads.airplane")} />}
    />
  );
}
