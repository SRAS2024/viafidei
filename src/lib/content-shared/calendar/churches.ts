/**
 * The 24 Catholic Churches sui iuris, plus the one rite family a visitor may still
 * have chosen ("byzantine"), as the calendar knows them.
 *
 * Ids are the API's spelling (`src/lib/api-v1/today.ts` CHURCHES). The 12 values the
 * old "Rite" menu stored in the `vf_rite` cookie all keep working: ten are a Church's
 * own id or its camelCase spelling, "ethiopic" is the Ethiopian Catholic Church (the
 * API's id), and "byzantine" is a family: it is kept as a choice, and the calendar asks
 * which Byzantine Catholic Church is meant instead of showing anything.
 *
 * Pure data, no imports: it runs on the server, in the browser and in the apps.
 */

export const CHURCH_IDS = [
  "roman",
  "byzantine",
  "maronite",
  "chaldean",
  "coptic",
  "syro-malabar",
  "syro-malankara",
  "armenian",
  "ethiopic",
  "eritrean",
  "melkite",
  "ukrainian",
  "ruthenian",
  "romanian",
  "greek",
  "italo-albanian",
  "hungarian",
  "slovak",
  "bulgarian",
  "croatian-serbian",
  "macedonian",
  "albanian",
  "belarusian",
  "russian",
  "syriac",
] as const;

export type ChurchChoice = (typeof CHURCH_IDS)[number];
/** A Church sui iuris: every choice except the Byzantine family. */
export type ChurchId = Exclude<ChurchChoice, "byzantine">;

export type Tradition =
  | "latin"
  | "alexandrian"
  | "west-syriac"
  | "armenian"
  | "east-syriac"
  | "byzantine";

export const DEFAULT_CHURCH: ChurchId = "roman";

/** The old Rite menu's camelCase spellings, kept forever. */
const LEGACY_ALIASES: Record<string, ChurchChoice> = {
  syroMalabar: "syro-malabar",
  syroMalankara: "syro-malankara",
};

export const CHURCH_TRADITION: Record<ChurchChoice, Tradition> = {
  roman: "latin",
  coptic: "alexandrian",
  ethiopic: "alexandrian",
  eritrean: "alexandrian",
  maronite: "west-syriac",
  syriac: "west-syriac",
  "syro-malankara": "west-syriac",
  armenian: "armenian",
  chaldean: "east-syriac",
  "syro-malabar": "east-syriac",
  byzantine: "byzantine",
  melkite: "byzantine",
  ukrainian: "byzantine",
  ruthenian: "byzantine",
  romanian: "byzantine",
  greek: "byzantine",
  "italo-albanian": "byzantine",
  hungarian: "byzantine",
  slovak: "byzantine",
  bulgarian: "byzantine",
  "croatian-serbian": "byzantine",
  macedonian: "byzantine",
  albanian: "byzantine",
  belarusian: "byzantine",
  russian: "byzantine",
};

/** The 14 Byzantine Catholic Churches, which a "byzantine" choice is asked to pick from. */
export const BYZANTINE_CHURCHES = CHURCH_IDS.filter(
  (c): c is ChurchId => c !== "byzantine" && CHURCH_TRADITION[c] === "byzantine",
);

/**
 * Which Byzantine Church to list first for a country, when someone who chose
 * "Byzantine" is asked which Church is theirs. Only an order: nothing is chosen for them.
 */
const BYZANTINE_FIRST_BY_COUNTRY: Record<string, ChurchId[]> = {
  UA: ["ukrainian", "ruthenian"],
  PL: ["ukrainian"],
  RO: ["romanian"],
  SK: ["slovak", "ruthenian"],
  CZ: ["ruthenian", "slovak"],
  HU: ["hungarian"],
  US: ["ruthenian", "ukrainian", "melkite", "romanian"],
  CA: ["ukrainian", "melkite"],
  AU: ["ukrainian", "melkite"],
  BR: ["ukrainian", "melkite"],
  AR: ["ukrainian"],
  LB: ["melkite"],
  SY: ["melkite"],
  JO: ["melkite"],
  IL: ["melkite"],
  PS: ["melkite"],
  EG: ["melkite"],
  IT: ["italo-albanian"],
  GR: ["greek"],
  BG: ["bulgarian"],
  HR: ["croatian-serbian"],
  RS: ["croatian-serbian"],
  MK: ["macedonian"],
  AL: ["albanian"],
  BY: ["belarusian"],
  RU: ["russian"],
};

export function byzantineChurchesFor(country: string | null): ChurchId[] {
  const first = (country && BYZANTINE_FIRST_BY_COUNTRY[country]) || [];
  return [...first, ...BYZANTINE_CHURCHES.filter((c) => !first.includes(c))];
}

/** The rite key on `/rites` cards (`payload.riteKey`) that a Church's choice tags "Your rite". */
export const CHURCH_RITE_KEY: Record<ChurchChoice, string> = {
  roman: "roman",
  byzantine: "byzantine",
  maronite: "maronite",
  chaldean: "chaldean",
  coptic: "coptic",
  "syro-malabar": "syroMalabar",
  "syro-malankara": "syroMalankara",
  armenian: "armenian",
  ethiopic: "ethiopic",
  eritrean: "ethiopic",
  melkite: "melkite",
  ukrainian: "ukrainian",
  ruthenian: "ruthenian",
  romanian: "byzantine",
  greek: "byzantine",
  "italo-albanian": "byzantine",
  hungarian: "byzantine",
  slovak: "byzantine",
  bulgarian: "byzantine",
  "croatian-serbian": "byzantine",
  macedonian: "byzantine",
  albanian: "byzantine",
  belarusian: "byzantine",
  russian: "byzantine",
  syriac: "westSyriac",
};

export function isChurchChoice(input: unknown): input is ChurchChoice {
  return typeof input === "string" && (CHURCH_IDS as readonly string[]).includes(input);
}

/** Any stored or requested value (new id, old camelCase, or nothing) → a choice. */
export function normalizeChurch(input: string | null | undefined): ChurchChoice {
  if (!input) return DEFAULT_CHURCH;
  if (isChurchChoice(input)) return input;
  return LEGACY_ALIASES[input] ?? DEFAULT_CHURCH;
}

/** A Church id or one of its older spellings, as the Church; null for anything else. */
export function parseChurch(input: unknown): ChurchChoice | null {
  if (typeof input !== "string") return null;
  if (isChurchChoice(input)) return input;
  return Object.hasOwn(LEGACY_ALIASES, input) ? (LEGACY_ALIASES[input] ?? null) : null;
}

/** The dictionary key of a Church's name ("church.ukrainian"). */
export function churchLabelKey(church: ChurchChoice): string {
  return `church.${church}`;
}

/** The order the menu lists them in: the Latin Church, then by tradition. */
export const CHURCH_GROUPS: { tradition: Tradition; churches: ChurchChoice[] }[] = (
  ["latin", "alexandrian", "west-syriac", "armenian", "east-syriac", "byzantine"] as Tradition[]
).map((tradition) => ({
  tradition,
  churches: CHURCH_IDS.filter((c) => CHURCH_TRADITION[c] === tradition),
}));

/** The dictionary key of a tradition's name ("calendar.tradition.byzantine"). */
export function traditionLabelKey(tradition: Tradition): string {
  return `calendar.tradition.${tradition}`;
}
