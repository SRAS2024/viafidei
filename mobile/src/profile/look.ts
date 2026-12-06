import type { ViewStyle } from "react-native";

import type { Palette } from "@/theme/tokens";
import { space } from "@/theme/tokens";

/**
 * The website's own corner (--radius-control: 3px) for its panels, cards and boxes
 * (.vf-panel, .vf-entry, .vf-card): 1.2 mirrors the website "down to exact placing", so the
 * Profile tab and My Parish draw their panels with it instead of the 1.1 app's 12.
 */
export const WEB_CORNER = 3;

/**
 * The website's quiet panel (.vf-panel, and .vf-entry for a card in a list): the card
 * ground, a hairline rule all round and the small corner, 20 pt inside.
 */
export function webPanel(colors: Palette): ViewStyle {
  return {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: WEB_CORNER,
    padding: space.card,
  };
}
