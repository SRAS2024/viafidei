import type { Palette } from "@/theme/tokens";

/**
 * The owner's cathedral (1.3, A1): his picture of a Gothic cathedral at night, its doors lit
 * (assets/onboarding/cathedral.jpg), and the line drawing made from that same picture by
 * tools/make-cathedral-sketch.py (assets/onboarding/cathedral-sketch.png), so the two register
 * by construction. The landing shows the drawing at rest; the entering colours it into the
 * picture while the view zooms toward the doors and the doors swing open (Cathedral.tsx,
 * landingMotion.ts).
 *
 * Every number here is in the picture's own pixels, origin at its top left.
 * __tests__/cathedral.test.ts holds them to the two files and to the script that made them.
 */

/** The picture: the whole frame, night sky to cobbles (the shape of a phone's screen). */
export const PICTURE = { width: 850, height: 1850 } as const;

/** The part of the picture the drawing shows: the building and its stairs (no sky, no cobbles). */
export const DRAWING = { x: 0, y: 250, width: 850, height: 1240 } as const;

/** The drawing's file: 1.5 x its part of the picture (more than twice the widest it is drawn). */
export const DRAWING_FILE = { width: 1275, height: 1860 } as const;

/** The drawing's proportions (height over width): the shape of the landing's stage. */
export const CATHEDRAL_ASPECT = DRAWING.height / DRAWING.width;

/**
 * The main doors, measured on the picture (its dark wood, column by column and row by row):
 * x 384–517, y 1097–1248. The two leaves meet at the seam (x 451, the darkest column) and hang
 * on hinges at their outer edges (x 384 and x 518).
 */
export const DOORS = { x: 384, y: 1097, width: 134, height: 152, seam: 451 } as const;

/** Each leaf: where it is cut from the picture, and which edge is its hinge. */
export const LEAVES = {
  left: { x: DOORS.x, width: DOORS.seam - DOORS.x, hinge: "left" },
  right: { x: DOORS.seam, width: DOORS.x + DOORS.width - DOORS.seam, hinge: "right" },
} as const;

/** How far each leaf turns on its hinge, away from the viewer (an inward swing). */
export const DOOR_SWING_DEG = 84;

export type Rect = { x: number; y: number; width: number; height: number };

/** The stage's own layout, in points, relative to the drawing's top left. */
export type StageGeometry = {
  /** Points per picture pixel. */
  k: number;
  /** The drawing (the stage's own box). */
  width: number;
  height: number;
  /** The whole picture: it reaches above (the sky) and below (the cobbles) the drawing. */
  picture: Rect;
  /** The doors, and each leaf, relative to the picture's top left. */
  doors: Rect;
  leaves: { left: Rect; right: Rect };
  /** The doors' middle, relative to the stage (the drawing). */
  doorCentre: { x: number; y: number };
  /** The leaves' perspective (the same for both). */
  perspective: number;
};

export function stageGeometry(width: number): StageGeometry {
  const k = width / DRAWING.width;
  const height = Math.round(width * CATHEDRAL_ASPECT);
  const leaf = (l: { x: number; width: number }): Rect => ({
    x: l.x * k,
    y: DOORS.y * k,
    width: l.width * k,
    height: DOORS.height * k,
  });
  return {
    k,
    width,
    height,
    picture: {
      x: -DRAWING.x * k,
      y: -DRAWING.y * k,
      width: PICTURE.width * k,
      height: PICTURE.height * k,
    },
    doors: { x: DOORS.x * k, y: DOORS.y * k, width: DOORS.width * k, height: DOORS.height * k },
    leaves: { left: leaf(LEAVES.left), right: leaf(LEAVES.right) },
    doorCentre: {
      x: (DOORS.x + DOORS.width / 2 - DRAWING.x) * k,
      y: (DOORS.y + DOORS.height / 2 - DRAWING.y) * k,
    },
    // Deep enough that an open leaf looks like a door seen from the street, not a card.
    perspective: 2.4 * DOORS.height * k,
  };
}

/**
 * Where the colour comes in, relative to the stage (the drawing's top left), as the owner's
 * picture replaces the drawing:
 * - "picture", the full entering: the whole picture, the night sky above the drawing and the
 *   cobbles below it, which the zoom soon spreads over the screen (the Landing keeps its lockup
 *   legible over it: landingMotion.ts LEGIBLE);
 * - "drawing", the gentle entering (1.3.1, A2.3: Reduce Motion, nothing zooms): only the
 *   drawing's own box, so the drawing colours in where it rests. Unclipped, the sky reached up
 *   behind the lockup on phones (its dark letters on a navy band) and the cobbles down into the
 *   buttons' place.
 * Either way the box's edges melt into the paper (Cathedral.tsx, PICTURE_FEATHER).
 */
export function colourWindow(g: StageGeometry, shown: "picture" | "drawing"): Rect {
  return shown === "picture" ? g.picture : { x: 0, y: 0, width: g.width, height: g.height };
}

export type Scheme = "light" | "dark";

/**
 * The drawing's ink: the theme's ink on its paper (ink on ivory; in dark, the soft ivory ink on
 * the charcoal paper, a little lighter, so the drawing stays as quiet as on ivory).
 */
export function drawingInk(
  scheme: Scheme,
  colors: Pick<Palette, "ink" | "inkSoft">,
): { color: string; opacity: number } {
  return scheme === "light"
    ? { color: colors.ink, opacity: 0.88 }
    : { color: colors.inkSoft, opacity: 0.72 };
}

/**
 * The light behind the doors and blooming out of them: warm gold at its edge to ivory at its
 * heart. The same in both themes (the doors open onto light; the veil then brings the page's
 * own paper).
 */
export const DOOR_LIGHT = { heart: "#FFFDF6", warm: "#F8E9C4", gold: "#E2B666" } as const;
