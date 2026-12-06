import { DOORWAY } from "@/onboarding/cathedralArt";
import {
  ENTERING,
  ENTERING_SETTLE_MS,
  HERO,
  OPENING,
  WORDMARK,
  barTarget,
  endOf,
  landingCathedralWidth,
  letterWindow,
  lockupMove,
  openingStart,
  zoomInto,
} from "@/onboarding/landingMotion";
import { LOCKUP, lockupMarkFrame } from "@/shell/lockupFrame";

describe("the landing's two animations, as numbers", () => {
  it("the opening takes about 3.4 s; the entering about 4 s after the page slides away", () => {
    expect(endOf(OPENING)).toBe(3350);
    expect(ENTERING_SETTLE_MS + endOf(ENTERING)).toBe(4100);
  });

  it("the opening: the crucifix, then the wordmark, the rise, and the cathedral with its buttons", () => {
    const start = (b: { delay: number }) => b.delay;
    expect(start(OPENING.mark)).toBe(0);
    expect(start(OPENING.write)).toBeGreaterThanOrEqual(OPENING.mark.duration);
    expect(start(OPENING.rise)).toBeGreaterThanOrEqual(
      OPENING.write.delay + OPENING.write.duration,
    );
    expect(start(OPENING.art)).toBeGreaterThan(start(OPENING.rise));
    expect(start(OPENING.buttons)).toBeGreaterThan(start(OPENING.art));
  });

  it("the entering: the buttons go, the colour, the doors, the zoom, then the lockup's move last", () => {
    expect(ENTERING.buttons.delay).toBe(0);
    expect(ENTERING.doors.delay).toBeGreaterThanOrEqual(
      ENTERING.colour.delay + ENTERING.colour.duration,
    );
    expect(ENTERING.zoom.delay).toBeGreaterThan(ENTERING.doors.delay);
    expect(ENTERING.move.delay).toBeGreaterThanOrEqual(
      ENTERING.veil.delay + ENTERING.veil.duration,
    );
    expect(endOf(ENTERING)).toBe(ENTERING.move.delay + ENTERING.move.duration);
  });

  it("VIA FIDEI writes itself out letter by letter, in order, each overlapping the next", () => {
    expect(WORDMARK.join("")).toBe("VIA FIDEI");
    const windows = WORDMARK.map((_, i) => letterWindow(i));
    windows.forEach(([a, b], i) => {
      expect(a).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(1);
      expect(b).toBeGreaterThan(a);
      if (i > 0) expect(a).toBeGreaterThan(windows[i - 1]![0]);
      if (i < windows.length - 1) expect(b).toBeGreaterThan(letterWindow(i + 1)[0]);
    });
  });

  it("the lockup is the website's header brand: a 44 x 60 crucifix, the wordmark at 24, 14 apart", () => {
    expect([HERO.markWidth, HERO.markHeight, HERO.word, HERO.gap]).toEqual([44, 60, 24, 14]);
  });

  it("the opening starts with the crucifix in the middle of the screen", () => {
    const lockup = { x: 100, y: 60, width: 200, height: 60 };
    const { dx, dy } = openingStart(lockup, 44, { width: 400, height: 800 });
    expect(lockup.x + dx + 22).toBe(200);
    expect(lockup.y + dy + 30).toBe(400);
  });

  it("the cathedral: the width of a phone, 560 at most on a tablet, smaller with large text or little room", () => {
    expect(landingCathedralWidth(390, false, 1, 1000)).toBe(358);
    expect(landingCathedralWidth(1024, true, 1, 1000)).toBe(560);
    expect(landingCathedralWidth(390, false, 2, 1000)).toBe(251);
    // Landscape: never taller than the room between the lockup and the buttons.
    expect(landingCathedralWidth(844, false, 1, 150)).toBe(241);
    expect(landingCathedralWidth(320, false, 3, 40)).toBe(140);
  });

  it("the zoom brings the doorway to the middle and its opening over the whole screen", () => {
    for (const [stage, screen] of [
      [
        { x: 15, y: 300, width: 360, height: 199 },
        { width: 390, height: 844 },
      ],
      [
        { x: 232, y: 400, width: 560, height: 310 },
        { width: 1024, height: 1366 },
      ],
    ] as const) {
      const z = zoomInto(stage, screen);
      const k = stage.width / 260;
      // The opening's straight part, grown, covers the screen.
      expect(z.scale * DOORWAY.straight.width * k).toBeGreaterThan(screen.width);
      expect(z.scale * DOORWAY.straight.height * k).toBeGreaterThan(screen.height);
      // The doorway (scaled about the drawing's centre, then moved) lands in the middle.
      const centre = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };
      const door = { x: stage.x + DOORWAY.centre.x * k, y: stage.y + (DOORWAY.centre.y + 4) * k };
      expect(centre.x + z.scale * (door.x - centre.x) + z.x).toBeCloseTo(screen.width / 2);
      expect(centre.y + z.scale * (door.y - centre.y) + z.y).toBeCloseTo(screen.height / 2);
    }
  });

  it("the entering ends on the header's lockup frame (stream A's src/shell/lockupFrame.ts)", () => {
    const cases = [
      { os: "ios", insets: { top: 59, left: 0 }, fontScale: 1 },
      { os: "ios", insets: { top: 20, left: 0 }, fontScale: 1.3 },
      { os: "android", insets: { top: 24, left: 48 }, fontScale: 1 },
      { os: "android", insets: { top: 0, left: 0 }, fontScale: 1.2 },
    ] as const;
    for (const c of cases) {
      const frame = lockupMarkFrame(c.insets, c.os);
      const end = barTarget({ ...c, heroMarkWidth: 44 });
      // The crucifix lands centred on AppBarLockup's crucifix, at its size.
      expect(end.markCentre).toEqual({
        x: frame.x + frame.width / 2,
        y: frame.y + frame.height / 2,
      });
      expect(end.markScale * 44).toBe(frame.width);
      // The wordmark lands after it, by the header's gap, at the header's size.
      expect(end.word).toEqual({
        left: frame.x + frame.width + LOCKUP.gap,
        centreY: c.insets.top + (c.os === "android" ? LOCKUP.row.android : LOCKUP.row.ios) / 2,
        size: LOCKUP.wordmark.size * Math.min(c.fontScale, LOCKUP.wordmark.maxScale),
      });
    }
    // Above 1.3x the header draws only the crucifix, and so does the end of the entering.
    expect(
      barTarget({ os: "ios", insets: { top: 0, left: 0 }, fontScale: 1.31, heroMarkWidth: 44 })
        .word,
    ).toBeNull();
  });

  it("the header's lockup: 16 in from the safe area, centred in a 44 (iOS) / 48 (Android) row", () => {
    const ios = barTarget({
      os: "ios",
      insets: { top: 59, left: 0 },
      fontScale: 1,
      heroMarkWidth: 44,
    });
    expect(ios.markCentre).toEqual({ x: 16 + LOCKUP.mark.w / 2, y: 59 + 22 });
    expect(ios.markScale).toBe(0.5);
    expect(ios.word).toEqual({ left: 16 + 22 + 10, centreY: 81, size: 17 });
    const android = barTarget({
      os: "android",
      insets: { top: 24, left: 8 },
      fontScale: 1.2,
      heroMarkWidth: 44,
    });
    expect(android.markCentre).toEqual({ x: 8 + 16 + 11, y: 24 + 24 });
    expect(android.word!.size).toBeCloseTo(17 * 1.2);
    // Above 1.3x the header draws only the crucifix.
    expect(
      barTarget({ os: "ios", insets: { top: 0, left: 0 }, fontScale: 1.4, heroMarkWidth: 44 }).word,
    ).toBeNull();
  });

  it("the lockup's move ends exactly on the header's: the crucifix's centre and the word's left edge", () => {
    const mark = { x: 120, y: 80, width: 44, height: 60 };
    const word = { x: 178, y: 95, width: 180, height: 30 };
    const target = barTarget({
      os: "ios",
      insets: { top: 47, left: 0 },
      fontScale: 1,
      heroMarkWidth: 44,
    });
    const m = lockupMove(mark, word, 24, target);
    expect(mark.x + mark.width / 2 + m.mark.x).toBe(target.markCentre.x);
    expect(mark.y + mark.height / 2 + m.mark.y).toBe(target.markCentre.y);
    expect(m.mark.scale).toBe(0.5);
    const scale = 17 / 24;
    expect(m.word.scale).toBeCloseTo(scale);
    expect(word.x + word.width / 2 + m.word.x - (word.width * scale) / 2).toBeCloseTo(
      target.word!.left,
    );
    expect(word.y + word.height / 2 + m.word.y).toBe(target.word!.centreY);
    expect(m.word.fade).toBe(false);
    // Only the crucifix in the header: the wordmark goes with it and fades.
    const markOnly = lockupMove(mark, word, 24, { ...target, word: null });
    expect(markOnly.word).toEqual({ x: m.mark.x, y: m.mark.y, scale: 0.5, fade: true });
  });
});
