import { useEffect, useState, type ReactNode } from "react";
import { Platform, Share, View } from "react-native";

import { announce } from "@/a11y";
import { promptAgreement } from "@/account/agreementPrompt";
import { usePlayer, type PrayAlongTarget } from "@/audio";
import { magicTapProps } from "@/audio/magicTap";
import type { ItemType } from "@/api/types";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import {
  completeDownloads,
  downloadFailure,
  downloadItem,
  downloadedHere,
  useDownloads,
  useReaderLocale,
} from "@/offline/downloads";
import {
  civil,
  hasEnded,
  HOURS,
  novenaEnd,
  prayedItemType,
  type HourKey,
  type Reminder,
} from "@/reminders/model";
import { askToRemind } from "@/reminders/ask";
import { todayHere, useToday } from "@/reminders/useToday";
import { formatDate } from "@/screens/time";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useFavorites, useIsFavorite } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { site } from "@/theme/tokens";
import { askFirst } from "./askFirst";
import { Box, BoxRow } from "./Boxes";
import { PrayAlongBox, PrayAlongNote, usePrayAlongUnderWay } from "./PrayAlongPlayer";
import { formatTime } from "./TimeStepper";

/** Only etviafidei.com links are shared (a payload's URL is checked, never trusted). */
export function shareUrl(url: string | undefined, fallbackPath: string): string {
  if (url && /^https:\/\/(www\.)?etviafidei\.com\//.test(url)) return url;
  return `https://etviafidei.com${fallbackPath}`;
}

type Item = { id: string; type: ItemType; slug: string; title: string; subtitle?: string };

/** Share: the page's etviafidei.com address (the website's Share, "Share Hail Mary"). */
export function ShareBox({ title, link }: { title: string; link: string }) {
  const t = useT();
  return (
    <Box
      icon="share"
      label={t("common.share")}
      spokenLabel={t("site:share.item", { title })}
      hint={t("item.shareHint")}
      testID="share"
      onPress={() => void Share.share({ message: link, url: link, title })}
    />
  );
}

/** Android: the Save box is a button named by how it stands, and TalkBack says its new name. */
const saysItsName = (): boolean => Platform.OS === "android";

/**
 * Save (1.5; "Favorite" until 1.4, which the owner retired): "Save", then "Saved" filled blue,
 * the words the Save readings box draws too. Taking a saved page away asks first ("Remove this
 * from your saved content?"). Kept on this phone at once and with the account once the
 * Agreement is accepted. Its names in the code, the store and the API stay "favorite".
 *
 * 1.5 round 4: one press is heard once. On Android it is a plain button named by what it draws
 * (Box `named`): pressed, TalkBack says its new name, "Saved", by itself. Saying "Hail Mary
 * saved." besides, and TalkBack's "on" of a toggle after it, made three in a row. So on Android
 * the app says what was done only where the reader is not on the box then: once the question
 * that removes it has closed, or with the Agreement coming over it. iPhone and iPad keep the
 * toggle and the app's sentence.
 */
export function FavoriteBox({ item }: { item: Item }) {
  const t = useT();
  const fav = useIsFavorite(item.type, item.slug);
  const toggle = useFavorites((s) => s.toggle);
  const flip = () => {
    const on = toggle({
      id: item.id,
      type: item.type,
      slug: item.slug,
      title: item.title,
      subtitle: item.subtitle,
    });
    // Saved: the success feeling (DESIGN-1.1 §9.6); removed: none.
    if (on) haptics.success();
    // The account takes it once the Agreement is accepted, which is shown now (as the
    // website's save button does).
    const account = useAccount.getState();
    const asks = on && Boolean(account.user) && account.agreementRequired;
    if (!saysItsName() || !on || asks) {
      announce(
        on
          ? t("item.favorited", { title: item.title })
          : t("item.unfavorited", { title: item.title }),
      );
    }
    if (asks) promptAgreement("favorite");
  };
  return (
    <Box
      testID="favorite"
      // Named by the word it shows ("Save", then "Saved", with its state on or off), so Voice
      // Control finds it by what is drawn; what a press does is in the hint.
      label={fav ? t("site:common.savedItem") : t("site:common.saveItem")}
      pressed={fav}
      named={saysItsName()}
      hint={fav ? t("item.savedHint") : t("item.favoriteHint")}
      onPress={() => {
        if (!fav) {
          flip();
          return;
        }
        askFirst(t, {
          title: t("item.removeAsk"),
          yes: t("site:save.remove"),
          onYes: flip,
        });
      }}
    />
  );
}

/**
 * Download for offline (pages and their pray-along audio); once downloaded it opens Downloads.
 *
 * 1.5 round 7 (iPhone F3): downloaded while a prayer's audio was being made, it says so, "Text
 * downloaded, audio to follow", and the download is finished by itself (completeDownloads, also as
 * this page opens). Once the audio is on the phone it says "Downloaded" again, but not while a
 * prayer is prayed: TalkBack says a focused element's new name at once, over the prayer; the new
 * name follows once nothing is prayed.
 */
export function DownloadBox({ item }: { item: Item }) {
  const t = useT();
  const router = useNav();
  const key = `${item.type}:${item.slug}`;
  // 1.5.1: downloaded for the language the app is in now, the only one Pray along finds it in; a
  // download in another language offers Download again, in this one (downloadedHere).
  const locale = useReaderLocale();
  const mine = useDownloads((s) => s.items.find((d) => `${d.type}:${d.slug}` === key));
  const downloaded = mine !== undefined && downloadedHere(mine, locale);
  const later = downloaded && mine.audioLater === true;
  const working = useDownloads((s) => s.busy.includes(key));
  const praying = usePlayer((s) => s.state === "playing" || s.state === "waiting");
  // "Audio to follow" stays while a prayer is prayed after the audio came (see above).
  const [held, setHeld] = useState(later);
  if (held !== later && (later || !praying)) setHeld(later);
  const audioLater = downloaded && (later || held);
  // The page opened: a download whose audio waits is looked at again, quietly, when online. Only
  // as it opens: a press of Download that leaves its audio to follow has just downloaded it, and
  // downloading it again at once would ask twice (1.5 round 7 repair).
  useEffect(() => {
    const waits = useDownloads
      .getState()
      .items.some((d) => d.type === item.type && d.slug === item.slug && d.audioLater === true);
    if (waits) void completeDownloads({ type: item.type, slug: item.slug });
  }, [item.type, item.slug]);
  return (
    <Box
      icon="download"
      label={
        audioLater
          ? t("downloads.savedAudioLater")
          : downloaded
            ? t("downloads.saved")
            : t("downloads.download")
      }
      hint={
        audioLater
          ? t("downloads.savedAudioLaterHint")
          : downloaded
            ? t("downloads.savedHint")
            : t("downloads.downloadHint")
      }
      busy={working}
      testID="download"
      onPress={() => {
        if (downloaded) {
          router.push("/downloads");
          return;
        }
        void downloadItem({ type: item.type, slug: item.slug, title: item.title }).then(
          (d) => {
            haptics.success();
            const done = d.audioLater ? "downloads.doneAudioLater" : "downloads.done";
            announce(t(done, { title: item.title }));
          },
          (e: unknown) => {
            haptics.error();
            announce(downloadFailure(t, item.title, e));
          },
        );
      }}
    />
  );
}

/**
 * What "Pray this daily" adds to My Content: an item prayed each day (a prayer, a novena or a
 * devotion: its type gives the page its reminder opens), the Rosary, the Chaplet, or an Hour.
 */
export type DailyTarget =
  | { kind: "prayer"; type: ItemType; slug: string; title: string; id?: string }
  | { kind: "rosary" }
  | { kind: "chaplet" }
  | { kind: "hour"; hourKey: HourKey };

/** Pure and tested: the reminder that already prays this target each day, if any. */
export function dailyReminderFor(items: readonly Reminder[], target: DailyTarget): Reminder | null {
  return (
    items.find((r) => {
      if (!r.enabled) return false;
      if (target.kind === "prayer") {
        return (
          r.kind === "prayer" &&
          r.prayer?.slug === target.slug &&
          prayedItemType(r.prayer.type) === target.type
        );
      }
      if (target.kind === "hour") return r.kind === "hour" && r.hourKey === target.hourKey;
      return r.kind === target.kind;
    }) ?? null
  );
}

/** Pure and tested: whether the target is a novena (prayed for nine days, not every day). */
export function isNovenaTarget(target: DailyTarget): boolean {
  return target.kind === "prayer" && target.type === "novena";
}

/**
 * Pure and tested: the reminder "Pray this daily" adds (8:00 every day; an Hour at its own
 * time). A novena's ("Pray this novena") comes on its nine days only, `today` the first.
 */
export function dailyReminder(
  target: DailyTarget,
  items: readonly Reminder[],
  now = Date.now(),
  today = civil(new Date(now)),
): Reminder {
  if (target.kind === "hour") {
    const hour = HOURS.find((h) => h.key === target.hourKey) ?? HOURS[1]!;
    const kept = items.find((r) => r.kind === "hour" && r.hourKey === target.hourKey);
    return {
      id: `hour-${target.hourKey}`,
      kind: "hour",
      hour: kept?.hour ?? hour.hour,
      minute: kept?.minute ?? hour.minute,
      repeat: { kind: "daily" },
      hourKey: target.hourKey,
      enabled: true,
    };
  }
  return {
    id: `rem-${now.toString(36)}`,
    kind: target.kind,
    enabled: true,
    hour: 8,
    minute: 0,
    repeat: { kind: "daily" },
    prayer:
      target.kind === "prayer"
        ? {
            type: target.type,
            slug: target.slug,
            title: target.title.slice(0, 200),
            ...(target.id ? { id: target.id } : null),
          }
        : undefined,
    ...(isNovenaTarget(target) ? { until: novenaEnd(today) } : null),
  };
}

/**
 * Pray this daily (1.2): one press adds this prayer to the prayers you pray each day in My
 * Content, with a reminder every day at 8:00 (an Hour at its own time), and keeps the prayer
 * on this phone for offline praying. Once added the box is on ("Pray this daily, toggle
 * button, on") and opens that reminder: its time, its days, or Remove.
 */
export function PrayDailyBox({ target }: { target: DailyTarget }) {
  const t = useT();
  const router = useNav();
  const items = useReminders((s) => s.items);
  const save = useReminders((s) => s.save);
  const today = useToday();
  const novena = isNovenaTarget(target);
  const existing = dailyReminderFor(items, target);
  // A novena whose nine days are over may be begun again from here (same time, nine new days).
  const ended = existing !== null && hasEnded(existing, today);
  const on = existing !== null && !ended;
  return (
    <Box
      testID="pray-daily"
      icon="clock"
      label={novena ? t("box.prayNovena") : t("box.prayDaily")}
      pressed={on}
      hint={
        on
          ? t("saved.prayDailyOnHint")
          : novena
            ? t("saved.prayNovenaHint")
            : t("saved.prayDailyHint")
      }
      onPress={async () => {
        if (existing && on) {
          router.push(`/reminders/edit?id=${encodeURIComponent(existing.id)}`);
          return;
        }
        if (!(await askToRemind(t))) return;
        const start = todayHere();
        // Begun again it is reminded of each day, as the box says, also when its reminder was off.
        const r: Reminder = existing
          ? { ...existing, enabled: true, notify: undefined, until: novenaEnd(start) }
          : dailyReminder(target, useReminders.getState().items, Date.now(), start);
        save(r);
        if (target.kind === "prayer") {
          void downloadItem({ type: target.type, slug: target.slug, title: target.title }).catch(
            () => undefined,
          );
        }
        haptics.success();
        const time = formatTime(r.hour, r.minute, t.locale);
        announce(
          r.until !== undefined
            ? t("saved.prayNovenaAdded", {
                time,
                // The day alone ("14 grudnia", "14. Dezember"): it reads right after "until".
                date: formatDate(r.until, t.locale, { month: "long", day: "numeric" }),
              })
            : t("saved.prayDailyAdded", { time }),
        );
      }}
    />
  );
}

/**
 * A page's actions in the website's row of boxes (.vf-detail-actions), under its title, as
 * the website places them: Pray along (the megaphone, with the app's speed box), Share and
 * Save. `children` come first (a parish's Directions); `after` comes last, right after
 * Save (a parish's Set as my parish, which the owner likened to the Favorite box, Save since 1.5).
 * `save` takes Save's place (a sacrament's "+ Baptism", 1.5). The state of a prayer under way
 * is written under the row. The app's other boxes are at the page's foot (FootActions): the
 * owner's rule since 1.0 is the title, then the content, then the actions, except where the
 * website puts a box.
 */
export function ItemActions({
  item,
  url,
  path,
  prayAlong,
  save,
  children,
  after,
}: {
  item: Item;
  url?: string;
  path: string;
  /** The page's pray-along (its megaphone leads the row, as on the website). */
  prayAlong?: { target: PrayAlongTarget; title: string; anchorId?: string } | null;
  /** In the Save box's place (FavoriteBox in the code). */
  save?: ReactNode;
  children?: ReactNode;
  /** Boxes after Save, in the same row. */
  after?: ReactNode;
}) {
  const link = shareUrl(url, path);
  // Magic Tap pauses and resumes the page's prayer while it is under way.
  const underWay = usePrayAlongUnderWay(prayAlong?.target);
  return (
    <View
      style={{ gap: site.actionsGap }}
      testID="item-actions"
      {...(prayAlong ? magicTapProps(underWay) : null)}
    >
      <BoxRow testID="item-actions-row">
        {children}
        {prayAlong ? (
          <PrayAlongBox
            target={prayAlong.target}
            title={prayAlong.title}
            path={path}
            anchorId={prayAlong.anchorId}
          />
        ) : null}
        <ShareBox title={item.title} link={link} />
        {save ?? <FavoriteBox item={item} />}
        {after}
      </BoxRow>
      {prayAlong ? <PrayAlongNote target={prayAlong.target} title={prayAlong.title} /> : null}
    </View>
  );
}

/**
 * The app's own boxes, in the website's look, at the foot of a page (after its content, before
 * its credit lines): Pray this daily (a prayer, the Rosary, the Chaplet), Download for
 * offline, then `children`.
 */
export function FootActions({
  item,
  daily,
  children,
}: {
  item: Item;
  /** What Pray this daily adds; left out where the page is not a prayer to pray each day. */
  daily?: DailyTarget | null;
  children?: ReactNode;
}) {
  const download = item.type !== "parish";
  if (!daily && !download && !children) return null;
  return (
    <BoxRow testID="foot-actions-row">
      {daily ? <PrayDailyBox target={daily} /> : null}
      {download ? <DownloadBox item={item} /> : null}
      {children}
    </BoxRow>
  );
}
