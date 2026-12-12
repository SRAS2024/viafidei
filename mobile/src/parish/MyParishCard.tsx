import type { RefObject } from "react";
import { Platform, View, type AccessibilityActionEvent } from "react-native";

import { spoken, useVoiceFor, type ViewRef } from "@/a11y";
import type { ParishBody } from "@/api/types";
import { Button, ButtonRow, Eyebrow, Text } from "@/components";
import { useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import type { MyParish } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { useOpenOutside } from "./openOutside";

/** Pure: the Maps link for this platform (Apple Maps on iOS, Google Maps on Android). */
export function mapsLink(
  directions: ParishBody["directions"] | undefined,
  os: string = Platform.OS,
): string | null {
  if (!directions) return null;
  return os === "ios"
    ? (directions.appleMapsUrl ?? directions.googleMapsUrl ?? null)
    : (directions.googleMapsUrl ?? directions.appleMapsUrl ?? null);
}

type Choice = "page" | "directions" | "choose" | "remove" | "website";

/**
 * My parish in the website's look (src/components/ui/ParishCard.tsx, the parish's own page):
 * the name as the page's heading, what the church is in italics under it, the address ruled
 * off above and below, then Directions and Parish page. Under them, what the owner asked for
 * in 1.2: Choose another parish and Remove as my parish, and Open website in browser when it
 * is given one (the management page, reached from the website's back arrow). Every choice is
 * also an action on the heading, for VoiceOver's rotor and TalkBack's actions.
 *
 * The name is never cut short at any text size: it is the screen's heading.
 */
export function MyParishCard({
  parish,
  body,
  websiteUrl,
  headingRef,
  onOpenPage,
  onChoose,
  onRemove,
  testID = "my-parish",
}: {
  parish: MyParish;
  /** The parish's page as last fetched (address and directions), when there is one. */
  body?: ParishBody | null;
  /** Offered as Open website in browser (the management page). */
  websiteUrl?: string | null;
  headingRef: RefObject<ViewRef | null>;
  onOpenPage: () => void;
  onChoose: () => void;
  onRemove: () => void;
  testID?: string;
}) {
  const t = useT();
  const { colors } = useTheme();
  const voice = useVoiceFor();
  // The parish's website opens as it does from the tab itself.
  const openOutside = useOpenOutside();
  const maps = mapsLink(body?.directions);
  const kind = body?.designationLabel ?? parish.designationLabel ?? null;
  const address = body?.addressLines?.length ? body.addressLines : null;
  // Without the page's address (offline, or not yet loaded): the town and country it was kept with.
  const place = address ? null : [parish.place, parish.country].filter(Boolean).join(", ");

  const choices: { key: Choice; label: string }[] = [
    { key: "page", label: t("parish.page") },
    ...(maps ? [{ key: "directions" as const, label: t("parish.directions") }] : []),
    { key: "choose", label: t("parish.withdrawn.choose") },
    { key: "remove", label: t("parish.unpin") },
    ...(websiteUrl ? [{ key: "website" as const, label: t("parish.menu.openWebsite") }] : []),
  ];
  const run = (key: Choice) => {
    if (key === "page") onOpenPage();
    else if (key === "directions" && maps) openExternal(maps);
    else if (key === "choose") onChoose();
    else if (key === "remove") onRemove();
    else if (key === "website" && websiteUrl) openOutside(websiteUrl);
  };

  return (
    <View
      testID={testID}
      style={{ paddingHorizontal: space.gutter, paddingTop: space.wide, gap: space.close }}
    >
      <View style={{ gap: space.tight }}>
        <Eyebrow>{t("parish.mine")}</Eyebrow>
        <View
          ref={headingRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={parish.title}
          accessibilityLanguage={voice(body?.nameLang)}
          accessibilityActions={choices.map((c) => ({ name: c.key, label: c.label }))}
          onAccessibilityAction={(e: AccessibilityActionEvent) =>
            run(e.nativeEvent.actionName as Choice)
          }
          testID={`${testID}-title`}
        >
          {/* The website's .vf-detail-title: the page title's serif, balanced lines. */}
          <Text
            variant="pageTitle"
            lang={body?.nameLang ?? undefined}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
          >
            {parish.title}
          </Text>
        </View>
        {body?.nameOriginal ? (
          <Text variant="lede" lang={body.nameLang ?? undefined}>
            {body.nameOriginal}
          </Text>
        ) : null}
        {/* .vf-detail-subtitle: what the church is, in the italic serif. */}
        {kind ? (
          <Text variant="lede" italic tone="soft" testID={`${testID}-kind`}>
            {kind}
          </Text>
        ) : null}
        {place ? (
          <Text variant="meta" tone="faint" accessibilityLabel={spoken(place)}>
            {place}
          </Text>
        ) : null}
      </View>
      {/* .vf-address on the parish's page: its one set of facts, ruled off above and below. */}
      {address ? (
        <View
          accessible
          accessibilityLabel={t("explore.fact", {
            label: t("parish.address"),
            value: address.join(", "),
          })}
          accessibilityLanguage={voice(body?.addressLang)}
          testID={`${testID}-address`}
          style={{
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: colors.rule,
            paddingVertical: space.close,
          }}
        >
          <Text variant="factValue" lang={body?.addressLang ?? undefined}>
            {address.join("\n")}
          </Text>
        </View>
      ) : null}
      {/* .vf-detail-actions: directions as the page's one main action. */}
      <ButtonRow>
        {maps ? (
          <Button
            icon="pin"
            label={t("parish.directions")}
            hint={t("parish.directionsHint")}
            testID="card-directions"
            onPress={() => openExternal(maps)}
          />
        ) : null}
        <Button
          variant="secondary"
          label={t("parish.page")}
          testID="card-page"
          onPress={onOpenPage}
        />
      </ButtonRow>
      <View
        style={{
          gap: space.tight,
          marginTop: space.tight,
          paddingTop: space.wide,
          borderTopWidth: 1,
          borderColor: colors.rule,
        }}
        testID={`${testID}-manage`}
      >
        <Button
          variant="secondary"
          block
          label={t("parish.withdrawn.choose")}
          testID="card-choose"
          onPress={onChoose}
        />
        <Button
          variant="secondary"
          block
          label={t("parish.unpin")}
          testID="card-remove"
          onPress={onRemove}
        />
        {websiteUrl ? (
          <View style={{ alignItems: "center" }}>
            <Button
              variant="quiet"
              label={t("parish.menu.openWebsite")}
              hint={t("common.opensBrowser")}
              testID="card-website"
              onPress={() => openOutside(websiteUrl)}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
