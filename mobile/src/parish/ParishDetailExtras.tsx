import { useSegments } from "expo-router";
import type { ReactElement } from "react";
import { View } from "react-native";

import type { ItemDetail, ParishBody } from "@/api/types";
import { Button, ButtonRow, Eyebrow, FieldLabel, Focusable, Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import { currentTab, useNav } from "@/routes/nav";
import { myParishFrom } from "@/screens/myParish";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { mapsLink } from "./MyParishCard";
import { noteNowYours } from "./nowYours";

/**
 * A parish's page below its title (S2; 1.0's ParishView): the address, Directions, Make this
 * my parish and the OpenStreetMap credit. ItemScreen (S3) renders it in its parish slot.
 *
 * Make this my parish (DESIGN-1.1 §6.1) goes to the Parish tab, where the parish's card
 * and website now show: back to the tab's first page when the page was opened in the Parish
 * tab, or over to the Parish tab when it was opened in another (that tab's pages stay as
 * they were). The parish's name is focused there first, then "{name} is now your parish"
 * is said.
 */
export function ParishDetailExtras({ d }: { d: ItemDetail<ParishBody> }): ReactElement {
  const t = useT();
  const { colors } = useTheme();
  const router = useNav();
  const segments = useSegments() as readonly string[];
  const b = d.body;
  const myParish = useSettings((s) => s.myParish);
  const setMyParish = useSettings((s) => s.setMyParish);
  const pinned = myParish?.id === d.id || myParish?.slug === d.slug;
  const maps = mapsLink(b.directions);
  // The map credit in the reader's language (OpenStreetMap accepts a translated credit);
  // any other source's own words as the API sends them.
  const credit = b.attribution
    ? /openstreetmap/i.test(`${b.attribution.text} ${b.attribution.url}`)
      ? t("parish.mapCredit")
      : b.attribution.text
    : null;
  const makeMine = () => {
    const mine = myParishFrom(d);
    setMyParish(mine);
    haptics.success();
    noteNowYours(mine.id, mine.title);
    if (currentTab(segments) === "(parish)") router.dismissTo("/parish");
    else router.navigate("/parish");
  };
  return (
    <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
      {b.nameOriginal ? (
        <Text variant="lede" lang={b.nameLang ?? undefined}>
          {b.nameOriginal}
        </Text>
      ) : null}
      {b.designationLabel ? <Eyebrow>{b.designationLabel}</Eyebrow> : null}
      {b.addressLines?.length ? (
        <View
          accessible
          accessibilityLabel={`${t("parish.address")}: ${b.addressLines.join(", ")}`}
          style={{
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: colors.rule,
            paddingVertical: space.close,
            gap: 2,
          }}
        >
          <FieldLabel tone="faint" hidden={false}>
            {t("parish.address")}
          </FieldLabel>
          <Text variant="factValue" lang={b.addressLang ?? undefined}>
            {b.addressLines.join("\n")}
          </Text>
        </View>
      ) : null}
      <ButtonRow>
        {maps ? (
          <Button
            label={t("parish.directions")}
            hint={t("parish.directionsHint")}
            onPress={() => openExternal(maps)}
            testID="directions"
          />
        ) : null}
        <Button
          variant="secondary"
          testID="pin-parish"
          label={pinned ? t("parish.unpin") : t("parish.pin")}
          hint={pinned ? undefined : t("parish.pinHint")}
          onPress={() => (pinned ? setMyParish(null) : makeMine())}
        />
      </ButtonRow>
      {pinned ? (
        <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
          {t("parish.pinned")}
        </Text>
      ) : null}
      {b.attribution && credit ? (
        <Focusable
          accessibilityRole="link"
          accessibilityLabel={credit}
          accessibilityHint={t("common.opensBrowser")}
          onPress={() => openExternal(b.attribution!.url)}
          style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
            {credit}
          </Text>
        </Focusable>
      ) : null}
    </View>
  );
}
