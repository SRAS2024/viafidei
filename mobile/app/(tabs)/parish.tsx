import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";

import { announce } from "@/a11y";
import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
import { usePagedList } from "@/api/paged";
import type { NearPage, ParishSummary } from "@/api/types";
import {
  Button,
  ListRow,
  Notice,
  Screen,
  SectionHeader,
  Skeleton,
  Text,
  TextField,
} from "@/components";
import { useT, type Translate } from "@/i18n";
import { useSettings } from "@/store/settings";
import { space } from "@/theme/tokens";

function parishDetail(p: ParishSummary, t: Translate): string {
  const where = [p.place, p.country].filter(Boolean).join(", ");
  const distance =
    p.distanceKm != null
      ? t("site:parishes.distanceAway", {
          distance:
            p.countryCode === "US" || p.countryCode === "GB"
              ? t("parish.miles", {
                  n: p.distanceMiles ?? Math.round(p.distanceKm * 0.621 * 10) / 10,
                })
              : t("parish.km", { n: p.distanceKm }),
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
  const router = useRouter();
  const myParish = useSettings((s) => s.myParish);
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
          ? t(total === 1 ? "site:listSearch.results.one" : "site:listSearch.results.other", {
              count: total,
              query: q,
            })
          : t("site:listSearch.none", { query: q }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, list.status, total]);

  const open = (p: { slug: string }) => router.push(`/parishes/${encodeURIComponent(p.slug)}`);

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
      {myParish ? (
        <ListRow
          testID="my-parish"
          title={myParish.title}
          detail={[myParish.designationLabel, myParish.place, myParish.country]
            .filter(Boolean)
            .join(" · ")}
          onPress={() => open(myParish)}
        />
      ) : (
        <View style={{ padding: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("parish.mineEmpty")}
          </Text>
        </View>
      )}

      <SectionHeader title={t("parish.near")} />
      <View style={{ padding: space.gutter, gap: space.close }}>
        <Text variant="note" tone="soft">
          {t("parish.nearExplain")}
        </Text>
        <View style={{ flexDirection: "row" }}>
          <Button
            testID="near-me"
            label={t("site:parishes.locate.button")}
            busy={near.state === "asking"}
            onPress={locate}
          />
        </View>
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
              detail={parishDetail(p, t)}
              onPress={() => open(p)}
            />
          ))
        : null}

      <SectionHeader title={t("parish.search")} />
      <View style={{ padding: space.gutter }}>
        <TextField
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
        <ListRow key={p.id} title={p.title} detail={parishDetail(p, t)} onPress={() => open(p)} />
      ))}
      {list.hasMore ? (
        <View style={{ padding: space.gutter, flexDirection: "row" }}>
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
