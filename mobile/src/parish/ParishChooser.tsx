import { useEffect, useRef, useState, type ComponentRef, type Ref, type RefObject } from "react";
import { type TextInput, View } from "react-native";

import { announce, spoken, useAnnounced, type ViewRef } from "@/a11y";
import { usePagedList } from "@/api/paged";
import type { ParishSummary } from "@/api/types";
import {
  AnswerProblem,
  Button,
  ButtonRow,
  Eyebrow,
  Focusable,
  Notice,
  SavedCopy,
  Skeleton,
  Text,
  TextField,
  useAnchors,
  useScreenFocus,
} from "@/components";
import { deviceLocaleTags, pluralMessage, useT, type Translate } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { distanceLabel, parishDistance, usesMiles } from "@/screens/distance";
import { MoreFooter } from "@/screens/SectionParts";
import { useShowMore } from "@/screens/showMore";
import { parishNoticeText } from "@/screens/withdrawn";
import type { ParishNotice } from "@/store/settings";
import { webPanel } from "@/profile/look";
import { dismissParishNotice } from "@/sync/account";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { nearLine, useParishesNear } from "./near";
import { LOCATOR, NearNotice } from "./NearNotice";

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
  const screen = useScreenFocus();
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
                // The notice goes, and this button with it.
                screen?.focusHeading(250);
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
  ref,
  parish,
  lines,
  onPress,
}: {
  ref?: Ref<ViewRef>;
  parish: ParishSummary;
  lines: string[];
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Focusable
      ref={ref}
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

/**
 * Choosing a parish (DESIGN-1.1 §6.1 state A): Parishes near me first (it runs only when
 * tapped, then says what it found: useParishesNear), then the directory by name, town or postal
 * code. The field stands right under the button and what either finds under the field: below the
 * near ones it was at the end of a list that grows with every Show more (1.4).
 * A row opens the parish's page, whose Make this my parish brings it here.
 */
export function ParishChooser({
  searchRef,
}: {
  searchRef: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const t = useT();
  const router = useNav();
  const anchors = useAnchors();
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const nearMe = useRef<ViewRef>(null);
  useEffect(() => anchors.register(LOCATOR, nearMe), [anchors]);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const near = useParishesNear();
  const moreNear = useShowMore(near.rows);
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim().slice(0, 100)), 400);
    return () => clearTimeout(id);
  }, [text]);
  const list = usePagedList<ParishSummary>(q ? "/parishes" : null, { q, pageSize: 30 });
  const more = useShowMore(list);
  const total = list.page?.total ?? 0;
  const outcome = total
    ? pluralMessage(t.locale, "site:listSearch.results", total, { query: q })
    : t("site:listSearch.none", { query: q });
  useAnnounced(q && list.status === "ready" ? outcome : null);

  const open = (p: { slug: string; title: string }) =>
    router.push(pathForItem({ type: "parish", slug: p.slug, title: p.title }) ?? "/parish");

  return (
    <View testID="parish-chooser">
      <View style={{ padding: space.gutter, gap: space.close }}>
        {/* The website's locator button (.vf-locator: outlined, "Use my location"). */}
        <Button
          ref={nearMe}
          testID="near-me"
          variant="secondary"
          label={t("parish.nearMe")}
          busy={near.asking}
          block
          onPress={() => {
            // Another question than the words in the field, whose answer would stand in its place.
            setText("");
            setQ("");
            void near.look();
          }}
        />
        {near.asking ? (
          <Text variant="meta" tone="faint">
            {t("site:parishes.locate.locating")}
          </Text>
        ) : null}
        {near.problem ? <NearNotice problem={near.problem} locate={near.locate} /> : null}
      </View>
      <View style={{ padding: space.gutter, paddingTop: space.tight }}>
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
      {q && list.error ? (
        <View style={{ padding: space.gutter }}>
          <AnswerProblem
            answer={list}
            serverWords={t("error.generic")}
            // The results come under the field.
            onLoaded={() => anchors.jumpTo("parish-search")}
            // How many they are is said above, and the reader may be typing.
            onCame={() => undefined}
          />
        </View>
      ) : null}
      {q && list.copy ? (
        <View style={{ padding: space.gutter }}>
          <SavedCopy answer={list} />
        </View>
      ) : null}
      {q && list.status === "ready" && !list.items.length ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {outcome}
          </Text>
        </View>
      ) : null}
      <View style={{ gap: space.close }}>
        {list.items.map((p) => (
          <ParishEntry
            key={p.id}
            ref={more.rowRef(p)}
            parish={p}
            lines={parishLines(p, t, miles)}
            onPress={() => open(p)}
          />
        ))}
      </View>
      {q ? <MoreFooter list={list} showMore={more.showMore} /> : null}
      {/* A search takes the place of the near ones; cleared, they are back. */}
      {near.list && !q ? (
        <View testID="near-results">
          <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.tight }}>
            <Eyebrow accessibilityRole="header">{t("parish.near")}</Eyebrow>
            <Text variant="meta" tone="faint" style={{ marginTop: space.hair }} testID="near-line">
              {nearLine(t, near.list, miles)}
            </Text>
          </View>
          <View style={{ gap: space.close }}>
            {near.list.items.map((p) => (
              <ParishEntry
                key={`near-${p.id}`}
                ref={moreNear.rowRef(p)}
                parish={p}
                lines={parishLines(p, t, miles)}
                onPress={() => open(p)}
              />
            ))}
          </View>
          <MoreFooter list={near.rows} showMore={moreNear.showMore} />
        </View>
      ) : null}
    </View>
  );
}
