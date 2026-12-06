import { useEffect } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import {
  Button,
  ButtonRow,
  EmptyState,
  GroupedList,
  GroupedRow,
  Notice,
  Screen,
  Text,
} from "@/components";
import { useLocale, useT } from "@/i18n";
import {
  downloadItem,
  downloadTitle,
  nameDownloadsInReadersLanguage,
  removeDownload,
  useDownloads,
  type Download,
} from "@/offline/downloads";
import { pathForItem } from "@/routes/links";
import type { ItemType } from "@/api/types";
import { useNav } from "@/routes/nav";
import { space } from "@/theme/tokens";

/** Pure and tested: a size people can picture ("1.2 MB", "350 KB"). */
export function sizeLabel(bytes: number, locale: string): string {
  const nf = (n: number, digits: number) => {
    try {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
    } catch {
      return n.toFixed(digits);
    }
  };
  if (bytes >= 1_000_000) return `${nf(bytes / 1_000_000, 1)} MB`;
  return `${nf(Math.max(1, Math.round(bytes / 1000)), 0)} KB`;
}

/** Profile › Downloads: what is kept on this phone for offline use, its size, Update, Remove. */
export default function DownloadsScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useNav();
  const items = useDownloads((s) => s.items);
  const busy = useDownloads((s) => s.busy);
  const total = items.reduce((n, d) => n + d.bytes, 0);
  // Each page by its title in the reader's language, as its page says it (also one
  // downloaded in another language, or before 1.1 build 4).
  const count = items.length;
  useEffect(() => {
    if (count) void nameDownloadsInReadersLanguage();
  }, [locale, count]);

  const refresh = async (d: Download) => {
    const title = downloadTitle(d, locale);
    try {
      await downloadItem(d);
      announce(t("downloads.updated", { title }));
    } catch {
      announce(t("downloads.failed", { title }));
    }
  };

  return (
    <Screen
      header="stack"
      title={t("profile.downloads")}
      lede={t("downloads.lede")}
      testID="screen-downloads"
    >
      {!items.length ? (
        <EmptyState text={t("downloads.empty")} testID="downloads-empty" />
      ) : (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Text variant="meta" tone="faint" testID="downloads-total">
            {t("downloads.total", { count: items.length, size: sizeLabel(total, locale) })}
          </Text>
        </View>
      )}
      {items.length ? (
        // One card: each page kept, its size, then Update and Remove under it.
        <GroupedList testID="downloads-list">
          {items.map((d) => {
            const title = downloadTitle(d, locale);
            const p = pathForItem({ type: d.type as ItemType, slug: d.slug, title });
            const working = busy.includes(`${d.type}:${d.slug}`);
            return (
              <View key={`${d.type}:${d.slug}`} testID={`download-${d.slug}`}>
                <GroupedRow
                  title={title}
                  detail={[
                    sizeLabel(d.bytes, locale),
                    d.complete ? t("downloads.withAudio") : t("downloads.audioPending"),
                  ].join(" · ")}
                  onPress={p ? () => router.push(p) : undefined}
                />
                <View
                  style={{
                    paddingHorizontal: space.gutter,
                    paddingBottom: space.close,
                  }}
                >
                  <ButtonRow>
                    {/* The verb is drawn; the row's title above says which page, and the
                        screen reader hears both ("Update Hail Mary"). */}
                    <Button
                      variant="secondary"
                      label={t("downloads.updateShort")}
                      spokenLabel={t("downloads.update", { title })}
                      busy={working}
                      onPress={() => void refresh(d)}
                      testID={`download-update-${d.slug}`}
                    />
                    <Button
                      variant="secondary"
                      label={t("downloads.removeShort")}
                      spokenLabel={t("downloads.remove", { title })}
                      testID={`download-remove-${d.slug}`}
                      onPress={() => {
                        removeDownload(d.type, d.slug);
                        announce(t("downloads.removed", { title }));
                      }}
                    />
                  </ButtonRow>
                </View>
              </View>
            );
          })}
        </GroupedList>
      ) : null}
      {items.length ? (
        <View style={{ padding: space.gutter }}>
          <Notice text={t("downloads.airplane")} />
        </View>
      ) : null}
    </Screen>
  );
}
