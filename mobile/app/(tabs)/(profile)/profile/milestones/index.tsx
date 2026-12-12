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
  NotKeptNotice,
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
import { useAccount } from "@/store/account";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { useNotKept } from "@/store/phone";
import { space } from "@/theme/tokens";
import { whyNow } from "@/waiting/model";

/**
 * Profile › Milestones (1.4, design D5), laid out and spoken as the Goals page is: the website's
 * three kinds on one filled toggle over the whole width. Under Sacraments and Spiritual the
 * website's presets, each recorded with one press; under Personal the member's own, written on a
 * page of their own, and those their finished goals became. Then what is recorded, each with
 * Remove. The list is asked for each time the page is shown, and is kept on the phone, so it
 * reads offline. What was recorded here and is not in the account yet stands in it, and says so;
 * with a server that has no milestones yet, only that is shown. While an account signs out, the
 * page stays as it is until the landing is there (useWhileSignedIn).
 */
export default function MilestonesPage() {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const toggle = useRef<ViewRef>(null);
  const recordedHeading = useRef<ViewRef>(null);
  const here = useWhileSignedIn(useMilestones(milestonesHere));
  const fetched = useWhileSignedIn(useMilestones((s) => s.fetched));
  const unavailable = useWhileSignedIn(useMilestones((s) => s.unavailable));
  useAnnounced(unavailable ? t("milestones.unavailable") : null);
  const held = useWhileSignedIn(useAccount((s) => s.agreementRequired));
  const { problem, load } = useLoading(refreshMilestones);
  const [kind, setKind] = useKind();

  // What the reader is looking at when an answer comes: a kind, all that waits (with a server
  // that has no milestones), or (null) another page.
  const looking = useRef<MilestoneTier | "all" | null>(null);
  useFocusEffect(
    useCallback(() => {
      looking.current = unavailable ? "all" : kind;
      return () => {
        looking.current = null;
      };
    }, [kind, unavailable]),
  );
  const stillShown = useCallback(
    (tier: MilestoneTier) => looking.current === tier || looking.current === "all",
    [],
  );
  // The server turned out to have no milestones after a press: what was pressed has left the
  // page, so the cursor goes to its heading (where it lands anyway when the reader comes back).
  const leaveRows = useCallback(() => {
    if (looking.current) page.focusHeading(250);
  }, [page]);
  const recording = useRecording(page, leaveRows, stillShown);
  const removal = useRemoval(leaveRows, stillShown);

  // One that was just pressed is in the list once it is known how that went.
  const { going } = recording;
  const items = useMemo(
    () => here.filter((m) => !m.waits || going.get(m.slug) !== "first"),
    [here, going],
  );
  const shown = useMemo(
    () => items.filter((m) => (unavailable ? m.waits : m.tier === kind)),
    [items, unavailable, kind],
  );
  const ids = useMemo(() => shown.map((m) => m.slug), [shown]);
  const recorded = useMemo(() => new Map(items.map((m) => [m.slug, m])), [items]);
  const unkept = useNotKept(useMilestones) && items.some((m) => m.waits);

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
          data: shown,
          // The same while it goes to the account, which gives it an id of its own.
          keyExtractor: (m) => m.slug,
          gap: space.close,
          renderItem: (m) => (
            <MilestoneCard
              milestone={m}
              // The page says it of a server without milestones, and its row of a preset.
              why={
                m.waits && m.tier === "personal" && !unavailable ? whyNow(m.waits.why, held) : null
              }
              sending={going.has(m.slug)}
              onAgain={recording.again}
              removing={removal.going.has(m.slug)}
              failure={removal.failures[m.slug]}
              onRemove={removal.remove}
            />
          ),
        }}
      >
        {unkept ? (
          <View style={{ paddingHorizontal: space.gutter, paddingTop: space.tight }}>
            <NotKeptNotice store={useMilestones} text="waits.notKept" />
          </View>
        ) : null}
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
                    const now = milestonesHere(useMilestones.getState());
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
            {kind !== "personal" && (fetched || problem) ? (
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
                  recorded={recorded}
                  held={held}
                  recording={recording}
                />
              </>
            ) : null}
          </>
        )}
        {shown.length || (fetched && !unavailable) ? (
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
