import * as Location from "expo-location";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Linking, TextInput, View } from "react-native";

import { announce, type ViewRef } from "@/a11y";
import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
import { usePagedList } from "@/api/paged";
import type { NearPage, ParishSummary } from "@/api/types";
import {
  Button,
  ButtonRow,
  ListRow,
  Notice,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
  TextField,
  useAnchors,
} from "@/components";
import { deviceLocaleTags, pluralMessage, useT, type Translate } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { parishDistance, usesMiles } from "@/screens/distance";
import { checkMyParish } from "@/screens/myParish";
import { parishNoticeText } from "@/screens/withdrawn";
import { useSettings, type ParishNotice } from "@/store/settings";
import { dismissParishNotice } from "@/sync/account";
import { space } from "@/theme/tokens";

/**
 * "Your parish, <name>, is no longer listed", with the reason in words: Choose another parish
 * goes to the search (cursor and keyboard there); Dismiss hides it (and tells the account).
 */
function WithdrawnNotice({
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

/** Kind · place · distance, the distance in the reader's one unit (usesMiles). */
function parishDetail(p: ParishSummary, t: Translate, miles: boolean): string {
  const where = [p.place, p.country].filter(Boolean).join(", ");
  const d = parishDistance(p, miles);
  const distance = d
    ? t("site:parishes.distanceAway", {
        // In the reader's figures ("0,4 km" in German), as the website words it.
        distance: t(d.unit === "mi" ? "parish.miles" : "parish.km", {
          n: d.n.toLocaleString(t.locale, { maximumFractionDigits: 1 }),
        }),
      })
    : null;
  return [p.designationLabel, where, distance].filter(Boolean).join(" · ");
}

type Near =
  | { state: "idle" }
  | { state: "asking" }
  | { state: "denied"; canAsk: boolean }
  | { state: "failed" }
  | { state: "done"; page: NearPage };

/** Coarse location only (about a kilometre), rounded again before it leaves the phone. */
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
  });
  return res.data;
}

/** Parish: my parish first, then the directory by name or place, and parishes near me. */
export default function ParishScreen() {
  const t = useT();
  const router = useNav();
  const myParish = useSettings((s) => s.myParish);
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const notice = useSettings((s) => s.parishNotice);
  const { choose } = useLocalSearchParams<{ choose?: string }>();
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Checked while the tab is shown: under a parish page opened from a link, this page is
  // mounted but hidden, and that page answers for the parish itself.
  useFocusEffect(
    useCallback(() => {
      if (myParish) void checkMyParish(myParish);
    }, [myParish]),
  );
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
          r.items.length ? t("parish.nearFound", { count: r.items.length }) : t("parish.nearNone"),
        );
      })
      .catch((e: unknown) => {
        setNear({ state: "failed" });
        if (!(e instanceof ApiError)) announce(t("site:parishes.locate.unavailable"));
      });
  };

  return (
    <Screen title={t("tabs.parish")} lede={t("tabs.parish.lede")} testID="screen-parish">
      <SectionHeader title={t("parish.mine")} />
      {notice && !myParish ? (
        <WithdrawnNotice notice={notice} searchRef={searchRef} chooseNow={choose === "1"} />
      ) : null}
      {myParish ? (
        <ListRow
          testID="my-parish"
          title={myParish.title}
          detail={[myParish.designationLabel, myParish.place, myParish.country]
            .filter(Boolean)
            .join(" · ")}
          onPress={() => open(myParish)}
        />
      ) : !notice ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
          <Text variant="note" tone="soft">
            {t("parish.mineEmpty")}
          </Text>
        </View>
      ) : null}

      <SectionHeader title={t("parish.near")} />
      <View style={{ padding: space.gutter, gap: space.close }}>
        <Text variant="note" tone="soft">
          {t("parish.nearExplain")}
        </Text>
        <Button
          testID="near-me"
          label={t("site:parishes.locate.button")}
          busy={near.state === "asking"}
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
            text={t("site:parishes.locate.lookupFailed")}
            action={
              <Button
                variant="secondary"
                label={t("site:parishes.locate.tryAgain")}
                onPress={locate}
              />
            }
          />
        ) : null}
        {near.state === "done" && near.page.widened ? (
          <Text variant="meta" tone="faint">
            {near.page.radiusKm == null
              ? t("parish.widenedAnywhere")
              : t("parish.widened", { km: near.page.radiusKm })}
          </Text>
        ) : null}
      </View>
      {near.state === "done"
        ? near.page.items.map((p) => (
            <ListRow
              key={`near-${p.id}`}
              title={p.title}
              detail={parishDetail(p, t, miles)}
              onPress={() => open(p)}
            />
          ))
        : null}

      <SectionHeader title={t("parish.search")} />
      <View style={{ padding: space.gutter }}>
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
          <Notice
            live
            tone={list.error.code === "offline" ? "offline" : "error"}
            text={list.error.code === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={list.reload} />}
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
      {list.items.map((p) => (
        <ListRow
          key={p.id}
          title={p.title}
          detail={parishDetail(p, t, miles)}
          onPress={() => open(p)}
        />
      ))}
      {list.hasMore ? (
        <View style={{ padding: space.gutter }}>
          <Button
            variant="secondary"
            label={t("list.showMore")}
            busy={list.loadingMore}
            onPress={list.loadMore}
          />
        </View>
      ) : null}
    </Screen>
  );
}
