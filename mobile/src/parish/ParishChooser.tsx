import * as Location from "expo-location";
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Linking, TextInput, View } from "react-native";

import { announce, spoken, type ViewRef } from "@/a11y";
import { getApiClient } from "@/api";
import { PAGE_WAITS_MS } from "@/api/again";
import { ApiError } from "@/api/errors";
import { usePagedList } from "@/api/paged";
import type { NearPage, ParishSummary } from "@/api/types";
import {
  Button,
  ButtonRow,
  Eyebrow,
  Focusable,
  MoreFailed,
  Notice,
  PageFailure,
  Skeleton,
  Text,
  TextField,
  useAnchors,
} from "@/components";
import { counted, deviceLocaleTags, pluralMessage, useT, type Translate } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { distanceLabel, parishDistance, usesMiles, widenedLine } from "@/screens/distance";
import { nearBusy } from "@/screens/parishes";
import { parishNoticeText } from "@/screens/withdrawn";
import type { ParishNotice } from "@/store/settings";
import { webPanel } from "@/profile/look";
import { dismissParishNotice } from "@/sync/account";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * "Your parish, <name>, is no longer listed", with the reason in words: Choose another parish
 * goes to the search (cursor and keyboard there); Dismiss hides it (and tells the account).
 */
export function WithdrawnNotice({
  notice,
  searchRef,
  chooseNow,
}: {
  notice: ParishNotice;
  searchRef: RefObject<ComponentRef<typeof TextInput> | null>;
  chooseNow: boolean;
}) {
  const t = useT();
  const anchors = useAnchors();
  const choose = () => {
    anchors.jumpTo("parish-search");
    setTimeout(() => searchRef.current?.focus(), 450);
  };
  const asked = useRef(false);
  useEffect(() => {
    if (!chooseNow || asked.current) return;
    asked.current = true;
    const id = setTimeout(choose, 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chooseNow]);
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
      <Notice
        text={parishNoticeText(t, notice)}
        testID="parish-withdrawn"
        action={
          <ButtonRow>
            <Button
              variant="secondary"
              label={t("parish.withdrawn.choose")}
              hint={t("parish.withdrawn.chooseHint")}
              testID="parish-withdrawn-choose"
              onPress={choose}
            />
            <Button
              variant="secondary"
              label={t("parish.withdrawn.dismiss")}
              hint={t("parish.withdrawn.dismissHint")}
              testID="parish-withdrawn-dismiss"
              onPress={() => {
                dismissParishNotice();
                announce(t("parish.withdrawn.dismissed"));
              }}
            />
          </ButtonRow>
        }
      />
    </View>
  );
}

/** Registers the search field as the place "Choose another parish" jumps to. */
function SearchAnchor({
  fieldRef,
}: {
  fieldRef: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const anchors = useAnchors();
  useEffect(
    () => anchors.register("parish-search", fieldRef as unknown as RefObject<ViewRef | null>),
    [anchors, fieldRef],
  );
  return null;
}

/**
 * Pure: what a directory card says under the name, line by line as the website's
 * (.vf-entry-meta): what the church is, where it is, and how far, in the reader's one unit.
 */
export function parishLines(p: ParishSummary, t: Translate, miles: boolean): string[] {
  const where = [p.place, p.country].filter(Boolean).join(", ");
  const d = parishDistance(p, miles);
  const distance = d
    ? // In the reader's figures ("0,4 km" in German), as the website words it.
      t("site:parishes.distanceAway", { distance: distanceLabel(t, d) })
    : null;
  return [p.designationLabel, where, distance].filter((x): x is string => Boolean(x));
}

/**
 * One parish as the website's directory card (ParishCard's list variant, .vf-entry): the
 * name in the card-title serif, then its lines in the small sans. The whole card is the link
 * (to the parish's page, where it can be made My parish), one stop for the screen reader.
 */
function ParishEntry({
  parish,
  lines,
  onPress,
}: {
  parish: ParishSummary;
  lines: string[];
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Focusable
      testID={`parish-entry-${parish.slug}`}
      accessibilityRole="link"
      accessibilityLabel={spoken([parish.title, ...lines].join(", "))}
      onPress={onPress}
      style={({ pressed }) => [
        webPanel(colors),
        {
          marginHorizontal: space.gutter,
          gap: space.hair + 2,
          borderColor: pressed ? colors.ruleControl : colors.rule,
        },
      ]}
    >
      <Text variant="cardTitle" textBreakStrategy="balanced" lineBreakStrategyIOS="push-out">
        {parish.title}
      </Text>
      {lines.map((line, i) => (
        <Text key={i} variant="meta" tone="faint">
          {line}
        </Text>
      ))}
    </Focusable>
  );
}

type Near =
  | { state: "idle" }
  | { state: "asking" }
  | { state: "denied"; canAsk: boolean }
  | { state: "failed"; busy: boolean }
  | { state: "done"; page: NearPage };

/**
 * Coarse location only (about a kilometre), rounded again before it leaves the device, and
 * only when Parishes near me is tapped, as the location purpose string says (it names the
 * parish directory's Use my location beside it: findParishesNear, @/screens/parishes).
 */
async function findNear(): Promise<NearPage | "denied" | "denied-final"> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
  const position = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
  ]).then(async (p) => p ?? (await Location.getLastKnownPositionAsync()));
  if (!position) throw new Error("no position");
  const round = (n: number) => Math.round(n * 100) / 100;
  const res = await getApiClient().get<NearPage>("/parishes/near", {
    query: {
      lat: round(position.coords.latitude),
      lon: round(position.coords.longitude),
      limit: 25,
    },
    patienceMs: PAGE_WAITS_MS,
  });
  return res.data;
}

/**
 * Choosing a parish (DESIGN-1.1 §6.1 state A): Parishes near me first (it runs only when
 * tapped, then says how many it found), then the directory by name, town or postal code.
 * A row opens the parish's page, whose Make this my parish brings it here.
 */
export function ParishChooser({
  searchRef,
}: {
  searchRef: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const t = useT();
  const router = useNav();
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [near, setNear] = useState<Near>({ state: "idle" });
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 400);
    return () => clearTimeout(id);
  }, [text]);
  const list = usePagedList<ParishSummary>(q ? "/parishes" : null, { q, pageSize: 30 });
  const total = list.page?.total ?? 0;
  useEffect(() => {
    if (q && list.status === "ready" && list.page) {
      announce(
        total
          ? pluralMessage(t.locale, "site:listSearch.results", total, { query: q })
          : t("site:listSearch.none", { query: q }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, list.status, total]);

  const open = (p: { slug: string; title: string }) =>
    router.push(pathForItem({ type: "parish", slug: p.slug, title: p.title }) ?? "/parish");

  const locate = () => {
    setNear({ state: "asking" });
    findNear()
      .then((r) => {
        if (r === "denied" || r === "denied-final") {
          setNear({ state: "denied", canAsk: r === "denied" });
          return;
        }
        setNear({ state: "done", page: r });
        announce(
          r.items.length ? counted(t, "parish.nearFound", r.items.length) : t("parish.nearNone"),
        );
      })
      .catch((e: unknown) => {
        setNear({ state: "failed", busy: nearBusy(e) });
        if (!(e instanceof ApiError)) announce(t("site:parishes.locate.unavailable"));
      });
  };

  return (
    <View testID="parish-chooser">
      <View style={{ padding: space.gutter, gap: space.close }}>
        {/* The website's locator button (.vf-locator: outlined, "Use my location"). */}
        <Button
          testID="near-me"
          variant="secondary"
          label={t("parish.nearMe")}
          busy={near.state === "asking"}
          block
          onPress={locate}
        />
        {near.state === "asking" ? (
          <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
            {t("site:parishes.locate.locating")}
          </Text>
        ) : null}
        {near.state === "denied" ? (
          <Notice
            live
            text={t("parish.locationDenied")}
            action={
              <Button
                variant="secondary"
                label={near.canAsk ? t("site:parishes.locate.tryAgain") : t("parish.openSettings")}
                onPress={() => (near.canAsk ? locate() : void Linking.openSettings())}
              />
            }
          />
        ) : null}
        {near.state === "failed" ? (
          <Notice
            live
            tone="error"
            text={t(
              near.busy ? "site:auth.error.rateLimited" : "site:parishes.locate.lookupFailed",
            )}
            action={
              <Button
                variant="secondary"
                label={t("site:parishes.locate.tryAgain")}
                onPress={locate}
              />
            }
          />
        ) : null}
      </View>
      {near.state === "done" ? (
        <View testID="near-results">
          <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.tight }}>
            <Eyebrow accessibilityRole="header">{t("parish.near")}</Eyebrow>
            {near.page.widened ? (
              <Text variant="meta" tone="faint" style={{ marginTop: space.hair }}>
                {widenedLine(t, near.page, miles)}
              </Text>
            ) : null}
          </View>
          <View style={{ gap: space.close }}>
            {near.page.items.map((p) => (
              <ParishEntry
                key={`near-${p.id}`}
                parish={p}
                lines={parishLines(p, t, miles)}
                onPress={() => open(p)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ padding: space.gutter, paddingTop: space.wide }}>
        <SearchAnchor fieldRef={searchRef} />
        <TextField
          ref={searchRef}
          testID="parish-search"
          label={t("site:listSearch.parishes")}
          placeholder={t("site:listSearch.parishesPlaceholder")}
          value={text}
          onChangeText={setText}
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim().slice(0, 100))}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>
      {q && list.status === "loading" ? <Skeleton what={t("site:nav.parishes")} rows={6} /> : null}
      {q && list.status === "error" && list.error ? (
        <View style={{ padding: space.gutter }}>
          <PageFailure
            error={list.error}
            reload={list.reload}
            heading={searchRef as unknown as RefObject<ViewRef | null>}
          />
        </View>
      ) : null}
      {q && list.status === "ready" && !list.items.length ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("site:listSearch.none", { query: q })}
          </Text>
        </View>
      ) : null}
      <View style={{ gap: space.close }}>
        {list.items.map((p) => (
          <ParishEntry
            key={p.id}
            parish={p}
            lines={parishLines(p, t, miles)}
            onPress={() => open(p)}
          />
        ))}
      </View>
      {list.hasMore ? (
        <View style={{ padding: space.gutter, gap: space.close }}>
          <MoreFailed error={list.moreError} />
          <Button
            variant="secondary"
            label={t("list.showMore")}
            busy={list.loadingMore}
            onPress={list.loadMore}
          />
        </View>
      ) : null}
    </View>
  );
}
