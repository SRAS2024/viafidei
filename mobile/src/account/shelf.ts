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
 * - A phone that does not take it, or cannot read it, is asked again until it does.
 */
import { cleanCompletions, useCompletions } from "@/inbox/completions";
import { cleanInbox, useInbox } from "@/inbox/store";
import { useAccount } from "@/store/account";
import { giveBackFavorites, useFavorites, type FavoritesPart } from "@/store/favorites";
import { giveBackGoals, useGoals } from "@/store/goals";
import { giveBackJournals, useJournals } from "@/store/journals";
import { giveBackMilestones, useMilestones } from "@/store/milestones";
import { holdWriting, ownValue, pause, whenAnswered, whenKept, type OwnValue } from "@/store/phone";
import { giveBackPrayerDays, usePrayerDays, type PrayerDaysPart } from "@/store/prayerDays";
import { giveBackReadings, useSavedReadings, type ReadingsPart } from "@/store/savedReadings";
import { giveBackReminders, useReminders, type RemindersPart } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { isText } from "@/store/stored";
import { giveBackSettings, type SettingsPart } from "./settingsPart";

/** What is put away together, by the store it is of, each as that store gave it (plain JSON). */
export type Part = {
  journals?: unknown;
  goals?: unknown;
  milestones?: unknown;
  favorites?: FavoritesPart;
  readings?: ReadingsPart;
  prayerDays?: PrayerDaysPart;
  settings?: SettingsPart;
  reminders?: RemindersPart;
  inbox?: { entries: unknown[] };
  completions?: { items: unknown[] };
};

/** Pure and tested: whether something of it has not reached the account. */
export function waits({ journals, goals, milestones, ...rest }: Part): boolean {
  const { favorites, readings, prayerDays, settings } = rest;
  return Boolean(
    journals ||
    goals ||
    milestones ||
    readings ||
    favorites?.pending.length ||
    settings?.unsent ||
    (prayerDays && (prayerDays.clear || Object.keys(prayerDays.pending).length)),
  );
}

/** How each store takes a part back (the settings take all their parts at once). */
const GIVE_BACK: {
  [K in Exclude<keyof Part, "settings">]-?: (owner: string, part: unknown) => void;
} = {
  journals: (owner, part) => {
    useJournals.getState().claim(owner);
    giveBackJournals(part);
  },
  goals: (owner, part) => {
    useGoals.getState().claim(owner);
    giveBackGoals(part);
  },
  milestones: (owner, part) => {
    useMilestones.getState().claim(owner);
    giveBackMilestones(part);
  },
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
      const { owner, parts, gone } = this;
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
  async giveBack(wanted: () => boolean): Promise<{ some: boolean; cleared: Promise<void> }> {
    await this.read();
    await whenAnswered(STORES);
    if (!wanted()) return { some: false, cleared: Promise.resolve() };
    const back = [...this.parts].reverse();
    // Put back by an earlier run that was stopped before the shelf was empty.
    if (!back.length) {
      return { some: false, cleared: this.gone.length ? this.write() : Promise.resolve() };
    }
    const ids = back.map((p) => p.id);
    const saidSo = holdWriting([useAccount]);
    this.parts = [];
    this.gone = [...this.gone, ...ids];
    for (const { part } of back) {
      for (const kind of Object.keys(GIVE_BACK) as (keyof typeof GIVE_BACK)[]) {
        const of = part[kind];
        if (of) safely(() => GIVE_BACK[kind](this.owner, of));
      }
    }
    const settings = back.flatMap((p) => p.part.settings ?? []);
    if (settings.length) safely(() => giveBackSettings(this.owner, settings));
    useAccount.setState((s) => ({ returned: [...s.returned, ...ids] }));
    const cleared = (async () => {
      await whenKept(STORES);
      saidSo();
      await whenKept([useAccount]);
      await this.write();
    })();
    return { some: true, cleared };
  }

  async forget(): Promise<void> {
    await this.read();
    this.parts = [];
    return this.write();
  }
}

/** The shelves in use now, by their owners. */
const shelves = new Map<string, Shelf>();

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
 * Everything on the shelf of `owner` is in its stores again when the answer ends (whether there
 * was anything), and leaves the shelf after that. `wanted`: they are still the one here.
 */
export function takeBack(owner: string, wanted: () => boolean = () => true): Promise<boolean> {
  return new Promise((resolve, reject) => {
    void shelfOf(owner)
      .use(async (shelf) => {
        const { some, cleared } = await shelf.giveBack(wanted);
        resolve(some);
        await cleared;
      })
      .catch(reject);
  });
}

/** The account is deleted: nothing of its shelf stays on this phone. */
export function forgetShelf(owner: string): Promise<void> {
  return shelfOf(owner).use((shelf) => shelf.forget());
}
