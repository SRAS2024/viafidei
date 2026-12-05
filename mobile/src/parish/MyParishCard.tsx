import { useRef, useState, type ComponentRef, type RefObject } from "react";
import {
  ActionSheetIOS,
  findNodeHandle,
  Platform,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
} from "react-native";

import { spoken, type ViewRef } from "@/a11y";
import type { ParishBody } from "@/api/types";
import {
  Button,
  ButtonRow,
  Eyebrow,
  FieldLabel,
  Focusable,
  ListRow,
  Sheet,
  Text,
} from "@/components";
import { useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import type { MyParish } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Glyph } from "./glyphs";

const CARD_RADIUS = 12;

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

type Choice = "page" | "directions" | "change" | "website";

/**
 * The My parish card (DESIGN-1.1 §6.2). Compact (a phone with the website below it): the
 * eyebrow, the parish's name (the screen's heading) and kind · place, and a ⋯ button for
 * Parish page, Directions, Change parish and Open website in browser. Expanded (no website
 * shown, and on tablets): the address and the same choices as buttons. The four choices are
 * also custom actions on the heading, for VoiceOver's rotor and TalkBack's actions.
 *
 * The name is never cut short with large text (it is the screen's heading); otherwise the
 * compact card gives it two lines. With large text the compact card is the eyebrow and the
 * name alone: kind · place moves into the ⋯ menu (and is said with the name).
 */
export function MyParishCard({
  parish,
  body,
  websiteUrl,
  expanded,
  headingRef,
  onOpenPage,
  onChange,
  testID = "my-parish",
}: {
  parish: MyParish;
  /** The parish's page as last fetched (address and directions), when there is one. */
  body?: ParishBody | null;
  /** The parish's website (the menu's Open website in browser), when there is one. */
  websiteUrl?: string | null;
  expanded: boolean;
  headingRef: RefObject<ViewRef | null>;
  onOpenPage: () => void;
  onChange: () => void;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const [sheet, setSheet] = useState(false);
  const moreRef = useRef<ComponentRef<typeof View>>(null);
  const big = useWindowDimensions().fontScale > 1.3;
  const maps = mapsLink(body?.directions);
  const detail = [parish.designationLabel, parish.place, parish.country]
    .filter(Boolean)
    .join(" · ");
  const address = body?.addressLines?.length ? body.addressLines : null;
  // Large text, compact card: the detail line is in the menu (and in the name's value).
  const detailInMenu = !expanded && big && Boolean(detail);

  const choices: { key: Choice; label: string }[] = [
    { key: "page", label: t("parish.page") },
    ...(maps ? [{ key: "directions" as const, label: t("parish.directions") }] : []),
    { key: "change", label: t("parish.changeParish") },
    ...(websiteUrl ? [{ key: "website" as const, label: t("parish.menu.openWebsite") }] : []),
  ];
  const run = (key: Choice) => {
    if (key === "page") onOpenPage();
    else if (key === "directions" && maps) openExternal(maps);
    else if (key === "change") onChange();
    else if (key === "website" && websiteUrl) openExternal(websiteUrl);
  };
  const openMenu = () => {
    if (Platform.OS === "ios") {
      const labels = [...choices.map((c) => c.label), t("site:common.cancel")];
      const anchor = moreRef.current ? findNodeHandle(moreRef.current) : null;
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: parish.title,
          ...(detailInMenu ? { message: detail } : {}),
          options: labels,
          cancelButtonIndex: labels.length - 1,
          ...(anchor ? { anchor } : {}),
        },
        (i) => {
          const choice = choices[i];
          if (choice) run(choice.key);
        },
      );
      return;
    }
    setSheet(true);
  };

  return (
    <View
      testID={testID}
      style={{
        marginHorizontal: space.gutter,
        marginTop: space.close,
        padding: space.gutter,
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: colors.rule,
        backgroundColor: colors.surfaceCard,
        gap: space.close,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.tight }}>
        <View style={{ flex: 1, gap: space.hair }}>
          <Eyebrow>{t("parish.mine")}</Eyebrow>
          <View
            ref={headingRef}
            accessible
            accessibilityRole="header"
            accessibilityLabel={parish.title}
            accessibilityValue={detailInMenu ? { text: spoken(detail) } : undefined}
            accessibilityActions={choices.map((c) => ({ name: c.key, label: c.label }))}
            onAccessibilityAction={(e: AccessibilityActionEvent) =>
              run(e.nativeEvent.actionName as Choice)
            }
            testID={`${testID}-title`}
          >
            <Text variant="cardTitle" numberOfLines={expanded || big ? undefined : 2}>
              {parish.title}
            </Text>
          </View>
          {detail && !detailInMenu ? (
            <Text variant="meta" tone="faint" accessibilityLabel={spoken(detail)}>
              {detail}
            </Text>
          ) : null}
        </View>
        {expanded ? null : (
          <Focusable
            ref={moreRef}
            testID={`${testID}-more`}
            accessibilityRole="button"
            accessibilityLabel={t("parish.options", { name: parish.title })}
            onPress={openMenu}
            style={({ pressed }) => ({
              width: minTarget,
              height: minTarget,
              marginRight: -space.tight,
              marginTop: -space.hair,
              borderRadius: minTarget / 2,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? colors.surfacePressed : "transparent",
            })}
          >
            <Glyph name="more" size={24} color={colors.ink} />
          </Focusable>
        )}
      </View>
      {expanded ? (
        <>
          {address ? (
            <View
              accessible
              accessibilityLabel={`${t("parish.address")}: ${address.join(", ")}`}
              style={{
                borderTopWidth: 1,
                borderColor: colors.rule,
                paddingTop: space.close,
                gap: 2,
              }}
            >
              <FieldLabel tone="faint" hidden={false}>
                {t("parish.address")}
              </FieldLabel>
              <Text variant="factValue" lang={body?.addressLang ?? undefined}>
                {address.join("\n")}
              </Text>
            </View>
          ) : null}
          <ButtonRow>
            {maps ? (
              <Button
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
          <View style={{ alignItems: "center" }}>
            <Button
              variant="quiet"
              label={t("parish.changeParish")}
              testID="card-change"
              onPress={onChange}
            />
          </View>
        </>
      ) : null}
      <Sheet
        visible={sheet}
        title={parish.title}
        onClose={() => setSheet(false)}
        testID="parish-menu"
      >
        {detailInMenu ? (
          <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
            <Text variant="meta" tone="faint" accessibilityLabel={spoken(detail)}>
              {detail}
            </Text>
          </View>
        ) : null}
        {choices.map((c) => (
          <ListRow
            key={c.key}
            title={c.label}
            role="button"
            testID={`parish-menu-${c.key}`}
            onPress={() => {
              setSheet(false);
              // A page or another app opens once the sheet has gone.
              setTimeout(() => run(c.key), 300);
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}
