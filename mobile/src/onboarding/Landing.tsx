import { useIsFocused } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  BackHandler,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  focusScreenReaderOn,
  moveCursor,
  returnTargetOnLeave,
  ScreenFocusContext,
  type PressNote,
  type ScreenFocus,
  type ViewRef,
} from "@/a11y";
import { Paper } from "@/components/Paper";
import { Text } from "@/components/Text";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { measuredHeaderLockup, tabsChrome } from "@/shell/lockupFrame";
import { useAccount } from "@/store/account";
import { useTheme } from "@/theme";
import { useWindowClass } from "@/theme/layout";
import { space, tracking } from "@/theme/tokens";
import { CATHEDRAL_ASPECT, CathedralStage, NightShade } from "./Cathedral";
import { sayFarewell, useFarewell } from "./farewell";
import { enterApp, usePhase } from "./gate";
import {
  appIsActive,
  landingMode,
  readLandingFlags,
  restartAfterAway,
  type LandingMode,
} from "./landingMode";
import {
  barTarget,
  bloomReach,
  DOORS_FOCUS_MS,
  endOf,
  ENTERING,
  ENTERING_SETTLE_MS,
  estimateWordWidth,
  GENTLE,
  GENTLE_BLOOM,
  HERO,
  landingCathedralWidth,
  LEGIBLE,
  letterWindow,
  lockupMove,
  MARK_START_SCALE,
  OPENING,
  OPENING_DECORATIVE,
  openingStart,
  SPLASH,
  STILL_FADE_MS,
  WORDMARK,
  wordmarkLetterSpacing,
  zoomInto,
  type Beat,
  type Box,
} from "./landingMotion";
import { ONBOARDING_BUTTON, OnboardingButton } from "./OnboardingButton";
import { releaseSplashAfterFrames, splashUp, whenSplashGone } from "./splash";
import { sayWelcome } from "./welcome";

/**
 * The website's own logo file (public/crucifix-logo.png, 360 x 491), sharp from the splash's
 * size down to the lockup's. (The header keeps its 26 x 36 pt mark.)
 */
const MARK = require("../../assets/images/landing-mark.png");
/**
 * The crucifix at the splash's size. It is laid out at that size and drawn smaller, never
 * larger: an image is never stretched past the size it was loaded for.
 */
const START = {
  width: HERO.markWidth * MARK_START_SCALE,
  height: HERO.markHeight * MARK_START_SCALE,
};

/** The lockup's distance under the safe area's top, and the buttons' over its bottom. */
const TOP = 24;
const BOTTOM = 24;
const BUTTON_GAP = 12;

type Values = Record<
  | "fade"
  | "cover"
  | "mark"
  | "write"
  | "rise"
  | "art"
  | "buttons"
  | "colour"
  | "doors"
  | "zoom"
  | "bloom"
  | "veil"
  | "move",
  Animated.Value
>;

type Move = ReturnType<typeof lockupMove>;
type Zoom = ReturnType<typeof zoomInto>;
/** The entering about to play: the full one, or the gentle one (Reduce Motion: no zoom, no move). */
type Plan =
  { kind: "full"; move: Move; zoom: Zoom; bloom: number } | { kind: "gentle"; bloom: number };

/** The values the entering moves, back at 0 when it starts again (A2.5) or the person signs out. */
const ENTERING_VALUES = ["colour", "doors", "zoom", "bloom", "veil", "move"] as const;

/**
 * iOS's magic tap (the two-finger double tap) reaches a view only when this is set. React
 * Native 0.88's view config sends the handler as `onMagicTap`, but its native view asks for
 * `onAccessibilityMagicTap` before it hands the tap over (patches/react-native+0.88.0.patch lets
 * that through); the tap then calls the view's onMagicTap.
 */
const MAGIC_TAP = { onAccessibilityMagicTap: true } as const;

/** 0 → 1 across a window of a beat's progress (or 1 → 0, `falling`), held outside it. */
function across(
  value: Animated.Value,
  [from, to]: readonly [number, number],
  falling = false,
): Animated.AnimatedInterpolation<number> {
  return value.interpolate({
    inputRange: [from, to],
    outputRange: falling ? [1, 0] : [0, 1],
    extrapolate: "clamp",
  });
}

function timeline(
  values: Values,
  beats: Record<string, Beat>,
  easing: Record<string, (t: number) => number> = {},
  to: Record<string, number> = {},
): Animated.CompositeAnimation {
  return Animated.parallel(
    Object.entries(beats).map(([name, beat]) =>
      Animated.timing(values[name as keyof Values], {
        toValue: to[name] ?? 1,
        delay: beat.delay,
        duration: beat.duration,
        easing: easing[name] ?? Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ),
  );
}

/**
 * The landing (1.2; the owner's words: "all it should be is the cathedral image with Via
 * Fidei above it ... and below that across the bottom 'Log in' and below that 'Create
 * Account'"). The app's only page while signed out: the crucifix and VIA FIDEI at the top
 * (the screen's heading, "Via Fidei"), the owner's cathedral drawn in the theme's ink (1.3:
 * a line drawing made from his picture), Log in across the bottom and Create account under it.
 * Nothing else, but for a line or two above Log in after somebody logged out or deleted the
 * account, until somebody signs in (farewell.ts).
 *
 * Each time it opens it plays the opening (landingMotion.ts); after every sign-in or new
 * account it plays the entering and lets the person in. Both are skipped by a tap anywhere.
 * How they play follows the landing's own mode (landingMode.ts, 1.3.1):
 * - VoiceOver or TalkBack running: the opening plays with its buttons whole and working from
 *   the first frame, and the screen reader is put on the heading as before; the entering plays
 *   in full. While it plays, its one accessible element is the doors ("The cathedral doors are
 *   opening.", a button: activating it, the magic tap, the escape gesture or Android's Back skip
 *   to the end); then the tabs' heading takes the screen reader and the welcome is said once.
 * - Reduce Motion: the landing cross-fades in whole, and the entering is the gentle one (the
 *   colour, the doors and the light; nothing zooms or flies), then the tabs cross-fade in.
 * The entering waits for the app to be active and starts again (once) if the app stops being
 * active before it is half-way. The buttons are touchable (and in the accessibility tree) from
 * the moment they show.
 */
export function Landing() {
  const t = useT();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const { fontScale } = screen;
  const { windowClass } = useWindowClass();
  const { colors, scheme } = useTheme();
  const wide = windowClass !== "compact";
  const user = useAccount((s) => s.user);
  const phase = usePhase();
  const focused = useIsFocused();
  const heading = useRef<ViewRef>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [scrolled, setScrolled] = useState(false);
  const [v] = useState<Values>(() => ({
    fade: new Animated.Value(1),
    cover: new Animated.Value(0),
    mark: new Animated.Value(0),
    write: new Animated.Value(0),
    rise: new Animated.Value(0),
    art: new Animated.Value(0),
    buttons: new Animated.Value(0),
    colour: new Animated.Value(0),
    doors: new Animated.Value(0),
    zoom: new Animated.Value(0),
    bloom: new Animated.Value(0),
    veil: new Animated.Value(0),
    move: new Animated.Value(0),
  }));
  /** "opening" → "ready" (whole, the buttons work) → "entering" → "in" (the tabs take over). */
  const [stage, setStage] = useState<"opening" | "ready" | "entering" | "in">("opening");
  /** How this landing's opening plays, once the phone's settings are read (landingMode.ts). */
  const [opening, setOpening] = useState<LandingMode["opening"] | null>(null);
  const [live, setLive] = useState(false);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  // The entering's run: a new one starts it again from the beginning (A2.5). When the run
  // started, how long it lasts, how often it has started again, and whether it is held until
  // the app is active again.
  const [round, setRound] = useState(0);
  const startedAt = useRef(0);
  const span = useRef(0);
  const restarts = useRef(0);
  const holding = useRef(false);
  const doors = useRef<ViewRef>(null);
  // A launch: the landing opens under the native splash and starts where it ends, the crucifix
  // where the splash drew it, on the splash's ivory (in dark mode too), until the splash goes.
  const [fromSplash] = useState(splashUp);
  const [splashGone, setSplashGone] = useState(() => !splashUp());
  useEffect(() => {
    if (splashGone) return undefined;
    let on = true;
    void whenSplashGone().then(() => {
      if (on) setSplashGone(true);
    });
    return () => {
      on = false;
    };
  }, [splashGone]);

  // Sizes. The wordmark keeps to one line whatever the text size (it never wraps).
  const heroWord = Math.min(
    HERO.word * Math.min(fontScale, HERO.maxScale),
    Math.floor((screen.width - 32 - HERO.markWidth - HERO.gap) / 9.3),
  );
  const spacing = heroWord * tracking.wordmark;
  const [buttonsHeight, setButtonsHeight] = useState(ONBOARDING_BUTTON.height * 2 + BUTTON_GAP);
  const room =
    screen.height -
    (insets.top + TOP + HERO.markHeight + 16) -
    (buttonsHeight + insets.bottom + BOTTOM + 16);
  const drawing = landingCathedralWidth(screen.width, wide, fontScale, room);
  const drawingHeight = Math.round(drawing * CATHEDRAL_ASPECT);

  // Where things rest, in screen points (estimated until measured).
  const estimatedRow = HERO.markWidth + HERO.gap + estimateWordWidth(heroWord);
  const boxes = useRef({
    lockup: {
      x: (screen.width - estimatedRow) / 2,
      y: insets.top + TOP,
      width: estimatedRow,
      height: HERO.markHeight,
    } as Box,
    mark: { x: 0, y: 0, width: HERO.markWidth, height: HERO.markHeight } as Box,
    word: {
      x: HERO.markWidth + HERO.gap,
      y: (HERO.markHeight - heroWord * 1.3) / 2,
      width: estimateWordWidth(heroWord),
      height: heroWord * 1.3,
    } as Box,
    middle: { x: 0, y: insets.top + TOP + HERO.markHeight, width: screen.width, height: room },
    stage: {
      x: (screen.width - drawing) / 2,
      y: insets.top + TOP + HERO.markHeight + Math.max(0, (room - drawingHeight) / 2),
      width: drawing,
      height: drawingHeight,
    } as Box,
  });
  const [start, setStart] = useState(() =>
    openingStart(
      {
        x: (screen.width - estimatedRow) / 2,
        y: insets.top + TOP,
        width: estimatedRow,
        height: HERO.markHeight,
      },
      HERO.markWidth,
      screen,
    ),
  );
  const measured = useRef(false);
  const [plan, setPlan] = useState<Plan | null>(null);

  // --- The opening ----------------------------------------------------------------------

  const whole = useCallback(() => {
    running.current?.stop();
    running.current = null;
    for (const k of ["mark", "write", "rise", "art", "buttons"] as const) v[k].setValue(1);
  }, [v]);

  const ready = useCallback(() => {
    setLive(true);
    setStage((s) => (s === "opening" ? "ready" : s));
  }, []);

  useEffect(() => {
    let on = true;
    void readLandingFlags().then((flags) => {
      if (!on) return;
      const mode = landingMode(flags).opening;
      setOpening(mode);
      if (mode === "full") return;
      // A screen reader or Reduce Motion: the buttons are whole, in the accessibility tree and
      // working from the first frame (with a screen reader the decorative parts still play,
      // below, once the splash is gone).
      v.buttons.setValue(1);
      ready();
      if (mode === "decorative") return;
      // Reduce Motion: nothing moves.
      whole();
      if (fromSplash) {
        // The splash's crucifix, drawn again over the landing, cross-fades to the landing,
        // whole, once the splash is gone.
        v.cover.setValue(1);
        void whenSplashGone().then(() => {
          if (!on) return;
          Animated.timing(v.cover, {
            toValue: 0,
            duration: STILL_FADE_MS,
            useNativeDriver: true,
          }).start();
        });
        return;
      }
      // The landing fades in, already whole.
      v.fade.setValue(0);
      Animated.timing(v.fade, {
        toValue: 1,
        duration: STILL_FADE_MS,
        useNativeDriver: true,
      }).start();
    });
    return () => {
      on = false;
    };
  }, [whole, ready, v, fromSplash]);

  useEffect(() => {
    if (!splashGone || opening === null || opening === "still") return undefined;
    if (opening === "full" && stage !== "opening") return undefined;
    // The lockup is measured (or its estimate stands) and the splash is gone: the opening plays.
    let showing: ReturnType<typeof setTimeout> | undefined;
    const go = setTimeout(
      () => {
        if (opening === "decorative") {
          // A screen reader runs: only the crucifix, the wordmark and the drawing move. The
          // buttons are already there and working, and nothing stands over the page.
          const run = timeline(v, OPENING_DECORATIVE, {
            mark: Easing.out(Easing.cubic),
            art: Easing.out(Easing.cubic),
          });
          running.current = run;
          run.start(() => {
            if (running.current === run) running.current = null;
          });
          return;
        }
        const run = timeline(v, OPENING, {
          mark: Easing.out(Easing.cubic),
          art: Easing.out(Easing.cubic),
          buttons: Easing.out(Easing.cubic),
        });
        running.current = run;
        run.start(({ finished }) => {
          if (finished) ready();
        });
        // The buttons are touchable from the moment they show.
        showing = setTimeout(() => setLive(true), OPENING.buttons.delay);
      },
      measured.current ? 0 : 60,
    );
    return () => {
      clearTimeout(go);
      if (showing) clearTimeout(showing);
    };
    // Once, when the opening's mode is known and the splash is gone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening, splashGone]);

  // The heading takes the screen reader once the landing is whole (the first arrival, and
  // after a sign-out). When the landing comes back from the page a button opened (Log in or
  // Create account closed without signing in), that button has it again: Back keeps your
  // place, as on every other screen (returnFocus.ts).
  const lastPress = useRef<PressNote | null>(null);
  const returnTo = useRef<RefObject<ViewRef | null> | null>(null);
  const pressFocus = useMemo<ScreenFocus>(
    () => ({
      notePress: (ref) => {
        lastPress.current = { ref, at: Date.now() };
      },
      focusHeading: (delayMs = 450) => focusScreenReaderOn(heading, delayMs),
    }),
    [],
  );
  useEffect(() => {
    if (focused) return;
    returnTo.current = returnTargetOnLeave(lastPress.current, Date.now());
    lastPress.current = null;
  }, [focused]);
  useEffect(() => {
    if (stage !== "ready" || !focused || user) return undefined;
    const back = returnTo.current;
    return moveCursor(() => {
      returnTo.current = null;
      return back?.current ?? heading.current;
    }, 450);
  }, [stage, focused, user]);

  // What happened to the login that was here: drawn above Log in, and said once, after the
  // heading has been named.
  const farewell = useFarewell((f) => f.line);
  const stays = useFarewell((f) => f.line !== null && f.stays === true);
  useEffect(() => {
    if (!farewell || stage !== "ready" || !focused || user) return undefined;
    return sayFarewell(stays ? `${t(farewell)} ${t("account.staysHere")}` : t(farewell));
  }, [farewell, stays, stage, focused, user, t]);

  // --- The entering ---------------------------------------------------------------------

  // Said once the tabs have been named (the screen reader lands on their heading first).
  const welcome = useRef("");
  const finish = useCallback(() => {
    running.current?.stop();
    running.current = null;
    setStage("in");
    enterApp();
    // Said once the tabs' heading has been named; the first entry's pre-alert waits for it.
    if (welcome.current) sayWelcome(welcome.current);
    welcome.current = "";
  }, []);

  // Signed in (a sign-in, a new account, or the Agreement accepted) and the landing is back
  // on screen: in through the doors, every time, a screen reader running or not. While the app
  // is not active (a system sheet over it) it waits, and starts once the app is active again.
  useEffect(() => {
    if (!focused || !user || opening === null) return undefined;
    if (stage === "entering" || stage === "in") return undefined;
    let on = true;
    let id: ReturnType<typeof setTimeout> | undefined;
    let waiting: { remove: () => void } | null = null;
    const due = () => {
      if (appIsActive(AppState.currentState)) {
        begin();
        return;
      }
      waiting = AppState.addEventListener("change", (state) => {
        if (!appIsActive(state)) return;
        waiting?.remove();
        waiting = null;
        id = setTimeout(due, ENTERING_SETTLE_MS);
      });
    };
    // How it plays is read as it starts: a setting changed since the landing opened counts.
    const begin = () =>
      void readLandingFlags().then((flags) => {
        if (!on) return;
        whole();
        setLive(false);
        scroll.current?.scrollTo({ y: 0, animated: false });
        const name = user.firstName.trim();
        welcome.current = name ? t("landing.welcome", { name }) : t("landing.welcomeNoName");
        haptics.success();
        restarts.current = 0;
        holding.current = false;
        if (landingMode(flags).entering === "gentle") {
          // Reduce Motion: the cathedral stays where it rests and the lockup where it stands.
          setPlan({ kind: "gentle", bloom: GENTLE_BLOOM });
          setStage("entering");
          return;
        }
        const b = boxes.current;
        const mark = {
          x: b.lockup.x + b.mark.x,
          y: b.lockup.y + b.mark.y,
          width: b.mark.width,
          height: b.mark.height,
        };
        const word = {
          x: b.lockup.x + b.word.x,
          y: b.lockup.y + b.word.y,
          width: b.word.width,
          height: b.word.height,
        };
        // Where the tabs' header draws its lockup: beside the Android rail or under the iPad's
        // floating tab bar when the window is not compact; exactly where the header last said
        // it was, once it has said so for a window of this size.
        const target = barTarget({
          os: Platform.OS,
          insets,
          fontScale,
          heroMarkWidth: HERO.markWidth,
          chrome: tabsChrome({
            os: Platform.OS,
            windowClass,
            isPad: Platform.OS === "ios" && Boolean((Platform as { isPad?: boolean }).isPad),
            insetsLeft: insets.left,
          }),
          measured: measuredHeaderLockup(screen),
        });
        const zoom = zoomInto(b.stage, screen);
        setPlan({
          kind: "full",
          move: lockupMove(mark, word, heroWord, target),
          zoom,
          bloom: bloomReach(b.stage, screen, zoom),
        });
        setStage("entering");
      });
    id = setTimeout(due, ENTERING_SETTLE_MS);
    return () => {
      on = false;
      clearTimeout(id);
      waiting?.remove();
    };
  }, [focused, user, opening, stage, whole, t, insets, fontScale, heroWord, screen, windowClass]);

  // The entering plays (again from the beginning in a new round: A2.5), every value on the
  // native driver.
  useEffect(() => {
    if (stage !== "entering" || !plan) return;
    // A2.5, checked where it starts: the app stopped being active after the entering was due
    // (while the settings were read, a "Save Password?" sheet came up). It waits at its
    // beginning; the listener below starts it once the app is active again. Nothing played, so
    // this is not one of its restarts.
    if (!appIsActive(AppState.currentState)) {
      holding.current = true;
      for (const k of ENTERING_VALUES) v[k].setValue(0);
      return;
    }
    const beats = plan.kind === "gentle" ? GENTLE : ENTERING;
    const run = timeline(
      v,
      beats,
      plan.kind === "gentle"
        ? {
            buttons: Easing.out(Easing.quad),
            colour: Easing.inOut(Easing.quad),
            bloom: Easing.out(Easing.quad),
          }
        : {
            buttons: Easing.out(Easing.quad),
            colour: Easing.inOut(Easing.quad),
            // Slow at first, then on into the light.
            zoom: Easing.in(Easing.cubic),
            bloom: Easing.in(Easing.quad),
            veil: Easing.linear,
          },
      { buttons: 0 },
    );
    running.current = run;
    startedAt.current = Date.now();
    span.current = endOf(beats);
    run.start(({ finished }) => {
      if (finished) finish();
    });
  }, [stage, plan, round, v, finish]);

  // A2.5: the app stops being active during the entering (a system sheet over it, or the
  // person leaves). Before half-way the entering is held at its beginning and starts again
  // once the app is active again (once); past half-way it plays on. One held before it began
  // (above) starts here too. Subscribed in the same pass as the run above, so no change is
  // missed between them.
  useEffect(() => {
    if (stage !== "entering") return undefined;
    const sub = AppState.addEventListener("change", (state) => {
      if (appIsActive(state)) {
        if (!holding.current) return;
        holding.current = false;
        setRound((r) => r + 1);
        return;
      }
      if (holding.current || !running.current) return;
      const pastHalf = Date.now() - startedAt.current >= span.current / 2;
      if (!restartAfterAway(pastHalf, restarts.current)) return;
      restarts.current += 1;
      holding.current = true;
      running.current.stop();
      running.current = null;
      for (const k of ENTERING_VALUES) v[k].setValue(0);
    });
    return () => sub.remove();
  }, [stage, v]);

  // The doors' element takes the screen reader as the entering starts (and starts again).
  useEffect(() => {
    if (stage !== "entering") return undefined;
    return focusScreenReaderOn(doors, DOORS_FOCUS_MS);
  }, [stage, round]);

  // Through the doors: the tabs replace the landing (their header's lockup is where this one
  // ended), cross-fading in. Once: the landing may still be drawn while the tabs come in.
  const left = useRef(false);
  useEffect(() => {
    if (stage !== "in" || phase !== "in" || !focused || left.current) return;
    left.current = true;
    router.replace("/");
  }, [stage, phase, focused, router]);

  const skip = useCallback(() => {
    if (stage === "opening") {
      whole();
      ready();
    } else if (stage === "entering") {
      // Straight to the last frame: the paper, the lockup in the header's place (the gentle
      // entering: the picture, its doors open on the light).
      running.current?.stop();
      running.current = null;
      holding.current = false;
      const last =
        plan?.kind === "gentle" ? (["colour", "doors", "bloom"] as const) : ENTERING_VALUES;
      for (const k of last) v[k].setValue(1);
      v.buttons.setValue(0);
      finish();
    }
  }, [stage, whole, ready, finish, v, plan]);

  // Android's Back (TalkBack's escape) during the entering skips to its end, as the escape
  // gesture does on iOS.
  useEffect(() => {
    if (stage !== "entering") return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      skip();
      return true;
    });
    return () => sub.remove();
  }, [stage, skip]);

  // Signed out again before the tabs took over (the server refused the new sign-in at once):
  // the landing comes back whole, its doors shut, with its buttons.
  useEffect(
    () =>
      useAccount.subscribe((s, prev) => {
        if (!prev.user || s.user) return;
        running.current?.stop();
        running.current = null;
        holding.current = false;
        restarts.current = 0;
        for (const k of ENTERING_VALUES) v[k].setValue(0);
        whole();
        left.current = false;
        // A welcome already on its way is taken back by its own module, wherever the member is.
        welcome.current = "";
        // Signed out: the heading again, not the button last pressed.
        returnTo.current = null;
        lastPress.current = null;
        setPlan(null);
        setLive(true);
        setStage((st) => (st === "entering" || st === "in" ? "ready" : st));
      }),
    [v, whole],
  );

  // Reduce Motion turned on part way: everything is simply there (the entering at its end). A
  // screen reader turned on during the opening: the landing is whole at once, its buttons there
  // and working; during the entering it plays on (its doors are there for the screen reader).
  useEffect(() => {
    const subs = [
      AccessibilityInfo.addEventListener("reduceMotionChanged", (on: boolean) => {
        if (!on) return;
        // The decorative opening may still be playing under a landing that is ready.
        if (stage === "ready") whole();
        else skip();
      }),
      AccessibilityInfo.addEventListener("screenReaderChanged", (on: boolean) => {
        if (on && stage === "opening") skip();
      }),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, [skip, stage, whole]);

  // --- Layout ---------------------------------------------------------------------------

  const onLockup = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    boxes.current.lockup = { x, y, width, height };
    // Its first layout gives the opening its start (with a screen reader the landing is ready,
    // its buttons working, before the decorative opening plays).
    if (!measured.current) {
      measured.current = true;
      setStart(openingStart(boxes.current.lockup, HERO.markWidth, screen));
    }
    // The first frame draws the crucifix where the splash does: the splash can go.
    if (fromSplash) releaseSplashAfterFrames();
  };
  const onMark = (e: LayoutChangeEvent) => {
    boxes.current.mark = e.nativeEvent.layout;
  };
  const onWord = (e: LayoutChangeEvent) => {
    boxes.current.word = e.nativeEvent.layout;
  };
  const onMiddle = (e: LayoutChangeEvent) => {
    boxes.current.middle = e.nativeEvent.layout;
  };
  const onStage = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    boxes.current.stage = {
      x: boxes.current.middle.x + x,
      y: boxes.current.middle.y + y,
      width,
      height,
    };
  };

  const between = (value: Animated.Value, from: number, to: number) =>
    value.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

  const letters = useMemo(
    () =>
      WORDMARK.map((_, i) => {
        const [a, b] = letterWindow(i);
        return v.write.interpolate({
          inputRange: [0, a, b, 1],
          outputRange: [0, 0, 1, 1],
          extrapolate: "clamp",
        });
      }),
    [v.write],
  );

  // The lockup stays legible over what the entering passes behind it (landingMotion.ts
  // LEGIBLE): the night picture (a shade at the top; on the light theme the letters turn
  // ivory), then the light (on the dark theme the letters turn charcoal).
  const night = useMemo(
    () =>
      Animated.multiply(
        across(v.colour, LEGIBLE.night.colour),
        across(v.bloom, LEGIBLE.night.bloom, true),
      ),
    [v],
  );
  const day = useMemo(
    () =>
      Animated.multiply(across(v.bloom, LEGIBLE.day.bloom), across(v.veil, LEGIBLE.day.veil, true)),
    [v],
  );
  const turn = scheme === "dark" ? day : night;

  // Only the full entering zooms, moves the lockup and passes the night picture behind it. The
  // gentle one colours in only inside the drawing's own box (CathedralStage clipToDrawing): the
  // sky never reaches up behind the lockup, which stays on the paper with nothing to shade.
  const full = plan?.kind === "full" ? plan : null;
  const move = full?.move;
  const zoom = full?.zoom;
  const entering = stage === "entering" || stage === "in";

  return (
    <Animated.View style={{ flex: 1, opacity: v.fade }} testID="landing">
      <Paper />
      {fromSplash ? (
        // The splash's ivory under everything at first, giving way to the page's own paper
        // while the crucifix holds (the first beat).
        <Animated.View
          testID="landing-splash-ground"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: SPLASH.ground, opacity: between(v.mark, 1, 0) },
          ]}
        />
      ) : null}
      <ScrollView
        ref={scroll}
        scrollEnabled={stage === "ready"}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
        scrollEventThrottle={16}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 4)}
      >
        <View
          style={{
            minHeight: screen.height,
            paddingTop: insets.top + TOP,
            paddingBottom: insets.bottom + BOTTOM,
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          }}
        >
          {/* The opening: a tap anywhere skips to the end (not a control: the screen reader
              never meets it; with a screen reader the landing is ready from the first frame
              and this is never drawn). */}
          {stage === "opening" ? (
            <Pressable
              testID="landing-skip"
              onPress={skip}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          {/* The entering: the one element the screen reader meets (the art, the heading and
              the buttons are hidden meanwhile). It takes the screen reader as the doors begin;
              activating it, the magic tap or the escape gesture skips to the end, as a tap
              anywhere does. */}
          {stage === "entering" ? (
            <Pressable
              ref={doors}
              testID="landing-doors"
              accessible
              accessibilityRole="button"
              accessibilityLabel={t("landing.doorsOpening")}
              accessibilityHint={t("landing.doorsOpeningHint")}
              onPress={skip}
              onMagicTap={skip}
              onAccessibilityEscape={skip}
              {...MAGIC_TAP}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <Animated.View
            ref={heading}
            testID="landing-heading"
            accessible
            accessibilityRole="header"
            accessibilityLabel={t("site:brand.name")}
            // While the entering plays, the doors are the one element (the tabs' heading is
            // next).
            accessibilityElementsHidden={entering}
            importantForAccessibility={entering ? "no-hide-descendants" : "auto"}
            onLayout={onLockup}
            pointerEvents="none"
            style={{
              zIndex: 3,
              alignSelf: "center",
              flexDirection: "row",
              alignItems: "center",
              height: HERO.markHeight,
              transform: [
                { translateX: between(v.write, start.dx, 0) },
                { translateY: between(v.rise, start.dy, 0) },
              ],
            }}
          >
            <Animated.View
              testID="landing-mark"
              onLayout={onMark}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: HERO.markWidth,
                height: HERO.markHeight,
                // From the splash it is already there; else it appears.
                opacity: fromSplash ? 1 : v.mark,
                transform: [
                  { translateX: between(v.move, 0, move?.mark.x ?? 0) },
                  { translateY: between(v.move, 0, move?.mark.y ?? 0) },
                ],
              }}
            >
              {/* The crucifix's box is the splash's size, centred on the lockup's, and is only
                  ever drawn smaller (scale 1 at the start, never above it): a small box drawn
                  larger is painted from the small box's pixels, and the crucifix went soft. */}
              <Animated.View
                testID="landing-mark-art"
                style={{
                  position: "absolute",
                  left: (HERO.markWidth - START.width) / 2,
                  top: (HERO.markHeight - START.height) / 2,
                  width: START.width,
                  height: START.height,
                  transform: [
                    {
                      scale: Animated.multiply(
                        between(v.write, 1, 1 / MARK_START_SCALE),
                        between(v.move, 1, move?.mark.scale ?? 1),
                      ),
                    },
                  ],
                }}
              >
                <Image
                  source={MARK}
                  style={{ width: START.width, height: START.height }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </Animated.View>
            </Animated.View>
            <Animated.View
              onLayout={onWord}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                flexDirection: "row",
                marginLeft: HERO.gap,
                opacity: move?.word.fade ? between(v.move, 1, 0) : 1,
                transform: [
                  { translateX: between(v.move, 0, move?.word.x ?? 0) },
                  { translateY: between(v.move, 0, move?.word.y ?? 0) },
                  { scale: between(v.move, 1, move?.word.scale ?? 1) },
                ],
              }}
            >
              {WORDMARK.map((letter, i) => {
                const look = {
                  fontSize: heroWord,
                  lineHeight: Math.round(heroWord * 1.3),
                  // The header's tracking on both systems, the lockup centred.
                  ...wordmarkLetterSpacing(i, spacing, Platform.OS),
                };
                // A letter is clipped, never cut to "…": the paper copy's box below is the ink
                // letter's, rounded to the screen's pixels, and on Android (where the tracking
                // is a margin) a letter a hair wider than that box was drawn as "…" ("VIA
                // FID…I" over the night picture). Clipping loses at most a sliver of the
                // letter's own spacing.
                return (
                  <Animated.View key={i} style={{ opacity: letters[i] }}>
                    <Text
                      variant="wordmarkBar"
                      allowFontScaling={false}
                      numberOfLines={1}
                      ellipsizeMode="clip"
                      style={look}
                    >
                      {letter}
                    </Text>
                    {full ? (
                      // The same letter in the paper's colour, over it while the entering
                      // passes something dark (light theme) or light (dark theme) behind it.
                      <Animated.View
                        testID={`landing-letter-turn-${i}`}
                        style={{ position: "absolute", left: 0, top: 0, opacity: turn }}
                      >
                        <Text
                          variant="wordmarkBar"
                          allowFontScaling={false}
                          numberOfLines={1}
                          ellipsizeMode="clip"
                          style={[look, { color: colors.paper }]}
                        >
                          {letter}
                        </Text>
                      </Animated.View>
                    ) : null}
                  </Animated.View>
                );
              })}
            </Animated.View>
          </Animated.View>
          <View
            onLayout={onMiddle}
            pointerEvents="none"
            style={{
              zIndex: 1,
              flexGrow: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingVertical: 16,
            }}
          >
            <Animated.View
              onLayout={onStage}
              style={{
                opacity: v.art,
                transform: [
                  { translateX: between(v.zoom, 0, zoom?.x ?? 0) },
                  {
                    translateY: Animated.add(
                      between(v.art, 8, 0),
                      between(v.zoom, 0, zoom?.y ?? 0),
                    ),
                  },
                  { scale: between(v.zoom, 1, zoom?.scale ?? 1) },
                ],
              }}
            >
              <CathedralStage
                width={drawing}
                colour={v.colour}
                doors={v.doors}
                bloom={v.bloom}
                bloomTo={plan?.bloom}
                clipToDrawing={plan?.kind === "gentle"}
              />
            </Animated.View>
          </View>
          <ScreenFocusContext value={pressFocus}>
            <Animated.View
              testID="landing-actions"
              onLayout={(e) => setButtonsHeight(Math.round(e.nativeEvent.layout.height))}
              pointerEvents={live ? "box-none" : "none"}
              accessibilityElementsHidden={!live}
              importantForAccessibility={live ? "auto" : "no-hide-descendants"}
              style={{
                zIndex: 1,
                width: "100%",
                maxWidth: wide ? ONBOARDING_BUTTON.maxWidth : undefined,
                alignSelf: "center",
                gap: BUTTON_GAP,
                opacity: v.buttons,
                transform: [{ translateY: entering ? 0 : between(v.buttons, 8, 0) }],
              }}
            >
              {farewell ? (
                <Text
                  variant="note"
                  tone="soft"
                  style={{ textAlign: "center", marginBottom: space.hair }}
                  textBreakStrategy="balanced"
                  lineBreakStrategyIOS="push-out"
                  testID="landing-farewell"
                >
                  {t(farewell)}
                </Text>
              ) : null}
              {stays ? (
                <Text
                  variant="note"
                  tone="soft"
                  style={{ textAlign: "center", marginBottom: space.hair }}
                  textBreakStrategy="balanced"
                  lineBreakStrategyIOS="push-out"
                  testID="landing-farewell-stays"
                >
                  {t("account.staysHere")}
                </Text>
              ) : null}
              <OnboardingButton
                testID="landing-login"
                label={t("site:auth.signIn")}
                onPress={() => {
                  haptics.selection();
                  router.push("/account/sign-in");
                }}
              />
              <OnboardingButton
                testID="landing-create"
                variant="secondary"
                label={t("site:auth.toRegister")}
                onPress={() => {
                  haptics.selection();
                  router.push("/account/sign-up");
                }}
              />
            </Animated.View>
          </ScreenFocusContext>
          {full ? (
            <NightShade
              width={screen.width}
              height={insets.top + TOP + HERO.markHeight + LEGIBLE.shade.below}
              opacity={night}
            />
          ) : null}
          {/* The page's paper comes back over the light the doors opened onto. */}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { zIndex: 2, opacity: v.veil }]}
          >
            <Paper />
          </Animated.View>
        </View>
      </ScrollView>
      {scrolled && stage === "ready" ? (
        // Text so large that the page scrolls: its words go under the clock, not through it.
        <View
          testID="landing-clock-ground"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: colors.paper,
          }}
        />
      ) : null}
      {fromSplash ? (
        // Nothing moves (Reduce Motion): the splash, drawn again, cross-fades to the landing,
        // whole.
        <Animated.View
          testID="landing-splash-cover"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: SPLASH.ground,
              alignItems: "center",
              justifyContent: "center",
              opacity: v.cover,
            },
          ]}
        >
          <Image
            source={MARK}
            style={{ width: START.width, height: START.height }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
