import type { ViewStyle } from "react-native";

import type { Palette } from "@/theme/tokens";
import { siteRadius, space } from "@/theme/tokens";

/**
 * The website's quiet panel (.vf-panel, and .vf-entry for a card in a list): the card
 * ground, a hairline rule all round and the website's own small corner (--radius-control,
 * stream C's siteRadius.control: 3 pt, not the 1.1 app's 12), 20 pt inside. 1.2 mirrors the
 * website "down to exact placing", so the Profile tab and My Parish draw their panels with it.
 */
export function webPanel(colors: Palette): ViewStyle {
  return {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: siteRadius.control,
    padding: space.card,
  };
}
