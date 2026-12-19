/** Shapes from docs/api-v1.md (contract v1.0). Unknown fields are ignored (§8). */

export type ItemType =
  | "prayer"
  | "saint"
  | "marian-title"
  | "apparition"
  | "pope"
  | "doctor"
  | "novena"
  | "devotion"
  | "guide"
  | "sacrament"
  | "spiritual-practice"
  | "church-document"
  | "liturgical"
  | "rite"
  | "parish"
  | "history-event";

export type SectionKey =
  | "prayers"
  | "litanies"
  | "saints"
  | "our-lady"
  | "doctors"
  | "popes"
  | "sacraments"
  | "parishes"
  | "spiritual-life"
  | "guides"
  | "liturgy"
  | "rites"
  | "history"
  | "church-documents"
  | "devotions"
  | "novenas";

/** §3.1 */
export type ItemSummary = {
  id: string;
  type: ItemType;
  slug: string;
  title: string;
  subtitle?: string;
  excerpt?: string;
  meta?: string[];
  url: string;
  translated?: boolean;
  typeLabel?: string;
  tier?: number;
};

/** §1.7 */
export type PageInfo = { number: number; size: number; total: number; count: number };

export type Credit = {
  source: string;
  text: string;
  work?: string;
  title?: string;
  url?: string;
  license?: string;
  licenseUrl?: string;
};

/** §3.2 */
export type ItemDetail<Body = Record<string, unknown>> = {
  id: string;
  type: ItemType;
  slug: string;
  title: string;
  subtitle?: string;
  version?: number;
  updatedAt?: string;
  url: string;
  share?: { url: string; title: string };
  language?: { requested: string; shown: string; machineTranslated: boolean; pending?: number };
  body: Body;
  related?: (Pick<ItemSummary, "id" | "type" | "slug" | "title" | "url"> & { relation?: string })[];
  prayAlong?: { kind: string; slug: string; day?: number; set?: string } | null;
  credit?: Credit | null;
  /**
   * Licence or copyright notices that must stand on the item's own page (1.3 X1), in the
   * request's language where the website has the words (`lang`: the language `text` is in,
   * English for a source's own credit). Older servers omit it.
   */
  notices?: { text: string; url: string | null; licenseUrl?: string | null; lang?: string }[];
  canonical?: { slug: string } | null;
};

/** §4.1 */
export type Catalog = {
  sections: {
    key: SectionKey;
    title: string;
    url: string;
    types: ItemType[];
    count?: number;
    searchable?: boolean;
    defaultFilter?: string | null;
    filters?: { key: string; label: string; count: number }[];
  }[];
};

/** §4.2 */
export type SectionPage = {
  section: SectionKey;
  filter: string | null;
  q: string;
  items: ItemSummary[];
  page: PageInfo;
};

/** §4.5 */
export type SearchPage = { q: string; items: ItemSummary[]; page: PageInfo; indexed?: boolean };

/** §4.6 calendar block (also §4.7). */
export type CalendarInfo = {
  church: string;
  country?: string | null;
  diocese?: string | null;
  available: boolean;
  id: string | null;
  name: string | null;
  note?: string | null;
  message?: string | null;
};

export type LiturgicalDay = {
  date: string;
  season?: string;
  seasonLabel?: string;
  celebration: string;
  rank?: string;
  rankLabel?: string;
  color?: string;
  colorOptions?: string[];
  colorLabel?: string;
  sundayCycle?: string | null;
  weekdayCycle?: string | null;
  weekOfSeason?: number | null;
  isSunday?: boolean;
  /** Null where the country sets it and is not known well enough; the label says what is known. */
  holyDayOfObligation?: boolean | null;
  obligationLabel?: string | null;
  lang?: string;
};

/** One reading of the day (§4.7). `layout` is the website's typeset form of `body`. */
export type ReadingText = {
  citation: string | null;
  reference?: string | null;
  body: string | null;
  note?: string | null;
  layout?: ReadingLayout;
};
export type ReadingLayout =
  | { form: "prose"; paragraphs: string[] }
  | { form: "verse"; stanzas: string[][] }
  | { form: string; paragraphs?: string[]; stanzas?: string[][] }
  | null;

export type ReadingSection = {
  alternatives?: ReadingText[];
  response?: { body: string | null } | null;
  kind: string;
  label: string;
  citation: string | null;
  reference?: string | null;
  douayCitation?: string | null;
  body: string | null;
  note?: string | null;
  layout?: ReadingLayout;
};

export type Readings = {
  date: string;
  title: string;
  dateLine?: string;
  massNote?: string | null;
  lectionaryNumber?: string | null;
  sections: ReadingSection[];
  masses?: { variant: string | null; label: string; isActive: boolean; url: string }[];
  hasText?: boolean;
  url?: string;
  sourceUrl?: string | null;
  sourceName?: string | null;
  attribution?: { source: string; label: string; url?: string; note?: string }[] | null;
  language?: { shown: string };
};

export type Today = {
  date: string;
  calendar: CalendarInfo;
  day: LiturgicalDay | null;
  readings?: Readings | null;
  saints?: ItemSummary[];
  prayerOfTheDay?: ItemSummary | null;
};

export type ReadingsResponse = { date: string; calendar: CalendarInfo; readings: Readings | null };

/** §3.3 */
export type PrayerRun = { text: string; role: string };
export type PrayerLine = {
  kind: "spoken" | "versicle" | "response" | "rubric" | "note" | "heading" | string;
  runs: PrayerRun[];
  marker?: string;
  markerHangs?: boolean;
  continuation?: boolean;
  prose?: boolean;
};
export type PrayerVariant = {
  code: string;
  label: string;
  lang: string;
  status: "received" | "machine" | string;
  preserve?: boolean;
  text: string;
  stanzas?: { lines: PrayerLine[] }[];
};
export type PrayerText = {
  slug: string;
  title: string;
  titleTranslated?: boolean;
  url: string;
  shown: string;
  variants: PrayerVariant[];
};

/** §3.4 */
export type Mention = { slug: string; start: number; end: number };
export type Block = {
  kind: "text" | "spoken" | string;
  text?: string;
  lines?: string[];
  mentions?: Mention[];
};

export type FactLink = { type?: ItemType; slug?: string; title: string; url?: string };
export type Fact = { label: string; value: string; valueLang?: string; links?: FactLink[] };

export type Disclosure = {
  eyebrow?: string | null;
  title: string;
  body: Block[];
  prayAlong?: { kind: string; slug: string; day?: number } | null;
  /** Novena days: the authorized text of this day (item 17), when the API gives it. */
  authorizedTextUrl?: string | null;
  /** Novena days: the day's intention, when the API sends it apart from the title. */
  intention?: string | null;
  /**
   * The language this one's words are in (1.5 websites): a novena whose first days are
   * translated keeps the rest in English. Older websites omit it; the day takes its part's.
   */
  lang?: string;
};

export type SectionContent =
  | { kind: "blocks"; blocks: Block[] }
  | { kind: "list"; items: string[]; ordered?: boolean }
  | { kind: "pairs"; pairs: { label: string; value: string }[] }
  | { kind: "disclosures"; items: Disclosure[]; dayTitlesAreIntentions?: boolean }
  | { kind: "steps"; steps: { order: number; title: string; body: Block[] }[] };

export type BodySection = {
  id: string;
  heading?: string | null;
  headingLang?: string;
  /**
   * The language this part's words are shown in (1.5 websites). A page can be half translated:
   * its title in the reader's language while "What the Church teaches" is still English, and
   * `language.shown` names one language for the whole page. Older websites omit it; the part then
   * takes the page's language (pageLang).
   */
  lang?: string;
  content: SectionContent;
};

/** §5 shared shape, plus the extra fields each type may add. */
export type ItemBody = {
  eyebrow?: string | null;
  lede?: string | null;
  /**
   * The language the lede is shown in, as `lang` is a part's (1.5 websites; null with no lede;
   * older websites omit it, and the lede takes the page's).
   */
  ledeLang?: string | null;
  facts?: Fact[];
  sections?: BodySection[];
  prayers?: PrayerText[];
  prayersOrdered?: boolean;
  prayersHeading?: string;
  fullTextUrl?: string | null;
  guide?: { slug: string; title: string; url?: string } | null;
};

export type PrayerBody = {
  prayerType?: string;
  isLitany?: boolean;
  category?: string;
  categoryLabel?: string;
  prayer: PrayerText;
  namedPrayers?: PrayerText[];
};

/** §5.1 */
export type RosarySet = {
  key: string;
  name: string;
  days: string;
  mysteries: { number: number; name: string; scripture?: string; fruit?: string }[];
  prayAlong?: { kind: string; slug: string; set?: string } | null;
};
export type GuideBody = ItemBody & {
  kind?: string;
  stepCount?: number;
  durationMinutes?: number;
  durationLabel?: string;
  outline?: { id: string; title: string }[];
  rosary?: { todaySet: string; lang?: string; sets: RosarySet[] } | null;
};

/** §6.1 */
export type ParishSummary = {
  id: string;
  type: "parish";
  slug: string;
  title: string;
  titleOriginal?: string | null;
  designation?: string;
  designationLabel?: string;
  place?: string | null;
  country?: string | null;
  countryCode?: string | null;
  url: string;
  location?: { lat: number; lon: number } | null;
  distanceKm?: number;
  distanceMiles?: number;
  typeLabel?: string;
  tier?: number;
};

/** §6.2 */
export type ParishBody = {
  name: string;
  nameOriginal?: string | null;
  nameLang?: string | null;
  designation?: string;
  designationLabel?: string;
  addressLines?: string[];
  addressLang?: string | null;
  location?: { lat: number; lon: number } | null;
  directions?: { query: string; appleMapsUrl?: string; googleMapsUrl?: string } | null;
  /**
   * A listing whose street is not confirmed: a Maps search for "<name>, <town>" (the website's
   * "Look it up in Maps"), sent in place of `directions`.
   */
  mapsSearch?: { query: string; appleMapsUrl?: string; googleMapsUrl?: string } | null;
  attribution?: { text: string; url: string } | null;
  /**
   * The parish's own website, sent only once confirmed (docs/api-v1.md §6.2, apps 1.1);
   * null when none is listed; absent from a server from before it (the Parish tab then
   * shows the card alone, DESIGN-1.1 §6.6).
   */
  website?: ParishWebsite | null;
};

/** §6.2 `website`: `secure` is false for an http-only site (it opens in the browser). */
export type ParishWebsite = { url: string; host: string; secure: boolean };
/**
 * §4.8: the parishes nearest a point. From 1.4 on, `total` is how many there are within `radiusKm`
 * (null: anywhere), these rows begin at `offset`, and `hasMore` says that more come after them. A
 * website from before has neither of the two: its `total` is the number of rows it sent.
 */
export type NearPage = {
  items: ParishSummary[];
  total: number;
  offset?: number;
  hasMore?: boolean;
  requestedRadiusKm?: number;
  radiusKm: number | null;
  widened: boolean;
};

/** §4.3 */
export type HistoryEvent = {
  slug: string;
  type: "history-event" | "church-document";
  title: string;
  year: number;
  dateLabel: string;
  era?: string;
  eraLabel?: string;
  kind?: string;
  kindLabel?: string;
  location?: string | null;
  context?: string | null;
  significance?: string | null;
  excerpt?: string | null;
  document?: { url: string } | null;
  fullTextUrl?: string | null;
  /** `asDoctor`: the second of two pages under one name, a saint's as a Doctor. */
  links?: { label: string; url: string; external: boolean; asDoctor?: boolean }[];
  url: string;
  lang?: string;
};
export type HistoryPage = {
  theme: string;
  era: string | null;
  items: HistoryEvent[];
  page: PageInfo;
  themeCounts?: Record<string, number>;
  eras?: { key: string; label: string; from: number; to: number; count: number }[];
};

/** §1.5 */
export type ApiErrorCode =
  | "invalid_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "withdrawn"
  | "unprocessable"
  | "rate_limited"
  | "server_error"
  | "unavailable"
  | "offline";

/** §4.12: one source as the Sources list and an item's sources show it. */
export type ApiSource = {
  key: string;
  title: string;
  titleLang: string | null;
  author: string | null;
  edition: string | null;
  publisher: string | null;
  year: string | null;
  url: string;
  licence: { key: string; label: string; url: string | null };
  credit: string | null;
  note: string | null;
};

/** §4.12 `GET /sources?page=`: one alphabetical list, 50 to a page (`letter` is not used). */
export type SourcesPage = {
  page: number;
  pages: number;
  total: number;
  items: ApiSource[];
};

/** §4.12 `GET /items/by-id/{id}/sources`: what one page draws on. */
export type ItemSources = {
  id: string;
  uses: {
    role: string;
    roleLabel: string;
    source: ApiSource;
    pages: string[];
    article: { title: string; url: string; historyUrl: string } | null;
  }[];
};
