import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import {
  AnchorHeading,
  Button,
  Notice,
  Screen,
  SegmentedControl,
  Text,
  useScreenHandle,
} from "@/components";
import { useT } from "@/i18n";
import { MilestoneCard } from "@/milestones/MilestoneCard";
import { MILESTONE_PRESETS, MILESTONE_TIERS, type MilestoneTier } from "@/milestones/model";
import { PresetRows } from "@/milestones/PresetRows";
import { AFTER_RETURN_MS, say, usePageSay } from "@/milestones/say";
import { useMilestoneList } from "@/milestones/useMilestoneList";
import { useRecording, useRemoval } from "@/milestones/useMilestoneWrites";
import { countWords } from "@/milestones/words";
import { AFTER_REMOVAL_MS, RemovablePart } from "@/mycontent/removal";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useNav } from "@/routes/nav";
import { useMilestones } from "@/store/milestones";
import { space } from "@/theme/tokens";

/**
 * Profile › Milestones (1.4, design D5): the website's three kinds on one filled toggle. Under
 * Sacraments and Spiritual the website's presets, each recorded with one press; under Personal
 * the member's own, written on a page of their own, and those their finished goals became. Then
 * what is recorded, each with Remove. The list is kept on the phone, so it reads offline; a
 * server without milestones yet says so calmly.
 */
export default function MilestonesPage() {
  const t = useT();
  const nav = useNav();
  const handle = useScreenHandle();
  const recordedRef = useRef<ViewRef>(null);
  const items = useMilestones((s) => s.items);
  const fetched = useMilestones((s) => s.fetched);
  const unavailable = useMilestones((s) => s.unavailable);
  const tell = usePageSay();
  const { problem: trouble, tries, asking, retry } = useMilestoneList();
  const [kind, setKind] = useKind();

  // What the reader is looking at when an answer comes: a kind, or (null) another page.
  const looking = useRef<MilestoneTier | null>(null);
  useFocusEffect(
    useCallback(() => {
      looking.current = kind;
      return () => {
        looking.current = null;
      };
    }, [kind]),
  );
  const stillShown = useCallback((tier: MilestoneTier) => looking.current === tier, []);
  // The server turned out to have no milestones after a press: what was pressed has left the
  // page, so the cursor goes to its heading (where it lands anyway when the reader comes back).
  const leaveRows = useCallback(() => {
    if (looking.current) handle.focusHeading(AFTER_REMOVAL_MS);
  }, [handle]);
  const recording = useRecording(leaveRows);
  const removal = useRemoval(leaveRows, stillShown);
  useFocusEffect(
    useCallback(
      () => (unavailable ? say(t("milestones.unavailable"), AFTER_RETURN_MS) : undefined),
      [unavailable, t],
    ),
  );

  const shown = useMemo(() => items.filter((m) => m.tier === kind), [items, kind]);
  const ids = useMemo(() => shown.map((m) => m.id), [shown]);
  const slugs = useMemo(() => new Set(items.map((m) => m.slug)), [items]);

  // The toggle keeps the cursor; what it brought is said, as soon as it is known. Where it
  // cannot be known, the notice on the page has said why.
  const toSay = useRef(false);
  useEffect(() => {
    if (!toSay.current || !(fetched || trouble)) return;
    toSay.current = false;
    if (fetched) tell(countWords(t, shown.length));
  }, [t, tell, kind, fetched, trouble, shown.length]);
  const choose = (next: MilestoneTier) => {
    if (next === kind) return;
    toSay.current = true;
    setKind(next);
  };
  const again = async () => {
    const came = await retry();
    const tier = looking.current;
    if (!came || !tier) return;
    // Try again has left the page: back to its heading, then what came.
    handle.focusHeading();
    const now = useMilestones.getState().items.filter((m) => m.tier === tier);
    say(countWords(t, now.length), AFTER_RETURN_MS);
  };

  // Why the list is not newer. It is said where there is nothing to show, and each time Try
  // again did not work; over a copy that can be read it waits for the reader.
  const copyOffline = fetched && trouble === "offline";
  const why = !trouble
    ? null
    : t(
        copyOffline
          ? "offline.showingSaved"
          : fetched
            ? "milestones.notUpdated"
            : trouble === "offline"
              ? "offline.nothingSaved"
              : "milestones.notLoaded",
      );
  useEffect(
    () => (why && (!fetched || tries > 0) ? tell(why) : undefined),
    [tell, why, fetched, tries],
  );
  const problem = why ? (
    <>
      <Notice
        tone={trouble === "offline" ? "offline" : "error"}
        text={why}
        testID="milestones-problem"
      />
      {/* Offline with a copy nothing needs pressing: the list is asked for once there is
          internet. Once pressed it stays, for the cursor, until the list comes. */}
      {copyOffline && !asking && tries === 0 ? null : (
        <Button
          variant="secondary"
          label={t("error.retry")}
          busy={asking}
          testID="milestones-retry"
          onPress={() => void again()}
        />
      )}
    </>
  ) : null;

  const body = unavailable ? (
    <CenteredEmpty testID="milestones-unavailable" text={t("milestones.unavailable")} />
  ) : (
    <View style={{ paddingTop: space.tight }}>
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <SegmentedControl<MilestoneTier>
          label={t("milestones.toggle")}
          options={[
            { key: "sacrament", label: t("milestones.sacraments") },
            { key: "spiritual", label: t("milestones.spiritual") },
            { key: "personal", label: t("milestones.personal") },
          ]}
          value={kind}
          onChange={choose}
          testID="milestones-kind"
        />
        {problem}
      </View>
      {kind === "personal" ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide }}>
          <Button
            block
            icon="plus"
            label={t("site:profile.milestones.addCustom")}
            hint={t("milestones.add.hint")}
            testID="milestone-add"
            onPress={() => nav.push("/profile/milestones/new")}
          />
        </View>
      ) : fetched ? (
        <>
          <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>
            <AnchorHeading
              id="record"
              look="eyebrow"
              align="center"
              title={t("site:profile.milestones.record")}
            />
          </View>
          <PresetRows
            presets={MILESTONE_PRESETS[kind]}
            recorded={slugs}
            going={recording.going}
            failures={recording.failures}
            onRecord={recording.record}
          />
        </>
      ) : null}
      {fetched || shown.length ? (
        <View
          style={{
            paddingHorizontal: space.gutter,
            paddingTop: space.related,
            paddingBottom: space.gutter,
            gap: space.gutter,
          }}
        >
          <AnchorHeading
            id="recorded"
            look="eyebrow"
            align="center"
            title={t("milestones.recorded")}
            headingRef={recordedRef}
          />
          {shown.length ? null : (
            <Text
              variant="note"
              tone="soft"
              style={{ textAlign: "center" }}
              testID="milestones-none"
            >
              {t("milestones.none")}
            </Text>
          )}
        </View>
      ) : trouble ? null : (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>
          <Text
            variant="meta"
            tone="faint"
            accessibilityLiveRegion="polite"
            style={{ textAlign: "center" }}
          >
            {t("site:common.loading")}
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <RemovablePart ids={ids} heading={recordedRef}>
      <Screen
        header="stack"
        title={t("site:profile.tab.milestones")}
        testID="screen-milestones"
        handle={handle}
        list={{
          data: unavailable ? [] : shown,
          keyExtractor: (m) => m.id,
          gap: space.close,
          renderItem: (m) => (
            <MilestoneCard
              milestone={m}
              removing={removal.going.has(m.id)}
              failure={removal.failures[m.id]}
              onRemove={removal.remove}
            />
          ),
        }}
      >
        {body}
      </Screen>
    </RemovablePart>
  );
}

/**
 * The kind that is shown: Sacraments first, as on the website; `?kind=` asks for another (a
 * personal milestone's page closes on the personal ones).
 */
function useKind(): [MilestoneTier, (kind: MilestoneTier) => void] {
  const params = useLocalSearchParams<{ kind?: string }>();
  const asked = MILESTONE_TIERS.find((k) => k === params.kind);
  const [kind, setKind] = useState<MilestoneTier>(asked ?? "sacrament");
  const [last, setLast] = useState(asked);
  if (asked !== last) {
    setLast(asked);
    if (asked) setKind(asked);
  }
  return [kind, setKind];
}
