/**
 * What the Explore lists ask the website for (app/…/explore/[section].tsx): the same question
 * from the list and from what keeps its first page for offline reading (keep.ts), so that the
 * copy kept is the one the list finds.
 */
import type { Query } from "@/api/client";

/** The sacraments are one grouped page; every other section is read 30 at a time. */
export const sectionPageSize = (section: string): number => (section === "sacraments" ? 60 : 30);

/** Pure and tested: a section's list, with the filter chosen (null: the section's default). */
export function sectionListQuery(section: string, filter: string | null): Query {
  return { filter: filter ?? undefined, pageSize: sectionPageSize(section) };
}

/** Pure and tested: Church History's timeline, with its theme (null: all) and its order. */
export function historyListQuery(theme: string | null, order: "oldest" | "newest"): Query {
  return { theme: theme ?? undefined, order, pageSize: 60 };
}

/** Where a section's list is asked for. */
export const sectionListPath = (section: string): string => `/sections/${section}/items`;
export const HISTORY_LIST_PATH = "/history/events";
