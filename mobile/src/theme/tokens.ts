/**
 * The website's design tokens, transcribed exactly (src/app/globals.css; discovery
 * design-ui-audio.md §11). Pure data: tests check contrast on every pair.
 */

export type Palette = {
  paper: string;
  paperGradientTop: string;
  paperGradientBottom: string;
  paperWarm: string;
  surfaceCard: string;
  /** Sheets and menus: the website's --paper-bright (white; #3A3A3A in dark), a step above the page. */
  paperBright: string;
  surfaceInput: string;
  surfacePressed: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  rule: string;
  ruleStrong: string;
  ruleControl: string;
  accent: string;
  accentPressed: string;
  onAccent: string;
  /** The light edge the website draws around blue fills in the dark theme (#4A6FC4 is 2.8:1). */
  accentEdge: string | null;
  link: string;
  focusRing: string;
  response: string;
  destructive: string;
  destructivePressed: string;
  errorText: string;
  skeleton: string;
  scrim: string;
  /** A switch's track when off: the control edge colour, so it holds 3:1 against the page. */
  switchTrackOff: string;
  /**
   * 1.1 (DESIGN-1.1 §8.1): a soft blue behind a chosen item (the M3 indicator pill, a chosen
   * chip, the photo's ring on focus). Blue icons and words on it keep 3:1 / 4.5:1.
   */
  accentSoft: string;
  /** The app bar's and toolbars' tint over Liquid Glass (iOS 26+). */
  glassTint: string;
  /** The app bar once content scrolls under it, where there is no glass. */
  barSolid: string;
};

export const light: Palette = {
  paper: "#FBF8F1",
  paperGradientTop: "#FCF9F2",
  paperGradientBottom: "#F7F2E6",
  paperWarm: "#F5EFE3",
  surfaceCard: "#FFFDF7",
  paperBright: "#FFFFFF",
  surfaceInput: "#FFFFFF",
  surfacePressed: "#F0EEE7",
  ink: "#111111",
  inkSoft: "#2A2A2A",
  inkFaint: "#4A4A4A",
  rule: "#E8E6DF",
  ruleStrong: "#D6D3CD",
  ruleControl: "#8D8B88",
  accent: "#1F3A8A",
  accentPressed: "#162A66",
  onAccent: "#FFFFFF",
  accentEdge: null,
  link: "#1F3A8A",
  focusRing: "#1F3A8A",
  response: "#1F3A8A",
  destructive: "#8B1A1A",
  destructivePressed: "#6F1414",
  errorText: "#8B1A1A",
  skeleton: "rgba(17,17,17,0.075)",
  scrim: "rgba(10,10,10,0.45)",
  switchTrackOff: "#8D8B88",
  accentSoft: "#E6EBF5",
  glassTint: "rgba(251,248,241,0.60)",
  barSolid: "rgba(251,248,241,0.94)",
};

export const dark: Palette = {
  paper: "#2E2E2E",
  paperGradientTop: "#2E2E2E",
  paperGradientBottom: "#2E2E2E",
  paperWarm: "#343434",
  surfaceCard: "#363636",
  paperBright: "#3A3A3A",
  surfaceInput: "#242424",
  surfacePressed: "#3A3A3A",
  ink: "#FBF8F1",
  inkSoft: "#ECE8DF",
  inkFaint: "#B9B4A8",
  rule: "rgba(251,248,241,0.10)",
  ruleStrong: "rgba(251,248,241,0.16)",
  ruleControl: "#868582",
  accent: "#4A6FC4",
  accentPressed: "#3F62B3",
  onAccent: "#FFFFFF",
  accentEdge: "#A9C1F2",
  link: "#A9C1F2",
  focusRing: "#A9C1F2",
  response: "#A9C1F2",
  destructive: "#A93B47",
  destructivePressed: "#BD4A56",
  errorText: "#F2A6A6",
  skeleton: "rgba(255,255,255,0.09)",
  scrim: "rgba(0,0,0,0.75)",
  switchTrackOff: "#868582",
  accentSoft: "rgba(169,193,242,0.16)",
  glassTint: "rgba(46,46,46,0.60)",
  barSolid: "rgba(46,46,46,0.94)",
};

/** The website's calendar swatches (LiturgicalCalendarBrowser.tsx); the name is always written beside. */
export const liturgical = {
  white: "#F5F0E1",
  green: "#3F6F4F",
  violet: "#5B3A78",
  red: "#9B2C2C",
  rose: "#D98CA0",
  black: "#1A1A1A",
  gold: "#B68D40",
  unknown: "#CCCCCC",
} as const;
export type LiturgicalColor = keyof typeof liturgical;

/** Pure and tested: the swatch of a colour as the API names it (its "Purple" is violet). */
export function normalizeLiturgicalColor(input: string | null | undefined): LiturgicalColor {
  const c = (input ?? "").trim().toLowerCase();
  if (c === "purple") return "violet";
  if (c === "pink") return "rose";
  return Object.prototype.hasOwnProperty.call(liturgical, c) ? (c as LiturgicalColor) : "unknown";
}

/** PostScript names = file names (assets/fonts), the fontFamily on iOS and Android alike. */
export const fonts = {
  serif: "CormorantGaramond-Medium",
  serifStrong: "CormorantGaramond-SemiBold",
  serifItalic: "CormorantGaramond-MediumItalic",
  /** Cormorant has no Greek: Greek text is set in EB Garamond. */
  serifGreek: "EBGaramond-Medium",
  sans: "Inter-Regular",
  sansMedium: "Inter-Medium",
  sansStrong: "Inter-SemiBold",
} as const;

/** Sizes in points at the default text size (the website's px at a phone-width window). */
export const type = {
  display: { size: 42, line: 1.16 },
  /** 1.1: a tab's large title (Cormorant SemiBold): Prayers, Calendar, Today's celebration. */
  largeTitle: { size: 34, line: 1.15 },
  /** 1.1: the app bar's compact title on a pushed screen (Inter SemiBold, one line). */
  compactTitle: { size: 17, line: 1.25 },
  /** 1.1: the VIA FIDEI wordmark in the app bar and on the welcome (Cormorant Medium). */
  wordmarkBar: { size: 17, line: 1.3 },
  wordmarkHero: { size: 28, line: 1.2 },
  pageTitle: { size: 36, line: 1.16 },
  section: { size: 30, line: 1.16 },
  subsection: { size: 24, line: 1.16 },
  cardTitle: { size: 23, line: 1.2 },
  /** A list row's name (the website's link rows, 21 px, compact 19). */
  rowTitle: { size: 20, line: 1.3 },
  lede: { size: 20, line: 1.5 },
  body: { size: 19, line: 1.62 },
  prayer: { size: 20, line: 1.7 },
  /** A fact's value (the website's dd: serif 19 / 1.4). */
  factValue: { size: 19, line: 1.4 },
  note: { size: 17, line: 1.5 },
  meta: { size: 15, line: 1.45 },
  /** A field's or fact's name (the website's .vf-label and dt: Inter 500, 14). */
  fieldLabel: { size: 14, line: 1.45 },
  /** A long eyebrow in sentence case (the website's .vf-eyebrow-long). */
  eyebrowLong: { size: 14, line: 1.3 },
  label: { size: 12, line: 1.45 },
  button: { size: 14, line: 1.3 },
  /** A text action ("Forgot password?"): the website's .vf-link-action, a point larger. */
  action: { size: 15, line: 1.35 },
  /** A choice (chips, segments): sentence case, as the website's chips (14 px). */
  chip: { size: 14, line: 1.3 },
  input: { size: 16, line: 1.4 },
  tab: { size: 11, line: 1.2 },
} as const;
export type TypeRole = keyof typeof type;

/** Letter-spacing in em, as the website (buttons .06em, eyebrows .08em, tabs .12em). */
export const tracking = {
  button: 0.06,
  eyebrow: 0.08,
  tab: 0.06,
  heading: -0.005,
  /** The wordmark (VIA FIDEI): Cormorant capitals spaced .34em, as the website's header. */
  wordmark: 0.34,
} as const;

/** The website's eyebrow rule (eyebrow.ts): longer than this, a label keeps its ordinary case. */
export const EYEBROW_CAPITALS_MAX = 24;

export const space = {
  hair: 4,
  tight: 8,
  close: 12,
  gutter: 16,
  /** Inside a card or a form panel, on every side (the website's 20 px card padding). */
  card: 20,
  wide: 24,
  related: 32,
  section: 56,
  sectionWide: 88,
} as const;

/**
 * Wide screens (iPad, an Android tablet, an unfolded phone): every page keeps the website's
 * column (.vf-column, 46rem) centred on the paper, so lines keep a readable length and the
 * page stays as symmetrical as on a phone. Phones are narrower and are not affected.
 */
export const layout = {
  column: 736,
  /** Window classes (DESIGN-1.1 §2.1): compact < 600 ≤ medium < 840 ≤ expanded. */
  breakpoints: { medium: 600, expanded: 840 },
  /** Text to read (a reading, a prayer, a biography) never runs wider than this. */
  reading: 680,
  /** A tablet's side pane (Calendar's month, Parish, Profile). */
  pane: 360,
  /** Android's navigation rail. */
  rail: 96,
  /** The welcome and pre-alert column. */
  welcome: 480,
  /** A two-column composition on a wide window (Today, Calendar, Profile). */
  wide: 1080,
} as const;

/**
 * Corners in the app's idiom (DESIGN-1.1 §1 C6): cards 12, controls 10, chips a capsule,
 * sheets 20 at the top. The website keeps its 3 px; the app's shapes follow the platform.
 */
export const radius = {
  card: 12,
  control: 10,
  chip: 999,
  sheet: 20,
  small: 6,
  round: 999,
} as const;

/**
 * 1.2: the website's own corners (globals.css --radius-control: 3 px on every card, button,
 * chip, field, notice, panel and disclosure). The owner asked for the app's cards, lists and
 * boxes to look like the website's again, so what the website draws takes these; `radius`
 * above stays for what only the app has (sheets rising from the bottom, capsules, the round
 * pray-along button, the M3 indicator).
 */
export const siteRadius = {
  /** Cards, buttons, chips, boxes, fields, notices: the website's 3 px. */
  control: 3,
  /** The website's --radius (8 px): an image's corners. */
  soft: 8,
  /** The website's --radius-lg (12 px). */
  large: 12,
} as const;

/**
 * 1.2: the website's measures for its collection cards (.vf-entry), detail headers
 * (.vf-detail-header) and page openings (.vf-page-hero), in points at the default text size.
 */
export const site = {
  /** .vf-entry padding: 1.25rem above and below, min(1.375rem, 6vw) at the sides. */
  cardPadY: 20,
  cardPadX: 22,
  /** .vf-grid gap between cards. */
  gridGap: 20,
  /** The narrowest card in a grid (.vf-grid--3: 19rem). */
  cardMin: 304,
  /** <main> on a phone: pt-6 (24) + the hero's own 0.25rem. */
  pageTop: 28,
  /** .vf-page-hero / .vf-detail-header bottom: --space-related. */
  heroBottom: 32,
  /** .vf-detail-actions top margin (0.875rem) and the gap between its boxes (0.5rem). */
  actionsTop: 14,
  actionsGap: 8,
  /** .vf-page-hero-lede max width (40rem). */
  ledeMax: 640,
  /** .vf-entry-summary: Cormorant 500, 18 / 1.45. */
  summary: { size: 18, line: 1.45 },
  /** .vf-entry-theme: Cormorant italic 500, 17 / 1.54. */
  theme: { size: 17, line: 1.54 },
} as const;

/** Minimum touch targets: 44 pt on iOS, 48 dp on Android (set per platform in theme). */
export const size = {
  controlIos: 44,
  controlAndroid: 48,
  disclosureRow: 52,
  linkRow: 52,
  swatch: 14,
  /** The header's crucifix (the website's logo file, 360 x 491, at the phone bar's proportion). */
  markWidth: 26,
  markHeight: 36,
  /** 1.1: the app bar's crucifix (the hero lockup is the 26 x 36 above, 1.2x this). */
  markBar: { w: 22, h: 30 },
  /** 1.1: the app bar's row (44 pt; 48 dp on Android). */
  appBar: 44,
  avatar: { phone: 112, tablet: 128, badge: 32 },
  navBar: 64,
  indicator: { w: 56, h: 32 },
  toolbar: 44,
  nowPlayingBar: 56,
  /** A large primary action (Pray along, the welcome's buttons). */
  largeControl: 52,
} as const;

export const border = { hairline: 1, focusRing: 2, noticeBar: 3 } as const;

/** Motion: short, one curve; nothing moves when Reduce Motion is on (slow: the welcome's reveal). */
export const motion = { fast: 160, normal: 220, slow: 600 } as const;
