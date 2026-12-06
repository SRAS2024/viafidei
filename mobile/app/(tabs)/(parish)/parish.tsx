import { useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { BottomTabBarHeightContext } from "expo-router/js-tabs";
import { use, useCallback, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, useWindowDimensions, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail, ParishBody } from "@/api/types";
import { Accordion, Button, EmptyState, Notice, Screen, Skeleton } from "@/components";
import { useT } from "@/i18n";
import { MyParishCard } from "@/parish/MyParishCard";
import { ParishChooser, WithdrawnNotice } from "@/parish/ParishChooser";
import { ParishWebView, parishWebHeight } from "@/parish/ParishWebView";
import { takeNowYours } from "@/parish/nowYours";
import { useOnline } from "@/parish/online";
import { useOpenOutside } from "@/parish/openOutside";
import { parishWebState, type ParishWebState } from "@/parish/state";
import { PARISH_WEB_IN_APP } from "@/parish/web/config";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { checkMyParish } from "@/screens/myParish";
import { useSettings, type MyParish } from "@/store/settings";
import { useSafeInsets, useWindowClass } from "@/theme/layout";
import { layout, space } from "@/theme/tokens";

/**
 * The Parish tab (DESIGN-1.1 §6): the My parish card, and the parish's own website right
 * under it, locked to that site. Without a parish, choosing one (Parishes near me, search).
 * States: A choose (A′ with the "no longer listed" notice), B the website, C no website,
 * D can't show it here (Open website), D′ a social or link page (opens in the browser),
 * E offline.
 *
 * Two panes only on an expanded window (the card and other parishes in a 360 pt pane, the
 * site beside it); a medium window keeps the phone's order: card, host line, toolbar, site.
 */

/** Two panes from this window class (DESIGN-1.1 §4.4: the 360 pt pane on expanded only). */
const PANES = "expanded" as const;

/**
 * The site's height while the page around it scrolls (large text, where the card and the
 * host line take much of the screen): 60% of the room between the bars, at least 320.
 */
function useParishWebHeight(): number {
  const { height } = useWindowDimensions();
  const insets = useSafeInsets();
  // Android's navigation bar reports its height; iOS's tab bar floats over the content.
  const tabBar = use(BottomTabBarHeightContext) ?? (Platform.OS === "android" ? 80 : 50);
  return parishWebHeight(height, insets.top + insets.bottom, tabBar);
}

/**
 * True from the first time this page is on screen. iOS mounts every tab at launch (the
 * system's tab bar), so without it the parish's site loaded behind Today at every launch, in a
 * web view that was not on screen (its first load ended as "can't show"); now it starts when the
 * person opens the Parish tab, and stays while they go elsewhere.
 */
function useOpenedOnce(): boolean {
  const focused = useIsFocused();
  const [opened, setOpened] = useState(focused);
  // Kept from an earlier render (React's own pattern for it): once opened, always opened.
  if (focused && !opened) setOpened(true);
  return opened || focused;
}

export default function ParishScreen() {
  const myParish = useSettings((s) => s.myParish);
  // "Change parish": the chooser, until another parish is chosen (or Keep my parish).
  const [changingFrom, setChangingFrom] = useState<string | null>(null);
  // Checked while the tab is shown: under a parish page opened from a link, this page is
  // mounted but hidden, and that page answers for the parish itself.
  useFocusEffect(
    useCallback(() => {
      if (myParish) void checkMyParish(myParish);
    }, [myParish]),
  );
  if (!myParish || changingFrom === myParish.id) {
    return <ChooseState key="choose" keeping={myParish ? () => setChangingFrom(null) : null} />;
  }
  return (
    <MineState key={myParish.id} parish={myParish} onChange={() => setChangingFrom(myParish.id)} />
  );
}

/** State A (and A′): choosing a parish. */
function ChooseState({ keeping }: { keeping: (() => void) | null }) {
  const t = useT();
  const notice = useSettings((s) => s.parishNotice);
  const myParish = useSettings((s) => s.myParish);
  const { choose } = useLocalSearchParams<{ choose?: string }>();
  const { multiColumn, windowClass } = useWindowClass();
  const twoPanes = multiColumn && windowClass === PANES;
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const chooser = (
    <>
      {notice && !myParish ? (
        <WithdrawnNotice notice={notice} searchRef={searchRef} chooseNow={choose === "1"} />
      ) : null}
      <ParishChooser searchRef={searchRef} />
      {keeping ? (
        <View style={{ alignItems: "center", paddingTop: space.tight }}>
          <Button
            variant="quiet"
            label={t("parish.cancelChange")}
            testID="parish-keep"
            onPress={keeping}
          />
        </View>
      ) : null}
    </>
  );
  return (
    <Screen
      title={t("parish.choose.title")}
      lede={t("parish.choose.lede")}
      largeTitle
      testID="screen-parish"
      {...(twoPanes
        ? {
            columns: {
              left: chooser,
              right: <EmptyState text={t("parish.emptyRight")} testID="parish-empty-right" />,
              leftWidth: layout.pane,
              minClass: PANES,
            },
          }
        : { children: chooser })}
    />
  );
}

/** States B–E: the chosen parish, its card, and its website (or why it is not shown here). */
function MineState({ parish, onChange }: { parish: MyParish; onChange: () => void }) {
  const t = useT();
  const router = useNav();
  const online = useOnline();
  const openOutside = useOpenOutside();
  const { multiColumn, windowClass, fontScale } = useWindowClass();
  const twoPanes = multiColumn && windowClass === PANES;
  // Large text on a phone (and a tablet's single column): the page scrolls, and the site
  // keeps a height of its own under the card, the host line and the toolbar.
  const scrolling = !twoPanes && fontScale > 1.3;
  const webHeight = useParishWebHeight();
  const opened = useOpenedOnce();
  const headingRef = useRef<ViewRef>(null);
  const detail = useApiResource<ItemDetail<ParishBody>>(
    `/items/parish/${encodeURIComponent(parish.slug)}`,
  );
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const body = detail.data?.body ?? null;
  const state = parishWebState({
    body,
    loading: detail.status === "loading",
    online,
    failed: failedUrl !== null && failedUrl === body?.website?.url,
    inApp: PARISH_WEB_IN_APP,
  });

  // "{name} is now your parish", said after the parish's name (the heading) is focused.
  useFocusEffect(
    useCallback(() => {
      const name = takeNowYours(parish.id);
      return name ? announceAfterClosing(t("parish.nowYours", { name })) : undefined;
    }, [parish.id, t]),
  );

  const openPage = () =>
    router.push(
      pathForItem({ type: "parish", slug: parish.slug, title: parish.title }) ?? "/parish",
    );
  const website = body?.website?.url ?? null;
  const card = (expanded: boolean) => (
    <MyParishCard
      parish={parish}
      body={body}
      websiteUrl={website}
      expanded={expanded}
      headingRef={headingRef}
      onOpenPage={openPage}
      onChange={onChange}
    />
  );
  const web =
    state.kind !== "web" ? null : opened ? (
      <ParishWebView
        key={state.url}
        parishName={parish.title}
        startUrl={state.url}
        scope={state.scope}
        onCantShow={() => setFailedUrl(body?.website?.url ?? state.url)}
        webHeight={scrolling ? webHeight : undefined}
      />
    ) : (
      // Its place, until the tab is first opened (the page around it is already laid out).
      <View style={scrolling ? { height: webHeight } : { flex: 1 }} testID="parish-web-waiting" />
    );
  const retry = () => {
    setFailedUrl(null);
    detail.reload();
  };
  const other = (
    <StateContent state={state} onChange={onChange} openOutside={openOutside} retry={retry} />
  );

  if (twoPanes) {
    return (
      <Screen
        title={parish.title}
        titleHidden
        headingRef={headingRef}
        scroll={web ? "fill" : true}
        testID="screen-parish"
        columns={{
          left: (
            <>
              {card(true)}
              <OtherParishes />
            </>
          ),
          right: <View style={{ flex: 1, minHeight: 320 }}>{web ?? other}</View>,
          leftWidth: layout.pane,
          minClass: PANES,
        }}
      />
    );
  }
  if (web) {
    return (
      <Screen
        title={parish.title}
        titleHidden
        headingRef={headingRef}
        scroll={scrolling ? true : "fill"}
        testID="screen-parish"
      >
        {card(false)}
        {web}
      </Screen>
    );
  }
  return (
    <Screen title={parish.title} titleHidden headingRef={headingRef} testID="screen-parish">
      {card(true)}
      {other}
    </Screen>
  );
}

/** What shows in place of the website (states C, D, D′, E; and while the page loads). */
function StateContent({
  state,
  onChange,
  openOutside,
  retry,
}: {
  state: ParishWebState;
  onChange: () => void;
  openOutside: (url: string) => void;
  retry: () => void;
}) {
  const t = useT();
  switch (state.kind) {
    case "loading":
      return <Skeleton what={t("tabs.parish")} rows={4} />;
    case "offline":
      return (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone="offline"
            text={t("account.offline")}
            testID="parish-offline"
            action={
              <Button
                variant="secondary"
                label={t("parish.web.tryAgain")}
                testID="parish-retry"
                onPress={retry}
              />
            }
          />
        </View>
      );
    case "unknown":
      // A server from before websites (§6.6): the card alone, no sentence.
      return null;
    case "none":
      return (
        <EmptyState
          text={t("parish.web.none")}
          testID="parish-no-website"
          action={
            <Button variant="secondary" label={t("parish.changeParish")} onPress={onChange} />
          }
        />
      );
    case "cantShow":
      return (
        <EmptyState
          text={t("parish.web.cantShow")}
          testID="parish-cant-show"
          action={
            <View style={{ gap: space.tight }}>
              <Button
                label={t("parish.web.open")}
                hint={t("common.opensBrowser")}
                testID="parish-open-website"
                onPress={() => openOutside(state.url)}
              />
              <Button
                variant="secondary"
                label={t("parish.web.tryAgain")}
                testID="parish-retry"
                onPress={retry}
              />
            </View>
          }
        />
      );
    case "elsewhere":
      return (
        <EmptyState
          text={t("parish.web.elsewhere", { host: state.host })}
          testID="parish-elsewhere"
          action={
            <Button
              label={t("parish.web.open")}
              hint={t("common.opensBrowser")}
              testID="parish-open-website"
              onPress={() => openOutside(state.url)}
            />
          }
        />
      );
    case "web":
      return null;
  }
}

/** Tablets: Parishes near me and search under the card, folded until wanted. */
function OtherParishes() {
  const t = useT();
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide }}>
      <Accordion title={t("parish.otherParishes")}>
        <ParishChooser searchRef={searchRef} />
      </Accordion>
    </View>
  );
}
