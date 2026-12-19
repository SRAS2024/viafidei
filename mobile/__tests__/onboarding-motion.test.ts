import fs from "node:fs";
import path from "node:path";
import { AccessibilityInfo } from "react-native";

import {
  CATHEDRAL_ASPECT,
  colourWindow,
  DOORS,
  DRAWING,
  stageGeometry,
} from "@/onboarding/cathedralArt";
import {
  appIsActive,
  ENTERING_RESTARTS,
  landingMode,
  readLandingFlags,
  restartAfterAway,
} from "@/onboarding/landingMode";
import {
  BLOOM,
  CATHEDRAL_MIN_WIDTH,
  DOORS_FOCUS_MS,
  ENTERING,
  ENTERING_SETTLE_MS,
  GENTLE,
  GENTLE_BLOOM,
  HERO,
  LEGIBLE,
  MARK_START_SCALE,
  OPENING,
  OPENING_DECORATIVE,
  SPLASH,
  WORDMARK,
  ZOOM,
  barTarget,
  bloomReach,
  doorsOnScreen,
  endOf,
  landingCathedralWidth,
  letterWindow,
  lockupMove,
  openingStart,
  wordmarkLetterSpacing,
  zoomInto,
  type Beat,
} from "@/onboarding/landingMotion";
import {
  forgetHeaderLockup,
  LOCKUP,
  measuredHeaderLockup,
  noteHeaderLockup,
  PAD_TAB_BAR,
  RAIL_WIDTH,
  tabsChrome,
} from "@/shell/lockupFrame";
import { stillness } from "@/onboarding/reveal";
import {
  createWelcome,
  WELCOME_HEARD_ANDROID_MS,
  WELCOME_HEARD_CAP_MS,
  WELCOME_SAID_AFTER_MS,
  welcomeHeardMs,
} from "@/onboarding/welcome";
import { isSyllable, spokenMs } from "@/a11y/heard";
import { translate } from "@/i18n";

describe("the landing's two animations, as numbers", () => {
  it("the opening takes about 3.4 s; the entering about 3.9 s after the page slides away", () => {
    expect(endOf(OPENING)).toBe(3350);
    expect(ENTERING_SETTLE_MS + endOf(ENTERING)).toBe(3900);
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

  it("the entering (1.3): it colours in and zooms as the doors swing open; the light; the paper; the lockup", () => {
    const end = (b: Beat) => b.delay + b.duration;
    const { buttons, colour, zoom, doors, bloom, veil, move } = ENTERING;
    // The buttons go at once, quickly.
    expect(buttons.delay).toBe(0);
    expect(end(buttons)).toBeLessThan(doors.delay);
    // The owner's words: "as it zooms into the opening doors it should color into ... the
    // cathedral ... and zooms in as the doors swing open". The colour and the zoom start
    // together; the doors start to swing while it is still colouring in...
    expect([colour.delay, zoom.delay]).toEqual([0, 0]);
    expect(doors.delay).toBeGreaterThan(0);
    expect(doors.delay).toBeLessThan(end(colour));
    // ...the picture is whole before they are fully open, and they are open before the zoom ends.
    expect(end(colour)).toBeLessThan(end(doors));
    expect(end(doors)).toBeLessThan(end(zoom));
    // The light blooms out of the doorway as they finish opening, on until the zoom has ended.
    expect(bloom.delay).toBeGreaterThan(doors.delay);
    expect(bloom.delay).toBeLessThan(end(doors));
    expect(end(bloom)).toBeGreaterThanOrEqual(end(zoom));
    // The page's paper comes back once the zoom has ended; then the lockup moves, last.
    expect(veil.delay).toBeGreaterThanOrEqual(end(zoom));
    expect(move.delay).toBeGreaterThanOrEqual(end(veil));
    expect(endOf(ENTERING)).toBe(end(move));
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

  it("the opening starts where the native splash ends: its crucifix's size, on its ivory", () => {
    // app.config.ts: the 1024 px splash image, 200 pt wide, on ivory in both themes.
    const config = fs.readFileSync(path.join(__dirname, "../app.config.ts"), "utf8");
    const splash = config.slice(config.indexOf('"expo-splash-screen"'));
    expect(splash).toMatch(/imageWidth: 200,/);
    expect(splash).toMatch(/backgroundColor: IVORY,\s*dark: \{[^}]*backgroundColor: IVORY \}/);
    expect(config).toMatch(new RegExp(`IVORY = "${SPLASH.ground}"`));
    expect(SPLASH.imageWidth).toBe(200);
    // Its crucifix is 758 of the image's 1024 px: about 148 pt tall, 2.47 times the lockup's.
    expect(HERO.markHeight * MARK_START_SCALE).toBeCloseTo(148.05, 2);
    expect(HERO.markWidth * MARK_START_SCALE).toBeCloseTo(108.6, 1);
    expect(MARK_START_SCALE).toBeCloseTo(2.467, 3);
  });

  it("VIA FIDEI keeps the header's tracking on both systems, the lockup centred", () => {
    const spacing = 2.4;
    for (const os of ["ios", "android"]) {
      const letters = WORDMARK.map((_, i) => wordmarkLetterSpacing(i, spacing, os));
      // Each letter's spacing plus its margin: eight gaps between nine letters, none after.
      const total = letters.reduce((sum, l) => sum + l.letterSpacing + l.marginRight, 0);
      expect(total).toBeCloseTo(8 * spacing, 6);
    }
    // Android spaces one-letter texts by their margin (it adds letter-spacing only inside a text).
    expect(wordmarkLetterSpacing(0, spacing, "android")).toEqual({
      letterSpacing: 0,
      marginRight: spacing,
    });
    expect(wordmarkLetterSpacing(8, spacing, "android")).toEqual({
      letterSpacing: 0,
      marginRight: 0,
    });
    expect(wordmarkLetterSpacing(8, spacing, "ios")).toEqual({
      letterSpacing: spacing,
      marginRight: -spacing,
    });
  });

  it("the opening starts with the crucifix in the middle of the screen", () => {
    const lockup = { x: 100, y: 60, width: 200, height: 60 };
    const { dx, dy } = openingStart(lockup, 44, { width: 400, height: 800 });
    expect(lockup.x + dx + 22).toBe(200);
    expect(lockup.y + dy + 30).toBe(400);
  });

  it("the cathedral (portrait): the width of a phone, 560 at most on a tablet, smaller with large text or little room", () => {
    expect(landingCathedralWidth(390, false, 1, 1000)).toBe(358);
    expect(landingCathedralWidth(1024, true, 1, 1000)).toBe(560);
    expect(landingCathedralWidth(390, false, 2, 1000)).toBe(251);
    // A phone's height is what limits the tall drawing: an iPhone 15 (495 pt between the
    // lockup and the buttons), an iPhone SE (391).
    expect(landingCathedralWidth(390, false, 1, 495)).toBe(328);
    expect(landingCathedralWidth(375, false, 1, 391)).toBe(257);
    // An iPad on its side (1366 x 1024: 724 pt of room).
    expect(landingCathedralWidth(1366, true, 1, 724)).toBe(485);
    // Too little room (a window on its side, the largest text): the smallest, and it scrolls.
    expect(landingCathedralWidth(844, false, 1, 150)).toBe(CATHEDRAL_MIN_WIDTH);
    expect(landingCathedralWidth(320, false, 3, 40)).toBe(CATHEDRAL_MIN_WIDTH);
    // Whenever the room allows more than the smallest, the drawing fits it (16 pt to spare).
    for (const room of [250, 300, 391, 495, 600, 724, 900]) {
      for (const [w, wide] of [
        [375, false],
        [390, false],
        [430, false],
        [744, true],
        [1024, true],
        [1366, true],
      ] as const) {
        const width = landingCathedralWidth(w, wide, 1, room);
        if (width > CATHEDRAL_MIN_WIDTH) {
          expect(Math.round(width * CATHEDRAL_ASPECT)).toBeLessThanOrEqual(room - 16);
        }
        expect(width).toBeLessThanOrEqual(wide ? 560 : w - 32);
      }
    }
  });

  // The stages the landing lays out (landingCathedralWidth, centred in the room).
  const SCREENS = [
    // iPhone 15
    [
      { x: 31, y: 167.5, width: 328, height: 478 },
      { width: 390, height: 844 },
    ],
    // iPhone SE
    [
      { x: 59, y: 128, width: 257, height: 375 },
      { width: 375, height: 667 },
    ],
    // iPhone 15, the largest text
    [
      { x: 69.5, y: 181.5, width: 251, height: 366 },
      { width: 390, height: 844 },
    ],
    // A tall window with room to spare
    [
      { x: 15, y: 200, width: 360, height: 525 },
      { width: 390, height: 844 },
    ],
    // iPad, upright and on its side
    [
      { x: 232, y: 248.5, width: 560, height: 817 },
      { width: 1024, height: 1366 },
    ],
    [
      { x: 440.5, y: 132, width: 485, height: 708 },
      { width: 1366, height: 1024 },
    ],
  ] as const;

  it("the zoom brings the doors to the middle of the screen and close (3x to 6x)", () => {
    for (const [stage, screen] of SCREENS) {
      const z = zoomInto(stage, screen);
      const k = stage.width / DRAWING.width;
      // The doors' middle at rest: x 451, y 1173 of the picture; the drawing starts at y 250.
      const doors = doorsOnScreen(stage);
      expect(doors.x).toBeCloseTo(stage.x + 451 * k, 6);
      expect(doors.y).toBeCloseTo(stage.y + (1173 - 250) * k, 6);
      // Scaled about the drawing's centre, then moved: the doors land in the middle.
      const centre = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };
      expect(centre.x + z.scale * (doors.x - centre.x) + z.x).toBeCloseTo(screen.width / 2, 6);
      expect(centre.y + z.scale * (doors.y - centre.y) + z.y).toBeCloseTo(screen.height / 2, 6);
      // As close as the picture allows: the doors 0.8 of the screen across, or 6x (the stone
      // would soften past it), never less than 3x.
      const wanted = (ZOOM.doorsAcross * screen.width) / (DOORS.width * k);
      expect(z.scale).toBeCloseTo(Math.min(ZOOM.max, Math.max(ZOOM.min, wanted)), 10);
    }
    // On a phone it reaches the cap; with room to spare it stops at 0.8 of the screen.
    expect(zoomInto(SCREENS[0][0], SCREENS[0][1]).scale).toBe(6);
    const roomy = zoomInto(SCREENS[3][0], SCREENS[3][1]);
    expect(roomy.scale).toBeLessThan(6);
    expect(roomy.scale * DOORS.width * (360 / 850)).toBeCloseTo(0.8 * 390, 6);
  });

  it("the light blooms out of the doorway until its solid heart covers the whole screen", () => {
    // It starts inside the doorway: its heart smaller than the doors are tall.
    expect(BLOOM.from * BLOOM.across * BLOOM.heart).toBeLessThan(1);
    for (const [stage, screen] of SCREENS) {
      const z = zoomInto(stage, screen);
      const reach = bloomReach(stage, screen, z);
      expect(reach).toBeGreaterThan(BLOOM.from);
      // At the end: the disc (BLOOM.across x the doors' height, grown by the zoom and by its
      // own reach) centred on the doors, now in the middle of the screen.
      const k = stage.width / DRAWING.width;
      const heart = ((BLOOM.across * DOORS.height * k) / 2) * BLOOM.heart * reach * z.scale;
      expect(heart).toBeGreaterThan(Math.hypot(screen.width, screen.height) / 2);
    }
  });

  it("the lockup stays legible: the night while the picture is behind it, the day while the light is", () => {
    const windows = [
      LEGIBLE.night.colour,
      LEGIBLE.night.bloom,
      LEGIBLE.day.bloom,
      LEGIBLE.day.veil,
    ];
    // Each window lies inside its beat: at rest (nothing begun) and at the end (the light
    // over, the paper back) neither shows, so the drawing on its paper and the header's
    // lockup are untouched.
    for (const [from, to] of windows) {
      expect(from).toBeGreaterThan(0);
      expect(to).toBeLessThan(1);
      expect(to).toBeGreaterThan(from);
    }
    // The night goes as the day comes: the letters cross from one colour to the other.
    expect(LEGIBLE.night.bloom).toEqual(LEGIBLE.day.bloom);
    // The shade: at most half black, from the top of the screen to a little under the lockup.
    expect(LEGIBLE.shade.opacity).toBeLessThanOrEqual(0.5);
    expect(LEGIBLE.shade.below).toBeGreaterThan(0);
  });

  it("tablets: the entering ends beside the Android rail and under the iPad's floating tab bar", () => {
    // An 800 dp Android tablet (medium): the rail (96 dp + the left inset it covers) stands before
    // the page, whose header pads the inset again; the crucifix is 16 in from there.
    const tablet = tabsChrome({ os: "android", windowClass: "medium", insetsLeft: 0 });
    expect(tablet).toEqual({ left: RAIL_WIDTH, top: 0 });
    const onTablet = barTarget({
      os: "android",
      insets: { top: 24, left: 0 },
      fontScale: 1,
      heroMarkWidth: 44,
      chrome: tablet,
    });
    // Seen on viafidei-tablet: header-home at x 104 dp (rail 96 + the row's 8), its crucifix at 112.
    expect(onTablet.markCentre).toEqual({ x: 96 + 16 + 11, y: 24 + 24 });
    expect(onTablet.word!.left).toBe(96 + 16 + 22 + 10);
    // A phone on its side with the camera cut-out at the left (expanded, 48 dp inset).
    const side = tabsChrome({ os: "android", windowClass: "expanded", insetsLeft: 48 });
    expect(
      barTarget({
        os: "android",
        insets: { top: 0, left: 48 },
        fontScale: 1,
        heroMarkWidth: 44,
        chrome: side,
      }).markCentre.x,
    ).toBe(96 + 48 + 48 + 16 + 11);
    // A phone (compact) has the bottom bar: nothing before the page.
    expect(tabsChrome({ os: "android", windowClass: "compact", insetsLeft: 0 })).toEqual({
      left: 0,
      top: 0,
    });
    // iPad (VF S3 iPad, 1032 pt): the header's row starts at 96, under the window's 32 pt top
    // inset (measured on the device: the entering ended 8 pt low with 72 for a 24 pt inset).
    const pad = tabsChrome({ os: "ios", windowClass: "expanded", isPad: true, insetsLeft: 0 });
    expect(pad).toEqual({ left: 0, top: PAD_TAB_BAR });
    const onPad = barTarget({
      os: "ios",
      insets: { top: 32, left: 0 },
      fontScale: 1,
      heroMarkWidth: 44,
      chrome: pad,
    });
    expect(onPad.markCentre).toEqual({ x: 16 + 11, y: 96 + 22 });
    expect(onPad.word!.centreY).toBe(96 + 22);
    // An iPhone, and an iPad in Split View 1/3 (compact), have nothing above the page.
    expect(tabsChrome({ os: "ios", windowClass: "compact", isPad: true, insetsLeft: 0 })).toEqual({
      left: 0,
      top: 0,
    });
    expect(tabsChrome({ os: "ios", windowClass: "medium", isPad: false, insetsLeft: 0 })).toEqual({
      left: 0,
      top: 0,
    });
  });

  it("once the header has said where its crucifix is, the entering ends exactly there", () => {
    forgetHeaderLockup();
    const window = { width: 1032, height: 1376 };
    expect(measuredHeaderLockup(window)).toBeNull();
    // The iPad with its sidebar: the header's crucifix is 320 pt in, at the top of the page.
    noteHeaderLockup({ x: 336, y: 31, width: 22, height: 30 }, window, 24);
    const measured = measuredHeaderLockup(window);
    const end = barTarget({
      os: "ios",
      insets: { top: 24, left: 0 },
      fontScale: 1,
      heroMarkWidth: 44,
      chrome: { left: 0, top: PAD_TAB_BAR },
      measured,
    });
    expect(end.markCentre).toEqual({ x: 336 + 11, y: 31 + 15 });
    expect(end.word).toEqual({ left: 336 + 22 + LOCKUP.gap, centreY: 46, size: 17 });
    // Only for a window of the size it was measured in (turned, it is computed again).
    expect(measuredHeaderLockup({ width: 1376, height: 1032 })).toBeNull();
    // A frame that cannot be the header's (off the screen, mid-page) is not kept.
    noteHeaderLockup({ x: 600, y: 31, width: 22, height: 30 }, window, 24);
    noteHeaderLockup({ x: 16, y: 700, width: 22, height: 30 }, window, 24);
    expect(measuredHeaderLockup(window)).toEqual({ x: 336, y: 31, width: 22, height: 30 });
    forgetHeaderLockup();
  });

  it("a page laid out before it knows the safe area does not move the header behind the clock", () => {
    forgetHeaderLockup();
    const window = { width: 402, height: 874 };
    // As an iPhone 17 reported it after a second login: 62 pt too high, and last of all.
    noteHeaderLockup({ x: 16, y: 7, width: 22, height: 30 }, window, 0);
    expect(measuredHeaderLockup(window)).toBeNull();
    noteHeaderLockup({ x: 16, y: 69, width: 22, height: 30 }, window, 62);
    noteHeaderLockup({ x: 16, y: 7, width: 22, height: 30 }, window, 0);
    noteHeaderLockup({ x: 16, y: 7, width: 22, height: 30 }, window, 62);
    expect(measuredHeaderLockup(window)).toEqual({ x: 16, y: 69, width: 22, height: 30 });
    forgetHeaderLockup();
  });

  it("the crucifix keeps its size and the wordmark the header's: phones, both systems", () => {
    for (const c of [
      { os: "ios", insets: { top: 59, left: 0 }, fontScale: 1 },
      { os: "android", insets: { top: 24, left: 48 }, fontScale: 1.2 },
    ] as const) {
      const end = barTarget({ ...c, heroMarkWidth: 44 });
      expect(end.markScale * 44).toBe(LOCKUP.mark.w);
      expect(end.word!.size).toBeCloseTo(
        LOCKUP.wordmark.size * Math.min(c.fontScale, LOCKUP.wordmark.maxScale),
      );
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

describe("1.3.1 A2: the landing's own motion", () => {
  const end = (b: Beat) => b.delay + b.duration;

  it("a screen reader keeps the full entering (and a decorative opening); Reduce Motion has the gentle one", () => {
    expect(landingMode({ reduceMotion: false, screenReader: false })).toEqual({
      opening: "full",
      entering: "full",
    });
    expect(landingMode({ reduceMotion: false, screenReader: true })).toEqual({
      opening: "decorative",
      entering: "full",
    });
    expect(landingMode({ reduceMotion: true, screenReader: false })).toEqual({
      opening: "still",
      entering: "gentle",
    });
    expect(landingMode({ reduceMotion: true, screenReader: true })).toEqual({
      opening: "still",
      entering: "gentle",
    });
  });

  it("other screens keep their stillness: a screen reader still stills them", async () => {
    const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
    try {
      reader.mockImplementation(() => Promise.resolve(true));
      expect(await stillness()).toBe(true);
      // The landing reads the same setting for itself, and still plays.
      expect(landingMode(await readLandingFlags()).entering).toBe("full");
    } finally {
      reader.mockImplementation(() => Promise.resolve(false));
    }
  });

  it("the settings are read as they are now; one that cannot be read counts as off", async () => {
    const reduce = jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockRejectedValueOnce(new Error("unavailable"));
    expect(await readLandingFlags()).toEqual({ reduceMotion: false, screenReader: false });
    reduce.mockResolvedValueOnce(true);
    expect(await readLandingFlags()).toEqual({ reduceMotion: true, screenReader: false });
    reduce.mockRestore();
  });

  it("the app counts as active unless it is inactive (a sheet over it) or in the background", () => {
    expect(appIsActive("active")).toBe(true);
    expect(appIsActive("inactive")).toBe(false);
    expect(appIsActive("background")).toBe(false);
    for (const unknown of ["unknown", "extension", null, undefined]) {
      expect(appIsActive(unknown)).toBe(true);
    }
  });

  it("away before half-way, the entering starts again, once; past half-way it plays on", () => {
    expect(ENTERING_RESTARTS).toBe(1);
    expect(restartAfterAway(false, 0)).toBe(true);
    expect(restartAfterAway(false, 1)).toBe(false);
    expect(restartAfterAway(true, 0)).toBe(false);
  });

  it("the gentle entering takes about 2 s: the colour cross-fades in as the doors open, then the light", () => {
    // No zoom, no paper, no lockup moving: only these four.
    expect(Object.keys(GENTLE).sort()).toEqual(["bloom", "buttons", "colour", "doors"]);
    const total = ENTERING_SETTLE_MS + endOf(GENTLE);
    expect(total).toBeGreaterThanOrEqual(1800);
    expect(total).toBeLessThanOrEqual(2500);
    expect(endOf(GENTLE)).toBeLessThan(endOf(ENTERING));
    const { buttons, colour, doors, bloom } = GENTLE;
    // The buttons go at once, quickly.
    expect(buttons.delay).toBe(0);
    expect(end(buttons)).toBeLessThan(doors.delay);
    // The drawing colours into the owner's picture while the doors swing open...
    expect(colour.delay).toBe(0);
    expect(doors.delay).toBeGreaterThan(0);
    expect(doors.delay).toBeLessThan(end(colour));
    // ...and the light blooms out of the doorway as they finish opening.
    expect(bloom.delay).toBeGreaterThan(doors.delay);
    expect(bloom.delay).toBeLessThan(end(doors));
    expect(end(bloom)).toBe(endOf(GENTLE));
  });

  it("the gentle light: a glow that fills the doorway, never the whole screen", () => {
    // iPhone 15 and a 13" iPad, portrait (the cathedral where it rests).
    for (const [stage, screen] of [
      [
        { x: 31, y: 167.5, width: 328, height: 478 },
        { width: 390, height: 844 },
      ],
      [
        { x: 236, y: 300, width: 560, height: 816 },
        { width: 1032, height: 1376 },
      ],
    ] as const) {
      const k = stage.width / DRAWING.width;
      const heart = ((BLOOM.across * DOORS.height * k) / 2) * BLOOM.heart * GENTLE_BLOOM;
      const disc = BLOOM.across * DOORS.height * k * GENTLE_BLOOM;
      // Its solid heart is as tall as the doorway...
      expect(2 * heart).toBeGreaterThan(DOORS.height * k);
      // ...and the whole glow stays well inside the screen, far short of the full entering's.
      expect(disc).toBeLessThan(screen.width / 2);
      expect(GENTLE_BLOOM).toBeLessThan(bloomReach(stage, screen, zoomInto(stage, screen)));
    }
    expect(GENTLE_BLOOM).toBeGreaterThan(BLOOM.from);
  });

  it("the gentle colour comes in where the drawing rests: never up behind the lockup, never down into the buttons' place", () => {
    // The landing's layout, upright, at the usual text size: the lockup 60 tall, 24 under the
    // safe area; the two buttons (116) 24 over its bottom; the room between them less 16 on
    // each side; the drawing centred in it (landingCathedralWidth).
    for (const { screen, wide, safe, stage } of [
      // iPhone 15
      {
        screen: { width: 390, height: 844 },
        wide: false,
        safe: { top: 59, bottom: 34 },
        stage: { x: 31, y: 167.5, width: 328, height: 478 },
      },
      // iPhone SE
      {
        screen: { width: 375, height: 667 },
        wide: false,
        safe: { top: 20, bottom: 0 },
        stage: { x: 59, y: 128, width: 257, height: 375 },
      },
      // An Android phone (412 x 915, gesture navigation)
      {
        screen: { width: 412, height: 915 },
        wide: false,
        safe: { top: 48, bottom: 24 },
        stage: { x: 26, y: 179, width: 360, height: 525 },
      },
      // A 12.9-inch iPad, upright
      {
        screen: { width: 1024, height: 1366 },
        wide: true,
        safe: { top: 24, bottom: 20 },
        stage: { x: 232, y: 248.5, width: 560, height: 817 },
      },
    ]) {
      const lockupBottom = safe.top + 24 + HERO.markHeight;
      const buttonsTop = screen.height - safe.bottom - 24 - 116;
      const room = buttonsTop - lockupBottom - 32;
      expect(landingCathedralWidth(screen.width, wide, 1, room)).toBe(stage.width);
      expect(stage.x).toBe((screen.width - stage.width) / 2);
      expect(stage.y).toBe(lockupBottom + 16 + (room - stage.height) / 2);
      const g = stageGeometry(stage.width);
      expect(g.height).toBe(stage.height);
      // The gentle entering (nothing zooms): the drawing's own box, under the lockup's paper
      // and over the buttons' place.
      const gentle = colourWindow(g, "drawing");
      expect(stage.y + gentle.y).toBeGreaterThanOrEqual(lockupBottom + 16);
      expect(stage.y + gentle.y + gentle.height).toBeLessThanOrEqual(buttonsTop - 16);
      // The whole picture reaches both: its night sky up behind the lockup, its cobbles down
      // where the buttons were. Only the full entering shows it, its zoom spreading it over
      // the screen while the lockup keeps its night shade and ivory letters (LEGIBLE).
      const whole = colourWindow(g, "picture");
      expect(stage.y + whole.y).toBeLessThan(lockupBottom);
      expect(stage.y + whole.y + whole.height).toBeGreaterThan(buttonsTop);
    }
  });

  it("with a screen reader the opening keeps its decorative beats, not the buttons'", () => {
    expect(OPENING_DECORATIVE).toEqual({
      mark: OPENING.mark,
      write: OPENING.write,
      rise: OPENING.rise,
      art: OPENING.art,
    });
    expect("buttons" in OPENING_DECORATIVE).toBe(false);
  });

  it("the doors' element takes the screen reader before the doors begin to move", () => {
    expect(DOORS_FOCUS_MS).toBeGreaterThan(0);
    expect(DOORS_FOCUS_MS).toBeLessThanOrEqual(GENTLE.doors.delay);
    expect(DOORS_FOCUS_MS).toBeLessThanOrEqual(ENTERING.doors.delay);
  });
});

describe("the welcome after a sign-in, and when it has been heard (F32)", () => {
  /**
   * `held`: how long the voice holds what it is given before it begins it (behind the name of a
   * page, src/a11y/voice.ts); `said` has what it has begun.
   */
  function rig(os: string, reader: boolean, held = 0) {
    const said: string[] = [];
    const timers: { at: number; fn: () => void; live: boolean }[] = [];
    let now = 0;
    let finished: ((a: string) => void) | null = null;
    const w = createWelcome({
      os,
      screenReaderOn: async () => reader,
      say: (text: string, begun?: () => void) => {
        const t = {
          at: now + held,
          fn: () => {
            said.push(text);
            begun?.();
          },
          live: true,
        };
        timers.push(t);
        return () => {
          t.live = false;
        };
      },
      onFinished: (listener) => {
        finished = listener;
        return () => {
          finished = null;
        };
      },
      later: (fn, ms) => {
        const t = { at: now + ms, fn, live: true };
        timers.push(t);
        return () => {
          t.live = false;
        };
      },
    });
    const flush = async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    };
    const advance = async (ms: number) => {
      const end = now + ms;
      await flush();
      for (;;) {
        const next = timers.filter((t) => t.live && t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        now = next.at;
        next.live = false;
        next.fn();
        await flush();
      }
      now = end;
      await flush();
    };
    let heard = false;
    const watch = () => {
      heard = false;
      void w.heard().then(() => {
        heard = true;
      });
    };
    return { w, said, advance, watch, isHeard: () => heard, finish: (a: string) => finished?.(a) };
  }
  const WELCOME = "Welcome, Emma. You're logged in.";

  it("iOS with VoiceOver: heard when VoiceOver says it finished (queued behind the heading)", async () => {
    const r = rig("ios", true);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(WELCOME_SAID_AFTER_MS - 1);
    expect(r.said).toEqual([]);
    await r.advance(1);
    expect(r.said).toEqual([WELCOME]);
    await r.advance(3000);
    expect(r.isHeard()).toBe(false);
    r.finish("Something else");
    await r.advance(0);
    expect(r.isHeard()).toBe(false);
    r.finish(WELCOME);
    await r.advance(0);
    expect(r.isHeard()).toBe(true);
  });

  it("iOS: never waited for longer than the cap", async () => {
    const r = rig("ios", true);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(WELCOME_SAID_AFTER_MS + WELCOME_HEARD_CAP_MS - 1);
    expect(r.isHeard()).toBe(false);
    await r.advance(1);
    expect(r.isHeard()).toBe(true);
  });

  it("Android with TalkBack: heard a phrase's time after it is said", async () => {
    const r = rig("android", true);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(WELCOME_SAID_AFTER_MS + WELCOME_HEARD_ANDROID_MS - 1);
    expect(r.said).toEqual([WELCOME]);
    expect(r.isHeard()).toBe(false);
    await r.advance(1);
    expect(r.isHeard()).toBe(true);
  });

  it("Android with TalkBack: heard a phrase's time after it is begun, not after it was given to the voice (polish lane data, round 3)", async () => {
    // Held behind the name of the page for most of a second, as the voice does.
    const r = rig("android", true, 900);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(WELCOME_SAID_AFTER_MS + 899);
    expect(r.said).toEqual([]);
    await r.advance(1);
    expect(r.said).toEqual([WELCOME]);
    await r.advance(WELCOME_HEARD_ANDROID_MS - 1);
    expect([r.isHeard(), r.w.pending()]).toEqual([false, true]);
    await r.advance(1);
    expect([r.isHeard(), r.w.pending()]).toEqual([true, false]);
  });

  it("Android: held by the voice past the cap, it is not waited for any longer (round 3)", async () => {
    const r = rig("android", true, 60_000);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(WELCOME_SAID_AFTER_MS + WELCOME_HEARD_CAP_MS - 1);
    expect(r.isHeard()).toBe(false);
    await r.advance(1);
    expect(r.isHeard()).toBe(true);
  });

  /**
   * Round 4 (lane offline): 2.5 s was the English welcome's time. In the member's language and with
   * their own first name it is waited for as long as the app reckons it takes to be heard (400 ms
   * and 60 ms a letter, src/a11y/heard.ts), never less than 2.5 s; else the offline line that waits
   * for it cut its end off.
   */
  it("the welcome's time on Android: 400 ms and 60 ms a letter, never less than 2.5 s (round 4)", () => {
    // "Ti diamo il benvenuto, Emma. Hai effettuato l'accesso." has 54 letters and spaces.
    const italian = translate("it", "landing.welcome", { name: "Emma" });
    expect([italian.length, spokenMs(italian), welcomeHeardMs(italian)]).toEqual([54, 3640, 3640]);
    // "Welcome, Emma. You're logged in.": 2320 ms by the reckoning, so 2.5 s, as in round 3.
    const english = translate("en", "landing.welcome", { name: "Emma" });
    expect([spokenMs(english), welcomeHeardMs(english)]).toEqual([2320, WELCOME_HEARD_ANDROID_MS]);
    // "Witamy, Emma. Zalogowano.": shorter still, and never waited for less than 2.5 s.
    const polish = translate("pl", "landing.welcome", { name: "Emma" });
    expect([spokenMs(polish), welcomeHeardMs(polish)]).toEqual([1900, WELCOME_HEARD_ANDROID_MS]);
  });

  /**
   * Round 4, round 2 (verifier): a Hangul, Chinese or Japanese character is said as a whole
   * syllable, so it counts 220 ms, not a letter's 60 ms. Counted as letters, the Korean welcome
   * (about 1.7 times as long to say as the English one) was reckoned shorter than it, and got the
   * English 2.5 s whatever the first name.
   */
  it("the welcome's time in Korean and Chinese: 220 ms a syllable, letters 60 ms, never less than 2.5 s (round 4)", () => {
    const ko = (name: string) => translate("ko", "landing.welcome", { name });
    // "Emma님, 환영합니다. 로그인되었습니다.": 14 Hangul syllables and 9 letters, spaces and stops.
    expect(ko("Emma")).toBe("Emma님, 환영합니다. 로그인되었습니다.");
    expect([spokenMs(ko("Emma")), welcomeHeardMs(ko("Emma"))]).toEqual([4020, 4020]);
    // A long first name, in letters or in Hangul, takes longer still.
    expect(welcomeHeardMs(ko("Maximiliana"))).toBe(4440);
    expect(welcomeHeardMs(ko("김민준"))).toBe(4440);
    // "欢迎，Emma。您已登录。": 6 characters, 7 letters and stops; shorter than 2.5 s.
    const zh = (name: string) => translate("zh", "landing.welcome", { name });
    expect([spokenMs(zh("Emma")), welcomeHeardMs(zh("Emma"))]).toEqual([2140, 2500]);
    expect(welcomeHeardMs(zh("Maximiliana"))).toBe(2560);
    // What is a syllable: Hangul, Chinese and Japanese characters, kana; not letters nor stops.
    const syllables = [..."환ㄱ欢あア𠀀"].map((c) => isSyllable(c.codePointAt(0)!));
    const letters = [..."Eé，。 .ạ"].map((c) => isSyllable(c.codePointAt(0)!));
    expect([syllables.every(Boolean), letters.some(Boolean)]).toEqual([true, false]);
    // Latin letters as before (the Italian welcome above).
    expect(spokenMs("Emma")).toBe(400 + 4 * 60);
  });

  // Each longer than the English sentence (whose 2.5 s the tests above hold).
  it.each([
    ["en", "Maximiliana"],
    ["it", "Emma"],
    ["es", "Emma"],
    ["tl", "Emma"],
    ["de", "Emma"],
    // Round 2: Korean, its Hangul counted as syllables.
    ["ko", "Emma"],
    ["ko", "Maximiliana"],
  ] as const)(
    "Android with TalkBack, %s, %s: heard after as long as the sentence takes, never less than 2.5 s (round 4)",
    async (locale, name) => {
      const text = translate(locale, "landing.welcome", { name });
      const ms = [...text].reduce((t, c) => t + (/[\uac00-\ud7a3]/.test(c) ? 220 : 60), 400);
      expect(ms).toBeGreaterThan(WELCOME_HEARD_ANDROID_MS);
      // Held behind the name of the page a moment, as the voice does: timed from when it is begun.
      const r = rig("android", true, 300);
      r.w.say(text);
      r.watch();
      await r.advance(WELCOME_SAID_AFTER_MS + 300);
      expect(r.said).toEqual([text]);
      await r.advance(ms - 1);
      expect([r.isHeard(), r.w.pending()]).toEqual([false, true]);
      await r.advance(1);
      expect([r.isHeard(), r.w.pending()]).toEqual([true, false]);
    },
  );

  it.each(["ios", "android"])(
    "%s: cancelled once given to the voice, before it began: taken back, never said (round 3)",
    async (os) => {
      const r = rig(os, true, 500);
      r.w.say(WELCOME);
      r.watch();
      await r.advance(WELCOME_SAID_AFTER_MS + 100);
      expect(r.said).toEqual([]);
      r.w.cancel();
      await r.advance(WELCOME_HEARD_CAP_MS);
      expect(r.said).toEqual([]);
      expect([r.isHeard(), r.w.pending()]).toEqual([true, false]);
    },
  );

  it("no screen reader: nobody waits for it (it is still said)", async () => {
    const r = rig("ios", false);
    r.w.say(WELCOME);
    r.watch();
    await r.advance(0);
    expect(r.isHeard()).toBe(true);
    await r.advance(WELCOME_SAID_AFTER_MS);
    expect(r.said).toEqual([WELCOME]);
  });

  it("cancelled (signed out before the tabs took over): never said, nothing waits", async () => {
    const r = rig("ios", true);
    r.w.say(WELCOME);
    r.watch();
    r.w.cancel();
    await r.advance(WELCOME_SAID_AFTER_MS + WELCOME_HEARD_CAP_MS);
    expect(r.said).toEqual([]);
    expect(r.isHeard()).toBe(true);
  });

  it("nothing to say: heard at once", async () => {
    const r = rig("ios", true);
    r.watch();
    await r.advance(0);
    expect(r.isHeard()).toBe(true);
  });

  it("pending while it is on its way or being said, until it has been heard (polish lane data)", async () => {
    const r = rig("android", true);
    expect(r.w.pending()).toBe(false);
    r.w.say(WELCOME);
    r.watch();
    expect(r.w.pending()).toBe(true);
    await r.advance(WELCOME_SAID_AFTER_MS + WELCOME_HEARD_ANDROID_MS - 1);
    expect([r.w.pending(), r.isHeard()]).toEqual([true, false]);
    await r.advance(1);
    expect([r.w.pending(), r.isHeard()]).toEqual([false, true]);
    // VoiceOver: until it says that it finished.
    const ios = rig("ios", true);
    ios.w.say(WELCOME);
    await ios.advance(WELCOME_SAID_AFTER_MS + 1000);
    expect(ios.w.pending()).toBe(true);
    ios.finish(WELCOME);
    await ios.advance(0);
    expect(ios.w.pending()).toBe(false);
    // No screen reader: nobody waits for it. Cancelled: nothing waits.
    const none = rig("ios", false);
    none.w.say(WELCOME);
    await none.advance(0);
    expect(none.w.pending()).toBe(false);
    const cancelled = rig("ios", true);
    cancelled.w.say(WELCOME);
    cancelled.w.cancel();
    expect(cancelled.w.pending()).toBe(false);
  });
});
