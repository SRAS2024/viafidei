import type { JournalEntry, JournalFields } from "@/journal/model";
import { getApiClient } from "./index";
import { ApiError, isAgreementHold } from "./errors";
import type { ApiClient } from "./client";

/** Reading ends here (10,000 entries), should the server never say which page is the last. */
const MOST_PAGES = 100;

/**
 * A new entry as it is sent. `id` is the app's own (src/api/ids.ts): sent again because its
 * answer was lost, it finds the entry the first one wrote. `goalId`: written for that goal.
 */
export type NewJournal = JournalFields & { id: string; goalId?: string };

/**
 * The member's journals (docs/api-v1.md §7, "Journals"): the same entries the website's
 * journal page keeps. Bearer calls, never cached by the client (the app keeps its own copy,
 * src/store/journals.ts, and clears it when the account goes).
 */
export class JournalApi {
  constructor(private readonly client: Pick<ApiClient, "send">) {}

  /**
   * Every entry, newest date first (with `goalId`, the ones written for that goal): pages of 100
   * (the most the server gives), read until the page count the server's envelope gives
   * (`page.count`, as the favorites and saved readings).
   */
  async list(goalId?: string): Promise<JournalEntry[]> {
    const of = goalId ? `&goalId=${encodeURIComponent(goalId)}` : "";
    const all: JournalEntry[] = [];
    for (let page = 1; page <= MOST_PAGES; page++) {
      const res = await this.client.send<{
        items: JournalEntry[];
        page?: { number?: number; count?: number; totalPages?: number; hasMore?: boolean };
      }>("GET", `/me/journal?page=${page}&pageSize=100${of}`, undefined, { auth: true });
      const items = (res?.items ?? []).filter(isEntry);
      all.push(...items);
      const p = res?.page;
      const pages = p?.count ?? p?.totalPages;
      const more = p?.hasMore ?? (pages != null ? page < pages : items.length >= 100);
      if (!more) break;
    }
    return all;
  }

  async get(id: string): Promise<JournalEntry> {
    return this.entry(
      await this.client.send("GET", `/me/journal/${encodeURIComponent(id)}`, undefined, {
        auth: true,
      }),
    );
  }

  async create(journal: NewJournal): Promise<JournalEntry> {
    return this.entry(await this.client.send("POST", "/me/journal", journal, { auth: true }));
  }

  async update(id: string, fields: Partial<JournalFields>): Promise<JournalEntry> {
    return this.entry(
      await this.client.send("PATCH", `/me/journal/${encodeURIComponent(id)}`, fields, {
        auth: true,
      }),
    );
  }

  /** Idempotent: an entry that is already gone answers the same (204). */
  async remove(id: string): Promise<void> {
    await this.client.send("DELETE", `/me/journal/${encodeURIComponent(id)}`, undefined, {
      auth: true,
    });
  }

  private entry(res: unknown): JournalEntry {
    const entry = (res as { entry?: unknown } | null)?.entry;
    if (!isEntry(entry)) throw new ApiError("server_error", 500);
    return entry;
  }
}

function isEntry(x: unknown): x is JournalEntry {
  if (!x || typeof x !== "object") return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.title === "string" &&
    typeof e.body === "string" &&
    typeof e.date === "string"
  );
}

let api: JournalApi | null = null;

export function getJournalApi(): JournalApi {
  api ??= new JournalApi(getApiClient());
  return api;
}

/** Why a journal call failed, in the few ways the screens tell apart. */
export type JournalFailure =
  "offline" | "unavailable" | "missing" | "rate_limited" | "invalid" | "agreement" | "server";

/**
 * Pure and tested: the failure as the screens say it. `route` is true for the calls to the
 * journal routes themselves (the list and a new entry): a 404 there means the server has no
 * journals yet; a 404 for one entry's address means that entry is gone.
 */
export function journalFailure(e: unknown, route: boolean): JournalFailure {
  if (!(e instanceof ApiError)) return "server";
  if (e.code === "offline") return "offline";
  if (e.status === 404) return route ? "unavailable" : "missing";
  if (e.code === "rate_limited") return "rate_limited";
  if (e.status === 413 || e.status === 400) return "invalid";
  if (isAgreementHold(e)) return "agreement";
  return "server";
}
