/**
 * The shelf (1.4): nothing a member wrote, pressed or chose is lost because a login ended, and
 * nothing of one member is ever shown to, sent for or counted for another.
 *
 * Each member has a shelf of their own on this phone. What exists only here is put on it when
 * their login ends, whoever ended it, and whatever else is theirs when another member comes in
 * (./door.ts says which). It is theirs alone, and lies there until they log in here again, or
 * their account is deleted.
 *
 * - What is put away is on the phone before the stores that held it are emptied there, and what
 *   is given back is in its stores on the phone before it leaves the shelf. The app may be closed
 *   at any moment in between. So the same part may be put away twice (the second time changes
 *   nothing), and given back twice: each store joins a part to what it has by id, by day or by
 *   field, and what it has stands.
 * - A form has one place for its words. Where others have been written there since, those on the
 *   shelf wait on it, until their member comes back to the app and their place is free.
 * - A phone that does not take it, or cannot read it, is asked again until it does.
 */
import { cleanCompletions, useCompletions } from "@/inbox/completions";
import { cleanInbox, useInbox } from "@/inbox/store";
import { useAccount } from "@/store/account";
import { giveBackFavorites, useFavorites, type FavoritesPart } from "@/store/favorites";
import { giveBackGoals, takeUnsentGoals, useGoals } from "@/store/goals";
import { giveBackJournals, takeUnsentJournals, useJournals } from "@/store/journals";
import { giveBackMilestones, takeUnsentMilestones, useMilestones } from "@/store/milestones";
import { holdWriting, ownValue, pause, whenAnswered, whenKept, type OwnValue } from "@/store/phone";
import { giveBackPrayerDays, usePrayerDays, type PrayerDaysPart } from "@/store/prayerDays";
import { giveBackReadings, useSavedReadings, type ReadingsPart } from "@/store/savedReadings";
import { giveBackReminders, useReminders, type RemindersPart } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { isText } from "@/store/stored";
import {
  claimSupport,
  giveBackSupport,
  takeUnsentSupport,
  unsentWithout,
  useSupport,
} from "@/store/support";
import { aFormIsOpen } from "./lastWords";
import { giveBackSettings, type SettingsPart } from "./settingsPart";

/** What is put away together, by the store it is of, each as that store gave it (plain JSON). */
export type Part = {
  journals?: unknown;
  goals?: unknown;
  milestones?: unknown;
  support?: unknown;
  favorites?: FavoritesPart;
  readings?: ReadingsPart;
  prayerDays?: PrayerDaysPart;
  settings?: SettingsPart;
  reminders?: RemindersPart;
  inbox?: { entries: unknown[] };
  completions?: { items: unknown[] };
};

/** Pure and tested: whether something of it has not reached the account. */
export function waits({ journals, goals, milestones, support, ...rest }: Part): boolean {
  const { favorites, readings, prayerDays, settings } = rest;
  return Boolean(
    journals ||
    goals ||
    milestones ||
    support ||
    readings ||
    favorites?.pending.length ||
    settings?.unsent ||
    (prayerDays && (prayerDays.clear || Object.keys(prayerDays.pending).length)),
  );
}

type Fields = Record<string, unknown>;
const fieldsOf = (v: unknown): Fields =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Fields) : {};

/** What each store with forms has now of `owner`, who is in: a part of the same making. */
const HERE = {
  journals: (owner: string) => {
    useJournals.getState().claim(owner);
    return takeUnsentJournals();
  },
  goals: (owner: string) => {
    useGoals.getState().claim(owner);
    return takeUnsentGoals();
  },
  milestones: (owner: string) => {
    useMilestones.getState().claim(owner);
    return takeUnsentMilestones();
  },
  support: (owner: string) => {
    claimSupport(owner);
    return takeUnsentSupport(owner);
  },
};
/** Where such a part has the words of its forms, by form. */
const WORDS = ["drafts", "steps"];

/** `v` as text, which is the same in whatever order its fields are. */
const said = (v: unknown): string =>
  JSON.stringify(v, (_name, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  ) ?? "";

/** Whether there is anything in what is kept of a store, beside whose it is. */
const holdsSome = (of: Fields): boolean =>
  Object.entries(of).some(([name, v]) => name !== "owner" && Object.keys(Object(v)).length > 0);

/**
 * `part` as what can go back to `owner` now, and the words that find their place taken: by others,
 * or by a form that is open, which may have more than its store knows. Null for nothing.
 */
function split(owner: string, part: Part): { goes: Part | null; stays: Part | null } {
  const [goes, stays]: [Part, Part] = [{ ...part }, {}];
  for (const kind of Object.keys(HERE) as (keyof typeof HERE)[]) {
    const of = fieldsOf(part[kind]);
    if (!holdsSome(of)) continue;
    const here = fieldsOf(HERE[kind](owner));
    const [back, left]: [Fields, Fields] = [{ ...of }, {}];
    for (const field of WORDS.filter((name) => name in of)) {
      const forms = Object.entries(fieldsOf(of[field]));
      const there = fieldsOf(here[field]);
      const taken = ([form, words]: [string, unknown]) =>
        (aFormIsOpen() || form in there) && said(there[form]) !== said(words);
      back[field] = Object.fromEntries(forms.filter((f) => !taken(f)));
      left[field] = Object.fromEntries(forms.filter(taken));
    }
    if (!holdsSome(left)) continue;
    stays[kind] = "owner" in of ? { owner: of.owner, ...left } : left;
    if (holdsSome(back)) goes[kind] = back;
    else delete goes[kind];
  }
  const some = (p: Part) => (Object.keys(p).length ? p : null);
  return { goes: some(goes), stays: some(stays) };
}

/** How each store takes a part back (the settings take all their parts at once). */
const GIVE_BACK: {
  [K in Exclude<keyof Part, "settings">]-?: (owner: string, part: unknown) => void;
} = {
  journals: (_owner, part) => giveBackJournals(part),
  goals: (_owner, part) => giveBackGoals(part),
  milestones: (_owner, part) => giveBackMilestones(part),
  support: giveBackSupport,
  favorites: (owner, part) => {
    giveBackFavorites(part);
    if (useFavorites.getState().synced.length) useAccount.getState().setSyncedUserId(owner);
  },
  readings: giveBackReadings,
  prayerDays: giveBackPrayerDays,
  reminders: (_owner, part) => giveBackReminders(part),
  inbox: (_owner, part) => useInbox.getState().add(...cleanInbox(part)),
  completions: (_owner, part) =>
    useCompletions.setState(({ items }) => ({
      items: cleanCompletions({ items: [...items, ...cleanCompletions(part)] }),
    })),
};

/** The stores that parts come from and go back to. */
const STORES = [
  useJournals,
  useGoals,
  useMilestones,
  useSupport,
  useFavorites,
  useSavedReadings,
  usePrayerDays,
  useSettings,
  useReminders,
  useInbox,
  useCompletions,
];

type Stored = { id: string; part: Part };

/** What `text` says of the shelf of `owner`; nothing when it is not that. */
function shelfIn(text: string | null, owner: string): Stored[] {
  try {
    const kept = JSON.parse(text ?? "null") as { owner?: unknown; parts?: unknown } | null;
    if (kept?.owner !== owner || !Array.isArray(kept.parts)) return [];
    return (kept.parts as (Partial<Stored> | null)[]).filter(
      (p): p is Stored => isText(p?.id) && Boolean(p?.part) && typeof p?.part === "object",
    );
  } catch {
    return [];
  }
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Runs `work`, whatever comes of it: one part that cannot be given back never stops the others. */
function safely(work: () => void): void {
  try {
    work();
  } catch {
    // Not what its store keeps.
  }
}

class Shelf {
  private readonly onPhone: OwnValue;
  /** Oldest first. Until `read`, only what was put here since. */
  private parts: Stored[] = [];
  private reading: Promise<void> | null = null;
  /** Given back, all but some words that stay: the phone keeps it until that is noted. */
  private leaving: Stored[] = [];
  /** Parts that the phone still has here and that are back in their stores. */
  private gone: string[] = [];
  private changed = false;
  private writing: Promise<void> | null = null;
  private inUse = 0;

  constructor(private readonly owner: string) {
    this.onPhone = ownValue(`viafidei-shelf.${owner}`);
  }

  /** Between uses nothing of it stays in memory: the phone has it. */
  async use<T>(work: (shelf: Shelf) => Promise<T>): Promise<T> {
    this.inUse += 1;
    try {
      return await work(this);
    } finally {
      this.inUse -= 1;
      if (!this.inUse && shelves.get(this.owner) === this) shelves.delete(this.owner);
    }
  }

  /** Ends once what the phone has here is known, however long that takes. */
  private read(): Promise<void> {
    this.reading ??= (async () => {
      await whenAnswered([useAccount]);
      for (let tries = 0; ; tries++) {
        try {
          const kept = shelfIn(await this.onPhone.read(), this.owner);
          const { returned } = useAccount.getState();
          const here = this.parts.map((p) => JSON.stringify(p.part));
          this.gone = kept.map((p) => p.id).filter((id) => returned.includes(id));
          this.parts = [
            ...kept.filter(
              (p) => !returned.includes(p.id) && !here.includes(JSON.stringify(p.part)),
            ),
            ...this.parts,
          ];
          return;
        } catch {
          await pause(tries);
        }
      }
    })();
    return this.reading;
  }

  /** Ends once the phone has what is here now, however long that takes. */
  private write(): Promise<void> {
    this.changed = true;
    this.writing ??= this.bring();
    return this.writing;
  }

  private async bring(): Promise<void> {
    await this.read();
    for (let tries = 0; this.changed;) {
      this.changed = false;
      const { owner, leaving } = this;
      const parts = [...leaving, ...this.parts];
      const gone = this.gone.filter((id) => !leaving.some((p) => p.id === id));
      try {
        if (parts.length) await this.onPhone.write(JSON.stringify({ version: 1, owner, parts }));
        else await this.onPhone.erase();
        tries = 0;
        this.gone = this.gone.filter((id) => !gone.includes(id));
        if (gone.length) {
          useAccount.setState((s) => ({ returned: s.returned.filter((id) => !gone.includes(id)) }));
        }
      } catch {
        this.changed = true;
        await pause(tries++);
      }
    }
    // With the last look at `changed`: what changes from now on begins work of its own.
    this.writing = null;
  }

  add(part: Part): Promise<void> {
    const says = JSON.stringify(part);
    if (!this.parts.some((p) => JSON.stringify(p.part) === says)) {
      this.parts = [...this.parts, { id: newId(), part }];
    }
    return this.write();
  }

  /** See takeBack. The answer ends once the stores have it, `cleared` once the shelf is empty. */
  async giveBack(wanted: () => boolean): Promise<{ cleared: Promise<void> }> {
    await this.read();
    await whenAnswered(STORES);
    if (!wanted()) return { cleared: Promise.resolve() };
    withWords.delete(this.owner);
    const back = [...this.parts].reverse();
    // Put back by an earlier run that was stopped before the shelf was empty.
    if (!back.length) return { cleared: this.gone.length ? this.write() : Promise.resolve() };
    const saidSo = holdWriting([useAccount]);
    // The newest first: where several have words for one form, the older ones wait.
    const [given, staying, settings]: [Stored[], Stored[], SettingsPart[]] = [[], [], []];
    for (const one of back) {
      const { goes, stays } = split(this.owner, one.part);
      const says = JSON.stringify(stays);
      if (stays && !staying.some((p) => JSON.stringify(p.part) === says)) {
        staying.push(goes ? { id: newId(), part: stays } : one);
      }
      if (goes || !stays) given.push(one);
      for (const kind of Object.keys(GIVE_BACK) as (keyof typeof GIVE_BACK)[]) {
        const of = goes?.[kind];
        if (of) safely(() => GIVE_BACK[kind](this.owner, of));
      }
      if (goes?.settings) settings.push(goes.settings);
    }
    if (settings.length) safely(() => giveBackSettings(this.owner, settings));
    const ids = given.map((p) => p.id);
    this.parts = staying.reverse();
    if (staying.length) withWords.add(this.owner);
    this.gone = [...this.gone, ...ids];
    useAccount.setState((s) => ({ returned: [...s.returned, ...ids] }));
    const cleared = (async () => {
      await whenKept(STORES);
      if (staying.length && given.length) {
        // The words that stay are on the phone by themselves before the rest is noted as back.
        this.leaving = given;
        await this.write();
      }
      saidSo();
      await whenKept([useAccount]);
      this.leaving = [];
      if (this.gone.length) await this.write();
    })();
    return { cleared };
  }

  /** See supportArrived. */
  async without(id: string): Promise<void> {
    await this.read();
    // Its member may be back by now, and have it in its store again.
    useSupport.getState().arrived(id);
    let found = false;
    const left = (parts: Stored[]): Stored[] =>
      parts.flatMap((one) => {
        const { support, ...others } = one.part;
        const still = support && unsentWithout(support, id);
        if (still === support) return [one];
        found = true;
        const part = still ? { ...others, support: still } : others;
        return Object.keys(part).length ? [{ ...one, part }] : [];
      });
    [this.parts, this.leaving] = [left(this.parts), left(this.leaving)];
    if (!found) return;
    // What is on its way back to the stores leaves the phone's shelf only once these have it.
    await whenKept(STORES);
    await this.write();
  }

  async forget(): Promise<void> {
    withWords.delete(this.owner);
    await this.read();
    this.parts = [];
    this.leaving = [];
    return this.write();
  }
}

/** The shelves in use now, by their owners. */
const shelves = new Map<string, Shelf>();
/** Whose shelf has words that found their place taken, as far as this run knows. */
const withWords = new Set<string>();

/** Whether words of `owner`, who is here, wait on their shelf until their place is free. */
export const wordsWaitFor = (owner: string): boolean => withWords.has(owner);

function shelfOf(owner: string): Shelf {
  const shelf = shelves.get(owner) ?? new Shelf(owner);
  shelves.set(owner, shelf);
  return shelf;
}

/**
 * Puts `part` on the shelf of `owner`, on top of what lies there. It is there at once for
 * whoever takes it back in this run, and the answer ends when the phone has it.
 */
export function putAway(owner: string, part: Part): Promise<void> {
  return shelfOf(owner).use((shelf) => shelf.add(part));
}

/**
 * Everything on the shelf of `owner` is in its stores again when the answer ends, but the words
 * whose place is taken, and leaves the shelf after that. `wanted`: they are still the one here.
 */
export function takeBack(owner: string, wanted: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    void shelfOf(owner)
      .use(async (shelf) => {
        const { cleared } = await shelf.giveBack(wanted);
        resolve();
        await cleared;
      })
      .catch(reject);
  });
}

/**
 * The website has the support request of `owner` with this id. Its answer may come after their
 * login ended: the words are on the shelf then, and do not come back as if they had not been sent.
 */
export function supportArrived(owner: string, id: string): Promise<void> {
  return shelfOf(owner).use((shelf) => shelf.without(id));
}

/** The account is deleted: nothing of its shelf stays on this phone. */
export function forgetShelf(owner: string): Promise<void> {
  return shelfOf(owner).use((shelf) => shelf.forget());
}
