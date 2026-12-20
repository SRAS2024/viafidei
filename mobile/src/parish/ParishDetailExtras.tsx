import type { ReactElement } from "react";
import { View } from "react-native";

import { announce, HEADING_WAIT_MAX_MS, useVoiceFor } from "@/a11y";
import { hushUntilNamed } from "@/a11y/hush";
import type { ItemDetail, ParishBody } from "@/api/types";
import { askFirst, Box, Focusable, ItemActions, Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { openExternal } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { myParishFrom } from "@/screens/myParish";
import { useSettings, type MyParish } from "@/store/settings";
import { useTheme } from "@/theme";
import { site, space } from "@/theme/tokens";
import { mapsLink } from "./MyParishCard";
import { noteNowYours } from "./nowYours";

/**
 * Set as my parish (1.2, E7): the app's box in the website's style, in a parish page's row of
 * boxes right after Save (the owner likened it to the website's Favorite box, Save since 1.5) and on each
 * card of the parish list (there `named`: "Set {name} as my parish" is said,
 * so each card's box says which parish it sets). A toggle button that is on for the parish
 * this phone keeps as its own, drawn and named "My Parish" then. Setting it goes to the first
 * page of the My Parish tab, where the parish's card and website now show, from whatever tab it
 * was pressed in (what was open in another tab stays as it was).
 * Its name is focused there first, then "{name} is now your parish" is said. Taking it away
 * asks first.
 */
export function SetParishBox({ parish, named = false }: { parish: MyParish; named?: boolean }) {
  const t = useT();
  const router = useNav();
  const myParish = useSettings((s) => s.myParish);
  const setMyParish = useSettings((s) => s.setMyParish);
  const pinned = myParish?.id === parish.id || myParish?.slug === parish.slug;
  const makeMine = () => {
    // 1.5 round 7 (Android final N1): nothing of the app in TalkBack's reach until the Parish
    // tab's page is named, the tab bar's own change included ("My Parish" was said first).
    hushUntilNamed(HEADING_WAIT_MAX_MS);
    // Noted first: the Parish tab's page for it is made as it is set, and reads it then
    // (app/(tabs)/(parish)/parish.tsx: named at once on Android).
    noteNowYours(parish.id, parish.title);
    setMyParish(parish);
    haptics.success();
    router.navigate("/parish");
  };
  return (
    <Box
      testID={named ? `pin-parish-${parish.slug}` : "pin-parish"}
      // The drawn words begin the spoken name (Voice Control finds it by them): "Set as my
      // parish" ("Set as my parish: {name}" on a card), and once it is on, "My Parish" (only
      // one parish can be, so a card needs no name then).
      label={pinned ? t("tabs.myParish") : t("box.setParish")}
      spokenLabel={!pinned && named ? t("box.setParishNamed", { name: parish.title }) : undefined}
      pressed={pinned}
      hint={pinned ? t("box.setParishOnHint") : t("box.setParishHint")}
      onPress={() => {
        if (!pinned) {
          makeMine();
          return;
        }
        askFirst(t, {
          title: t("box.removeParishConfirm"),
          yes: t("site:save.remove"),
          onYes: () => {
            setMyParish(null);
            announce(t("box.parishRemoved", { name: parish.title }));
          },
        });
      }}
    />
  );
}

/**
 * A parish's page under its name, as the website's parish page (ParishCard "detail"): the
 * address ruled off as its one set of facts, then the row of boxes (Get directions, or Look
 * it up in Maps for a listing without a confirmed street, in the website's filled blue with
 * its pin; Share; Save; then the app's Set as my parish, beside Save), then the
 * OpenStreetMap credit its licence asks for. ItemScreen draws it inside the page's header,
 * under the name and the kind of church.
 */
export function ParishDetailExtras({
  d,
  url,
  path,
}: {
  d: ItemDetail<ParishBody>;
  url?: string;
  path: string;
}): ReactElement {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const voice = useVoiceFor();
  const b = d.body;
  // The website's one main action: directions to a confirmed address, else a Maps search for
  // the parish's name and town ("Look it up in Maps").
  const maps = mapsLink(b.directions);
  const search = maps ? null : mapsLink(b.mapsSearch);
  // The map credit in the reader's language (OpenStreetMap accepts a translated credit);
  // any other source's own words as the API sends them.
  const credit = b.attribution
    ? /openstreetmap/i.test(`${b.attribution.text} ${b.attribution.url}`)
      ? t("parish.mapCredit")
      : b.attribution.text
    : null;
  return (
    <View style={{ gap: space.close }} testID="parish-detail">
      {b.nameOriginal ? (
        <Text variant="lede" tone="soft" lang={b.nameLang ?? undefined}>
          {b.nameOriginal}
        </Text>
      ) : null}
      {b.addressLines?.length ? (
        // The website's .vf-address on a parish page: the address alone between its rules, at
        // the body's size. "Address" is spoken before it, not drawn.
        <View
          accessible
          accessibilityLabel={t("explore.fact", {
            label: t("parish.address"),
            value: b.addressLines.join(", "),
          })}
          accessibilityLanguage={voice(b.addressLang)}
          testID="parish-address"
          style={{
            marginTop: space.tight,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: colors.rule,
            paddingVertical: 12,
          }}
        >
          <Text variant="factValue" lang={b.addressLang ?? undefined}>
            {b.addressLines.join("\n")}
          </Text>
        </View>
      ) : null}
      <View style={{ marginTop: site.actionsTop - space.close }}>
        <ItemActions
          item={{ id: d.id, type: d.type, slug: d.slug, title: d.title, subtitle: d.subtitle }}
          url={url}
          path={path}
          after={<SetParishBox parish={myParishFrom(d)} />}
        >
          {maps ? (
            <Box
              variant="primary"
              icon="pin"
              label={t("parish.directions")}
              spokenLabel={t("parishes.directionsTo", { name: d.title })}
              hint={t("parish.directionsHint")}
              onPress={() => openExternal(maps)}
              testID="directions"
            />
          ) : search ? (
            <Box
              variant="primary"
              icon="pin"
              label={t("parishes.mapsSearch")}
              spokenLabel={t("parishes.mapsSearchFor", { name: d.title })}
              hint={t("parishes.mapsSearchHint")}
              onPress={() => openExternal(search)}
              testID="maps-search"
            />
          ) : null}
        </ItemActions>
      </View>
      {b.attribution && credit ? (
        <Focusable
          accessibilityRole="link"
          accessibilityLabel={credit}
          accessibilityHint={t("common.opensBrowser")}
          onPress={() => openExternal(b.attribution!.url)}
          style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
            {credit}
          </Text>
        </Focusable>
      ) : null}
    </View>
  );
}
