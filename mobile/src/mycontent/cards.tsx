import { announce, spokenTogether } from "@/a11y";
import type { ItemType } from "@/api/types";
import { askFirst, Button } from "@/components";
import { translate, useLocale, useT, type Locale } from "@/i18n";
import { contentLang, lineWords, saysItsKind } from "@/i18n/content";
import { formatNumber } from "@/i18n/format";
import {
  downloadFailure,
  downloadItem,
  downloadTitle,
  removeDownload,
  useDownloads,
  type Download,
} from "@/offline/downloads";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { withdrawnLine } from "@/screens/withdrawn";
import { useFavorites, type Favorite } from "@/store/favorites";
import { CardFoot, DangerLink, EntryCard } from "./EntryCard";
import { kindWords, lineRepeatsTitle } from "./kinds";
import { useRemovableCard } from "./removal";
import { useShownTitle } from "./titles";

/** Pure and tested: a size people can picture ("1.2 MB", "350 KB"; "1,2 Mo" in French). */
export function sizeLabel(bytes: number, locale: Locale): string {
  if (bytes >= 1_000_000) {
    const n = formatNumber(bytes / 1_000_000, locale, { maximumFractionDigits: 1 });
    return translate(locale, "size.mb", { n });
  }
  return translate(locale, "size.kb", {
    n: formatNumber(Math.max(1, Math.round(bytes / 1000)), locale),
  });
}

/** A favorite's or a download's key among My Content's cards (as React's key). */
export const cardKey = (x: { type: string; slug: string }): string => `${x.type}:${x.slug}`;

/**
 * A favorite as the website's favorites card (ContentCard: the name, what kind of page it is,
 * Remove in red at the foot, asked first as the website asks). A withdrawn one stays, says why,
 * opens nothing, and goes at once when removed (as in 1.1).
 *
 * 1.5 round 5 (lane bell): named in the language the app is read in now, as its page is named
 * there (./titles.ts), on the card, in its Remove and in what is asked and said of it; the words
 * it was saved with only until those are known.
 */
export function FavoriteCard({ f: saved }: { f: Favorite }) {
  const t = useT();
  const nav = useNav();
  const removeFavorite = useFavorites((s) => s.remove);
  const removal = useRemovableCard(cardKey(saved));
  const named = useShownTitle(saved, !saved.withdrawn) ?? saved;
  const f: Favorite =
    named.title === saved.title && named.subtitle === saved.subtitle
      ? saved
      : { ...saved, title: named.title, subtitle: named.subtitle };
  const remove = () => {
    removeFavorite(f.type, f.slug);
    removal.removed(t("favorites.removed", { title: f.title }));
  };
  const testID = `favorite-${f.type}-${f.slug}`;
  if (f.withdrawn) {
    const line = withdrawnLine(t, f.withdrawn.reason);
    return (
      <EntryCard
        testID={`favorite-withdrawn-${f.type}-${f.slug}`}
        focusRef={removal.ref}
        title={f.title}
        titleLang={contentLang(t.locale, f)}
        spokenLabel={spokenTogether(f.title, line)}
        spokenValue=""
        lines={[line]}
        actions={[{ name: "remove", label: t("site:profile.saved.remove"), onPress: remove }]}
        foot={
          <CardFoot
            end={
              <DangerLink
                label={t("favorites.removeShort")}
                spokenLabel={t("favorites.removeNamed", { title: f.title })}
                testID={`favorite-remove-${f.type}-${f.slug}`}
                onPress={remove}
              />
            }
          />
        }
      />
    );
  }
  const kind = kindWords(t, f);
  // The line was kept in the words the website had when it was saved, often English.
  const line = lineWords(t, f.subtitle ?? "", f.slug) || null;
  const lines = [lineRepeatsTitle(f.title, kind) || saysItsKind(line, kind) ? null : kind, line];
  const path = pathForItem(f);
  // Asked first, as the website asks before a favorite goes (its ConfirmDialog), in the words
  // the rest of the flow uses (1.5 round 4): saved content, as the Save box asks and as is said
  // once it has gone, never the website's "saved items"; and its yes is the Save box's own
  // (Vietnamese "Xóa", the question's word, not the card's "Bỏ"; the same word elsewhere).
  const confirm = () =>
    askFirst(t, {
      title: t("favorites.removeTitle"),
      body: t("favorites.removeBody", { title: f.title }),
      yes: t("site:save.remove"),
      onYes: remove,
    });
  return (
    <EntryCard
      testID={testID}
      focusRef={removal.ref}
      title={f.title}
      titleLang={contentLang(t.locale, f)}
      lines={lines}
      onOpen={path ? () => nav.push(path) : undefined}
      actions={[{ name: "remove", label: t("site:profile.saved.remove"), onPress: confirm }]}
      foot={
        <CardFoot
          end={
            <DangerLink
              label={t("favorites.removeShort")}
              spokenLabel={t("favorites.removeNamed", { title: f.title })}
              testID={`favorite-remove-${f.type}-${f.slug}`}
              onPress={confirm}
            />
          }
        />
      }
    />
  );
}

/**
 * A download as a card: its title in the reader's language, its size and whether its audio is
 * there, then Update (a box) and Remove (red) at the foot.
 */
export function DownloadCard({ d }: { d: Download }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const busy = useDownloads((s) => s.busy.includes(`${d.type}:${d.slug}`));
  const title = downloadTitle(d, locale);
  const path = pathForItem({ type: d.type as ItemType, slug: d.slug, title });
  const refresh = async () => {
    try {
      await downloadItem(d);
      announce(t("downloads.updated", { title }));
    } catch (e) {
      announce(downloadFailure(t, title, e));
    }
  };
  const removal = useRemovableCard(cardKey(d));
  const remove = () => {
    removeDownload(d.type, d.slug);
    removal.removed(t("downloads.removed", { title }));
  };
  return (
    <EntryCard
      testID={`download-${d.slug}`}
      focusRef={removal.ref}
      title={title}
      titleLang={contentLang(locale, d)}
      lines={[
        [
          sizeLabel(d.bytes, locale),
          d.complete ? t("downloads.withAudio") : t("downloads.audioPending"),
        ].join(" · "),
      ]}
      onOpen={path ? () => nav.push(path) : undefined}
      actions={[
        { name: "update", label: t("downloads.updateShort"), onPress: () => void refresh() },
        { name: "remove", label: t("downloads.removeShort"), onPress: remove },
      ]}
      foot={
        <CardFoot
          end={
            <DangerLink
              label={t("downloads.removeShort")}
              spokenLabel={t("downloads.remove", { title })}
              testID={`download-remove-${d.slug}`}
              onPress={remove}
            />
          }
        >
          {/* The verb is drawn; the card says which page, and the screen reader hears both. */}
          <Button
            variant="secondary"
            label={t("downloads.updateShort")}
            spokenLabel={t("downloads.update", { title })}
            busy={busy}
            onPress={() => void refresh()}
            testID={`download-update-${d.slug}`}
          />
        </CardFoot>
      }
    />
  );
}
