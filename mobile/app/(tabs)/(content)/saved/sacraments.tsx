import { useMemo, useState, type RefObject } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import { getApiClient } from "@/api";
import { LoadProblem, Screen, Text, useLoading } from "@/components";
import { useT } from "@/i18n";
import { refreshMilestones } from "@/milestones/actions";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { SacramentTile } from "@/sacraments/SacramentTile";
import { SacramentCard, SACRAMENT_PAGE_OPTIONS, sacramentPath } from "@/sacraments/SacramentCard";
import { receivedSacraments, type Received } from "@/sacraments/received";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { space } from "@/theme/tokens";

/** No medallion opened the card yet. */
const NOBODY: RefObject<ViewRef | null> = { current: null };

/** A description kept on this phone younger than this is not asked for again as the page opens. */
const KEPT_FRESH_MS = 24 * 60 * 60 * 1000;

/** The list as the account has it now; the description of each one received is kept offline. */
async function askAndKeep(): ReturnType<typeof refreshMilestones> {
  const asked = await refreshMilestones();
  if (asked.ok) {
    for (const one of receivedSacraments(asked.value)) {
      getApiClient()
        .get(sacramentPath(one), { ...SACRAMENT_PAGE_OPTIONS, maxAgeMs: KEPT_FRESH_MS })
        .catch(() => undefined);
    }
  }
  return asked;
}

/**
 * Saved › Sacraments (1.5): the sacraments the member received, as the owner drew them, each a
 * round black medallion with a gold ring and its name under it, centred in rows in the
 * Catechism's order. They are the member's milestones of the sacrament kind (added on each
 * sacrament's page, on the Milestones page or on the website). A medallion opens a small card with
 * what the Church teaches about it. Saved sacrament pages are no longer here: they stay in All
 * saved content.
 *
 * The list is asked for each time the page is shown and kept on the phone, so it reads offline.
 * "No Sacraments" stands only once the account has answered (or has no milestones at all); until
 * then the page says it is loading, and why it is not there when it cannot be had.
 */
export default function SavedSacraments() {
  const t = useT();
  const here = useWhileSignedIn(useMilestones(milestonesHere));
  const fetched = useWhileSignedIn(useMilestones((s) => s.fetched));
  const unavailable = useWhileSignedIn(useMilestones((s) => s.unavailable));
  const { problem, load } = useLoading(askAndKeep);
  const received = useMemo(() => receivedSacraments(here), [here]);
  const [shown, setShown] = useState<Received | null>(null);
  // The medallion that opened the card: the screen reader goes back to it.
  const [opener, setOpener] = useState<RefObject<ViewRef | null>>(NOBODY);

  const none =
    fetched || unavailable ? (
      <CenteredEmpty
        text={t("saved.empty.sacraments")}
        testID="sacraments-empty"
        action={
          <Text
            variant="note"
            tone="soft"
            style={{ textAlign: "center" }}
            textBreakStrategy="balanced"
            lineBreakStrategyIOS="push-out"
            testID="sacraments-how-to"
          >
            {t("saved.sacramentsHowTo")}
          </Text>
        }
      />
    ) : problem ? null : (
      <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="sacraments-loading">
        {t("site:common.loading")}
      </Text>
    );

  return (
    <Screen header="stack" title={t("saved.sacraments")} testID="screen-saved-sacraments">
      {received.length ? (
        <View
          accessibilityRole="list"
          testID="sacrament-tiles"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            columnGap: space.related,
            rowGap: space.wide,
            paddingHorizontal: space.gutter,
            paddingTop: space.related,
          }}
        >
          {received.map((r) => (
            <SacramentTile
              key={r.key}
              received={r}
              onPress={(tile) => {
                setOpener(tile);
                setShown(r);
              }}
            />
          ))}
        </View>
      ) : (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>{none}</View>
      )}
      {problem && !unavailable ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>
          <LoadProblem problem={problem} saved={fetched || received.length > 0} load={load} />
        </View>
      ) : null}
      <View style={{ height: space.section }} />
      <SacramentCard received={shown} onClose={() => setShown(null)} opener={opener} />
    </Screen>
  );
}
