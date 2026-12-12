/**
 * What many people ask for at the same moment, made once and kept a moment for the next.
 *
 * Nothing stands between the apps and this server. When a parish hall opens the app together,
 * the same few answers are asked for hundreds of times within a minute, and each used to be put
 * together afresh: a page of prayers in Spanish takes 14 ms of the processor, so a few dozen
 * people were enough to keep everybody waiting. Those who ask while one is being made wait for
 * that one, and those who ask within its seconds get the same.
 *
 * memo.ts keeps the few lists those answers are made of, for as long as the server runs. This
 * keeps the finished answers, of which there can be any number, so it is bounded by their size:
 * past it the one unused longest goes first.
 *
 * Only for what is the same for everybody; the key must name everything it can differ by. A
 * publish empties it: what was begun before the last memoClear() is not used again
 * (revalidate.ts, POST /api/internal/revalidate).
 */
import { memoDisabled, memoGeneration } from "./memo";

/** All of them together, and the largest one that is kept. */
export const SHARED_BYTES = 32 * 1024 * 1024;
const LARGEST_BYTES = 2 * 1024 * 1024;

interface Kept {
  value: unknown;
  until: number;
  generation: number;
  bytes: number;
}

/** In the order they were last used. */
const kept = new Map<string, Kept>();
let keptBytes = 0;

const beingMade = new Map<string, { generation: number; value: Promise<unknown> }>();

function forget(key: string): void {
  const entry = kept.get(key);
  if (!entry) return;
  kept.delete(key);
  keptBytes -= entry.bytes;
}

function keep(key: string, entry: Kept): void {
  forget(key);
  if (entry.bytes > LARGEST_BYTES) return;
  kept.set(key, entry);
  keptBytes += entry.bytes;
  for (const oldest of kept.keys()) {
    if (keptBytes <= SHARED_BYTES) break;
    forget(oldest);
  }
}

/** The one kept under `key`, or the one being made for somebody else, or neither. */
function already<T>(key: string): { value: T | Promise<T> } | null {
  const generation = memoGeneration();
  const entry = kept.get(key);
  if (entry && entry.generation === generation && entry.until > Date.now()) {
    kept.delete(key);
    kept.set(key, entry);
    return { value: entry.value as T };
  }
  forget(key);
  const other = beingMade.get(key);
  return other?.generation === generation ? { value: other.value as Promise<T> } : null;
}

export interface SharedOptions<T> {
  /** How long it is kept once made. */
  seconds: number;
  /** About how much memory it takes. */
  bytesOf: (value: T) => number;
  /** Whether what was made may be kept at all: those who asked meanwhile have it either way. */
  mayKeep?: (value: T) => boolean;
  /**
   * Runs the making when the caller may have work done (src/lib/security/in-turn.ts). One that
   * still waits for its turn holds up nobody else who asks for the same.
   */
  inTurn?: (work: () => Promise<T>) => Promise<T>;
}

/** The value for `key`: kept, being made, or made now by `make`. What `make` throws is not kept. */
export async function shared<T>(
  key: string,
  { seconds, bytesOf, mayKeep = () => true, inTurn = (work) => work() }: SharedOptions<T>,
  make: () => Promise<T>,
): Promise<T> {
  if (memoDisabled()) return inTurn(make);
  const found = already<T>(key);
  if (found) return found.value;
  return inTurn(async () => {
    const meanwhile = already<T>(key);
    if (meanwhile) return meanwhile.value;
    const entry = { generation: memoGeneration(), value: make() };
    beingMade.set(key, entry);
    try {
      const value = await entry.value;
      if (entry.generation === memoGeneration() && mayKeep(value)) {
        keep(key, {
          value,
          until: Date.now() + seconds * 1000,
          generation: entry.generation,
          bytes: key.length + bytesOf(value),
        });
      }
      return value;
    } finally {
      if (beingMade.get(key) === entry) beingMade.delete(key);
    }
  });
}

/** How much is kept now (tests). */
export function sharedStats(): { kept: number; bytes: number } {
  return { kept: kept.size, bytes: keptBytes };
}
