import type { ReactNode } from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { liturgical } from "@/theme/tokens";

/**
 * The website's seven sacrament badges (src/components/icons/SacramentBadges.tsx), drawn the
 * same: a 64 grid, a 1.4 line with round ends and joins, no fill, in the liturgical gold
 * (.text-liturgical-gold, the same in both themes). Decoration only: the card that holds one
 * carries the sacrament's name.
 */
export type SacramentBadgeKey =
  | "baptism"
  | "confirmation"
  | "eucharist"
  | "confession"
  | "anointing"
  | "holy-orders"
  | "matrimony";

const DRAWINGS: Record<SacramentBadgeKey, ReactNode> = {
  // Flowing water over a shell.
  baptism: (
    <>
      <Path d="M14 36c4-6 10-6 14 0s10 6 14 0 6-6 8-2" />
      <Path d="M22 22h20l-2 8H24z" />
      <Path d="M28 22v-4c0-2 1-4 4-4s4 2 4 4v4" />
    </>
  ),
  // A descending dove with rays.
  confirmation: (
    <>
      <Path d="M32 14v6M22 18l4 4M42 18l-4 4M32 50v-4" />
      <Path d="M20 36c4-6 12-8 18-4 2 2 4 2 6 0" />
      <Path d="M20 36c0 4 2 8 6 10 4 1 8-1 10-4 1-2 2-2 4-1" />
      <Circle cx="38" cy="32" r="0.8" fill={liturgical.gold} />
    </>
  ),
  // A chalice with the host above.
  eucharist: (
    <>
      <Circle cx="32" cy="18" r="6" />
      <Path d="M28 18h8M32 14v8" />
      <Path d="M22 28h20l-2 10c-1 4-4 6-8 6s-7-2-8-6z" />
      <Path d="M30 50v4h4v-4M24 54h16" />
    </>
  ),
  // The confessional's grille.
  confession: (
    <>
      <Rect x="16" y="14" width="32" height="36" rx="2" />
      <Path d="M16 22h32M16 32h32M16 42h32M24 14v36M40 14v36" />
      <Path d="M32 18v4M32 28v6M32 38v4" />
    </>
  ),
  // A vial of holy oil.
  anointing: (
    <>
      <Path d="M26 14h12v6c0 2 4 4 4 10v18c0 3-2 4-4 4H26c-2 0-4-1-4-4V30c0-6 4-8 4-10z" />
      <Path d="M26 14h12M28 20h8" />
      <Path d="M30 36c0-2 2-2 2-4s-2-2-2-4M34 40c0-2 2-2 2-4" />
    </>
  ),
  // A chasuble.
  "holy-orders": (
    <>
      <Path d="M22 14c4 4 16 4 20 0v36c0 2-2 4-4 4H26c-2 0-4-2-4-4z" />
      <Path d="M32 14v40M28 26h8M28 38h8" />
    </>
  ),
  // Interlocking rings.
  matrimony: (
    <>
      <Circle cx="24" cy="32" r="10" />
      <Circle cx="40" cy="32" r="10" />
      <Path d="M30 32c2-2 4-2 6 0" />
      <Path d="M22 22l2-4M42 22l-2-4" />
    </>
  ),
};

export function SacramentBadge({
  name,
  size = 44,
  testID,
}: {
  name: SacramentBadgeKey;
  size?: number;
  testID?: string;
}) {
  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <G
        fill="none"
        stroke={liturgical.gold}
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {DRAWINGS[name]}
      </G>
    </Svg>
  );
}
