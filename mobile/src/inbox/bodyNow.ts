import { translate, type MessageKey, type Translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import type { InboxEntry } from "./store";

const BODY_KEYS = {
  rosary: "reminders.body.rosary",
  chaplet: "reminders.body.chaplet",
  prayer: "reminders.body.prayer",
  hour: "reminders.body.hour",
  general: "reminders.body.general",
} as const satisfies Partial<Record<InboxEntry["kind"], MessageKey>>;

/**
 * Pure and tested: an entry with its body in the app's CURRENT language. The body stored with an
 * entry is what the notification said when it was scheduled ("Time to pray." in English, however
 * the app is now). When the stored body is one of the app's own reminder words (in any language)
 * for the entry's kind, it is said in the current language; any other body (the day's name on the
 * readings, several reminders in one notice) is kept as stored.
 */
export function entryInCurrentWords(entry: InboxEntry, t: Translate): InboxEntry {
  const key = BODY_KEYS[entry.kind as keyof typeof BODY_KEYS];
  const stored = entry.body?.trim();
  if (!key || !stored) return entry;
  if (!SUPPORTED_LOCALES.some((l) => translate(l, key) === stored)) return entry;
  const now = t(key);
  return now === entry.body ? entry : { ...entry, body: now };
}
