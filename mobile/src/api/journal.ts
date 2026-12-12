import type { JournalEntry, JournalFields } from "@/journal/model";
import { allPages } from "./allPages";
import { getApiClient } from "./index";
import { ApiError, failureOf, type CallFailure } from "./errors";
import type { ApiClient } from "./client";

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

  /** Every entry, newest date first (with `goalId`, the ones written for that goal). */
  async list(goalId?: string): Promise<JournalEntry[]> {
    const of = goalId ? `?goalId=${encodeURIComponent(goalId)}` : "";
    return (await allPages(this.client, `/me/journal${of}`)).filter(isEntry);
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

  /**
   * Changes only what is given. With `baseUpdatedAt`, the time of the version the change was made
   * on, a server that has a newer one refuses it (409 changed_elsewhere, docs/api-v1.md).
   */
  async update(
    id: string,
    fields: Partial<JournalFields> & { baseUpdatedAt?: string },
  ): Promise<JournalEntry> {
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

/** Why a journal call did not work ("missing": this entry is no longer there). */
export type JournalFailure = CallFailure;

/**
 * Pure and tested: the failure as the screens say it. `route` is true for the calls to the
 * journal routes themselves (the list and a new entry): a 404 there means the server has no
 * journals yet; a 404 for one entry's address means that entry is gone.
 */
export function journalFailure(e: unknown, route: boolean): JournalFailure {
  return failureOf(e, route ? "unavailable" : "missing");
}
