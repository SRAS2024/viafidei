import { useFocusEffect, useIsFocused, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { TextInput, View } from "react-native";

import { announceAfterClosing, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { ItemDetail, ParishBody } from "@/api/types";
import {
  AnswerProblem,
  Button,
  EmptyState,
  Eyebrow,
  Screen,
  Skeleton,
  Text,
  TryAgain,
} from "@/components";
import { useT } from "@/i18n";
import { askChangeOrRemove, MANAGE_PATH, removeMyParish, useParishChange } from "@/parish/manage";
import { MyParishCard } from "@/parish/MyParishCard";
import { ParishChooser, WithdrawnNotice } from "@/parish/ParishChooser";
import { ParishWebView, type CantShow } from "@/parish/ParishWebView";
import { takeNowYours } from "@/parish/nowYours";
import { onlineNow } from "@/parish/online";
import { useOpenOutside } from "@/parish/openOutside";
import { parishWebState, siteKey, type ParishWebState } from "@/parish/state";
import { PARISH_WEB_IN_APP } from "@/parish/web/config";
import {
  noteFailure,
  noteShown,
  shownLately,
  useParishWeb,
  type WebFailureKind,
} from "@/parish/web/memory";
import type { Scope } from "@/parish/web/policy";
import { failureKind, probeSite, type ProbeAnswer } from "@/parish/web/probe";
import { useQuietRetries } from "@/parish/web/recovery";
import { parseUrl } from "@/parish/web/url";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useBackInFront, useBackOnline } from "@/routes/whenShown";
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
 * States (DESIGN-1.1 §6.1): A choose (A′ with the "no longer listed" notice), B the website,
 * C no website, D can't show it here (Open website), D′ a social or link page (opens in the
 * browser), E offline; 1.5: W, the site is not answering (Open website, Try again).
 *
 * 1.5 (src/parish/state.ts, web/recovery.ts, web/memory.ts): a site that did not answer is never
 * given up for the run. While the tab is shown (and the app in front) it is tried again quietly,
 * by asking the site whether it answers (web/probe.ts), so nothing moves on the screen until it
 * does; the web view loads it then. Try again loads it at once. A site that showed on this phone
 * within 30 days shows before the parish's page has answered. The last failures are kept for
 * Support (support.tsx).
 */

/** How the last try of the site ended, when it failed; `streak`: failures in a row. */
type Failure = { site: string; kind: WebFailureKind; at: number; streak: number };

/** The parish's details are asked for again (quietly) when the phone's copy is this old. */
const DETAILS_FRESH_MS = 24 * 60 * 60 * 1000;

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
  const trusted = useParishWeb((memory) => shownLately(memory, parish.id, Date.now()));
  const [failure, setFailure] = useState<Failure | null>(null);
  const body = detail.data?.body ?? null;
  const state = parishWebState({
    body,
    loading: detail.status === "loading",
    failure,
    trusted,
    inApp: PARISH_WEB_IN_APP,
  });

  // The parish's details, asked for again quietly when this phone has only its copy, or one
  // from more than a day ago (the app may have been kept for days): what is shown stays.
  const fetched = useRef(0);
  useEffect(() => {
    if (detail.data && !detail.copy) fetched.current = Date.now();
  }, [detail.data, detail.copy]);
  const details = useRef({ detail, kind: state.kind });
  useEffect(() => {
    details.current = { detail, kind: state.kind };
  });
  const refreshDetails = useCallback(() => {
    const { detail: now, kind } = details.current;
    // Nothing of it to show: its notice asks again by itself (AnswerProblem).
    if (kind === "unknown" && now.error) return;
    const stale = fetched.current > 0 && Date.now() - fetched.current > DETAILS_FRESH_MS;
    if (now.copy || (now.error && now.error.code !== "withdrawn") || stale) void now.reload();
  }, []);
  useFocusEffect(refreshDetails);
  useBackInFront(refreshDetails);
  useBackOnline(refreshDetails, Boolean(detail.copy || detail.error));

  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  /**
   * A try of the site failed: what that means now (the phone is asked whether it is online only
   * when the site gave no answer at all), and a line in the log Support may be sent.
   */
  const failedNow = async (
    url: string,
    scope: Scope,
    fail: Pick<CantShow, "kind" | "why" | "answered" | "notConnected">,
  ): Promise<WebFailureKind> => {
    const asks = fail.kind === "unreachable" && !fail.answered && !fail.notConnected;
    const kind = failureKind(fail, asks ? await onlineNow() : true);
    if (!live.current) return kind;
    noteFailure(parish.id, { host: parseUrl(url)?.hostname ?? "?", kind, why: fail.why });
    const site = siteKey(scope);
    setFailure((was) => ({
      site,
      kind,
      at: Date.now(),
      streak: was?.site === site ? was.streak + 1 : 1,
    }));
    return kind;
  };

  /** Asks the site quietly whether it answers; it shows again when it does. */
  const ask = async (url: string, scope: Scope, signal?: AbortSignal) => {
    refreshDetails();
    const answer: ProbeAnswer | null = await probeSite(url, [scope], signal);
    if (!answer || signal?.aborted || !live.current) return undefined;
    if (answer.ok) {
      const site = siteKey(scope);
      setFailure((was) => (was?.site === site ? null : was));
      return null;
    }
    return failedNow(url, scope, { ...answer, why: `probe: ${answer.why}`, notConnected: false });
  };

  const waiting = state.kind === "waiting" || state.kind === "offline";
  useQuietRetries({
    waiting,
    failed: failure ? failure.streak - 1 : 0,
    since: failure?.at ?? 0,
    tryNow: async (signal) => {
      if (state.kind === "waiting" || state.kind === "offline") {
        await ask(state.url, state.scope, signal);
      }
    },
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
  const manage = () => askChangeOrRemove(t, () => router.push(MANAGE_PATH));
  /** Try again: the site itself, at once (and the parish's details). */
  const retry = () => {
    setFailure(null);
    return detail.reload();
  };

  // B (and while the parish's page loads, which is most often B): literally just the
  // website under the slim bar.
  if (state.kind === "web" || state.kind === "loading") {
    return (
      <Screen
        key="web"
        header="stack"
        backShown
        onBack={manage}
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
            // One web view for one site: the parish's details coming again never reload it.
            key={siteKey(state.scope)}
            parishName={parish.title}
            startUrl={state.url}
            scope={state.scope}
            headingRef={headingRef}
            onManage={manage}
            onShown={() => noteShown(parish.id, state.url)}
            onCantShow={(why) => void failedNow(state.url, state.scope, why)}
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
      {state.kind === "unknown" && detail.error && detail.error.code !== "withdrawn" ? (
        <View style={{ padding: space.gutter, paddingTop: space.wide }}>
          <AnswerProblem answer={detail} serverWords={t("error.generic")} />
        </View>
      ) : null}
      <StateContent
        state={state}
        openOutside={openOutside}
        retry={retry}
        askOffline={async () => {
          if (state.kind !== "offline") return undefined;
          const now = await ask(state.url, state.scope);
          return now === "offline" ? "offline" : now === null ? null : undefined;
        }}
      />
    </Screen>
  );
}

/** What shows under the card in place of the website (states C, D, D′, E, W). */
function StateContent({
  state,
  openOutside,
  retry,
  askOffline,
}: {
  state: ParishWebState;
  openOutside: (url: string) => void;
  retry: () => Promise<unknown>;
  /** Offline's Try again: the site is asked whether it answers (the card stays meanwhile). */
  askOffline: () => Promise<"offline" | null | undefined>;
}) {
  const t = useT();
  switch (state.kind) {
    case "offline":
      return (
        <View style={{ padding: space.gutter, paddingTop: space.wide }}>
          <TryAgain
            problem="offline"
            tone="offline"
            text={t("account.offline")}
            label={t("parish.web.tryAgain")}
            testID="parish-offline"
            buttonTestID="parish-retry"
            again={askOffline}
            // The site's own page takes its place, and is named (its heading).
            onWorked={() => undefined}
          />
        </View>
      );
    case "waiting":
      // Said once as it comes; the quiet tries say nothing, and change nothing until the site
      // answers. Try again loads it at once.
      return (
        <EmptyState
          live
          text={t("parish.web.notAnswering")}
          testID="parish-waiting"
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
                onPress={() => void retry()}
              />
            </View>
          }
        />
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
                onPress={() => void retry()}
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
    // A server from before websites (§6.6): the card alone, no sentence.
    case "unknown":
    case "loading":
    case "web":
      return null;
  }
}
