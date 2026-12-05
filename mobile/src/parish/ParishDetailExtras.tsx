import type { ReactElement } from "react";
import { Platform, View } from "react-native";

import type { ItemDetail, ParishBody } from "@/api/types";
import { Button, ButtonRow, Eyebrow, FieldLabel, Focusable, Text } from "@/components";
import { useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import { myParishFrom } from "@/screens/myParish";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * A parish's page below its title (S2; 1.0's ParishView, moved here unchanged in M0): the
 * address, Directions, Make this my parish and the OpenStreetMap credit. ItemScreen (S3)
 * renders it in its parish slot.
 */
export function ParishDetailExtras({ d }: { d: ItemDetail<ParishBody> }): ReactElement {
  const t = useT();
  const { colors } = useTheme();
  const b = d.body;
  const myParish = useSettings((s) => s.myParish);
  const setMyParish = useSettings((s) => s.setMyParish);
  const pinned = myParish?.id === d.id || myParish?.slug === d.slug;
  const maps =
    Platform.OS === "ios"
      ? (b.directions?.appleMapsUrl ?? b.directions?.googleMapsUrl)
      : (b.directions?.googleMapsUrl ?? b.directions?.appleMapsUrl);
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
          onPress={() => setMyParish(pinned ? null : myParishFrom(d))}
        />
      </ButtonRow>
      {pinned ? (
        <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
          {t("parish.pinned")}
        </Text>
      ) : null}
      {b.attribution ? (
        <Focusable
          accessibilityRole="link"
          accessibilityLabel={b.attribution.text}
          accessibilityHint={t("common.opensBrowser")}
          onPress={() => openExternal(b.attribution!.url)}
          style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
            {b.attribution.text}
          </Text>
        </Focusable>
      ) : null}
    </View>
  );
}
