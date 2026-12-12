import { useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { TextInput, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import type { ApiError } from "@/api/errors";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail, ParishBody } from "@/api/types";
import {
  Button,
  EmptyState,
  Eyebrow,
  Notice,
  PageFailure,
  Screen,
  Skeleton,
  Text,
} from "@/components";
import { useT } from "@/i18n";
import { askChangeOrRemove, MANAGE_PATH, removeMyParish, useParishChange } from "@/parish/manage";
import { MyParishCard } from "@/parish/MyParishCard";
import { ParishChooser, WithdrawnNotice } from "@/parish/ParishChooser";
import { ParishWebView } from "@/parish/ParishWebView";
import { takeNowYours } from "@/parish/nowYours";
import { useOnline } from "@/parish/online";
import { useOpenOutside } from "@/parish/openOutside";
import { parishWebState, type ParishWebState } from "@/parish/state";
import { PARISH_WEB_IN_APP } from "@/parish/web/config";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { checkMyParish, noteWithdrawn } from "@/screens/myParish";
import { useSettings, type MyParish } from "@/store/settings";
import { space } from "@/theme/tokens";

/**
 * My Parish, the second tab (1.2, owner): the parish's own website and nothing else, under a
 * slim bar with a back arrow at the top left and the parish's name at the top centre. The
 * back arrow asks "Do you want to change or remove this as your parish?" (Cancel, Confirm);
 * Confirm opens the management page (app/(tabs)/(parish)/parish-manage.tsx). Without a
 * website (none listed, one that can't be shown here, one that is a social page, offline),
 * the parish as the website's parish card with Choose another parish and Remove as my
 * parish; without a parish, choosing one (Parishes near me, search) in the website's look.
 *
 * States (DESIGN-1.1 §6.1, unchanged): A choose (A′ with the "no longer listed" notice),
 * B the website, C no website, D can't show it here (Open website), D′ a social or link page
 * (opens in the browser), E offline.
 */

/**
 * True from the first time this page is on screen. iOS mounts every tab at launch (the
 * system's tab bar), so without it the parish's site loaded behind Explore at every launch, in
 * a web view that was not on screen (its first load ended as "can't show"); now it starts when
 * the person opens the My Parish tab, and stays while they go elsewhere.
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
  // "Choose another parish": the chooser, until another parish is chosen (or Keep my parish).
  const changingFrom = useParishChange((c) => c.from);
  // Another parish chosen (or none kept): the change is over.
  useEffect(() => {
    if (changingFrom && myParish?.id !== changingFrom) useParishChange.getState().end();
  }, [changingFrom, myParish?.id]);
  // Checked while the tab is shown: under a parish page opened from a link, this page is
  // mounted but hidden, and that page answers for the parish itself.
  useFocusEffect(
    useCallback(() => {
      if (myParish) void checkMyParish(myParish);
    }, [myParish]),
  );
  if (!myParish || changingFrom === myParish.id) {
    return (
      <ChooseState
        key="choose"
        keeping={myParish ? () => useParishChange.getState().end() : null}
      />
    );
  }
  return <MineState key={myParish.id} parish={myParish} />;
}

/**
 * State A (and A′): choosing a parish, opened as the website's parish directory is
 * (src/app/parishes: "Find a parish" over the title, the lede, the locator, the search, then
 * the cards).
 */
function ChooseState({ keeping }: { keeping: (() => void) | null }) {
  const t = useT();
  const notice = useSettings((s) => s.parishNotice);
  const myParish = useSettings((s) => s.myParish);
  const { choose } = useLocalSearchParams<{ choose?: string }>();
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const headingRef = useRef<ViewRef>(null);
  return (
    <Screen
      title={t("parish.choose.title")}
      titleHidden
      headingRef={headingRef}
      testID="screen-parish"
    >
      {/* .vf-page-hero: the eyebrow, the title and the lede, centred. */}
      <View
        style={{
          alignItems: "center",
          paddingHorizontal: space.gutter,
          paddingTop: space.close,
          paddingBottom: space.tight,
          gap: space.tight,
        }}
      >
        <Eyebrow align="center">{t("parish.search")}</Eyebrow>
        <View
          ref={headingRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={t("parish.choose.title")}
          testID="parish-choose-title"
        >
          <Text
            variant="pageTitle"
            style={{ textAlign: "center" }}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
          >
            {t("parish.choose.title")}
          </Text>
        </View>
        <Text
          variant="lede"
          tone="soft"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {t("parish.choose.lede")}
        </Text>
      </View>
      {notice && !myParish ? (
        <WithdrawnNotice notice={notice} searchRef={searchRef} chooseNow={choose === "1"} />
      ) : null}
      {keeping ? (
        <View style={{ alignItems: "center" }}>
          <Button
            variant="quiet"
            label={t("parish.cancelChange")}
            testID="parish-keep"
            onPress={keeping}
          />
        </View>
      ) : null}
      <ParishChooser searchRef={searchRef} />
    </Screen>
  );
}

/** States B–E: the chosen parish's website, or its card and why the website is not shown. */
function MineState({ parish }: { parish: MyParish }) {
  const t = useT();
  const router = useNav();
  const online = useOnline();
  const openOutside = useOpenOutside();
  const opened = useOpenedOnce();
  const headingRef = useRef<ViewRef>(null);
  const detail = useApiResource<ItemDetail<ParishBody>>(
    `/items/parish/${encodeURIComponent(parish.slug)}`,
    { keep: true },
  );
  // Its page says it is out of the directory: the parish leaves this tab, with its own words (A′),
  // once the tab is shown (as checkMyParish).
  const gone = detail.error?.code === "withdrawn" ? detail.error : null;
  useFocusEffect(
    useCallback(() => {
      if (gone) noteWithdrawn("parish", parish.slug, gone.reason ?? null);
    }, [gone, parish.slug]),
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
  const ask = () => askChangeOrRemove(t, () => router.push(MANAGE_PATH));
  const retry = () => {
    setFailedUrl(null);
    detail.reload();
  };

  // B (and while the parish's page loads, which is most often B): literally just the
  // website under the slim bar.
  if (state.kind === "web" || state.kind === "loading") {
    return (
      <Screen
        key="web"
        header="stack"
        backShown
        onBack={ask}
        // Back asks first (P2): the screen reader says so before it is pressed.
        backHint={t("myParish.backHint")}
        title={parish.title}
        titleHidden
        scroll="fill"
        headingRef={headingRef}
        testID="screen-parish"
      >
        {state.kind === "web" && opened ? (
          <ParishWebView
            key={state.url}
            parishName={parish.title}
            startUrl={state.url}
            scope={state.scope}
            headingRef={headingRef}
            onManage={ask}
            onCantShow={() => setFailedUrl(body?.website?.url ?? state.url)}
          />
        ) : (
          <>
            <View
              ref={headingRef}
              accessible
              accessibilityRole="header"
              accessibilityLabel={parish.title}
              testID="parish-web-heading"
              style={{ height: 1, alignSelf: "stretch" }}
            />
            {state.kind === "loading" ? (
              <Skeleton what={t("tabs.myParish")} rows={4} />
            ) : (
              // Its place, until the tab is first opened (the page around it is laid out).
              <View style={{ flex: 1 }} testID="parish-web-waiting" />
            )}
          </>
        )}
      </Screen>
    );
  }
  return (
    <Screen
      key="card"
      title={parish.title}
      titleHidden
      headingRef={headingRef}
      testID="screen-parish"
    >
      <MyParishCard
        parish={parish}
        body={body}
        headingRef={headingRef}
        onOpenPage={openPage}
        onChoose={() => useParishChange.getState().begin(parish.id)}
        onRemove={() => removeMyParish(t, parish)}
      />
      <StateContent
        state={state}
        openOutside={openOutside}
        retry={retry}
        // Said as the tab is opened, never from behind another one.
        error={gone || !opened ? null : detail.error}
      />
    </Screen>
  );
}

/** What shows under the card in place of the website (states C, D, D′, E). */
function StateContent({
  state,
  openOutside,
  retry,
  error,
}: {
  state: ParishWebState;
  openOutside: (url: string) => void;
  retry: () => void;
  /** Why the parish's page, which names its website, is not here. */
  error: ApiError | null;
}) {
  const t = useT();
  switch (state.kind) {
    case "offline":
      return (
        <View style={{ padding: space.gutter, paddingTop: space.wide }}>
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
    case "none":
      return <EmptyState text={t("parish.web.none")} testID="parish-no-website" />;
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
    case "unknown":
      // From a server from before websites (§6.6) the card stands alone, without a sentence.
      return error ? (
        <View style={{ padding: space.gutter, paddingTop: space.wide }}>
          <PageFailure error={error} reload={retry} testID="parish-not-loaded" />
        </View>
      ) : null;
    case "loading":
    case "web":
      return null;
  }
}
