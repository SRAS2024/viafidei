import * as React from "react";

import { logger } from "../observability/logger";
import type { AdminPrincipal } from "../auth/admin";
import { queueCount } from "../support/lists";
import type { NavCounts } from "./nav-tree";

/**
 * The live numbers the console draws beside sidebar links and on Dashboard tiles. A feature
 * registers a reader here; one that has none, fails, or takes too long is null, and the
 * console says nothing (sidebar) or "Not available" (Dashboard) rather than a wrong number.
 *
 * To add one: import its reader below and name it in READERS.
 */

type CountReader = (admin: Pick<AdminPrincipal, "id" | "role">) => Promise<number | null>;

export const READERS: Record<keyof NavCounts, CountReader | null> = {
  /** Tickets waiting in the support queue. */
  supportQueue: () => queueCount(),
};

export const COUNT_TIMEOUT_MS = 2_000;

/** A value, or null once it has failed or taken too long: a slow count never holds a page. */
export async function withinTime<T>(
  name: string,
  work: Promise<T>,
  ms: number = COUNT_TIMEOUT_MS,
): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch (error) {
    logger.warn("admin.console.count_failed", {
      name,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** React has `cache` only while it renders on the server; elsewhere (tests) each call reads. */
const perRequest: typeof React.cache =
  typeof React.cache === "function" ? React.cache : (read) => read;

/** Read once per request, for the sidebar and the page together. */
export const readNavCounts = perRequest(
  async (id: string, role: AdminPrincipal["role"]): Promise<NavCounts> => {
    const entries = await Promise.all(
      (Object.keys(READERS) as (keyof NavCounts)[]).map(async (name) => {
        const reader = READERS[name];
        return [name, reader ? await withinTime(name, reader({ id, role })) : null] as const;
      }),
    );
    return Object.fromEntries(entries) as NavCounts;
  },
);
