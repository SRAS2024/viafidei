import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { useWhileSignedIn } from "@/account/useMember";
import { useT } from "@/i18n";
import { comma } from "@/i18n/typography";
import { SacramentMedallion } from "@/sacraments/SacramentMedallion";
import { iconOf, receivedName, receivedSacraments } from "@/sacraments/received";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { space, type as typeScale } from "@/theme/tokens";

/** The streak line's words (Text variant "lede") grow up to twice their size. */
const MAX_SCALE = 2;
/** An emoji is drawn a little wider than its font size: the medallion is the 🔥's size. */
const EMOJI_EM = 1.2;
/** Between two medallions. */
const GAP = 4;

/** Pure and tested: how large each medallion is drawn, with the phone's text size. */
export const medallionSize = (fontScale: number): number =>
  Math.round(typeScale.lede.size * Math.min(Math.max(fontScale, 1), MAX_SCALE) * EMOJI_EM);

/**
 * The member's sacraments in Profile (1.5), right under their name and above the prayer streak:
 * one centred line of the owner's medallions, as large as the streak's 🔥, in the Catechism's
 * order; with very large text they wrap, still centred. The screen reader has one stop for them,
 * in words ("Sacraments: Baptism, Confirmation"); it is not a control. With none received it
 * draws nothing, so nothing is left under the name.
 */
export function SacramentLine(): ReactNode {
  const t = useT();
  const { fontScale } = useWindowDimensions();
  // As they were while the member was signed in: nothing vanishes on the way out.
  const received = receivedSacraments(useWhileSignedIn(useMilestones(milestonesHere)));
  if (!received.length) return null;
  const size = medallionSize(fontScale);
  const list = received.map((r) => receivedName(r, t)).join(comma(t.locale));
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t("profile.sacraments.spoken", { list })}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        alignSelf: "stretch",
        gap: GAP,
        marginTop: space.tight,
      }}
      testID="profile-sacraments"
    >
      {received.map((r) => (
        <SacramentMedallion
          key={r.key}
          icon={iconOf(r)}
          size={size}
          testID={`profile-sacrament-${iconOf(r)}`}
        />
      ))}
    </View>
  );
}
