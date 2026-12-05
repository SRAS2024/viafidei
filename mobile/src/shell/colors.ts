import type { Theme } from "@/theme";

/**
 * The navigation chrome's colours (DESIGN-1.1 §2.3, §2.5), from the palette: selected items in
 * the accent (its light edge in dark, where the fill is too dim to read), the rest in inkFaint,
 * and the M3 indicator pill in accentSoft (§8.1). accentSoft is S3's token: until it is in the
 * palette, its §8.1 values are used here.
 */
export type NavColors = {
  active: string;
  inactive: string;
  indicator: string;
  pressed: string;
  surface: string;
  rule: string;
};

const ACCENT_SOFT = { light: "#E6EBF5", dark: "rgba(169,193,242,0.16)" } as const;

export function navColors({ colors, scheme }: Pick<Theme, "colors" | "scheme">): NavColors {
  const palette = colors as typeof colors & { accentSoft?: string };
  return {
    active: colors.accentEdge ?? colors.accent,
    inactive: colors.inkFaint,
    indicator: palette.accentSoft ?? ACCENT_SOFT[scheme],
    pressed: colors.surfacePressed,
    // The bar sits on the paper in light; in dark it is a card's step above the page.
    surface: scheme === "dark" ? colors.surfaceCard : colors.paper,
    rule: colors.rule,
  };
}
