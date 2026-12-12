/**
 * Where the stores are kept on this phone: AsyncStorage, made safe for content that has no limit
 * (journals, goals, milestones, favorites, saved readings, reminders). Every store is made with
 * this file's `persist` instead of zustand's, so that for all of them:
 *
 * - Nothing is too big. Android keeps each value in one row of a table, writes a row over about
 *   2 MB and can never read it back. A value over PIECE_MAX is therefore kept in pieces, each a
 *   value of its own, and the store's key then lists them. A smaller one is kept as it always
 *   was, so what earlier versions saved is read as it is. (All of them together may take what
 *   plugins/withAndroidStorageSize.js allows.)
 * - A reading that fails is tried again, and no page waits for it longer than PATIENCE_MS. Until
 *   the phone has answered, nothing is written over what it keeps; when it does answer, what was
 *   changed meanwhile is joined to it (`joined`).
 * - A writing that fails is tried again until it is done, with the newest there is.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import { create, type StateCreator, type StoreMutatorIdentifier } from "zustand";
import {
  persist as zustandPersist,
  type PersistOptions,
  type PersistStorage,
  type StorageValue,
} from "zustand/middleware";

import { isText } from "./stored";

/** The longest value kept whole, in UTF-16 units: at most 600 KB as the phone stores it. */
export const PIECE_MAX = 200_000;
/** The longest a store, and the page that waits for it, waits for its reading. */
export const PATIENCE_MS = 4000;
/** The pauses before each try of one reading. */
const TRIES_MS = [0, 100, 300, 800];
const PAUSE_MAX_MS = 60_000;
/** What a store's writing is held for (holdWriting) is done sooner than this, if it can be. */
const HELD_MS = 3000;

type Fields = Record<string, unknown>;

const isFields = (v: unknown): v is Fields =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A pause before the next try: a second, then two, four … a minute, or until the app comes back. */
export function pause(tries: number): Promise<void> {
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const timer = setTimeout(end, Math.min(PAUSE_MAX_MS, 1000 * 2 ** tries));
    const sub = AppState.addEventListener("change", end);
  });
}

/** Whether `work` was done within `ms` (it goes on after that all the same). */
function within(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    void work.then(() => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

// --- One value, whole or in pieces --------------------------------------------------------------

/** Pure and tested: `text` in pieces of at most `max` units; no character is cut in two. */
export function cut(text: string, max: number = PIECE_MAX): string[] {
  const pieces: string[] = [];
  for (let at = 0; at < text.length;) {
    let end = Math.min(at + max, text.length);
    const last = text.charCodeAt(end - 1);
    // An emoji is two units: its first half goes with the second.
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    pieces.push(text.slice(at, end));
    at = end;
  }
  return pieces;
}

/** What a store's key holds when its value is in pieces: their ids, in order. */
const LIST = '{"pieces":';

function listed(raw: string): string[] | null {
  if (!raw.startsWith(LIST)) return null;
  const { pieces } = JSON.parse(raw) as { pieces?: unknown };
  return Array.isArray(pieces) && pieces.every(isText) ? pieces : null;
}

/** New in every run, so that a piece left by an earlier one is never written over in place. */
const run = Math.random().toString(36).slice(2, 10);
let made = 0;

/** The keys that were there before this run wrote anything. */
let keysBefore: Promise<readonly string[]> | null = null;

type Piece = { id: string; text: string };

class PhoneValue {
  /** Its pieces on the phone; none while it is whole. */
  private pieces: Piece[] = [];

  constructor(
    private readonly name: string,
    private readonly readKey: (name: string) => Promise<string | null>,
  ) {}

  private readonly key = (piece: Piece): string => `${this.name}~${piece.id}`;

  async read(): Promise<string | null> {
    const raw = await this.readKey(this.name);
    const ids = raw === null ? null : listed(raw);
    this.pieces = ids?.length ? await this.readPieces(ids) : [];
    void this.sweep().catch(() => undefined);
    return ids ? this.pieces.map((p) => p.text).join("") : raw;
  }

  private async readPieces(ids: string[]): Promise<Piece[]> {
    const rows = await AsyncStorage.multiGet(ids.map((id) => `${this.name}~${id}`));
    return ids.map((id, i) => {
      const text = rows[i]?.[1];
      if (!isText(text)) throw new Error(`A piece of ${this.name} is missing`);
      return { id, text };
    });
  }

  async write(text: string): Promise<void> {
    const old = this.pieces;
    if (text.length <= PIECE_MAX) {
      await AsyncStorage.setItem(this.name, text);
      this.pieces = [];
    } else {
      // A piece that says what it said stays where it is: a word typed into a draft writes the
      // last piece of a long list of journals, not all of them.
      const next = cut(text).map((piece, i) =>
        old[i]?.text === piece ? old[i] : { id: `${run}${made++}`, text: piece },
      );
      const fresh = next.filter((p) => !old.includes(p));
      if (fresh.length) await AsyncStorage.multiSet(fresh.map((p) => [this.key(p), p.text]));
      // The list comes last and alone: stopped anywhere before it, the value is as it was.
      await AsyncStorage.setItem(this.name, `${LIST}${JSON.stringify(next.map((p) => p.id))}}`);
      this.pieces = next;
    }
    const gone = old.filter((p) => !this.pieces.includes(p));
    if (gone.length) await AsyncStorage.multiRemove(gone.map(this.key)).catch(() => undefined);
  }

  /** The pieces no list names any more (the app was stopped in the middle of a change) go. */
  private async sweep(): Promise<void> {
    keysBefore ??= AsyncStorage.getAllKeys();
    const keys = await keysBefore;
    const here = new Set(this.pieces.map(this.key));
    const lost = keys.filter((k) => k.startsWith(`${this.name}~`) && !here.has(k));
    if (lost.length) await AsyncStorage.multiRemove(lost);
  }

  remove(): Promise<void> {
    const old = this.pieces;
    this.pieces = [];
    return AsyncStorage.multiRemove([this.name, ...old.map(this.key)]);
  }

  /** Nothing of it is left, also what a change that was stopped in the middle left behind. */
  async erase(): Promise<void> {
    const keys = await AsyncStorage.getAllKeys();
    const gone = keys.filter((k) => k === this.name || k.startsWith(`${this.name}~`));
    if (gone.length) await AsyncStorage.multiRemove(gone);
    this.pieces = [];
  }
}

/** The phone answers: it is only one value that cannot be read. */
const answers = () =>
  AsyncStorage.getAllKeys().then(
    () => true,
    () => false,
  );

/** `work`, tried again after short pauses; it throws when it failed every time. */
async function tried<T>(work: () => Promise<T>): Promise<T> {
  for (const wait of TRIES_MS.slice(1)) {
    try {
      return await work();
    } catch {
      await sleep(wait);
    }
  }
  return work();
}

/**
 * A value of its own beside the stores, kept as they are (whole, or in pieces). Each call tries a
 * few times, and throws when the phone goes on refusing. One that the phone can never read while
 * it reads everything else is none.
 */
export type OwnValue = {
  read: () => Promise<string | null>;
  write: (text: string) => Promise<void>;
  erase: () => Promise<void>;
};

export function ownValue(name: string): OwnValue {
  const value = new PhoneValue(name, (key) => AsyncStorage.getItem(key));
  return {
    read: () =>
      tried(() => value.read()).catch(async (e: unknown) => {
        if (await answers()) return null;
        throw e;
      }),
    write: (text) => tried(() => value.write(text)),
    erase: () => tried(() => value.erase()),
  };
}

// --- What was changed before the phone answered ---------------------------------------------------

/** What tells the things in a list apart (a goal's id, a reading's key), for the lists named. */
type Same<P> = {
  [K in keyof P]?: P[K] extends readonly (infer Item)[] ? (item: Item) => string : never;
};

const alike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

function joinedLists(
  was: readonly unknown[],
  kept: readonly unknown[],
  is: readonly unknown[],
  same?: (item: never) => string,
): unknown[] {
  const name = (item: unknown): string => {
    try {
      const own = same ? same(item as never) : isFields(item) ? item.id : undefined;
      if (isText(own)) return own;
    } catch {
      // Not what the store keeps: it is told apart by all it says.
    }
    return JSON.stringify(item);
  };
  const before = new Map(was.map((item) => [name(item), item]));
  const here = new Set(is.map(name));
  const changed = is.filter((item) => !alike(before.get(name(item)), item));
  const settled = new Set([...changed, ...was.filter((item) => !here.has(name(item)))].map(name));
  return [...changed, ...kept.filter((item) => !settled.has(name(item)))];
}

/**
 * One value: what is as it was is the kept one; lists and records are joined entry by entry, and
 * for anything else what is here now stands.
 */
function joinedValue(was: unknown, kept: unknown, is: unknown, same?: (item: never) => string) {
  if (alike(was, is)) return kept;
  if (Array.isArray(kept) && Array.isArray(is)) {
    return joinedLists(Array.isArray(was) ? was : [], kept, is, same);
  }
  if (isFields(kept) && isFields(is)) return joinedFields(isFields(was) ? was : {}, kept, is);
  return is;
}

function joinedFields(was: Fields, kept: Fields, is: Fields): Fields {
  // A thing (a member, a parish, a draft under its own id) is never made of two.
  if ("id" in is || "id" in kept) return is;
  const untouched = Object.entries(kept).filter(([key]) => !(key in is) && !(key in was));
  const here = Object.entries(is).map(([key, now]) => [
    key,
    key in kept ? joinedValue(was[key], kept[key], now) : now,
  ]);
  return Object.fromEntries([...untouched, ...here]) as Fields;
}

/**
 * Pure and tested: what the phone kept, with what was changed here before it could be read.
 * `was` is what the store held at first (nothing), `is` what it holds now: what was added, changed
 * or taken away here stands. What is kept for one member never meets another's.
 */
export function joined<P>(was: P, kept: unknown, is: P, same: Same<P> = {}): P {
  if (!isFields(kept) || !isFields(is)) return is;
  if (isText(kept.owner) && isText(is.owner) && kept.owner !== is.owner) return is;
  const first: Fields = isFields(was) ? was : {};
  const fields = Object.entries(is as Fields).map(([field, now]) => [
    field,
    field in kept ? joinedValue(first[field], kept[field], now, same[field as keyof P]) : now,
  ]);
  return Object.fromEntries(fields) as P;
}

// --- The stores ---------------------------------------------------------------------------------

/** zustand's options; where the store is kept is this file's business. */
type Kept<S, P> = Omit<PersistOptions<S, P>, "storage"> & {
  /** Reads the store's key (the settings look at more than their own). */
  read?: (name: string) => Promise<string | null>;
  /** What tells the things in its lists apart, where that is not their `id`. */
  same?: Same<NoInfer<P>>;
};

type Persist = <
  T,
  Mps extends [StoreMutatorIdentifier, unknown][] = [],
  Mcs extends [StoreMutatorIdentifier, unknown][] = [],
  U = T,
>(
  initializer: StateCreator<T, [...Mps, ["zustand/persist", unknown]], Mcs>,
  options: Kept<T, U>,
) => StateCreator<T, Mps, [["zustand/persist", U], ...Mcs]>;

type Rehydrates = { persist: { rehydrate: () => Promise<void> | void } };

/** The stores whose first reading has not ended yet, and what waits until none is left. */
const unread = new Set<string>();
const waitingForAll = new Set<() => void>();
/** The stores the phone has not answered for yet; one of them may have gone on without. */
const unanswered = new Set<string>();
/** What waits for an answer looks again at each (whenAnswered). */
const waitingForAnswer = new Set<() => void>();

/**
 * Each store's writing: what begins it (also with a content that has not changed), and what
 * tells when nothing of it is left to write.
 */
type Writer = { go: () => void; anew: () => void; kept: () => Promise<void> };
const writers = new Map<string, Writer>();
/** Whose the content of a store is, where it says so (setOwner): kept with it, in one value. */
const owners = new Map<string, string>();
/** The stores whose writing waits, and for how many (holdWriting). */
const holds = new Map<string, number>();
/** The stores that go on without the phone until the next launch (goOnWithout). */
const apart = new Set<string>();

/** What is to be changed in a store's content, should the phone's answer still be on its way. */
const changes = new Map<string, (change: Change) => void>();
type Change = (kept: Fields) => Fields;

/** The stores whose newest content could not be written, until it is. */
const useUnwritten = create<{ names: string[] }>()(() => ({ names: [] }));

function setUnwritten(name: string, failing: boolean): void {
  const { names } = useUnwritten.getState();
  if (names.includes(name) === failing) return;
  useUnwritten.setState({
    names: failing ? [...names, name] : names.filter((n) => n !== name),
  });
}

/** A store is being given what the phone kept for it. */
let giving = false;

function keep<S, P>(config: StateCreator<S>, options: Kept<S, P>): StateCreator<S> {
  const {
    read = (name) => AsyncStorage.getItem(name),
    same,
    partialize = (state) => state as unknown as P,
    merge,
    ...rest
  } = options;
  const { name, version = 0, migrate } = rest;
  return (set, get, api) => {
    const onPhone = new PhoneValue(name, read);
    /** What the store held when its reading began. */
    let was: P;
    /** From the start of a reading until its answer is in the store, nothing is written. */
    let reading = false;
    let asked: Promise<void> | null = null;
    let answer: StorageValue<P> | null = null;
    /** The answer has been given to the store, which is about to hold it. */
    let given = false;
    /** The store went on without its answer, and is read again when it comes. */
    let late = false;
    /** What was taken away here before the answer came is taken away from the answer too. */
    let changed: Change[] = [];
    /** The newest content, until it is written. */
    let newest: StorageValue<P> | null = null;
    let writing = false;
    let untilKept: (() => void)[] = [];
    let heldUp: ReturnType<typeof setTimeout> | undefined;

    /** Ends when the phone has answered, however long that takes. */
    const ask = async (): Promise<void> => {
      for (let round = 0; ; round++) {
        for (const wait of TRIES_MS) {
          if (wait) await sleep(wait);
          try {
            const text = await onPhone.read();
            answer = text === null ? null : valueOf<P>(text);
            const { of } = (answer ?? {}) as { of?: unknown };
            if (isText(of) && !owners.has(name)) owners.set(name, of);
            return;
          } catch {
            // Tried again.
          }
        }
        // Everything else is read and this never is (damaged, or written by an earlier version
        // and too big for Android): the store begins anew.
        if (await answers()) return;
        await pause(round);
      }
    };

    const write = async (): Promise<void> => {
      if (reading || writing || apart.has(name)) return;
      if (holds.has(name)) {
        // Held for this long: the phone does not take what has to be there first, nor this.
        heldUp ??= setTimeout(() => {
          heldUp = undefined;
          if (newest && holds.has(name)) setUnwritten(name, true);
        }, HELD_MS);
        return;
      }
      writing = true;
      for (let tries = 0; newest && !reading && !holds.has(name);) {
        const value = newest;
        newest = null;
        try {
          await onPhone.write(JSON.stringify({ ...value, of: owners.get(name) }));
          tries = 0;
          setUnwritten(name, false);
        } catch {
          // It stays here, or what was changed since in its place, until the phone takes it.
          newest ??= value;
          if (tries) setUnwritten(name, true);
          await pause(tries++);
        }
      }
      writing = false;
      if (newest || reading) return;
      for (const done of untilKept) done();
      untilKept = [];
    };

    const storage: PersistStorage<P> = {
      getItem: async () => {
        asked ??= ask();
        if (!(await within(asked, PATIENCE_MS))) {
          // The store goes on with what it has, and is read again once the phone answers.
          if (!late) {
            late = true;
            void asked.then(() => {
              late = false;
              if (!apart.has(name)) void (api as unknown as Rehydrates).persist.rehydrate();
            });
          }
          return newest;
        }
        given = true;
        const kept = answer;
        if (!kept || !newest) return kept ?? newest;
        const state =
          migrate && kept.version !== undefined && kept.version !== version
            ? await migrate(kept.state, kept.version)
            : kept.state;
        return { state: joined(was, afterAll(changed, state), newest.state, same), version };
      },
      setItem: (_name, value) => {
        newest = value;
        void write();
      },
      removeItem: () => {
        newest = null;
        if (reading) changed = [() => ({})];
        void onPhone.remove().catch(() => undefined);
      },
    };

    writers.set(name, {
      go: () => void write(),
      anew: () => {
        newest ??= { state: partialize(get()), version };
        void write();
      },
      kept: () =>
        newest || writing || reading
          ? new Promise((resolve) => untilKept.push(resolve))
          : Promise.resolve(),
    });
    unread.add(name);
    unanswered.add(name);
    changes.set(name, (change) => {
      if (reading) changed.push(change);
    });

    return zustandPersist<S, [], [], P>(config as StateCreator<S, [["zustand/persist", unknown]]>, {
      ...rest,
      partialize,
      storage,
      // A content that no cleaning foresaw is as none: a page never waits for it.
      merge: (persisted, current) => {
        giving = true;
        queueMicrotask(() => (giving = false));
        // What listens to the store hears of this answer as the store takes it.
        if (given) unanswered.delete(name);
        if (!merge) return { ...current, ...(persisted as object) };
        try {
          return merge(persisted, current);
        } catch {
          return merge(undefined, current);
        }
      },
      onRehydrateStorage: (state) => {
        if (!reading) {
          reading = true;
          was = partialize(state);
        }
        const ended = rest.onRehydrateStorage?.(state);
        return (after, error) => {
          if (given) {
            [answer, asked, given, reading] = [null, null, false, false];
            unanswered.delete(name);
            changed = [];
            // The store holds what the phone kept, with what was changed here meanwhile.
            if (newest) newest = { state: partialize(get()), version };
            void write();
            for (const look of [...waitingForAnswer]) look();
          }
          unread.delete(name);
          if (!unread.size) {
            for (const go of waitingForAll) go();
            waitingForAll.clear();
          }
          ended?.(after, error);
        };
      },
    })(set, get, api as never);
  };
}

/** What `text` says, or null when it is not a store's content at all. */
function valueOf<P>(text: string): StorageValue<P> | null {
  try {
    const value: unknown = JSON.parse(text);
    return isFields(value) ? (value as StorageValue<P>) : null;
  } catch {
    return null;
  }
}

/** zustand's `persist`, kept on this phone as the top of this file says. */
export const persist = keep as unknown as Persist;

/** `state` after each of the `changes`; one that does not know what it finds leaves nothing. */
function afterAll(changes: readonly Change[], state: unknown): unknown {
  try {
    return changes.reduce((now, change) => ({ ...now, ...change(now) }), state as Fields);
  } catch {
    return {};
  }
}

/** A store made with this file's `persist`, as far as its name goes. */
export type NamedStore = { persist: { getOptions: () => { name?: string } } };

type StoreKept<S> = NamedStore & { setState: (change: (state: S) => Partial<S>) => void };

/**
 * Changes what a store holds, and what the phone keeps for it should that not have been read yet:
 * for what must not come back from there (the account was deleted, or its member logged out).
 * What is read later is as it was saved, so a field may be missing.
 */
export function changeKept<S>(
  store: StoreKept<S>,
  change: (content: Partial<S>) => Partial<S>,
): void {
  const { name } = store.persist.getOptions();
  if (name) changes.get(name)?.(change as unknown as Change);
  store.setState(change);
}

/**
 * Asked by what listens to a store: true when the change is what the phone had kept, read later
 * than the store was first used, and not the member's doing.
 */
export const fromPhone = (): boolean => giving;

/**
 * Whether `store` holds what the phone kept. False while it goes on without: for what must not
 * take "not read yet" for "nothing there".
 */
export const answered = (store: NamedStore): boolean =>
  !unanswered.has(store.persist.getOptions().name ?? "");

/** Resolves once the phone has answered for all of `stores`, however long that takes. */
export function whenAnswered(stores: readonly NamedStore[]): Promise<void> {
  if (stores.every(answered)) return Promise.resolve();
  return new Promise((resolve) => {
    const look = () => {
      if (!stores.every(answered)) return;
      waitingForAnswer.delete(look);
      resolve();
    };
    waitingForAnswer.add(look);
  });
}

/**
 * The phone has not said what it keeps for all of `stores`, and the app goes on without it until
 * the next launch: what is there stays there, untouched and unread, and nothing that is made
 * from now on is kept. The pages say so (useNotKept).
 */
export function goOnWithout(stores: readonly NamedStore[]): void {
  for (const store of stores) {
    const { name = "" } = store.persist.getOptions();
    apart.add(name);
    setUnwritten(name, true);
  }
}

/** Resolves once what `stores` hold now is on the phone, however long that takes. */
export async function whenKept(stores: readonly NamedStore[]): Promise<void> {
  await Promise.all(
    stores.map((store) => writers.get(store.persist.getOptions().name ?? "")?.kept()),
  );
}

/**
 * From now on what `stores` hold is of `id` (null: of nobody named). It is kept in one value with
 * the content itself, so wherever an app is stopped, what it finds in a store the next time says
 * whose it is. (A store that always has one member's content keeps its own `owner` instead.)
 */
export function setOwner(stores: readonly NamedStore[], id: string | null): void {
  for (const store of stores) {
    const { name = "" } = store.persist.getOptions();
    if (id === null) owners.delete(name);
    else owners.set(name, id);
    writers.get(name)?.anew();
  }
}

/** Whose the content of `store` is; null: it does not say (kept before 1.4, or nobody's). */
export const ownerOf = (store: NamedStore): string | null =>
  owners.get(store.persist.getOptions().name ?? "") ?? null;

/**
 * From now until what this gives back is called, nothing is written of `stores`: whatever changes
 * in them, the phone keeps them as they were. For what is taken out of them and must be on the
 * phone in another place first (src/account/shelf.ts): stopped in between, the app finds it here.
 */
export function holdWriting(stores: readonly NamedStore[]): () => void {
  const names = stores.map((store) => store.persist.getOptions().name ?? "");
  for (const name of names) holds.set(name, (holds.get(name) ?? 0) + 1);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    for (const name of names) {
      const others = (holds.get(name) ?? 1) - 1;
      if (others) holds.set(name, others);
      else {
        holds.delete(name);
        writers.get(name)?.go();
      }
    }
  };
}

/** Whether every store has been read (or goes on without: PATIENCE_MS after its start at most). */
export const storesRead = (): boolean => unread.size === 0;

/** Runs `go` once every store has been read; the answer takes it back. */
export function whenStoresRead(go: () => void): () => void {
  if (storesRead()) queueMicrotask(go);
  else waitingForAll.add(go);
  return () => void waitingForAll.delete(go);
}

/** True while the phone does not take what `store` has to keep (it may be full): its pages say so. */
export function useNotKept(store: NamedStore): boolean {
  const { name = "" } = store.persist.getOptions();
  return useUnwritten((s) => s.names.includes(name));
}

/** The same, asked once. */
export const notKept = (name: string): boolean => useUnwritten.getState().names.includes(name);
