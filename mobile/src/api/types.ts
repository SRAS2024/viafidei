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
  prayAlong?: { kind: string; slug: string } | null;
  credit?: Credit | null;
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

/** §4.6 (the parts the shell reads; the calendars lane extends it). */
export type Today = {
  date: string;
  calendar: {
    church: string;
    available: boolean;
    id: string | null;
    name: string | null;
    note?: string | null;
    message?: string | null;
  };
  day: {
    date: string;
    season?: string;
    seasonLabel?: string;
    celebration: string;
    rank?: string;
    rankLabel?: string;
    color?: string;
    colorLabel?: string;
    lang?: string;
  } | null;
  saints?: ItemSummary[];
  prayerOfTheDay?: ItemSummary | null;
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
