import { Alert } from "react-native";

import { useLocale, useT, type MessageKey } from "@/i18n";
import { useNav } from "@/routes/nav";
import { celebrationWords } from "@/screens/dayWords";
import { formatDate } from "@/screens/time";
import { readingKey, useSavedReadings, type SavedReading } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";
import { CardFoot, DangerLink, EntryCard } from "./EntryCard";
import { useRemovableCard } from "./removal";

/**
 * Pure and tested: where a saved reading opens: the calendar at its day, at the readings, in the
 * Church (and Mass) it was saved under, whatever Church the calendar is set to now.
 */
export function savedReadingHref(r: SavedReading): string {
  const query = [
    `date=${r.date}`,
    ...(r.mass ? [`mass=${encodeURIComponent(r.mass)}`] : []),
    ...(r.variant ? [`variant=${encodeURIComponent(r.variant)}`] : []),
    "part=readings",
    `church=${encodeURIComponent(r.church)}`,
  ];
  return `/calendar?${query.join("&")}`;
}

/** A saved reading's card id (tests, the cursor after a removal). */
export const savedReadingId = (r: SavedReading): string => readingKey(r);

/**
 * A saved reading in Saved › Saved Readings (1.3): the day's name ("Second Sunday of Advent"),
 * the date under it, and the Church when it is not the one the calendar is set to; it opens the
 * readings on the calendar. Remove (red, at the foot; the card's action for the screen reader)
 * asks first.
 */
export function SavedReadingCard({ r }: { r: SavedReading }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const church = useSettings((s) => s.church);
  const remove = useSavedReadings((s) => s.remove);
  const removal = useRemovableCard(savedReadingId(r));
  const date = formatDate(r.date, locale, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  // The account keeps the day's name as the website gave it, in English; it is said here in the
  // language the card is read in.
  const name = celebrationWords(t, r.title.trim(), "en");
  const title = name.text || date;
  const lines = [
    title === date ? null : date,
    r.church === church ? null : t(`church.${r.church}` as MessageKey),
  ];
  const confirm = () =>
    Alert.alert(t("savedReadings.removeAsk"), title, [
      { text: t("site:save.cancel"), style: "cancel" },
      {
        text: t("site:save.remove"),
        style: "destructive",
        onPress: () => {
          remove(r);
          removal.removed(t("savedReadings.removed", { title }));
        },
      },
    ]);
  const testID = `saved-reading-${r.date}-${r.church}${r.mass ? `-${r.mass}` : ""}${r.variant ? `-${r.variant}` : ""}`;
  return (
    <EntryCard
      testID={testID}
      focusRef={removal.ref}
      title={title}
      titleLang={name.text ? name.lang : undefined}
      lines={lines}
      onOpen={() => nav.push(savedReadingHref(r))}
      openHint={t("savedReadings.openHint")}
      actions={[{ name: "remove", label: t("savedReadings.action.remove"), onPress: confirm }]}
      foot={
        <CardFoot
          end={
            <DangerLink
              label={t("favorites.removeShort")}
              spokenLabel={t("savedReadings.removeNamed", { title })}
              testID={`${testID}-remove`}
              onPress={confirm}
            />
          }
        />
      }
    />
  );
}
