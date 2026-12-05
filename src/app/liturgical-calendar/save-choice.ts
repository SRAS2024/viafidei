/**
 * Saves a signed-in member's calendar choice (Church and/or country) to their account.
 *
 * A menu fires `change` for every option an arrow key passes (Windows, and screen
 * readers in focus mode), so saves are gathered: the latest values are sent once the
 * menu has been still for a moment, an older request still on its way is cancelled,
 * and the result is reported only for the save that was actually sent last.
 */
type Patch = { church?: string; calendarCountry?: string | null };

const SETTLE_MS = 700;

let pending: Patch = {};
let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight: AbortController | null = null;
let report: ((ok: boolean) => void) | undefined;

async function flush() {
  const body = pending;
  pending = {};
  inFlight?.abort();
  const controller = new AbortController();
  inFlight = controller;
  const done = report;
  try {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (inFlight === controller) done?.(res.ok);
  } catch {
    if (!controller.signal.aborted) done?.(false);
  } finally {
    if (inFlight === controller) inFlight = null;
  }
}

/** Queue a save; `onResult` hears whether the save that carried it succeeded. */
export function saveCalendarChoice(patch: Patch, onResult?: (ok: boolean) => void): void {
  if (typeof fetch === "undefined") return;
  pending = { ...pending, ...patch };
  report = onResult;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    void flush();
  }, SETTLE_MS);
}
