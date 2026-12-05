/**
 * Favorites, settings and My parish follow the member between their phones and the
 * website while signed in (docs/api-v1.md §7.2–7.3). Everything works signed out; a sync
 * never removes something the member made here and the account has not seen.
 *
 * - Favorites: changes made while signed in wait in `pending` (kept across launches) and
 *   reach the account when online. A merge keeps the union, except a favorite the account
 *   had at the last merge (`synced`) and no longer has: that one was removed elsewhere.
 * - Settings: the first merge on this phone takes the account's values; afterwards a change
 *   here is sent at once (and again on launch if it could not be sent).
 * - A 403 `agreement_required` pauses all of this until the Agreement is accepted.
 */
import { AppState } from "react-native";

import { promptAgreement } from "@/account/agreementPrompt";
import { AccountApi, type ServerFavorite, type ServerSettings } from "@/api/account";
import { ApiError } from "@/api/errors";
import type { ItemType } from "@/api/types";
import { deviceLocaleTags } from "@/i18n";
import { isLocale, resolveLocale } from "@/i18n/locales";
import { useAccount } from "@/store/account";
import { useFavorites, favoriteKey, type Favorite, type FavoriteOp } from "@/store/favorites";
import { PRAYER_LANGUAGES, useSettings, type PrayerLanguage } from "@/store/settings";

let api: AccountApi | null = null;
export function setAccountApi(a: AccountApi): void {
  api = a;
}

function isAgreementHold(e: unknown): boolean {
  return e instanceof ApiError && e.status === 403 && e.reason === "agreement_required";
}

/**
 * The server held a write until the current Agreement is accepted: the account's syncing
 * pauses (what was waiting stays waiting) and the Agreement is shown; accepting it resumes.
 */
function holdForAgreement(): void {
  const was = useAccount.getState().agreementRequired;
  useAccount.getState().setAgreementRequired(true);
  if (!was) promptAgreement("held-write");
}

/** Pure and tested: the favorites after merging the account's list with this phone's. */
export function mergeFavorites(
  local: Favorite[],
  server: ServerFavorite[],
  synced: string[],
  firstMerge: boolean,
): { items: Favorite[]; toPut: FavoriteOp[]; synced: string[] } {
  const serverKeys = new Set(server.map((s) => favoriteKey(s.item.type, s.item.slug)));
  const wasSynced = new Set(firstMerge ? [] : synced);
  const items: Favorite[] = [];
  const toPut: FavoriteOp[] = [];
  const seen = new Set<string>();
  for (const s of server) {
    const k = favoriteKey(s.item.type, s.item.slug);
    if (seen.has(k)) continue;
    seen.add(k);
    const mine = local.find((l) => favoriteKey(l.type, l.slug) === k);
    items.push({
      id: s.item.id,
      type: s.item.type as ItemType,
      slug: s.item.slug,
      title: s.item.title || mine?.title || s.item.slug,
      subtitle: s.item.subtitle ?? mine?.subtitle,
      savedAt: s.savedAt || mine?.savedAt || new Date().toISOString(),
    });
  }
  for (const l of local) {
    const k = favoriteKey(l.type, l.slug);
    if (seen.has(k) || serverKeys.has(k)) continue;
    if (wasSynced.has(k)) continue; // removed on another device or the website
    seen.add(k);
    items.push(l);
    toPut.push({ op: "put", type: l.type, slug: l.slug });
  }
  items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return { items, toPut, synced: [...serverKeys] };
}

/** Sends the waiting changes; stops (keeping the rest) when offline or held. */
async function flush(a: AccountApi, ops: FavoriteOp[]): Promise<FavoriteOp[]> {
  const left = [...ops];
  while (left.length) {
    const op = left[0]!;
    try {
      if (op.op === "put") await a.putFavorite(op.type, op.slug);
      else await a.deleteFavorite(op.type, op.slug);
    } catch (e) {
      // Held for the Agreement: everything waits, and the Agreement is shown.
      if (isAgreementHold(e)) {
        holdForAgreement();
        break;
      }
      // A favorite of an item that no longer exists is dropped; anything else waits.
      if (!(e instanceof ApiError && (e.status === 404 || e.status === 400))) break;
    }
    left.shift();
  }
  return left;
}

let favoritesRun: Promise<void> | null = null;

export function syncFavorites(): Promise<void> {
  if (!api || !useAccount.getState().user || useAccount.getState().agreementRequired) {
    return Promise.resolve();
  }
  const a = api;
  favoritesRun ??= (async () => {
    const userId = useAccount.getState().user?.id ?? null;
    const firstMerge = useAccount.getState().syncedUserId !== userId;
    try {
      const fav = useFavorites.getState();
      const left = await flush(a, fav.pending);
      if (left.length) {
        useFavorites.setState({ pending: left });
        return;
      }
      const server = await a.favorites();
      const now = useFavorites.getState();
      // Changes made while this ran stay waiting for the next run.
      const madeMeanwhile = now.pending.filter((p) => !fav.pending.includes(p));
      const merged = mergeFavorites(now.items, server, now.synced, firstMerge);
      const stillLeft = await flush(a, merged.toPut);
      useFavorites
        .getState()
        .replaceAll(
          merged.items,
          [
            ...merged.synced,
            ...merged.toPut
              .filter((p) => !stillLeft.includes(p))
              .map((p) => favoriteKey(p.type, p.slug)),
          ],
          [...stillLeft, ...madeMeanwhile],
        );
      if (firstMerge && userId) useAccount.getState().setSyncedUserId(userId);
    } catch (e) {
      if (isAgreementHold(e)) holdForAgreement();
    }
  })().finally(() => {
    favoritesRun = null;
  });
  return favoritesRun;
}

// ---------------------------------------------------------------------------------------
// Settings

let settingsDirty = false;
let applyingServer = false;

/** Pure and tested: the account's settings as this phone's settings fields. */
export function settingsFromServer(
  s: ServerSettings,
  deviceTags: string[],
): Partial<ReturnType<typeof useSettings.getState>> {
  const out: Partial<ReturnType<typeof useSettings.getState>> = {};
  if (s.language && isLocale(s.language)) {
    // "Same as phone" stays when the phone already speaks the account's language.
    out.locale = resolveLocale(null, deviceTags) === s.language ? null : s.language;
  }
  if (s.prayerLanguage === null) out.prayerLanguage = null;
  else if ((PRAYER_LANGUAGES as readonly string[]).includes(s.prayerLanguage ?? "")) {
    out.prayerLanguage = s.prayerLanguage as PrayerLanguage;
  }
  if (s.theme === "light" || s.theme === "dark" || s.theme === "system") out.appearance = s.theme;
  if (s.audioVoice === "female" || s.audioVoice === "male") out.voice = s.audioVoice;
  if (s.audioRate === 1 || s.audioRate === 1.25 || s.audioRate === 1.5) out.rate = s.audioRate;
  if (s.myParish && typeof s.myParish.id === "string") {
    out.myParish = {
      id: s.myParish.id,
      slug: s.myParish.slug,
      title: s.myParish.title,
      designationLabel: s.myParish.designationLabel,
      place: s.myParish.place ?? null,
      country: s.myParish.country ?? null,
      url: s.myParish.url,
    };
  } else if (s.myParish === null) out.myParish = null;
  return out;
}

function settingsPatch() {
  const s = useSettings.getState();
  return {
    language: resolveLocale(s.locale, deviceLocaleTags()),
    prayerLanguage: s.prayerLanguage,
    theme: s.appearance,
    audioVoice: s.voice,
    audioRate: s.rate,
    myParish: s.myParish ? { id: s.myParish.id } : null,
  };
}

async function pushSettings(a: AccountApi): Promise<void> {
  try {
    await a.patchSettings(settingsPatch());
    settingsDirty = false;
  } catch (e) {
    if (isAgreementHold(e)) holdForAgreement();
    else if (e instanceof ApiError && e.status === 422) {
      // The parish is no longer published: the account keeps the rest.
      try {
        const { myParish: _drop, ...rest } = settingsPatch();
        await a.patchSettings(rest);
        settingsDirty = false;
      } catch {
        // Waits for the next launch.
      }
    }
  }
}

export async function syncSettings(): Promise<void> {
  if (!api || !useAccount.getState().user || useAccount.getState().agreementRequired) return;
  const userId = useAccount.getState().user?.id ?? null;
  const firstMerge = useAccount.getState().syncedUserId !== userId;
  if (settingsDirty && !firstMerge) return pushSettings(api);
  try {
    const server = await api.settings();
    if (!server) return;
    const local = useSettings.getState();
    const next = settingsFromServer(server, deviceLocaleTags());
    // A parish chosen here before signing in is kept when the account has none.
    if (firstMerge && !server.myParish && local.myParish) delete next.myParish;
    applyingServer = true;
    useSettings.setState(next);
    applyingServer = false;
    if (firstMerge && !server.myParish && local.myParish) await pushSettings(api);
  } catch (e) {
    applyingServer = false;
    if (isAgreementHold(e)) holdForAgreement();
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;

/** Once per run: syncs on launch and each return to the app, and sends changes as made. */
export function startAccountSync(): () => void {
  if (started) return () => undefined;
  started = true;
  const run = () => {
    void syncSettings().then(syncFavorites);
  };
  run();
  const app = AppState.addEventListener("change", (st) => {
    if (st === "active") run();
  });
  const unsubSettings = useSettings.subscribe((s, prev) => {
    if (applyingServer || !useAccount.getState().user) return;
    const changed =
      s.locale !== prev.locale ||
      s.prayerLanguage !== prev.prayerLanguage ||
      s.appearance !== prev.appearance ||
      s.voice !== prev.voice ||
      s.rate !== prev.rate ||
      s.myParish?.id !== prev.myParish?.id;
    if (!changed) return;
    settingsDirty = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (api && !useAccount.getState().agreementRequired) void pushSettings(api);
    }, 800);
  });
  const unsubFav = useFavorites.subscribe((s, prev) => {
    if (s.pending.length > prev.pending.length && useAccount.getState().user) {
      setTimeout(() => void syncFavorites(), 300);
    }
  });
  return () => {
    started = false;
    app.remove();
    unsubSettings();
    unsubFav();
  };
}

/** After signing in, creating an account or accepting the Agreement. */
export function syncNow(): void {
  void syncSettings().then(syncFavorites);
}
