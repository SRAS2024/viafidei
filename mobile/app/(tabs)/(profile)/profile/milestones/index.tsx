import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";

import {
  announce,
  announceAfterClosing,
  focusScreenReaderOn,
  useAnnounced,
  type ViewRef,
} from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import {
  AnchorHeading,
  Button,
  EmptyState,
  LoadProblem,
  Screen,
  SegmentedControl,
  Text,
  useLoading,
  useScreenHandle,
} from "@/components";
import { useT } from "@/i18n";
import { refreshMilestones } from "@/milestones/actions";
import { MilestoneCard } from "@/milestones/MilestoneCard";
import { MILESTONE_PRESETS, MILESTONE_TIERS, type MilestoneTier } from "@/milestones/model";
import { PresetRows } from "@/milestones/PresetRows";
import { useRecording, useRemoval } from "@/milestones/useMilestoneWrites";
import { countWords } from "@/milestones/words";
import { RemovablePart } from "@/mycontent/removal";
import { useNav } from "@/routes/nav";
import { useParam } from "@/routes/param";
import { useMilestones } from "@/store/milestones";
import { space } from "@/theme/tokens";

/**
 * Profile › Milestones (1.4, design D5), laid out and spoken as the Goals page is: the website's
 * three kinds on one filled toggle over the whole width. Under Sacraments and Spiritual the
 * website's presets, each recorded with one press; under Personal the member's own, written on a
 * page of their own, and those their finished goals became. Then what is recorded, each with
 * Remove. The list is asked for each time the page is shown, and is kept on the phone, so it
 * reads offline; a server without milestones yet says so calmly. While an account signs out, the
 * page stays as it is until the landing is there (useWhileSignedIn).
 */
export default function MilestonesPage() {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const toggle = useRef<ViewRef>(null);
  const recordedHeading = useRef<ViewRef>(null);
  const items = useWhileSignedIn(useMilestones((s) => s.items));
  const fetched = useWhileSignedIn(useMilestones((s) => s.fetched));
  const unavailable = useWhileSignedIn(useMilestones((s) => s.unavailable));
  useAnnounced(unavailable ? t("milestones.unavailable") : null);
  const { problem, load } = useLoading(refreshMilestones);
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
    if (looking.current) page.focusHeading(250);
  }, [page]);
  const recording = useRecording(page, leaveRows, stillShown);
  const removal = useRemoval(leaveRows, stillShown);

  const shown = useMemo(() => items.filter((m) => m.tier === kind), [items, kind]);
  const ids = useMemo(() => shown.map((m) => m.id), [shown]);
  const slugs = useMemo(() => new Set(items.map((m) => m.slug)), [items]);

  // A switch is answered in words, once they are known; the screen reader stays on the toggle.
  // When they cannot be had, the notice that says why is the answer.
  const toSay = useRef<MilestoneTier | null>(null);
  useEffect(() => {
    if (toSay.current !== kind || !(fetched || problem)) return;
    toSay.current = null;
    if (fetched) announce(countWords(t, shown.length));
  }, [t, kind, fetched, problem, shown.length]);

  return (
    <RemovablePart ids={ids} heading={recordedHeading}>
      <Screen
        header="stack"
        title={t("site:profile.tab.milestones")}
        testID="screen-milestones"
        handle={page}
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
        {unavailable ? (
          <EmptyState testID="milestones-unavailable" text={t("milestones.unavailable")} />
        ) : (
          <>
            <View
              style={{
                paddingHorizontal: space.gutter,
                paddingTop: space.tight,
                gap: space.gutter,
              }}
            >
              <SegmentedControl<MilestoneTier>
                testID="milestones-kind"
                label={t("milestones.toggle")}
                options={[
                  { key: "sacrament", label: t("milestones.sacraments") },
                  { key: "spiritual", label: t("milestones.spiritual") },
                  { key: "personal", label: t("milestones.personal") },
                ]}
                value={kind}
                selectedRef={toggle}
                onChange={(key) => {
                  if (key === kind) return;
                  toSay.current = key;
                  setKind(key);
                }}
              />
              {problem ? (
                <LoadProblem
                  // While nothing is known, it is the answer to a switch: said again at each.
                  key={fetched ? "known" : kind}
                  problem={problem}
                  saved={fetched}
                  load={load}
                  onLoaded={() => {
                    focusScreenReaderOn(toggle, 250);
                    const now = useMilestones.getState().items;
                    const count = now.filter((m) => m.tier === looking.current).length;
                    announceAfterClosing(countWords(t, count));
                  }}
                />
              ) : null}
              {kind === "personal" ? (
                <Button
                  testID="milestone-add"
                  block
                  icon="plus"
                  label={t("site:profile.milestones.addCustom")}
                  hint={t("milestones.add.hint")}
                  onPress={() => nav.navigate("/profile/milestones/new")}
                />
              ) : null}
              {fetched || problem ? null : (
                <Text
                  variant="meta"
                  tone="faint"
                  accessibilityLiveRegion="polite"
                  style={{ textAlign: "center" }}
                >
                  {t("site:common.loading")}
                </Text>
              )}
            </View>
            {kind !== "personal" && fetched ? (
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
                  headingRef={recordedHeading}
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
            ) : null}
          </>
        )}
      </Screen>
    </RemovablePart>
  );
}

/**
 * The kind that is shown: Sacraments first, as on the website; `?kind=` asks for another (a
 * personal milestone's page closes on the personal ones).
 */
function useKind(): [MilestoneTier, (kind: MilestoneTier) => void] {
  const param = useParam("kind");
  const asked = MILESTONE_TIERS.find((k) => k === param);
  const [kind, setKind] = useState<MilestoneTier>(asked ?? "sacrament");
  const [last, setLast] = useState(asked);
  if (asked !== last) {
    setLast(asked);
    if (asked) setKind(asked);
  }
  return [kind, setKind];
}
