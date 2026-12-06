import type { InboxEntry } from "./store";

/**
 * The page an inbox entry opens (1.2 contract; stream D may refine it). A reminder's prayer opens
 * with ?session=<reminderId>, so its page shows Back at the top left and Complete at the top right.
 */
export function inboxHref(entry: InboxEntry): string {
  if (!entry.reminderId) return entry.url;
  const join = entry.url.includes("?") ? "&" : "?";
  return `${entry.url}${join}session=${encodeURIComponent(entry.reminderId)}`;
}
